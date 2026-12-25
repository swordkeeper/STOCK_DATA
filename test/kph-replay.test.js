import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { api } from '../src/http.js'
import { createMcpServer } from '../src/mcp.js'
import { open } from '../datasets/kph/index.js'
import sample from '../datasets/kph/sample.json' with {type:'json'}

function fixture(t) {
  let date='2025-01-06'
  const root=mkdtempSync(join(tmpdir(),'replay-'))
  const calls=[]
  const get=async (p,archive)=>{
    calls.push({p,archive})
    const day=p.Date || date
    if (p.a==='InfoGet') return sample.theme
    if (p.a==='InfoSearch') return {List:[sample.theme]}
    if (p.a==='RealRankingInfo') {
      const row=[...sample.ranking.list[0]]
      row[2]=Number(p.REnd || 1500)
      return {Count:1,list:[row],Day:[day],Min:'0925',Max:'1500'}
    }
    const list=Array.from({length:10},(_,i)=>{
      const row=Array(40).fill('')
      row[0]=String(100000+p.Index+i)
      row[1]='示例股'
      row[5]=3
      row[6]=1
      return row
    })
    return {Count:60,Day:[day],list,Max:'1500'}
  }
  const db=open(root,get,()=>date)
  const execute=async (id,action,args)=>{
    assert.equal(id,'kph')
    assert.equal(action,'query')
    return db.query(args.action,args)
  }
  t.after(()=>{db.close();rmSync(root,{recursive:true,force:true})})
  return {db,calls,execute,advance(){date='2025-01-07'}}
}

test('分时榜单按区间隔离，历史股票池分页，午休边界和错误参数',async t=>{
  const {db,calls}=fixture(t)
  const args={date:'2025-01-03',start:'13:00',end:'14:00'}
  const r=await db.query('boards',args)
  assert.equal(r.payload.boards[0].strength,1400)
  assert.equal(calls[0].archive,true)
  assert.equal(calls[0].p.RStart,'1130')
  assert.equal((await db.query('boards',args)).source,'sqlite')
  assert.equal(calls.length,1)
  assert.notEqual((await db.query('boards',{...args,end:'14:05'})).key,r.key)
  const pool=await db.query('stocks',{...args,id:'800000'})
  assert.deepEqual(calls.slice(-3).map(c=>c.p.Index),[0,10,20])
  assert.equal(pool.payload.stocks.at(-1).rank,30)
  for (const bad of [{start:'12:00'},{end:'13:00'},{end:'14:04'},{date:'2025-02-30'},{date:'2025-01-10'}])
    await assert.rejects(db.query('boards',{...args,...bad}),{status:400})
})

test('历史题材只读当日版本，缺失不调用当前接口',async t=>{
  const {db,calls,advance}=fixture(t)
  await db.query('theme',{id:'90001'})
  advance()
  const args={id:'90001',date:'2025-01-06'}
  assert.equal((await db.query('theme',args)).source,'sqlite')
  await assert.rejects(db.query('theme',{...args,refresh:true}),{status:409})
  await assert.rejects(db.query('theme',{...args,date:'2025-01-03'}),{status:404})
  assert.equal(calls.length,1)
})

test('HTTP 显式刷新，MCP 读取同一时段和搜索题材',async t=>{
  const {execute,calls}=fixture(t)
  const service=api(undefined,execute).listen(0,'127.0.0.1')
  await once(service,'listening')
  t.after(()=>new Promise(resolve=>service.close(resolve)))
  const url='http://127.0.0.1:'+service.address().port+'/datasets/kph/boards?date=2025-01-03&end=10:00'
  assert.equal((await fetch(url,{method:'POST'})).status,403)
  assert.equal((await fetch(url)).status,200)
  const server=createMcpServer(execute)
  const client=new Client({name:'test-kph',version:'1'})
  const [a,b]=InMemoryTransport.createLinkedPair()
  await server.connect(a)
  await client.connect(b)
  t.after(()=>client.close())
  const tool=async (name,args)=>(await client.callTool({name,arguments:args})).structuredContent
  assert.equal((await tool('kph_boards',{date:'2025-01-03',end:'10:00'})).source,'sqlite')
  assert.equal(calls.length,1)
  assert.equal((await fetch(url,{method:'POST',headers:{'X-Stock-Data':'refresh'}})).status,200)
  assert.equal(calls.length,2)
  assert.equal((await tool('kph_search',{key:'示例'})).results[0].id,'90001')
  assert.equal((await tool('kph_stocks',{id:'800000',end:'10:00'})).payload.stocks.length,30)
  assert.equal((await tool('kph_theme',{id:'90001'})).payload.name,'示例题材')
})
