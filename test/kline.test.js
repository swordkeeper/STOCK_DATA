import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '../src/catalog.js'
import { dataset } from '../src/core/dataset.js'
import { normalizeBar } from '../src/core/kline.js'
import { api } from '../src/http.js'

function temp(t) {
  const root = mkdtempSync(join(tmpdir(), 'kline-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

test('K 线页面独立读取各周期，缺库时展示虚构样例', async t => {
  const root = temp(t)
  const server = api(root)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const page = async () => {
    const res = await fetch('http://127.0.0.1:'+server.address().port+'/kline/output/index.html')
    assert.equal(res.status,200)
    const html = await res.text()
    assert.match(html,/分时线/)
    return JSON.parse(html.match(/const sources = (.*);\n/)[1])
  }
  const initial = await page()
  assert.equal(initial.kline_daily.label,'项目样例')
  assert.equal(initial.kline_1m.rows[0].minute,'09:30')
  await run('kline_daily','sync',{},root)
  const current = await page()
  assert.equal(current.kline_daily.label,'本地样例库')
  assert.equal(current.kline_1m.label,'项目样例')
})

test('日 K 和一分钟 K 独立同步、按周期查询、幂等重放', async t => {
  const root = temp(t)
  const day = 'DEMO:001|2025-01-03'
  for (const [id, keys] of [
    ['kline_daily', [day]],
    ['kline_1m', [day + '|09:30', day + '|09:31']]
  ]) {
    assert.deepEqual(await run(id, 'read', {}, root), [])
    assert.equal((await run(id, 'sync', {}, root)).changed, 2)
    assert.equal((await run(id, 'sync', {}, root)).changed, 0)
    for (const key of keys) {
      const rows = await run(id, 'read', { key, history: true }, root)
      assert.equal(rows.length, 1)
      assert.equal(rows[0].payload.minute, key.split('|')[2])
    }
  }
})

test('K 线空批、异常批次和同键修订', async t => {
  const bar = { instrument_id: 'DEMO:001', trade_date: '2025-01-03', minute: '09:30',
    open: 2, high: 3, low: 1, close: 2, volume: 100, amount: 200, currency: 'CNY' }
  assert.throws(() => normalizeBar(bar, 'daily'), /周期/)
  let items = []
  t.after(() => data.close())
  const data = dataset({ id: 'bars' }, () => ({ source: 'test', items }),
    row => normalizeBar(row, '1m')).open(temp(t))
  assert.equal((await data.sync()).changed, 0)
  for (const patch of [{}, { minute: '09:60' }, { minute: undefined }, { trade_date: '2025-02-29' },
    { high: 1 }, { low: 3 }, { volume: -1 }, { amount: null }, { instrument_id: 'a|b' }]) {
    items = [bar, { ...bar, ...patch }]
    await assert.rejects(data.sync(), /重复键|无效|分隔符/)
    assert.deepEqual(data.read(), [])
  }
  items = [bar]
  await data.sync()
  items = [{ ...bar, close: 3 }]
  await data.sync()
  assert.deepEqual(data.read({ history: true }).map(r => r.payload.close), [3, 2])
})
