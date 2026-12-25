import { join } from 'node:path'
import { writeFileSync, renameSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { sqliteStore } from '../../src/core/store.js'
import files from '../../.agents/skills/jygs/scripts/lib/store.js'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import render from '../../.agents/skills/jygs/scripts/lib/render.js'
import { coverage, tradingDays, snapshots } from './metadata.js'

export function normalize(day) {
  const unique = new Map()
  for (const row of day.stocks) {
    const key = JSON.stringify([row.articleId, row.code, row.group])
    if (unique.has(key) && JSON.stringify(row) !== JSON.stringify(unique.get(key)))
      throw Error(day.date + ' 存在冲突记录')
    unique.set(key, row)
  }
  const stocks = [...unique.values()]
  if (!stocks.length || day.groups.reduce((n, g) => n + g.count, 0) !== stocks.length ||
      day.groups.some(g => g.count !== stocks.filter(s => s.group === g.name).length))
    throw Error(day.date + ' 分类数量不一致')
  return { ...day, stocks }
}

export function commit(days) {
  if (!days.length) return
  const latest = [...coverage().dates, ...days.map(d => d.date)].sort().at(-1)
  const db = sqliteStore(paths.ROOT, 'jygs')
  let result
  try {
    result = db.save({
      rows: days.map(payload => ({ key: payload.date, payload })).reverse(),
      cursor: latest, source: 'https://www.jiuyangongshe.com/action'
    }, db.status().cursor)
  } finally { db.close() }
  const view = new DatabaseSync(join(paths.ROOT, 'jygs.sqlite'))
  try {
    view.exec(`CREATE VIEW IF NOT EXISTS stock_events AS
      SELECT r.key AS trade_date, s.value ->> 'code' AS code,
      s.value ->> 'name' AS name, s.value ->> 'group' AS category,
      s.value ->> 'articleId' AS article_id, s.value ->> 'expound' AS explanation,
      s.value AS stock_json FROM records r, json_each(r.payload,'$.stocks') s WHERE r.current=1`)
  } finally { view.close() }
  for (const day of days) files.saveDay(day)
  publish()
  return result
}

export function publish() {
  paths.ensureDirs()
  const days = snapshots()
  const meta = coverage()
  const lines = days.flatMap(d => d.stocks.map(s => JSON.stringify({
    trade_date:d.date, ...s, group_reason:d.groups.find(g => g.name === s.group)?.reason,
    source:'韭研公社', url:s.articleId ? 'https://www.jiuyangongshe.com/a/' + encodeURIComponent(s.articleId) : null
  })))
  const target = join(paths.ROOT,'stocks.jsonl')
  writeFileSync(target + '.tmp', lines.join('\n') + '\n')
  renameSync(target + '.tmp', target)
  const metadata = join(paths.ROOT,'metadata.json')
  writeFileSync(metadata + '.tmp',JSON.stringify(meta,null,2))
  renameSync(metadata + '.tmp',metadata)
  const calendar = Object.fromEntries(tradingDays.map(date => [date,'data']))
  const page = render.renderIndex(days, paths.OUTPUT_DIR, meta.latest, calendar, meta)
  return { days:days.length, stocks:lines.length, first:meta.first, latest:meta.latest, page }
}

if (import.meta.main) console.log(publish())
