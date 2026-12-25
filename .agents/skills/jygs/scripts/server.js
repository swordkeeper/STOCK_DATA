const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const P = require('./lib/paths')
const index = path.join(P.OUTPUT_DIR,'index.html')
const host = '127.0.0.1:8788'
const origin = 'http://' + host
let running = false

async function start() {
  const {coverage, freshness, tradingDays} = await import('../../../../datasets/jygs/metadata.js')
  const {updateConfirmed,queryError} = await import('../../../../datasets/jygs/index.js')
  const {run} = await import('../../../../src/catalog.js')
  const { api } = await import('../../../../src/http.js')
  const datasetApi = api()
  const server = http.createServer(async (req,res)=>{
    function send(code,obj) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      res.end(JSON.stringify(obj))
    }
    try {
      if (req.headers.host !== host) return send(403,{})
      if (req.url.startsWith('/datasets/') || req.url.startsWith('/dhq/output/') || req.url.startsWith('/kline/output/')) return datasetApi.emit('request',req,res)
      if (req.method==='GET' && req.url==='/kph/output/index.html') {
        const {localPage} = await import('../../../../frontend/datasets/kph/index.js')
        const html = await localPage()
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(html)
      }
      if (req.method==='GET' && ['/','/index.html','/jygs/output/index.html'].includes(req.url)) {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(fs.readFileSync(index))
      }
      // Only the generated local file may call the single-date bridge.
      const file = req.headers.origin==='null' && req.url.startsWith('/api/lookup?')
      if (file) {
        res.setHeader('Access-Control-Allow-Origin','null')
        res.setHeader('Access-Control-Allow-Methods','POST')
        res.setHeader('Access-Control-Allow-Headers','X-Stock-Data, X-Confirm-Count, X-Local-Page')
        if (req.method==='OPTIONS') return send(200,{})
        if (!req.headers['x-local-page'] || req.headers['x-local-page'] !== fs.readFileSync(path.join(P.ROOT,'local-page.key'),'utf8'))
          return send(403,{message:'页面版本已过期，请重新打开本机网页'})
      }
      if (req.method!=='POST' || (!file && req.headers.origin!==origin) || req.headers['x-stock-data']!=='manual')
        return send(403,{})
      if (running) return send(409,{message:'另一项查询尚未完成'})
      running = true
      try {
        const url = new URL(req.url,origin)
        const date = url.searchParams.get('date')
        if (url.pathname==='/api/lookup') return send(200,{...await run('jygs','lookup',{key:date}),meta:coverage()})
        if (url.pathname!=='/api/update') return send(404,{})
        const meta = coverage()
        const {expected,pending} = freshness(meta)
        if (!expected || !tradingDays.includes(date) || date>expected)
          return send(400,{message:'日期未到或超出交易日历'})
        const plan = url.searchParams.get('mode')==='latest'
          ? (date===expected ? pending : [])
          : (meta.dates.includes(date) ? [] : [date])
        if (plan.length!==Number(req.headers['x-confirm-count']) || !plan.length)
          return send(409,{message:'日期范围已变化，请刷新页面后重新确认'})
        const count = await updateConfirmed(plan)
        return send(200,{ok:true,count})
      } finally { running=false }
    } catch(e) {
      if (req.url.startsWith('/api/lookup')) {
        const {status,message} = queryError(e)
        return send(status,{message})
      }
      const reason = /上限|查阅次数/.test(e.message) ? '网站当日查阅额度已用完' : '未能完成，请检查数据是否发布、登录状态和网络'
      return send(502,{message:reason+'。刷新可查看已保存的数据。'})
    }
  })
  server.on('error',async e=>{
    if (e.code!=='EADDRINUSE' || !process.argv.includes('--open')) throw e
    const result = await fetch(origin+'/datasets/jygs/status')
    if (!result.ok || (await result.json()).dataset!=='jygs') throw e
    spawn('explorer.exe',[origin],{stdio:'ignore'}).unref()
  })
  server.listen(8788,'127.0.0.1',()=>{
    console.log(origin+' · Ctrl+C 停止服务')
    if(process.argv.includes('--open')) spawn('explorer.exe',[origin],{stdio:'ignore'}).unref()
  })
}
start()
