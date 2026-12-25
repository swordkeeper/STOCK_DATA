import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import * as render from '../frontend/datasets/jygs/index.js'
import { renderShell } from '../frontend/shell/index.js'

test('网页导航只列出韭研公社并指向当前数据区', t => {
  const dir = mkdtempSync(join(tmpdir(), 'jygs-page-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const file = render.renderIndex([], dir, '', {}, { stocks: 0, gaps: [] })
  const html = readFileSync(file, 'utf8')
  const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)[1]
  assert.equal(nav.match(/<a /g).length, 1)
  assert.match(nav, /href="#jygs" aria-current="page"[\s\S]*韭研公社/)
  assert.match(html, /<main [^>]*id="jygs"/)
  assert.match(html, /id="weeklyTab"/)
  assert.match(html, /<td colspan="7"><div class="analysisBody"/)
  assert.match(html, /\.analysisBody:not\(\.complete\)\{max-height:6lh;overflow:clip/)
  assert.match(html, /onclick="toggleArticle\(this\)">展开全文/)
})

test('板块日览连续跨周跨年，区分休市、缺数据和零涨停', () => {
  const context = {
    DATA: { cal: { '2026-12-31': 'data', '2027-01-04': 'data' } },
    curDate: '2027-01-04', TODAY_ISO: '2027-01-04', DAYMAP: {},
    isoOf: d => d.toISOString().slice(0, 10), weekdayOf: () => ''
  }
  runInNewContext(readFileSync(new URL('../frontend/datasets/jygs/weekly.js', import.meta.url), 'utf8'), context)
  const dates = ['2026-12-30', '2026-12-31', '2027-01-04']
  assert.deepEqual(context.tradingWindow(dates, '2027-01-04', 2), dates.slice(1))
  assert.deepEqual(context.tradingWindow(dates, '2026-12-30', 3), dates)
  context.lineColor = () => 'red'
  context.esc = String
  const card = context.groupCard({name:'甲',stocks:[{name:'示例',code:'000001'}]},1)
  assert.match(card, /<li>示例<\/li>/)
  assert.doesNotMatch(card, /000001|<details open/)
  assert.match(context.dayCard({ date: '2027-01-01' }, 1), /休市/)
  assert.match(context.dayCard({ date: '2026-12-31' }, 1), /未收录/)
  assert.match(context.dayCard({ date: '2026-12-31', groups: [] }, 1), /无涨停记录/)
  const stock = { code: '001', time: '10:00:00' }
  const rows = context.rankedGroups({ groups: [
    { name: '甲', stocks: [stock, stock, { code: '002', time: '' }] },
    { name: '乙', stocks: [stock, { ...stock, code: '002' }] },
    { name: '丙', stocks: [{ code: '003' }] }
  ] })
  assert.deepEqual(Array.from(rows, r => [r.name, r.stocks.length]), [['乙', 2], ['甲', 1]])
})

test('日览折线跳过休市，保留缺口，按区间涨停家次排序', () => {
  const context = {
    DATA: { cal: { '2027-01-04': 'data', '2027-01-05': 'data', '2027-01-06': 'data' } },
    ResizeObserver: class { observe() {} }, document: { getElementById() {} }
  }
  runInNewContext(readFileSync(new URL('../frontend/datasets/jygs/trend.js', import.meta.url), 'utf8'), context)
  const chart = context.trendData([
    { date: '2027-01-01', groups: null },
    { date: '2027-01-04', groups: [{ name: '甲', stocks: [{}] }] },
    { date: '2027-01-05', groups: null },
    { date: '2027-01-06', groups: [{ name: '乙', stocks: [{}, {}] }] }
  ])
  assert.deepEqual([...chart.names], ['乙', '甲'])
  assert.deepEqual([...chart.values('甲')], [1, null, 0])
  assert.deepEqual([...chart.values('乙')], [0, null, 2])
  const sample = context.swatch({dash:'10 5', shape:'<circle r="3"/>'})
  assert.match(sample, /stroke-dasharray="10 5"/)
  assert.match(sample, /fill="var\(--ink\)"/)
  assert.notEqual(context.lineColor('甲'), context.lineColor('乙'))
  const path = points => context.smoothPath(points, i => i * 3, n => n)
  assert.equal(path([1, 4, 1, null, 0]), 'M0 1C1 2 2 4 3 4C4 4 5 2 6 1M12 0')
  assert.equal(path([null, 2, 2, null]), 'M3 2C4 2 5 2 6 2')
  assert.equal(path([null, null]), '')
})

test('公共框架允许独立内容，不带入异动表格或更新操作', () => {
  const html = renderShell({ id: 'example', title: '示例', content: '<article>示例内容</article>' })
  assert.match(html, /<article>示例内容<\/article>/)
  assert.doesNotMatch(html, /manualUpdate|异动分类|aria-current="page"|id="sector"/)
  assert.match(html, /href="..\/..\/jygs\/output\/index.html"/)
})


test('页面按日请求，错误后可重试，成功后复用已保存的结果', async () => {
  const date = '2026-08-27'
  const notice = {}
  let calls = 0
  const context = {
    busy: false, weekly: false, curDate: date, DAYMAP: {}, DATA: { days: [] },
    location: { protocol: 'http:' }, $: () => notice, render() {}, displayCoverage() {},
    async fetch(url, config) {
      calls++
      assert.equal(url, '/api/lookup?date=' + date)
      assert.equal(config.method, 'POST')
      assert.equal(config.headers['X-Stock-Data'], 'manual')
      if (calls === 1) return { ok: false, json: async () => ({ message: '模拟查询失败' }) }
      return { ok: true, json: async () => ({
        persisted: true, source: 'online', meta: { days: 1 },
        payload: { date, groups: [{name:'示例', count:1}], stocks: [{name:'样本',group:'示例'}] }
      }) }
    }
  }
  runInNewContext(readFileSync(new URL('../frontend/datasets/jygs/actions.js', import.meta.url), 'utf8'), context)
  assert.equal(calls, 0)
  await context.lookupDay()
  assert.match(notice.textContent, /模拟查询失败/)
  await Promise.all([context.lookupDay(), context.lookupDay()])
  await context.lookupDay()
  assert.equal(calls, 2)
  assert.equal(context.DAYMAP[date].groups[0].stocks[0].name, '样本')
  assert.equal(context.DATA.meta.days, 1)
})
