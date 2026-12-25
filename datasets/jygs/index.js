import {existsSync} from 'node:fs'
import {join} from 'node:path'
import { sqliteStore } from '../../src/core/store.js'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import { collect } from './backfill.js'
import { collectLive } from './live.js'
import { normalize, commit } from './publish.js'
import { coverage, freshness, marketPhase, canPersist } from './metadata.js'
export { lastDay } from './metadata.js'

const inFlight = new Map()
const failure = (status,message) => Object.assign(Error(message),{status})

export function queryError(e) {
  if (e.status) return {status:e.status,message:e.message}
  if (/上限|查阅次数/.test(e.message)) return {status:429,message:'韭研公社当日查阅额度已用完'}
  if (/登录/.test(e.message)) return {status:502,message:'韭研公社登录失败'}
  return {status:502,message:'查询或保存失败，请检查网络、来源数据和本地存储'}
}

export async function lookup(db, key, fetch, root = paths.ROOT, now = new Date(), liveOnly = false) {
  if (key==='today') key = new Date(now.getTime()+28800000).toISOString().slice(0,10)
  const phase = marketPhase(key, now)
  if (phase==='invalid') throw failure(400,'请提供有效的非未来日期 YYYY-MM-DD')
  if (phase==='preopen') throw failure(404,key+' 尚未开盘，没有当日数据')
  if (phase==='unknown') throw failure(503,'交易日历尚未覆盖今天')
  const live = ['intraday','lunch','after_hours'].includes(phase)
  if (liveOnly && !live) throw failure(404,'当前不在今日实时查询时段')
  if (!live) {
    const local = db.read({key})[0]
    if (local) return {source:'sqlite',phase,persisted:true,payload:local.payload}
  }
  if (phase==='holiday') throw failure(404,key+' 为休市日，没有异动数据')
  const id = join(root,key)
  if (!live && inFlight.has(id)) return inFlight.get(id)
  const task = (async () => {
    let payload
    const request = fetch ?? (live ? collectLive : collect)
    await request([key], day=>{
      if (day.date!==key || payload) throw failure(502,'上游返回的交易日不匹配或重复')
      if (!day.stocks?.length) throw failure(404,'韭研公社没有该日数据 '+key)
      payload = normalize(live ? {...day,feed:'ai_live'} : day,{live})
    })
    if (!payload) throw failure(404,'韭研公社没有该日数据 '+key)
    if (!live) commit([payload],root,now)
    return {source:'online',phase,persisted:!live,payload}
  })()
  if (live) return task
  inFlight.set(id,task)
  try { return await task } finally { inFlight.delete(id) }
}

export async function updateConfirmed(plan, fetch = collect, save = commit, now = new Date()) {
  if (plan.some(key=>!canPersist(key,now))) throw failure(400,'仅能批量保存已收盘的交易日')
  const results = []
  try {
    await fetch(plan, day=>{
      if (!plan.includes(day.date)) throw Error('返回日期不匹配')
      results.push(normalize(day))
    })
  } finally {
    if (results.length) save(results,paths.ROOT,now)
  }
  return results.length
}

export default {
  meta: { id:'jygs', title:'韭研公社 · 异动解析', key:'trade_date', links:['code'], mode:'live', planned:'盘中、午休和盘后交易期间只返回快照，交易结束后按需保存' },
  open(root = paths.ROOT, fetch, clock = ()=>new Date()) {
    function read(options) {
      if (!existsSync(join(root,'jygs.sqlite'))) return []
      const db = sqliteStore(root,'jygs',true)
      try { return db.read({...options,byKey:true}) } finally { db.close() }
    }
    const find = key=>lookup({read},key,fetch,root,clock())
    return {
      async read(options = {}) {
        if (options.key !== undefined && !options.history) {
          const result = await find(options.key)
          if (!result.persisted) return [{key:result.payload.date,...result,revision:null,current:0,captured:null}]
          options = {...options,key:result.payload.date}
        }
        return read(options)
      },
      close() {},
      lookup: find,
      live: ()=>lookup({read},'today',fetch,root,clock(),true),
      status() {
        const meta = coverage(root)
        return { ...meta,...freshness(meta,clock()),cursor:meta.latest,last_success:meta.last_write }
      },
      sync() { throw Error('仅允许在韭研公社网页确认后更新') }
    }
  }
}
