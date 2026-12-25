import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { writeFileSync, renameSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { sqliteStore } from '../../src/core/store.js'
import files from '../../.agents/skills/jygs/scripts/lib/store.js'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import render from '../../.agents/skills/jygs/scripts/lib/render.js'
import { coverage, tradingDays, snapshots, canPersist } from './metadata.js'

export function normalize(day, {live=false} = {}) {
  const unique = new Map()
  for (const row of day.stocks) {
    const key = JSON.stringify([row.articleId, row.code, row.group])
    if (unique.has(key) && JSON.stringify(row) !== JSON.stringify(unique.get(key)))
      throw Error(day.date + ' 存在冲突记录')
    unique.set(key, row)
  }
  const stocks = [...unique.values()]
  if (live && stocks.length) {
    // The source exposes group counts and rows through separate requests.
    const groups = new Map(day.groups.map(g=>[g.name,{...g,count:0}]))
    for (const row of stocks) {
      row.group ||= '待分类'
      if (!groups.has(row.group)) groups.set(row.group,{name:row.group,count:0,reason:''})
      groups.get(row.group).count++
    }
    return {...day,stocks,groups:[...groups.values()]}
  }
  if (!stocks.length || day.groups.reduce((n, g) => n + g.count, 0) !== stocks.length ||
      day.groups.some(g => g.count !== stocks.filter(s => s.group === g.name).length))
    throw Error(day.date + ' 分类数量不一致')
  return { ...day, stocks }
}

export function commit(days, root = paths.ROOT, started = new Date()) {
  if (days.some(day=>day.feed==='ai_live')) throw Error('禁止保存 AI 实时快照')
  if (days.some(day=>!canPersist(day.date,started))) throw Error("禁止保存未收盘数据")
  if (!days.length) return
  const latest = [...coverage(root).dates, ...days.map(d => d.date)].sort().at(-1)
  const db = sqliteStore(root, 'jygs')
  let result
  try {
    result = db.save({
      rows: days.map(payload => ({ key: payload.date, payload })).reverse(),
      cursor: latest, source: 'https://www.jiuyangongshe.com/action'
    }, db.status().cursor)
  } finally { db.close() }
  const view = new DatabaseSync(join(root, 'jygs.sqlite'))
  try {
    view.exec(`CREATE VIEW IF NOT EXISTS stock_events AS
      SELECT r.key AS trade_date, s.value ->> 'code' AS code,
      s.value ->> 'name' AS name, s.value ->> 'group' AS category,
      s.value ->> 'articleId' AS article_id, s.value ->> 'expound' AS explanation,
      s.value AS stock_json FROM records r, json_each(r.payload,'$.stocks') s WHERE r.current=1`)
  } finally { view.close() }
  for (const day of days) files.saveDay(day, join(root,"output"))
  publish(root)
  return result
}

export function publish(root = paths.ROOT) {
  const output = join(root,'output')
  mkdirSync(output,{recursive:true})
  const days = snapshots(root)
  const meta = coverage(root)
  const lines = days.flatMap(d => d.stocks.map(s => JSON.stringify({
    trade_date:d.date, ...s, group_reason:d.groups.find(g => g.name === s.group)?.reason,
    source:'韭研公社', url:s.articleId ? 'https://www.jiuyangongshe.com/a/' + encodeURIComponent(s.articleId) : null
  })))
  const target = join(root,'stocks.jsonl')
  writeFileSync(target + '.' + process.pid + '.tmp', lines.join('\n') + '\n')
  renameSync(target + '.' + process.pid + '.tmp', target)
  const metadata = join(root,'metadata.json')
  writeFileSync(metadata + '.' + process.pid + '.tmp',JSON.stringify(meta,null,2))
  renameSync(metadata + '.' + process.pid + '.tmp',metadata)
  const calendar = Object.fromEntries(tradingDays.map(date => [date,'data']))
  const bridge = join(root,'local-page.key')
  if (!existsSync(bridge)) writeFileSync(bridge, randomUUID(), {flag:'wx',mode:0o600})
  const page = render.renderIndex(days, output, meta.latest, calendar, meta, readFileSync(bridge,'utf8'))
  return { days:days.length, stocks:lines.length, first:meta.first, latest:meta.latest, page }
}

if (import.meta.main) console.log(publish())
