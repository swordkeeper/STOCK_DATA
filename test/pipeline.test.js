import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { run } from '../src/catalog.js'
import { dataset } from '../src/core/dataset.js'
import { api } from '../src/http.js'

function temp(t) {
  const root = mkdtempSync(join(tmpdir(), 'stock-data-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

test('独立同步、幂等重放与跨库标识', async t => {
  const root = temp(t)
  for (const id of ['prices', 'sectors', 'statements']) {
    assert.equal((await run(id, 'status', {}, root)).last_success, null)
    assert.ok((await run(id, 'sync', {}, root)).changed > 0)
    assert.equal((await run(id, 'sync', {}, root)).changed, 0)
    const rows = await run(id, 'read', { history: true }, root)
    assert.equal(rows[0].payload.instrument_id, 'DEMO:001')
    assert.ok(rows.every(row => row.current === 1))
  }
})

test('修订保留历史，异常写入回滚数据与游标', async t => {
  let items = [{ key: 'a', payload: 1 }]
  const data = dataset({ id: 'demo' }, cursor => ({
    source: 'test', items, cursor: String(Number(cursor) + 1)
  }), item => item).open(temp(t))
  try {
    await data.sync()
    items[0].payload = 2
    await data.sync()
    items[0].payload = 3
    items.push({ key: 'b', payload: 1n })
    await assert.rejects(data.sync(), /BigInt/)
    assert.equal(data.status().cursor, '2')
    assert.deepEqual(data.read().map(r => r.payload), [2])
    assert.deepEqual(data.read({ history: true }).map(r => r.payload), [2, 1])
    items = [items[0], items[0]]
    await assert.rejects(data.sync(), /重复键/)
  } finally { data.close() }
})

test('HTTP 只读接口与参数边界', async t => {
  const root = temp(t)
  await run('prices', 'sync', {}, root)
  const server = api(root).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port + '/datasets/prices/records'
  const rows = await (await fetch(url + '?key=DEMO%3A001%7C2025-01-02')).json()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].payload.close, 12.34)
  assert.equal((await fetch(url + '?limit=501')).status, 400)
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
})
