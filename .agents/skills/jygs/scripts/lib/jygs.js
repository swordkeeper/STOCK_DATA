// 韭研公社「异动」数据源
//   接口：POST https://web-api.jiuyangongshe.com/jystock-app/api/v1/action/field   异动分类
//         POST https://web-api.jiuyangongshe.com/jystock-app/api/v1/action/list    分类下个股 + 涨停解析
//         headers: {Content-Type: application/json, platform: 3, timestamp, token}
//   两个已验证的坑：
//     1) 日期参数必须放在 JSON body 里；放 query 会被忽略，永远只返回最新一天
//     2) 必须登录。SESSION cookie 属于 web-api 域且 SameSite=Lax，页面内 fetch 带不上，
//        必须用 Playwright 的 request context（读 storageState，不受 SameSite 限制）
//   签名由页面内置函数算：globalThis.nR4xKp7mQa(store.state.<seed>, serverTime*1000)
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const P = require('./paths');

const BASE = 'https://web-api.jiuyangongshe.com/jystock-app/api/v1';
const SCRIPT_DIR = path.join(__dirname, '..');
const STATE = P.STATE;

// ---- 定位 playwright ----
// 顺序：技能自带 node_modules → 环境变量 → 常规 require → 当前目录 → 全局 npm → 扫描家目录下的 WorkBuddy 工程
// 全部用相对/家目录推导，不写死任何机器路径，换电脑/换 WorkBuddy 安装位置都能用
function loadPlaywright() {
  const SKILL_ROOT = path.resolve(__dirname, '..', '..');
  const home = os.homedir() || process.env.USERPROFILE || '';
  const tries = [
    path.join(SKILL_ROOT, 'node_modules', 'playwright'),
    path.join(SKILL_ROOT, 'node_modules', 'playwright-core'),
  ];
  if (process.env.PLAYWRIGHT_MODULE) tries.push(process.env.PLAYWRIGHT_MODULE);
  tries.push('playwright', 'playwright-core');
  tries.push(path.join(process.cwd(), 'node_modules', 'playwright'));
  tries.push(path.join(process.cwd(), 'node_modules', 'playwright-core'));

  // 全局 npm 的常见位置（Windows / macOS / Linux）
  const globalRoots = [
    process.env.APPDATA ? path.join(process.env.APPDATA, 'npm', 'node_modules') : null,
    '/usr/local/lib/node_modules',
    '/usr/lib/node_modules',
    path.join(home, '.npm-global', 'lib', 'node_modules'),
  ].filter(Boolean);
  for (const g of globalRoots) {
    tries.push(path.join(g, 'playwright'));
    tries.push(path.join(g, 'playwright-core'));
  }

  // 家目录下的工程（不同机器工作区路径不同，逐个探测一层）
  const scanRoots = [
    path.join(home, 'WorkBuddy'),
    path.join(home, 'Documents'),
    path.join(home, 'projects'),
    process.cwd(),
  ];
  for (const r of scanRoots) {
    if (!r || !fs.existsSync(r)) continue;
    let dirs = [];
    try { dirs = fs.readdirSync(r); } catch (e) { continue; }
    for (const d of dirs) {
      const lv1 = path.join(r, d, 'node_modules');
      if (fs.existsSync(path.join(lv1, 'playwright'))) tries.push(path.join(lv1, 'playwright'));
      if (fs.existsSync(path.join(lv1, 'playwright-core'))) tries.push(path.join(lv1, 'playwright-core'));
      let subs = [];
      try { subs = fs.readdirSync(path.join(r, d)); } catch (e) { continue; }
      for (const s of subs) {
        const lv2 = path.join(r, d, s, 'node_modules');
        if (fs.existsSync(path.join(lv2, 'playwright'))) tries.push(path.join(lv2, 'playwright'));
        if (fs.existsSync(path.join(lv2, 'playwright-core'))) tries.push(path.join(lv2, 'playwright-core'));
      }
    }
  }

  for (const t of tries) {
    try { return require(t); } catch (e) { }
  }
  throw new Error('未找到 playwright。请在技能目录执行 npm i playwright（或用环境变量 PLAYWRIGHT_MODULE 指向它）。');
}

// 启动浏览器：默认用系统已装的 Chrome，没有则退到 Edge，再退到 Playwright 自带内核
// 这样换电脑（只装了 Edge / 只装了 Chromium）也能跑，不需要下载内核
function browserCandidates() {
  if (process.env.JYGS_BROWSER) return [process.env.JYGS_BROWSER, null];
  return ['chrome', 'msedge', null];
}

