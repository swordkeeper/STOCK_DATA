import { setTimeout as pause } from 'node:timers/promises'
import { sqliteStore } from '../../src/core/store.js'
import { parseBoards, members, stockParams } from './boards.js'

function fail(status,message) { throw Object.assign(Error(message),{status}) }
export function problem(e) {
  return {status:e.status || 502,message:e.status ? e.message : '开盘红读取失败，未保存本次结果。'+
    (e.code==='1020'?'来源参数错误 1020。':'请检查交易日、可用时段或稍后重试。')}
}

function clock(time) {
  if (!/^\d\d:[0-5][05]$/.test(time) || time<'09:25' || time>'15:00' ||
      (time>'11:30' && time<'13:00')) fail(400,'请使用交易时段内整五分钟的 HH:mm')
  return time.replace(':','')
}

// Historical pages may be shorter than st and occasionally omit Day and the rows.
async function fetchPage(get,params,date,archive) {
  for (let attempt=0;attempt<(archive?8:1);attempt++) {
    if (attempt) await pause(Math.min(250,60*attempt))
    const page = await get(params,archive)
    if (page.list?.length) {
      if (page.Day?.[0]!==date) fail(404,'来源日期与请求不一致')
      return page
    }
    if (!Array.isArray(page.list) || Array.isArray(page.Day)) break
  }
  fail(404,'该日期或时段没有返回有效记录，请确认交易日或重试')
}

async function pool(get,date,archive,start,end,id) {
  const list = []
  let total
  do {
    const params = {...stockParams(id,start,end),Index:list.length}
    if (archive) params.Date = date
    const page = await fetchPage(get,params,date,archive)
    if (page.Max && end>page.Max) fail(409,'尚未到达所选时段')
    if (page.PlateID && String(page.PlateID)!==id || !Number.isInteger(page.Count) ||
        page.Count<1 || !Array.isArray(page.list)) fail(502,'股票池标识或数量异常')
    total = Math.max(total ?? 0,page.Count)
    list.push(...page.list.slice(0,30-list.length))
  } while (list.length < Math.min(total,30))
  return {id,stock_status:'ok',stock_total:total,stock_window:{start,end},
    stocks:members({Day:[date],Count:total,list},date,id)}
}

export async function query(root,get,day,data,action,args={}) {
  if (action==='sync') return data.sync('boards')
  const today = day()
  const {date:input='today',start='09:25',end,id,refresh=false,key} = args
  const date = input==='today'?today:input
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date || date>today) fail(400,'请选择有效日期，不能晚于北京时间今天')
  if (action==='search') {
    if (!key?.trim() || key.length>60) fail(400,'请输入题材关键词')
    return {results:await data.lookup(key)}
  }
  const archive = date!==today
  if (action==='theme') {
    if (!/^[1-9]\d{0,9}$/.test(id)) fail(400,'题材 ID 无效')
    const read = ()=>data.read({key:date+'|theme|'+id})[0]
    let record = read(), source='sqlite'
    if (archive && refresh) fail(409,'来源不支持重取历史题材，请读取已存快照')
    if (!archive && (!record || refresh)) {
      await data.sync(id)
      record = read()
      source = 'online'
    }
    if (!record) fail(404,'该日未留存此题材，来源仅提供当前详情')
    return {...record,source}
  }
  if (!['boards','stocks'].includes(action)) fail(400,'未知查询')
  if (action==='stocks' && !/^\d{6}$/.test(id)) fail(400,'请输入六位板块代码')
  // The feed uses the 11:30 quote as the base for the afternoon session.
  const from = start==='13:00' ? '1130' : clock(start)
  const to = end==='13:00' ? '1130' : end ? clock(end) : archive?'1500':undefined
  if (to && from>=to) fail(400,'请选取有效交易区间')
  const cache = sqliteStore(root,'kph_replay')
  try {
    const prefix = date+'|'+from+'|'
    const cacheKey = until=>prefix+until+'|'+(action==='stocks'?id:'boards')
    if (!refresh && to) {
      const local = cache.read({key:cacheKey(to)})[0]
      if (local) return {...local,source:'sqlite'}
    }
    let until=to, boards
    if (action==='boards' || !until) {
      const params = {a:'RealRankingInfo',c:'ZhiShuRanking',ZSType:7,Type:1,Order:1,Index:0,st:20,
        apiv:'w47',VerSion:'6.2.20.2',Date:date}
      if (until) Object.assign(params,{RStart:from,REnd:until})
      const page = await fetchPage(get,params,date,archive)
      until ??= page.Max
      if (until>page.Max || from<page.Min || from>=until) fail(409,'所选时段超出来源可用范围 '+page.Min+'–'+page.Max)
      if (!to && from!==page.Min) return await query(root,get,day,data,action,{...args,end:until.slice(0,2)+':'+until.slice(2)})
      boards = parseBoards(page,date,true)
    }
    const displayStart = from==='1130'?'1300':from
    const payload = {date,kind:action,start:displayStart,end:until}
    if (action==='boards') payload.boards = boards
    else {
      Object.assign(payload,await pool(get,date,archive,from,until,id))
      payload.stock_window.start = displayStart
    }
    if (day()!==today) fail(409,'采集跨日，请重试')
    const recordKey = cacheKey(until)
    const cursor = cache.status().cursor
    cache.save({source:'kaipanhong.com',cursor:cursor>date?cursor:date,rows:[{key:recordKey,payload}]},cursor)
    return {...cache.read({key:recordKey})[0],source:'online'}
  } finally { cache.close() }
}
