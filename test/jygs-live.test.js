import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLive } from '../datasets/jygs/live.js'

function example() {
  const heading='涨停 1 · 大涨 1'
  return {label:'12月25日',heading,sections:[{name:'示例',heading,reason:'',
    rows:[
      {name:'甲',symbol:'SZ000001',change:'+10.00%',time:'涨停时间 09:31',boards:'首板',sector:'示例',summary:'公开摘要 查看全文'},
      {name:'乙',symbol:'SH600001',change:'+8.00%',time:'涨停时间 -',boards:'',sector:'示例',summary:'另一条'}
    ]}]}
}

test('AI实时异动保留代码、摘要和大涨分类，缺失价格不补零',()=>{
  const d=parseLive('2026-12-25',example())
  assert.equal(d.feed,'ai_live')
  assert.equal(d.groups[0].count,2)
  assert.equal(d.stocks[0].code,'000001')
  assert.equal(d.stocks[0].expound,'公开摘要')
  assert.equal(d.stocks[0].time,'09:31')
  assert.equal(d.stocks[1].movement,'large_gain')
  assert.equal(d.stocks[1].price,'')
  assert.equal(d.stocks[1].time,'')
  assert.equal(d.stocks[1].zdf,'8.00')
})

test('页面日期、分组数或全页汇总不符时拒绝返回',()=>{
  const d=example()
  assert.throws(()=>parseLive('2026-12-24',d),/日期/)
  assert.throws(()=>parseLive('2026-12-25',{...d,heading:'涨停 1 · 大涨 2'}),/汇总/)
  d.sections[0].rows.pop()
  assert.throws(()=>parseLive('2026-12-25',d),/分类/)
})
