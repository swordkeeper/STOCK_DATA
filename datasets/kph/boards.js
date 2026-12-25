import { required } from '../../src/core/dataset.js'

function event(row, day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(row.Date) || row.Date > day ||
      !Number.isFinite(row.QD) || !Number.isInteger(row.ZTNum) || row.ZTNum < 0 ||
      typeof row.BoomReason !== 'string') throw Error('时间轴日期或字段异常')
  const values = row.LZInfo_ZF?.split(/[,;]/) ?? []
  const leaders = (row.LZInfo || '').split(';').filter(Boolean).map((item,i) => {
    const [code,name,limit_tag = ''] = item.split(',')
    required(code,name)
    return {code,name,limit_tag,source_zf:values[i] || null}
  })
  return {date:row.Date,id:String(row.ID),strength:row.QD,limit_up_count:row.ZTNum,
    reason:row.BoomReason,title:row.Title ?? '',is_boom:row.IsBoom,leaders}
}

async function history(get,id,date) {
  const events = []
  let total
  do {
    let page
    for (let attempt=0;attempt<3;attempt++) {
      if (attempt) await new Promise(resolve=>setTimeout(resolve,attempt*180))
      page = await get({a:'GetDayBaseFaceListZDEvnArt',c:'ZhiShuKLine',
        StockID:id,Day:date,Index:events.length,st:500,Type:0,IsBoom:0})
      if (page.StockID || page.List?.length !== 0) break
    }
    total ??= Number(page.Count)
    if (String(page.StockID) !== id || !Number.isInteger(total) || total < 0 ||
        total !== Number(page.Count) || !Array.isArray(page.List) ||
        page.List.length !== Math.min(500,total-events.length)) throw Error('时间轴分页不完整')
    events.push(...page.List.map(row=>event(row,date)))
  } while (events.length < total)
  if (new Set(events.map(e=>e.date+'|'+e.id)).size !== total) throw Error('时间轴重复')
  return events
}

export function members(page,date,id) {
  if (page.Day?.[0] !== date || !Number.isInteger(page.Count) || page.Count < 1 ||
      page.PlateID && String(page.PlateID) !== id ||
      !Array.isArray(page.list) || !page.list.length ||
      page.list.length !== Math.min(30,Number(page.Count))) throw Error('股票池日期或数量异常')
  const seen = new Set()
  return page.list.map((row,i)=>{
    const [code,name] = row
    required(code,name)
    if (!/^\d{6}$/.test(code) || seen.has(code) || row.length < 25 ||
        !Number.isFinite(row[5]) || !Number.isFinite(row[6])) throw Error('股票池字段异常')
    seen.add(code)
    return {rank:i+1,code,name:name.trim(),sector:row[39] || row[4],categories:row[4],price:row[5],change_pct:row[6],
      limit_tag:row[23] || '',rank_tag:row[24] || ''}
  })
}

export async function ranking(get,date,previous = []) {
  const page = await get({c:'ZhiShuRanking',a:'RealRankingInfo',Date:date,
    ZSType:7,Type:1,Order:1,Index:0,st:20})
  const boards = parseBoards(page,date)
  for (const board of boards) {
    const {id} = board
    const old = previous.find(b=>b.id===id)
    const current = await get({a:'GetBaseFaceListZDEvnArtNew',c:'ZhiShuL2Data',StockID:id})
    let past
    try {
      past = old?.history_status === 'ok' ? old.timeline : await history(get,id,date)
      board.history_status = 'ok'
    } catch (e) {
      if (e.message !== '时间轴分页不完整') throw e
      past = old?.timeline ?? []
      board.history_status = 'incomplete'
    }
    if (current.Date) {
      const latest = event(current,date)
      past = [latest,...past.filter(e=>e.date!==latest.date || e.id!==latest.id)]
    }
    board.timeline = past.sort((a,b)=>b.date.localeCompare(a.date))
    const result = await get(stockParams(id,page.Min,page.Max))
    board.stocks = members(result,date,id)
    board.stock_total = result.Count
    board.stock_status = 'ok'
    board.stock_window = {start:result.Min,end:result.Max}
  }
  return {date,kind:'boards',boards}
}

export function stockParams(id,start,end) {
  return {c:'ZhiShuRanking',a:'ZhiShuStockList_W8',PlateID:id,
    VerSion:'6.2.20.2',apiv:'w47',RStart:start,REnd:end,
    Index:0,st:30,Order:1,Type:6,old:1,IsZZ:0,IsKZZType:0,TSZB:0,TSZB_Type:0,filterType:0}
}

export function parseBoards(page,date,interval=false) {
  if (!Number.isInteger(page.Count) || page.Count < 1 || page.Day?.[0] !== date ||
      !Array.isArray(page.list) || page.list.length !== Math.min(20,page.Count))
    throw Error('板块日期或数量异常')
  const boards = [], ids = new Set()
  for (const row of page.list) {
    const [id,name,strength,change_pct] = row
    required(id,name)
    if (ids.has(id) || !Number.isFinite(strength) || !Number.isFinite(change_pct) ||
        (!interval && strength !== row[17]) || strength > boards.at(-1)?.strength) throw Error('板块重复或强度排序异常')
    ids.add(id)
    boards.push({rank:boards.length+1,id,name,strength,change_pct})
  }
  if (![page.Min,page.Max].every(t=>/^\d{4}$/.test(t)) || page.Min > page.Max)
    throw Error('板块交易时段异常')
  return boards
}
