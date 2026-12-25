import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import { dates } from './backfill.js'

export const tradingDays = []
for (let d = new Date('2026-01-05'); d.getUTCFullYear() <= 2027; d.setUTCDate(d.getUTCDate()+1)) {
  const iso = d.toISOString().slice(0,10)
  if (dates(iso,1)[0] === iso) tradingDays.push(iso)
}

// All decisions use the instant the request started, including calls crossing 15:30.
const endOfTrading = 15*60+30
export function marketPhase(key, now = new Date()) {
  const shanghai = new Date(now.getTime()+8*3600000)
  const today = shanghai.toISOString().slice(0,10)
  const date = new Date(key+'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(+date) ||
      date.toISOString().slice(0,10)!==key || key>today) return 'invalid'
  if ([0,6].includes(date.getUTCDay()) ||
      (key>='2026-01-01' && key<='2027-12-31' && !tradingDays.includes(key))) return 'holiday'
  if (key<today) return 'historical'
  if (key>'2027-12-31') return 'unknown'
  const minutes = shanghai.getUTCHours()*60 + shanghai.getUTCMinutes()
  if (minutes<570) return 'preopen'
  if (minutes<690) return 'intraday'
  if (minutes<780) return 'lunch'
  if (minutes<900) return 'intraday'
  if (minutes<endOfTrading) return 'after_hours'
  return 'closed'
}

export function canPersist(key, now) {
  return ['historical','closed'].includes(marketPhase(key,now))
}

export function lastDay(now = new Date()) {
  const shanghai = new Date(now.getTime()+8*3600000)
  if (shanghai.getUTCHours()*60+shanghai.getUTCMinutes()<endOfTrading) shanghai.setUTCDate(shanghai.getUTCDate()-1)
  return dates(shanghai.toISOString().slice(0,10),1)[0]
}

function query(root, sql) {
  const path = join(root,'jygs.sqlite')
  if (!existsSync(path)) return []
  const db = new DatabaseSync(path,{readOnly:true})
  try { return db.prepare(sql).all() } finally { db.close() }
}

export function snapshots(root = paths.ROOT) {
  return query(root,'SELECT payload FROM records WHERE current=1 ORDER BY key DESC')
    .map(row=>JSON.parse(row.payload))
}

export function coverage(root = paths.ROOT) {
  const rows = query(root,`SELECT key,captured,json_array_length(payload,'$.stocks') AS n
    FROM records WHERE current=1 ORDER BY key`)
  const dates = rows.map(r=>r.key)
  const first = dates[0] ?? null
  const latest = dates.at(-1) ?? null
  return { dataset:'jygs',first,latest,days:rows.length,stocks:rows.reduce((n,r)=>n+r.n,0),
    last_write:rows.map(r=>r.captured).sort().at(-1) ?? null,
    gaps:tradingDays.filter(date=>first && date>first && date<latest && !dates.includes(date)),dates }
}

export function freshness(meta, now = new Date()) {
  let expected
  try { expected = lastDay(now) } catch { return {expected:null,pending:[],current:null} }
  const pending = meta.latest ? tradingDays.filter(d=>d>meta.latest && d<=expected) : [expected]
  return {expected,pending,current:!pending.length}
}
