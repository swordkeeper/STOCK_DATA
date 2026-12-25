import {existsSync} from 'node:fs'
import {join} from 'node:path'
import { sqliteStore } from '../../src/core/store.js'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import { collect } from './backfill.js'
import { normalize, commit } from './publish.js'
import { coverage, freshness, tradingDays } from './metadata.js'
export { lastDay } from './metadata.js'

export async function lookup(db, key, fetch = collect) {
  if (!key) throw Error('请提供交易日')
  const local = db.read({key})[0]
  if (local) return {source:'sqlite',persisted:true,payload:local.payload}
  if (!tradingDays.includes(key) || key > new Date(Date.now()+28800000).toISOString().slice(0,10))
    throw Error('交易日无效')
  let payload
  await fetch([key], day=>{ payload = normalize(day) })
  return {source:'online',persisted:false,payload}
}

export async function updateConfirmed(plan, fetch = collect, save = commit) {
  const results = []
  try {
    await fetch(plan, day=>{
      if (!plan.includes(day.date)) throw Error('返回日期不匹配')
      results.push(normalize(day))
    })
  } finally {
    if (results.length) save(results)
  }
  return results.length
}

export default {
  meta: { id:'jygs', title:'韭研公社 · 异动解析', key:'trade_date', links:['code'], mode:'live', planned:'仅网页确认后更新' },
  open(root = paths.ROOT) {
    const db = existsSync(join(root,'jygs.sqlite')) ? sqliteStore(root,'jygs',true) : { read:()=>[],close(){} }
    return {
      read: db.read, close: db.close,
      lookup: key=>lookup(db,key),
      status() {
        const meta = coverage(root)
        return { ...meta,...freshness(meta),cursor:meta.latest,last_success:meta.last_write }
      },
      sync() { throw Error('仅允许在韭研公社网页确认后更新') }
    }
  }
}
