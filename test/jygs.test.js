import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from '../datasets/jygs/publish.js'
import { dates } from '../datasets/jygs/backfill.js'
import { lastDay } from '../datasets/jygs/index.js'

test('上海时区与交易日窗口', () => {
  const plan = dates('2026-12-24',200)
  assert.equal(plan.at(-1),'2026-03-05')
  assert.equal(plan[79],'2026-08-27')
  assert.equal(lastDay(new Date('2026-10-08T07:59Z')), '2026-09-30')
  assert.equal(lastDay(new Date('2027-01-04T08:00Z')), '2027-01-04')
})

test('重复页去重，冲突和不完整分类拒绝发布', () => {
  const row = { articleId:'a', code:'000001', group:'示例' }
  const day = { date:'2026-12-24', groups:[{name:'示例',count:1}], stocks:[row,row] }
  assert.equal(normalize(day).stocks.length,1)
  assert.throws(()=>normalize({...day,stocks:[row,{...row,price:1}]}), /冲突/)
  assert.throws(()=>normalize({...day,stocks:[]}), /数量/)
})
import { lookup, updateConfirmed } from '../datasets/jygs/index.js'
import { freshness } from '../datasets/jygs/metadata.js'

test('本地优先、临时查询不入库',async ()=>{
  const day={date:'2026-12-24',groups:[{name:'A',count:1}],stocks:[{code:'000001',group:'A'}]}
  const db={read:()=>[{payload:day}]}
  assert.equal((await lookup(db,day.date,()=>assert.fail())).source,'sqlite')
  db.read=()=>[]
  const result=await lookup(db,day.date,async (keys,accept)=>accept(day))
  assert.equal(result.persisted,false)
  assert.deepEqual(result.payload,day)
  assert.deepEqual(db.read(),[])
})

test('确认更新只写入通过校验的新增日，网站限额后停止',async ()=>{
  const {pending}=freshness({latest:'2026-12-24'},new Date('2026-12-28T08:00Z'))
  assert.deepEqual(pending,['2026-12-25','2026-12-28'])
  let saved=[]
  await assert.rejects(updateConfirmed(pending,async (keys,accept)=>{
    accept({date:keys[0],groups:[{name:'A',count:1}],stocks:[{code:'1',group:'A'}]})
    throw Error('达到上限')
  },days=>{saved=days}),/达到上限/)
  assert.deepEqual(saved.map(d=>d.date),['2026-12-25'])
})