function launchArgs() {
  return ['--disable-blink-features=AutomationControlled'];
}

async function launchBrowser({ headless = true } = {}) {
  const { chromium } = loadPlaywright();
  let lastErr = null;
  for (const ch of browserCandidates()) {
    const cfg = { headless, args: launchArgs() };
    if (ch) cfg.channel = ch;
    try {
      return await chromium.launch(cfg);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('无法启动浏览器');
}

async function launchPersistent(userDataDir, { headless = true } = {}) {
  const { chromium } = loadPlaywright();
  let lastErr = null;
  for (const ch of browserCandidates()) {
    const cfg = { headless, args: launchArgs() };
    if (ch) cfg.channel = ch;
    try {
      return await chromium.launchPersistentContext(userDataDir, cfg);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('无法启动浏览器');
}

// ---- 账号 ----
let ACCOUNT_OVERRIDE = null; // 本次运行的命令行覆盖

function loadAccount() {
  if (ACCOUNT_OVERRIDE && ACCOUNT_OVERRIDE.phone && ACCOUNT_OVERRIDE.pass) return ACCOUNT_OVERRIDE;
  if (process.env.JYGS_PHONE && process.env.JYGS_PASS) {
    return { phone: process.env.JYGS_PHONE, pass: process.env.JYGS_PASS };
  }
  try {
    const a = JSON.parse(fs.readFileSync(P.ACCOUNT_FILE, 'utf8'));
    if (a.phone && a.pass) return a;
  } catch (e) { }
  return null;
}

// --phone/--pass 传参：默认只本次生效；--save-account 才落盘
function setAccount(acc, persist) {
  if (!acc || !acc.phone || !acc.pass) return;
  ACCOUNT_OVERRIDE = { phone: String(acc.phone), pass: String(acc.pass) };
  if (persist) {
    P.ensureDirs();
    fs.writeFileSync(P.ACCOUNT_FILE, JSON.stringify(ACCOUNT_OVERRIDE, null, 2), 'utf8');
    try { fs.chmodSync(P.ACCOUNT_FILE, 0o600); } catch (e) { }
  }
}

const hasAccount = () => !!loadAccount();

// ---- 登录态 ----
function hasState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE, 'utf8'));
    return Array.isArray(s.cookies) && s.cookies.some((c) => c.name === 'SESSION');
  } catch (e) { return false; }
}

// 调 login-pass.js 做账号密码登录，成功返回 true
// 本次命令行传的 --phone/--pass 只在内存里，子进程要用环境变量带过去
function autoLogin({ quiet } = {}) {
  const acc = loadAccount() || {};
  return new Promise((resolve) => {
    const script = path.join(SCRIPT_DIR, 'login-pass.js');
    const child = spawn(process.execPath, [script], {
      cwd: SCRIPT_DIR,
      stdio: quiet ? ['ignore', 'ignore', 'inherit'] : 'inherit',
      env: Object.assign({}, process.env, acc.phone ? { JYGS_PHONE: acc.phone, JYGS_PASS: acc.pass } : {}),
    });
    child.on('exit', (code) => resolve(code === 0));
    child.on('error', () => resolve(false));
  });
}

// 打开会话：{ ctx, page, call, close }
async function open({ headless = true } = {}) {
  if (!hasState()) {
    const e = new Error('韭研公社登录态缺失或已过期。');
    e.code = 'JYGS_NO_LOGIN';
    throw e;
  }
  const browser = await launchBrowser({ headless });
  const ctx = await browser.newContext({ storageState: STATE });
  const page = await ctx.newPage();
  await page.goto('https://www.jiuyangongshe.com/action', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1500);

  // 页面内置签名函数：全局名为混淆串，取 store.state 里的 seed（含 serverTime 的那个对象）
  const sig = () => page.evaluate(() => {
    const st = window.$nuxt && window.$nuxt.$store && window.$nuxt.$store.state;
    let seed = st && st.mQ7vL2xR9a;
    if (!seed && st) {
      for (const k of Object.keys(st)) {
        const v = st[k];
        if (v && typeof v === 'object' && v.serverTime) { seed = v; break; }
      }
    }
    if (!seed) throw new Error('未找到签名种子');
    const s = globalThis.nR4xKp7mQa(seed, Number(seed.serverTime) * 1000);
    return { timestamp: String(s.timestamp), token: String(s.token) };
  });

  async function call(url, body) {
    const s = await sig();
    const r = await ctx.request.post(BASE + url, {
      headers: { 'Content-Type': 'application/json', platform: '3', timestamp: s.timestamp, token: s.token },
      data: body || {},
    });
    let j;
    try { j = await r.json(); } catch (e) {
      throw new Error('韭研接口返回非 JSON：' + (await r.text()).slice(0, 120));
    }
    if (j.errCode !== '0' && j.errCode !== 0) {
      const e = new Error(`韭研接口失败 ${url} errCode=${j.errCode} ${j.msg || ''}`);
      if (/登录|token|失效/.test(String(j.msg || ''))) e.code = 'JYGS_NO_LOGIN';
      throw e;
    }
    return j.data;
  }

  return { ctx, page, call, close: () => browser.close() };
}

