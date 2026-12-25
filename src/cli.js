import { spawn } from 'node:child_process'
import { list, run } from './catalog.js'
import { api } from './http.js'

const [action, id, key] = process.argv.slice(2)
function print(value) {
  console.log(JSON.stringify(value, null, 2))
}

try {
  if (action === 'list') print(list())
  else if (action === 'serve') {
    const server = api()
    const pageId = id==='--dhq' ? 'dhq' : id==='--kline' ? 'kline' : 'kph'
    const launch = id==='--'+pageId
    const url = 'http://127.0.0.1:8787/'+pageId+'/output/index.html'
    const show = () => {
      console.log(url)
      if (process.platform==='win32') spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).unref()
    }
    if (launch) server.on('error',async e=>{
      if (e.code==='EADDRINUSE') {
        const page = await fetch(url,{signal:AbortSignal.timeout(2500)}).catch(()=>null)
        if (page?.ok && (await page.text()).includes('id="'+pageId+'"')) return show()
      }
      console.error('无法启动本地服务',e.message)
      process.exitCode=1
    })
    server.listen(8787, '127.0.0.1', () => launch?show():console.log('http://127.0.0.1:8787/datasets'))
  } else if (['lookup','sync','read','history','status'].includes(action) && id) {
    print(await run(id, action === 'history' ? 'read' : action, { key, history: action === 'history' }))
  } else throw Error('node src/cli.js list | serve | lookup/sync/read/history/status <数据集> [记录键]')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
