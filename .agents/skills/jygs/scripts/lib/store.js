// 数据仓库：output/<日期>/data.json 的读写，以及「全部已抓日期」的加载
//   页面每次渲染都从全量取数，保证补抓单日不会丢其他天
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('./paths');

const OUTPUT_DIR = P.OUTPUT_DIR;

// 读取所有已抓日期（倒序）
function listDays() {
  if (!fs.existsSync(OUTPUT_DIR)) return [];
  const out = [];
  for (const name of fs.readdirSync(OUTPUT_DIR)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(name)) continue;
    const f = path.join(OUTPUT_DIR, name, 'data.json');
    if (!fs.existsSync(f)) continue;
    try {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      // 只认「真的抓到个股」的日子：非交易日接口会返回分类但没有个股
      if (d && d.date && Array.isArray(d.stocks) && d.stocks.length > 0) out.push(d);
    } catch (e) { }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

function readDay(date) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, date, 'data.json'), 'utf8'));
    if (d && Array.isArray(d.stocks)) return d;
  } catch (e) { }
  return null;
}

// 保存一天：data.json + 长表 CSV
function saveDay(day, root = OUTPUT_DIR) {
  const date = day.date;
  const dir = path.join(root, date);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(day, null, 2));

  const rows = [['日期', '分类', '股票名称', '代码', '最新价', '涨跌幅%', '涨停时间', '连板信息', '解析']];
  for (const s of day.stocks || []) {
    rows.push([date, s.group, s.name, s.code, s.price, s.zdf, s.time, s.num, s.expound]);
  }
  const csv = '\uFEFF' + rows
    .map((r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(','))
    .join('\r\n');
  fs.writeFileSync(path.join(dir, `异动_${date}.csv`), csv);

  return {
    dir,
    json: path.join(dir, 'data.json'),
    csv: path.join(dir, `异动_${date}.csv`),
  };
}

module.exports = { listDays, readDay, saveDay, OUTPUT_DIR };
