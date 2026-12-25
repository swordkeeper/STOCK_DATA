import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from '../datasets/jygs/publish.js'
import { dates } from '../datasets/jygs/backfill.js'
import { lastDay } from '../datasets/jygs/index.js'

test('上海时区与交易日窗口', () => {
  const plan = dates('2026-12-24',200)
  assert.equal(plan.at(-1),'2026-03-05')
  assert.equal(plan[79],'2026-08-27')
  assert.equal(lastDay(new Date('2026-10-08T06:59Z')), '2026-09-30')
  assert.equal(lastDay(new Date('2027-01-04T08:00Z')), '2027-01-04')
})

test('重复页去重，冲突和不完整分类拒绝发布', () => {
  const row = { articleId:'a', code:'000001', group:'示例' }
  const day = { date:'2026-12-24', groups:[{name:'示例',count:1}], stocks:[row,row] }
  assert.equal(normalize(day).stocks.length,1)
  assert.throws(()=>normalize({...day,stocks:[row,{...row,price:1}]}), /冲突/)
  assert.throws(()=>normalize({...day,stocks:[]}), /数量/)
})
import { updateConfirmed } from '../datasets/jygs/index.js'
import { freshness } from '../datasets/jygs/metadata.js'

import jygs from '../datasets/jygs/index.js'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { api } from '../src/http.js'
import { once } from 'node:events'

function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(),'jygs-test-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}
const sample = date=>({date,groups:[{name:'A',count:1}],stocks:[{code:'000001',group:'A',expound:'示例'}]})

test('按日查询先查库，并发只抓一次，回填旧日期不改变最新日期',async t=>{
  const root=tempRoot(t)
  const calls=[]
  const data=jygs.open(root,async ([key],accept)=>{ calls.push(key); accept(sample(key)) })
  const key='2026-08-28'
  const [a,b]=await Promise.all([data.lookup(key),data.lookup(key)])
  assert.equal(a.persisted,true)
  assert.deepEqual(a,b)
  assert.equal((await data.lookup(key)).source,'sqlite')
  assert.equal((await data.read({key}))[0].payload.date,key)
  const older='2025-12-24'
  await data.read({key:older})
  assert.deepEqual(calls,[key,older])
  const json=path=>JSON.parse(readFileSync(join(root,path),'utf8'))
  assert.equal(json('metadata.json').latest,key)
  assert.equal(json('metadata.json').first,older)
  assert.deepEqual(json('output/'+older+'/data.json'),sample(older))
  assert.equal(readFileSync(join(root,'stocks.jsonl'),'utf8').trim().split('\n').length,2)
  assert.ok(readFileSync(join(root,'output/index.html'),'utf8').includes(older))
  assert.equal((await data.read({limit:1}))[0].key,key)
})

test('空返回、错误日期和上游额度错误均不写入',async t=>{
  const root=tempRoot(t)
  for (const fetch of [async()=>{},async (_,accept)=>accept(sample('2026-08-27')),async()=>{throw Error('达到上限')}]) {
    const data=jygs.open(root,fetch)
    await assert.rejects(data.lookup('2026-08-28'))
    assert.equal(data.status().days,0)
  }
})

test('按日期读取接口返回入库内容，错误日期和休市返回明确状态',async t=>{
  const root=tempRoot(t)
  const data=jygs.open(root,async ([key],accept)=>accept(sample(key)))
  await data.lookup('2026-08-28')
  const server=api(root).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const base='http://127.0.0.1:'+server.address().port+'/datasets/jygs/'
  const result=await fetch(base+'records?key=2026-08-28')
  assert.deepEqual((await result.json())[0].payload,sample('2026-08-28'))
  assert.equal((await fetch(base+'records?key=2026-08-29')).status,404)
  assert.equal((await fetch(base+'records?key=2026-02-30')).status,400)
  const cached=await fetch(base+'lookup?key=2026-08-28',{method:'POST',headers:{'X-Stock-Data':'lookup'}})
  assert.equal((await cached.json()).source,'sqlite')
})

test('确认更新只写入通过校验的新增日，网站限额后停止',async ()=>{
  const {pending}=freshness({latest:'2026-12-24'},new Date('2026-12-28T08:00Z'))
  assert.deepEqual(pending,['2026-12-25','2026-12-28'])
  let saved=[]
  await assert.rejects(updateConfirmed(pending,async (keys,accept)=>{
    accept({date:keys[0],groups:[{name:'A',count:1}],stocks:[{code:'1',group:'A'}]})
    throw Error('达到上限')
  },days=>{saved=days},new Date('2026-12-28T08:00Z')),/达到上限/)
  assert.deepEqual(saved.map(d=>d.date),['2026-12-25'])
})
