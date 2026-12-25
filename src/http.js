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
