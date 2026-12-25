import { problem } from '../datasets/kph/replay.js'
import { queryError } from '../datasets/jygs/index.js'
import { createServer } from 'node:http'
import { catalog, list, run } from './catalog.js'

export function api(root, execute = run) {
  return createServer(async (req, res) => {
    function send(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control':'no-store' })
      res.end(JSON.stringify(body))
    }
    try {
      const { pathname, searchParams: q } = new URL(req.url, 'http://localhost')
      if (req.method==='GET' && pathname==='/kline/output/index.html') {
        const {localPage} = await import('../frontend/datasets/kline/index.js')
        const html = await localPage(root)
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(html)
      }
      if (req.method==='GET' && ['/dhq/output/index.html','/dhq/output/chart.html'].includes(pathname)) {
        const {localPage} = await import('../frontend/datasets/dhq/index.js')
        const html = await localPage(pathname.endsWith('/chart.html'),q,root)
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(html)
      }
      if (!root && req.method==='GET' && pathname==='/jygs/output/index.html') {
        res.writeHead(302,{Location:'http://127.0.0.1:8788/','Cache-Control':'no-store'})
        return res.end()
      }
      if (!root && req.method==='GET' && pathname==='/kph/output/index.html') {
        const {localPage} = await import('../frontend/datasets/kph/index.js')
        const html = await localPage()
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(html)
      }
      const kph = /^\/datasets\/kph\/(boards|stocks|theme|search|sync)$/.exec(pathname)
      if (kph) {
        if (req.headers['sec-fetch-site']==='cross-site') return send(403,{error:'禁止跨站触发采集'})
        const refresh = req.method==='POST'
        if (!refresh && req.method!=='GET') return send(405,{error:'仅支持 GET 或 POST'})
        if (refresh && req.headers['x-stock-data']!=='refresh') return send(403,{error:'重新获取需要确认请求头'})
        if (kph[1]==='sync' && !refresh) return send(405,{error:'重取今日全榜仅支持 POST'})
        if (kph[1]==='sync' && q.size) return send(400,{error:'今日全榜不接受参数'})
        if (q.has('refresh') || q.has('action')) return send(400,{error:'非法参数'})
        const options = {...Object.fromEntries(q),action:kph[1],refresh}
        try { return send(200,await execute('kph','query',options,root)) }
        catch (e) { const {status,message} = problem(e); return send(status,{error:message}) }
      }
      if (pathname.startsWith('/datasets/jygs/') && req.headers['sec-fetch-site']==='cross-site')
        return send(403,{error:'禁止跨站触发采集'})
      if (pathname==='/datasets/jygs/lookup' && ['GET','POST'].includes(req.method)) {
        if (req.method==='POST' && req.headers['x-stock-data'] !== 'lookup') return send(403, {error:'需要显式查询'})
        const key = q.get('date') ?? q.get('key')
        return send(200, await execute('jygs','lookup',{key},root))
      }
      if (req.method !== 'GET') return send(405, { error: '仅支持 GET' })
      if (pathname === '/datasets/jygs/live') {
        if (q.size) return send(400,{error:'实时接口仅查今天，无需参数'})
        return send(200,await execute('jygs','live',{},root))
      }
      if (pathname === '/datasets') return send(200, list())
      const match = /^\/datasets\/(\w+)\/(records|status)$/.exec(pathname)
      if (!match || !catalog.has(match[1])) return send(404, { error: '路径或数据集不存在' })
      const limit = Number(q.get('limit') ?? 50)
      if (!Number.isInteger(limit) || limit < 1 || limit > 500 ||
          !['0','1'].includes(q.get('history') ?? '0'))
        return send(400, { error: '查询参数无效' })
      if (match[1]==='jygs' && q.has('date')) q.set('key',q.get('date'))
      const result = await execute(match[1], match[2] === 'records' ? 'read' : 'status',
        { key: q.get('key') ?? undefined, history: q.get('history') === '1', limit }, root)
      send(200, result)
    } catch (e) {
      if (req.url.startsWith('/datasets/jygs/')) {
        const {status,message} = queryError(e)
        return send(status,{error:message})
      }
      send(500, { error: '读取失败' })
    }
  })
}
