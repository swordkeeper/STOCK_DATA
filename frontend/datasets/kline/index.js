import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, defaultRoot } from '../../../src/catalog.js'
import { renderShell } from '../../shell/index.js'

const asset = file => readFileSync(new URL(file, import.meta.url),'utf8')

export function renderKline(sources) {
  const data = JSON.stringify(sources).replace(/</g,'\\u003c')
  return renderShell({
    id:'kline', title:'K 线 · Stock Data',
    content:asset('view.html'), styles:asset('view.css'),
    footer:'<footer><strong>行情数据</strong>日 K · 一分钟 K<div id="dataset"></div></footer>',
    script:'const sources = '+data+';\n'+asset('view.js')
  })
}

export async function localPage(root=defaultRoot) {
  const sources={}
  for (const id of ['kline_daily','kline_1m']) {
    const rows = existsSync(join(root,id+'.sqlite')) ? await run(id,'read',{limit:500},root) : []
    sources[id] = {
      rows: rows.length ? rows.map(row=>row.payload) : JSON.parse(asset('../../../datasets/'+id+'/sample.json')),
      label: rows.length ? '本地样例库' : '项目样例'
    }
  }
  return renderKline(sources)
}
if (import.meta.main) {
  const dir = new URL('../../../data/kline/output/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  writeFileSync(new URL('index.html',dir),await localPage())
}