// 抓一天 -> { date, groups:[{id,name,count,reason}], stocks:[...] }
async function fetchDay(sess, date) {
  const g = await sess.call('/action/field', { date, pc: 1 });
  const groups = (g || [])
    .filter((x) => x.action_field_id && !['简图', '全部'].includes(x.name))
    .map((x) => ({ id: x.action_field_id, name: x.name, count: +x.count || 0, reason: x.reason || '' }));

  let raw = [];
  for (let start = 1; start <= 801; start += 200) {
    const l = await sess.call('/action/list', {
      action_field_id: 'all,' + date, pc: 1, start, limit: 200,
      sort_price: 0, sort_range: 0, sort_time: 0,
    });
    if (!Array.isArray(l) || !l.length) break;
    raw = raw.concat(l);
    if (l.length < 200 || raw.length >= groups.reduce((n, x) => n + x.count, 0)) break;
  }

  const gname = {};
  for (const x of groups) gname[x.id] = x.name;

  const stocks = raw.map((s) => {
    const ai = (s.article && s.article.action_info) || {};
    // 接口里 price / shares_range 是放大 100 倍的整数（340=3.40元、1003=10.03%）
    const price = ai.price != null && ai.price !== '' ? ai.price / 100 : null;
    const zdf = ai.shares_range != null && ai.shares_range !== '' ? ai.shares_range / 100 : null;
    return {
      code: String(s.code || '').replace(/^(sh|sz|bj)/, ''),
      name: s.name || (s.article && s.article.stock_name) || '',
      group: gname[ai.action_field_id] || '',
      price: price == null ? '' : price.toFixed(2),
      zdf: zdf == null ? '' : zdf.toFixed(2),
      time: ai.time || '',
      num: ai.num || '',
      articleId: (s.article && s.article.article_id) || '',
      expound: String(ai.expound || '').trim(),
    };
  });

  return { date, groups, stocks };
}

// 批量抓（逐日串行、会话复用；每天最多 3 次）
async function fetchDays(sess, dates, { onProgress } = {}) {
  const store = {};
  let i = 0;
  for (const iso of dates) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetchDay(sess, iso);
        store[iso] = r;
        if ((r.stocks || []).length || attempt >= 2) break;
      } catch (e) {
        if (e.code === 'JYGS_NO_LOGIN' || /查阅次数|达到上限/.test(e.message)) throw e;
        store[iso] = { date: iso, groups: [], stocks: [], error: e.message };
        if (attempt >= 2) break;
      }
      await new Promise((r2) => setTimeout(r2, 500 + attempt * 700));
    }
    i++;
    if (onProgress) onProgress(i, dates.length, iso, store[iso]);
  }
  return store;
}

// 浏览器可用性探测：返回实际能用的渠道（chrome / msedge / bundled），并把失败原因带出来
// 供 --doctor 与安装脚本使用，避免「依赖装好了但浏览器起不来」这种闷声失败
async function checkBrowser({ headless = true } = {}) {
  const { chromium } = loadPlaywright();
  const failures = [];
  for (const ch of browserCandidates()) {
    const cfg = { headless, args: launchArgs() };
    if (ch) cfg.channel = ch;
    try {
      const b = await chromium.launch(cfg);
      const ver = (b.version && b.version()) || '';
      await b.close();
      return { ok: true, channel: ch || 'bundled', version: ver, failures };
    } catch (e) {
      failures.push((ch || 'bundled') + ': ' + String((e && e.message) || e).split('\n')[0]);
    }
  }
  return { ok: false, channel: null, failures };
}

module.exports = {
  open, fetchDay, fetchDays, hasState, STATE,
  loadPlaywright, launchBrowser, launchPersistent, checkBrowser,
  loadAccount, setAccount, hasAccount, autoLogin, BASE,
};
