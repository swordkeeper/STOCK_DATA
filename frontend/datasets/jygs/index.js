import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { renderShell } from '../../shell/index.js'

const asset = name => readFileSync(new URL(name, import.meta.url), 'utf8')

export function renderIndex(days, outDir, focusDate, calendar, meta, localPage) {
  // days: [{date, groups:[{id,name,count,reason}], stocks:[...]}]
  // calendar: { 'YYYY-MM-DD': 'data'|'empty'|'nontrading' }
  const sorted = [...days].sort((a, b) => (a.date < b.date ? 1 : -1));
  const payload = {
    days: sorted.map((d) => {
      const groups = [...d.groups].sort((a, b) => b.count - a.count);
      const byGroup = Object.create(null);
      for (const s of d.stocks) (byGroup[s.group] = byGroup[s.group] || []).push(s);
      return {
        date: d.date,
        groups: groups.map((g) => ({ name: g.name, count: g.count, reason: g.reason, stocks: byGroup[g.name] || [] })),
        total: d.stocks.length,
        lianban: d.stocks.filter((s) => s.num).length,
      };
    }),
    focusDate, cal: calendar || {}, meta, localPage,
  };

  // 数据只作为 JSON 嵌入，避免外部文本提前结束 script 标签。
  const data = JSON.stringify(payload).replace(/</g, '\\u003c')
  const html = renderShell({
    id: 'jygs',
    title: '韭研公社 · 异动复盘',
    content: asset('view.html') + asset('weekly.html'),
    footer: asset('footer.html'),
    styles: asset('view.css') + asset('weekly.css') + asset('trend.css'),
    script: `const DATA = ${data};\n` + ['actions.js', 'weekly.js', 'trend.js', 'view.js'].map(asset).join('\n')
  })
  const file = join(outDir, 'index.html')
  const temp = file + '.' + process.pid + '.tmp'
  writeFileSync(temp, html)
  renameSync(temp, file)
  return file
}
