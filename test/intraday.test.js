import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { api } from '../src/http.js'
import { createMcpServer } from '../src/mcp.js'
import jygs, { updateConfirmed } from '../datasets/jygs/index.js'
import { commit } from '../datasets/jygs/publish.js'

const today = '2026-12-25'
const past = '2026-12-24'
const time = hhmm=>new Date(today+'T'+hhmm+':00+08:00')
const sample = (date,n)=>({date,groups:[{name:'A',count:1}],stocks:[{code:'000001',group:'A',expound:String(n)}]})
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'jygs-live-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const env = {root,calls:0,now:time('09:29')}
  env.data = jygs.open(root,async ([date],accept)=>accept(sample(date,++env.calls)),()=>env.now)
  return env
}

test('只有今天区分盘前盘中盘后，历史日期在当前盘中也能保存',async t=>{
  const e=fixture(t)
  await assert.rejects(e.data.lookup(today),{status:404})
  assert.equal(e.calls,0)
  for (const hhmm of ['09:30','10:00','11:30','12:59','13:00','14:59','15:00','15:05','15:29']) {
    e.now=time(hhmm)
    const result=await e.data.lookup(today)
    assert.equal(result.phase,hhmm>='15:00'?'after_hours':hhmm>='11:30' && hhmm<'13:00'?'lunch':'intraday')
    assert.equal(result.persisted,false)
    assert.deepEqual(readdirSync(e.root),[])
  }
  assert.equal(e.calls,9)
  assert.equal((await e.data.lookup(past)).persisted,true)
  assert.equal((await e.data.lookup(past)).source,'sqlite')
  assert.equal(e.data.status().latest,past)
  assert.equal(e.calls,10)
  const before=readFileSync(join(e.root,'jygs.sqlite'))
  assert.equal((await e.data.read({key:'today'}))[0].persisted,false)
  assert.deepEqual(readFileSync(join(e.root,'jygs.sqlite')),before)
  e.now=time('15:30')
  assert.equal((await e.data.lookup('today')).payload.stocks[0].expound,'12')
  assert.equal((await e.data.lookup(today)).source,'sqlite')
  assert.equal(e.calls,12)
  assert.equal(e.data.status().latest,today)
})

test('防止盘中数据通过批量和直接写入路径落库，跨收盘请求仍为快照',async t=>{
  const e=fixture(t)
  e.now=time('15:29')
  assert.throws(()=>commit([sample(today,1)],e.root,e.now),/未收盘/)
  await assert.rejects(updateConfirmed([today],()=>assert.fail(),()=>assert.fail(),e.now),/已收盘/)
  const data=jygs.open(e.root,async ([date],accept)=>{
    e.now=time('15:31')
    accept(sample(date,1))
  },()=>e.now)
  assert.equal((await data.lookup(today)).persisted,false)
  assert.deepEqual(readdirSync(e.root),[])
  assert.equal((await data.lookup(today)).persisted,true)
})

test('HTTP 和 MCP 共享查询，盘中多次请求不缓存，盘后两端读同一库',async t=>{
  const e=fixture(t)
  const execute=(_,action,options)=>action==='lookup'?e.data.lookup(options.key):e.data[action]()
  const web=api(e.root,execute).listen(0,'127.0.0.1')
  await once(web,'listening')
  t.after(()=>new Promise(resolve=>web.close(resolve)))
  const url='http://127.0.0.1:'+web.address().port+'/datasets/jygs/lookup?date=today'
  const server=createMcpServer(execute)
  const client=new Client({name:'test',version:'1'})
  const [a,b]=InMemoryTransport.createLinkedPair()
  await server.connect(a)
  await client.connect(b)
  t.after(()=>client.close())
  const call=()=>client.callTool({name:'jygs_lookup',arguments:{date:'today'}})
  assert.equal((await call()).structuredContent.status,404)
  e.now=time('10:20')
  const response=await fetch(url)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal((await response.json()).persisted,false)
  assert.equal((await call()).structuredContent.persisted,false)
  assert.equal(e.calls,2)
  e.now=time('15:29')
  const liveUrl=url.replace('lookup?date=today','live')
  const live=()=>client.callTool({name:'jygs_live',arguments:{}})
  assert.equal((await (await fetch(liveUrl)).json()).phase,'after_hours')
  const snapshot=(await live()).structuredContent
  assert.equal(snapshot.persisted,false)
  assert.equal(snapshot.payload.feed,'ai_live')
  assert.equal(e.calls,4)
  assert.deepEqual(readdirSync(e.root),[])
  assert.equal(e.data.status().expected,past)
  e.now=time('15:30')
  assert.equal((await fetch(liveUrl)).status,404)
  assert.equal((await live()).isError,true)
  assert.throws(()=>commit([snapshot.payload],e.root,e.now),/实时快照/)
  assert.deepEqual(readdirSync(e.root),[])
  assert.equal(e.data.status().expected,today)
  assert.equal((await (await fetch(url)).json()).persisted,true)
  assert.equal((await call()).structuredContent.source,'sqlite')
  assert.equal(e.calls,5)
})

test('真实 stdio MCP 客户端握手、列工具和按日读取隔离数据库',async t=>{
  const e=fixture(t)
  await e.data.lookup(past)
  const transport = new StdioClientTransport({
    command:process.execPath,args:['src/mcp.js'],env:{JYGS_DATA_DIR:e.root}
  })
  const client=new Client({name:'stock-test',version:'1'})
  await client.connect(transport)
  try {
    assert.deepEqual((await client.listTools()).tools.map(x=>x.name).sort(),['jygs_live','jygs_lookup','jygs_status','kph_boards','kph_search','kph_stocks','kph_sync','kph_theme'])
    const result=await client.callTool({name:'jygs_lookup',arguments:{date:past}})
    assert.equal(result.structuredContent.source,'sqlite')
    assert.equal((await client.callTool({name:'jygs_status',arguments:{}})).structuredContent.days,1)
  } finally { await client.close() }
})
