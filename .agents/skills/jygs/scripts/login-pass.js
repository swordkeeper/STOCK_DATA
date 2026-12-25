#!/usr/bin/env node
// 韭研公社「账号密码」自动登录（无需扫码、无验证码）
//   流程：打开主页 → 登录弹窗（通常自动出现）→ 切「账号密码登录」标签 → 填手机号/密码 → 点登录
//         → 以「/action/field 真的取到分类数据」为成功判据 → 保存登录态
//   凭证优先级：--phone/--pass（由 run.js 透过环境变量传入）> 环境变量 JYGS_PHONE/JYGS_PASS
//              > 运行时目录 account.json
//   ⚠ 账号密码为明文保存在运行时目录，注意不要分享/提交
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('./lib/paths');
const { loadAccount, launchPersistent } = require('./lib/jygs');

const STATE = P.STATE;

// 校验当前上下是否已登录（能取到异动分类数据才算）
async function verify(ctx, page) {
  try {
    const sig = await page.evaluate(() => {
      const st = window.$nuxt && window.$nuxt.$store && window.$nuxt.$store.state;
      let seed = st && st.mQ7vL2xR9a;
      if (!seed && st) {
        for (const k of Object.keys(st)) {
          const v = st[k];
          if (v && typeof v === 'object' && v.serverTime) { seed = v; break; }
        }
      }
      if (!seed) return null;
      const s = globalThis.nR4xKp7mQa(seed, Number(seed.serverTime) * 1000);
      return { timestamp: String(s.timestamp), token: String(s.token) };
    });
    if (!sig) return { ok: false, why: '页面签名未就绪' };
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const r = await ctx.request.post('https://web-api.jiuyangongshe.com/jystock-app/api/v1/action/field', {
      headers: { 'Content-Type': 'application/json', platform: '3', timestamp: sig.timestamp, token: sig.token },
      data: { date: iso, pc: 1 },
      timeout: 20000,
    });
    const j = await r.json();
    if (String(j.errCode) === '0' && Array.isArray(j.data) && j.data.length) {
      return { ok: true, groups: j.data.length };
    }
    return { ok: false, why: `errCode=${j.errCode} ${j.msg || ''}` };
  } catch (e) {
    return { ok: false, why: e.message };
  }
}

(async () => {
  const acc = loadAccount();
  if (!acc) {
    console.error('[X] 未提供账号密码。');
    console.error('    用 --phone 131xxxxxxxx --pass ****** --save-account，或设环境变量 JYGS_PHONE / JYGS_PASS。');
    process.exit(2);
  }

  P.ensureDirs();
  // headless 即可：账号密码登录无需扫码。浏览器自动选 Chrome → Edge → 自带内核
  const ctx = await launchPersistent(P.LOGIN_PROFILE, { headless: true });
  const page = ctx.pages()[0] || (await ctx.newPage());

  try {
    await page.goto('https://www.jiuyangongshe.com/action', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2500);

    // 已经是登录态就直接保存
    const v0 = await verify(ctx, page);
    if (v0.ok) {
      await ctx.storageState({ path: STATE });
      console.log(`ALREADY_LOGGED_IN 当前登录态有效，无需重登 · 已保存到 ${STATE}`);
      process.exit(0);
    }

    // 弹出登录弹窗（进页面通常自动弹；没弹就点「登录注册」）
    const shown = await page.locator('input[placeholder="请输入手机号"]').count();
    if (!shown) {
      await page.locator('text=登录注册').first().click();
      await page.waitForTimeout(1000);
    }
    await page.locator('text=账号密码登录').first().click();
    await page.waitForTimeout(600);

    // 账号密码标签页里：手机号框是最后一个「请输入手机号」，密码框 type=password
    await page.locator('input[placeholder="请输入手机号"]').last().fill(acc.phone);
    await page.locator('input[type="password"]').first().fill(acc.pass);
    await page.locator('button:has-text("登录")').last().click();
    await page.waitForTimeout(4000);

    const dialogGone = (await page.locator('input[type="password"]').count()) === 0;
    const v = await verify(ctx, page);
    if (!v.ok) {
      const err = await page.locator('.el-message, .el-message__content').allTextContents().catch(() => []);
      console.error('[X] 登录未成功：' + (v.why || '') + (err.length ? ' 页面提示: ' + err.join(' / ') : ''));
      console.error('    原因可能是账号/密码错误，或触发了验证码/风控。');
      process.exit(1);
    }
    await ctx.storageState({ path: STATE });
    console.log(`LOGIN_OK 登录成功（弹窗关闭=${dialogGone}）· 题材组 ${v.groups} 个 · 登录态已保存到 ${STATE}`);
    process.exit(0);
  } catch (e) {
    console.error('[X] 自动登录异常：' + e.message);
    try {
      fs.mkdirSync(P.OUTPUT_DIR, { recursive: true });
      await page.screenshot({ path: path.join(P.OUTPUT_DIR, '_login_error.png') });
    } catch (e2) { }
    process.exit(1);
  } finally {
    await ctx.close().catch(() => { });
  }
})();
