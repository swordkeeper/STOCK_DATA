import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderShell } from '../../shell/index.js'

const asset = name => readFileSync(new URL(name,import.meta.url),'utf8')

export function renderKph(records,intervals=[]) {
  const data = JSON.stringify({records,intervals}).replace(/</g,'\\u003c')
  return renderShell({
    id:'kph', title:'开盘红 · Stock Data',
    content:asset('view.html'), styles:asset('view.css')+asset('boards.css')+asset('replay.css'),
    footer:'<footer><strong>开盘红 · 本地快照</strong><div id="coverage"></div></footer>',
    script:'const {records,intervals} = '+data+';\n'+asset('boards.js')+'\n'+asset('view.js')+'\n'+asset('replay.js')
  })
}

export async function localPage() {
  const { run } = await import('../../../src/catalog.js')
  const current = await run('kph','read',{limit:500})
  const recent = await run('kph','read',{history:true,limit:50})
  const older = recent.filter(r=>!r.current && r.payload.kind==='boards'
    && current.some(row=>row.key===r.key))
  return renderKph([...current,...older],await run('kph','intervals'))
}

if (import.meta.main) {
  const dir = new URL('../../../data/kph/output/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  const file = new URL('index.html',dir)
  writeFileSync(file,await localPage())
  console.log(fileURLToPath(file))
}
