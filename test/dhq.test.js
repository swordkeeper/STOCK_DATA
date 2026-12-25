import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {run} from '../src/catalog.js'
import {api} from '../src/http.js'

const day = '2025-01-03'
const sample = JSON.parse(readFileSync(new URL('../datasets/dhq/sample.json',import.meta.url)))
function setup(t) {
  const root = mkdtempSync(join(tmpdir(),'dhq-'))
  t.after(()=>rmSync(root,{recursive:true}))
  const call = (action,key,history=false)=>run('dhq',action,{key,history},root)
  function save(date,items,overrides={}) {
    const dir = join(root,'raw',date)
    mkdirSync(dir,{recursive:true})
    const n = items.length
    writeFileSync(join(dir,'_meta.json'),JSON.stringify({date,complete:true,success:n,pool:n,
      attempted:n,empty:0,failed:0,...overrides}))
    items.forEach((item,i)=>writeFileSync(join(dir,'00000'+i+'.json'),JSON.stringify(item)))
  }
  return {call,root,save}
}

test('独立专库按日累计逐笔，零笔、重复与历史修订',async t=>{
  const {call,root,save} = setup(t)
  assert.equal((await call('status')).days,0)
  assert.deepEqual(readdirSync(root),['dhq.sqlite'])
  save(day,[sample,{...sample,list:[]}])
  assert.equal((await call('sync',day)).changed,2)
  assert.equal((await call('sync',day)).changed,0)
  const next = '2025-01-06'
  save(next,[JSON.parse(JSON.stringify(sample).replaceAll('20250103','20250106'))])
  await call('sync',next)
  const status = await call('status')
  assert.equal(status.days,2)
  assert.equal(status.orders,4)
  assert.deepEqual(status.daily.map(d=>[d.day,d.orders,d.stocks]),[[next,2,1],[day,2,2]])
  save(day,[{...sample,list:[]},{...sample,list:[]}])
  await call('sync',day)
  assert.equal((await call('status')).orders,2)
  assert.equal((await call('read',day+'|000000',true)).length,2)
  assert.equal((await call('read',day+'|000000')).length,1)
})

test('不完整、跨日、异常批次不会发布',async t=>{
  const {call,save} = setup(t)
  await assert.rejects(call('sync','../other'),/日期/)
  save(day,[sample],{sample:true})
  await assert.rejects(call('sync',day),/归档/)
  save(day,[sample,{...sample,pricechange:[{'1':'202501041010','2525646':1}]}])
  await assert.rejects(call('sync',day),/日期/)
  assert.equal((await call('status')).days,0)
})

test('统计与分时页只读本地，买卖标记和未定位明细分开显示',async t=>{
  const {call,save,root} = setup(t)
  const server = api(root)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const get = async path=>(await fetch('http://127.0.0.1:'+server.address().port+path)).text()
  assert.match(await get('/dhq/output/index.html'),/还没有已入库/)
  const demo = await get('/dhq/output/chart.html?demo=1')
  assert.match(demo,/虚构示例/)
  assert.match(demo,/最低金额（万元）/)
  assert.equal((demo.match(/data-side="/g)||[]).length,13)
  assert.match(demo,/已定位 13 \/ 13/)
  assert.equal((await call('status')).days,0)
  save(day,[{...sample,list:[...sample.list,{ctime:'<script>',money:'<bad>'}]}])
  await call('sync',day)
  assert.equal(JSON.parse(await get('/datasets/dhq/status')).orders,3)
  assert.match(await get('/dhq/output/index.html'),/大单总笔数<strong>3/)
  const html = await get('/dhq/output/chart.html?date='+day+'&code=000000')
  assert.match(html,/已定位 2 \/ 3/)
  assert.match(html,/10:00:20 · 买入/)
  assert.match(html,/13:01:10 · 卖出/)
  assert.doesNotMatch(html,/<bad>/)
  assert.match(await get('/dhq/output/chart.html?code=123456'),/未收录/)
})
