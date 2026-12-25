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
  const {updateConfirmed} = await import('../../../../datasets/jygs/index.js')
  const {run} = await import('../../../../src/catalog.js')
  const server = http.createServer(async (req,res)=>{
    function send(code,obj) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      res.end(JSON.stringify(obj))
    }
    try {
      if (req.headers.host !== host) return send(403,{})
      if (req.method==='GET' && ['/','/index.html'].includes(req.url)) {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'})
        return res.end(fs.readFileSync(index))
      }
      if (req.method!=='POST' || req.headers.origin!==origin || req.headers['x-stock-data']!=='manual')
        return send(403,{})
      if (running) return send(409,{message:'另一项查询尚未完成'})
      running = true
      try {
        const url = new URL(req.url,origin)
        const date = url.searchParams.get('date')
        if (url.pathname==='/api/lookup') return send(200,await run('jygs','lookup',{key:date}))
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
      const reason = /上限|查阅次数/.test(e.message) ? '网站当日查阅额度已用完' : '未能完成，请检查数据是否发布、登录状态和网络'
      return send(502,{message:reason+'。刷新可查看已保存的数据。'})
    }
  })
  server.listen(8788,'127.0.0.1',()=>{
    console.log(origin+' · Ctrl+C 停止服务')
    if(process.argv.includes('--open')) spawn('explorer.exe',[origin],{stdio:'ignore'}).unref()
  })
}
start()
