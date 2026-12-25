// 日历状态：判断每一天是「有数据 / 暂无数据 / 非交易日」，供页面日历着色
//   周末 -> nontrading；未来日期 -> empty（不发请求）；抓到个股>0 -> data；
//   工作日取不到个股 -> 今天及以后视为 empty（可能还没发布），过去视为 nontrading
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('./paths');

const CACHE_FILE = P.CALENDAR_FILE;

function isoOf(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function isWeekend(iso) {
  const w = new Date(iso + 'T12:00:00').getDay();
  return w === 0 || w === 6;
}
function loadCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { return {}; }
}
function saveCache(c) {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  const tmp = CACHE_FILE + '.tmp' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(c, null, 1));
  fs.renameSync(tmp, CACHE_FILE);
}

// 探测某天是否有异动个股（只取 1 条，够判断）
async function probe(sess, iso) {
  try {
    const l = await sess.call('/action/list', {
      action_field_id: 'all,' + iso, pc: 1, start: 1, limit: 1,
      sort_price: 0, sort_range: 0, sort_time: 0,
    });
    return Array.isArray(l) && l.length > 0 ? 'data' : 'nontrading';
  } catch (e) {
    if (e.code === 'JYGS_NO_LOGIN') throw e;
    return 'unknown';
  }
}

async function ensureCalendar(sess, dates, { onProgress } = {}) {
  const cache = loadCache();
  const today = isoOf(new Date());
  const out = {};
  let probed = 0;
  let i = 0;

  for (const iso of dates) {
    i++;
    if (isWeekend(iso)) { out[iso] = 'nontrading'; continue; }
    if (iso > today) { out[iso] = 'empty'; continue; }

    const c = cache[iso];
    if (c && c.status === 'data') { out[iso] = 'data'; continue; }
    if (c && c.status === 'nontrading' && iso < today) { out[iso] = 'nontrading'; continue; }

    const st = await probe(sess, iso);
    if (st === 'data') {
      cache[iso] = { status: 'data', at: new Date().toISOString() };
      out[iso] = 'data';
    } else if (st === 'nontrading') {
      if (iso < today) { cache[iso] = { status: 'nontrading', at: new Date().toISOString() }; out[iso] = 'nontrading'; }
      else out[iso] = 'empty';
    } else {
      out[iso] = 'empty';
    }
    probed++;
    if (onProgress && probed % 5 === 0) onProgress(i, dates.length, iso);
    await new Promise((r) => setTimeout(r, 80));
  }

  saveCache(cache);
  return out;
}

// 把某天标记为有数据（抓取成功后立即更新，渲染时不必再探测）
function markData(iso) {
  const c = loadCache();
  c[iso] = { status: 'data', at: new Date().toISOString() };
  saveCache(c);
}

module.exports = { ensureCalendar, markData, isWeekend, isoOf, loadCache };
