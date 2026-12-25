import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { api } from '../src/http.js'
import { ranking as fetchBoards } from '../datasets/kph/boards.js'
import { open } from '../datasets/kph/index.js'
import sample from '../datasets/kph/sample.json' with {type:'json'}

function setup(t) {
  const root = mkdtempSync(join(tmpdir(),'stock-kph-'))
  const {ranking,theme} = structuredClone(sample)
  const calls = []
  const pool = Array.from({length:32},(_,i)=>{
    const row = Array(25).fill('')
    row[0] = String(i+1).padStart(6,'0')
    row[1] = '示例'+i
    row[5] = 10
    row[6] = i
    row[23] = '首板'
    row[24] = i===1 ? '龙一' : ''
    return row
  })
  const get = ({a,ID,Index,st,StockID,PlateID,RStart,REnd,apiv,Date}) => {
    calls.push({a,st,PlateID,Index,RStart,REnd,apiv,Date})
    const item = {ID:1,Date:'2025-01-02',QD:-1,ZTNum:1,BoomReason:'示例事件',
      LZInfo:'000001,示例甲,首板;000002,示例乙,',LZInfo_ZF:'2.10;3.20'}
    if (a==='GetBaseFaceListZDEvnArtNew') return {...item,ID:2,Date:'2025-01-03'}
    if (a==='GetDayBaseFaceListZDEvnArt') return {StockID,Count:1,List:[item]}
    if (a==='ZhiShuStockList_W8') return {Day:['2025-01-03'],Min:RStart,Max:REnd,Count:pool.length,list:pool.slice(0,st),PlateID}
    if (a === 'RealRankingInfo') return {...ranking,list:ranking.list.slice(Index,Index+st)}
    if (a === 'InfoSearch') return {List:[],SList:[{ID:theme.ID,Name:theme.Name,LName:['示例环节']}]}
    return {...theme,ID}
  }
  const db = open(root,get,()=>'2025-01-03')
  t.after(()=>{ db.close(); rmSync(root,{recursive:true,force:true}) })
  return {db,root,ranking,theme,calls,pool}
}

test('开盘红仅请求强度前20与每板块前30、强度负值、重采和版本保留', async t => {
  const {db,ranking,calls,pool} = setup(t)
  const [row] = ranking.list
  ranking.Count = 51
  ranking.list = Array.from({length:51},(_,i)=>{
    const copy = [...row]
    copy[0] = String(800000+i)
    copy[2] = copy[17] = 12-i
    return copy
  })
  assert.equal((await db.sync('boards')).changed,1)
  assert.deepEqual(calls.filter(c=>c.a==='RealRankingInfo').map(c=>[c.Index,c.st]),[[0,20]])
  assert.deepEqual(calls.filter(c=>c.PlateID).map(c=>[c.Index,c.st,c.PlateID]),
    ranking.list.slice(0,20).map(row=>[0,30,row[0]]))
  assert.ok(calls.filter(c=>c.PlateID).every(c=>c.RStart==='0925' && c.REnd==='1130' &&
    c.apiv==='w47' && c.Date===undefined))
  const first = db.read()[0].payload.boards[0]
  assert.equal(first.stocks.length,30)
  assert.equal(first.stocks[1].rank_tag,'龙一')
  assert.equal(first.stocks[0].rank_tag,'')
  assert.equal(first.timeline[1].strength,-1)
  assert.equal(first.timeline[1].leaders[1].source_zf,'3.20')
  assert.equal((await db.sync('boards')).changed,0)
  ranking.list[0][2] = ranking.list[0][17] = 20
  await db.sync('boards')
  assert.deepEqual(db.read({history:true}).map(r=>r.payload.boards[0].strength),[20,12])
  assert.equal(db.read()[0].payload.boards.at(-1).rank,20)
  pool[1][0] = pool[0][0]
  await assert.rejects(db.sync('boards'),/股票池/)
  assert.equal(db.read({history:true}).length,2)
  ranking.list[19][0] = ranking.list[0][0]
  await assert.rejects(db.sync('boards'),/重复/)
})

test('开盘红搜索不落库、分支复用股票和 HTTP 按键读取', async t => {
  const {db,root,theme} = setup(t)
  assert.deepEqual((await db.lookup('示例'))[0].path,['示例环节'])
  assert.equal(db.read().length,0)
  theme.Table[0].Level1.Stocks = theme.Table[0].Level2[0].Stocks
  await db.sync(theme.ID)
  const server = api(root).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const url = 'http://127.0.0.1:'+server.address().port+'/datasets/kph/records?key=2025-01-03%7Ctheme%7C90001'
  const [{payload}] = await (await fetch(url)).json()
  assert.equal(payload.stock_count,1)
  assert.equal(payload.groups[0].stocks[0].code,'000001')
  assert.equal(payload.groups[0].children[0].stocks[0].limit_up,true)
})

test('开盘红空批、错日、排序错误及题材不完整时拒绝整批', async t => {
  const {db,ranking,theme} = setup(t)
  theme.StockList = []
  await assert.rejects(db.sync(),/不完整/)
  ranking.Day = ['2025-01-02']
  await assert.rejects(db.sync('boards'),/日期/)
  ranking.Day = ['2025-01-03']
  ranking.Count = 2
  ranking.list.push([...ranking.list[0]])
  ranking.list[1][0] = '800002'
  ranking.list[1][2] = ranking.list[1][17] = 15
  await assert.rejects(db.sync('boards'),/排序/)
  ranking.Count = 0
  ranking.list = []
  await assert.rejects(db.sync('boards'),/数量/)
  assert.equal(db.status().last_success,null)
  assert.deepEqual(db.read(),[])
})

test('不足30只按实际数量保存，每条保留板块内顺序', async t=>{
  const {db,pool} = setup(t)
  pool.length = 8
  const {coverage} = await db.sync('boards')
  assert.equal(coverage.stock_rows,8)
  const [board] = db.read()[0].payload.boards
  assert.equal(board.stock_total,8)
  assert.equal(board.stocks.at(-1).rank,8)
  assert.deepEqual(board.stock_window,{start:'0925',end:'1130'})
})

test('拒绝错日、短页及接口错误，不将失败当作空股票池', async () => {
  const previous = [{id:'800000',history_status:'ok',timeline:[]}]
  const fetchPool = pool=>fetchBoards(async ({a})=>{
    if (a==='RealRankingInfo') return sample.ranking
    if (a==='GetBaseFaceListZDEvnArtNew') return {Date:''}
    if (a==='ZhiShuStockList_W8') {
      if (!pool) throw Object.assign(Error('参数出错'),{code:'1020'})
      return pool
    }
    assert.fail(a)
  },'2025-01-03',previous)
  await assert.rejects(fetchPool(),/参数出错/)
  await assert.rejects(fetchPool({Day:['2025-01-02'],Count:1,list:[[]]}),/日期/)
  await assert.rejects(fetchPool({Day:['2025-01-03'],Count:31,list:[[]]}),/数量/)
})
