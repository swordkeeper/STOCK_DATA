import { createServer } from 'node:http'
import { catalog, list, run } from './catalog.js'

export function api(root) {
  return createServer(async (req, res) => {
    function send(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(body))
    }
    try {
      if (req.method === 'POST' && req.url.startsWith('/datasets/jygs/lookup?')) {
        if (req.headers['x-stock-data'] !== 'lookup') return send(403, {error:'需要显式查询'})
        const key = new URL(req.url,'http://localhost').searchParams.get('key')
        try { return send(200, await run('jygs','lookup',{key},root)) }
        catch { return send(502, {error:'查询失败，请核对日期、登录和网站额度'}) }
      }
      if (req.method !== 'GET') return send(405, { error: '仅支持 GET' })
      const { pathname, searchParams: q } = new URL(req.url, 'http://localhost')
      if (pathname === '/datasets') return send(200, list())
      const match = /^\/datasets\/(\w+)\/(records|status)$/.exec(pathname)
      if (!match || !catalog.has(match[1])) return send(404, { error: '路径或数据集不存在' })
      const limit = Number(q.get('limit') ?? 50)
      if (!Number.isInteger(limit) || limit < 1 || limit > 500 ||
          !['0','1'].includes(q.get('history') ?? '0'))
        return send(400, { error: '查询参数无效' })
      const result = await run(match[1], match[2] === 'records' ? 'read' : 'status',
        { key: q.get('key') ?? undefined, history: q.get('history') === '1', limit }, root)
      send(200, result)
    } catch {
      send(500, { error: '读取失败' })
    }
  })
}
