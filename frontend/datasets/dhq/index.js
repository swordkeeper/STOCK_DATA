import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { renderShell } from '../../shell/index.js'
import { run } from '../../../src/catalog.js'
import { chart } from './chart.js'

const styles = readFileSync(new URL('./view.css',import.meta.url),'utf8')
const fmt = n=>n.toLocaleString('zh-CN')
function summary({orders,days,daily}) {
  const max = Math.max(1,...daily.map(d=>d.orders))
  const last = daily[0]
  return `<section class="metrics">
    <div>大单总笔数<strong>${fmt(orders)}</strong></div>
    <div>收录交易日<strong>${fmt(days)} <small>天</small></strong></div>
    <div>最近收录<strong>${last?.day??'—'}</strong></div>
  </section>
  <section><div class="caption"><b>每日入库统计</b><span>按交易日倒序 · 仅统计当前版本</span></div>
    ${days?`<div class="scroll"><table><thead><tr><th>交易日</th><th>大单笔数</th><th>已存股票数</th><th>采集失败数</th><th>查看</th></tr></thead>
      <tbody>${daily.map(d=>`<tr><td>${d.day}</td><td><div class="bar"><span style="width:${100*d.orders/max}%"></span></div>${fmt(d.orders)}</td><td>${fmt(d.stocks)}</td><td>${d.failed}</td><td><a href="chart.html?date=${d.day}">分时图 →</a></td></tr>`).join('')}</tbody></table></div>`:
      '<div class="empty"><b>还没有已入库的交易日</b><p>收盘后手动同步大红球，刷新此页即可查看每日笔数。</p><code>node src/cli.js sync dhq</code><p><a href="chart.html?demo=1">预览分时图（虚构示例） →</a></p></div>'}
  </section>`
}

export async function localPage(detail,q,root) {
  const stats = await run('dhq','status',{},root)
  let body
  if (!detail) body = summary(stats)
  else if (q.get('demo')==='1') {
    const example = {}
    example.pricechange = Array.from({length:241},(_,i)=>{
      const m = i+570+(i>120?90:0)
      const hhmm = String(Math.floor(m/60)*100+m%60).padStart(4,'0')
      const change = 0.005*i+0.48*Math.sin(i/16)+0.24*Math.sin(i/5)+0.07*Math.sin(i*1.7)
      return {'1':'20250103'+hhmm,'2525646':Number(change.toFixed(2))}
    })
    example.list = [8,24,31,58,77,93,119,129,137,159,185,209,227].map((i,n)=>({
      ctime:example.pricechange[i]['1'].slice(-4)+ '15',tradetype:n%3===1?2:1,
      volume:300+(i%7)*210,avgprice:Number((10+example.pricechange[i]['2525646']/10).toFixed(2))
    })).map(o=>({...o,money:Math.round(o.volume*100*o.avgprice)}))
    body = '<h3>虚构示例 · 仅预览，不计入统计　<a href="chart.html">返回本地数据</a></h3>'+chart(example)
  }
  else if (!stats.days) body = '<section class="empty"><b>暂无分时数据</b><p>完成首次归档后，可按日期和股票代码查看分时图。</p><a href="chart.html?demo=1">预览虚构示例 →</a></section>'
  else {
    const day = q.get('date')??stats.daily[0].day
    const codes = await run('dhq','query',{action:'codes',day},root)
    const code = q.get('code')?.trim() || codes[0]?.code
    const [record] = codes.some(c=>c.code===code) ? await run('dhq','read',{key:day+'|'+code,limit:1},root) : []
    body = `<form action="chart.html">
      <label>交易日 <select name="date">${stats.daily.map(d=>`<option${d.day===day?' selected':''}>${d.day}</option>`).join('')}</select></label>
      <label>股票代码 <input name="code" list="codes" placeholder="六位代码" pattern="[0-9]{6}" value="${record?code:''}"></label>
      <datalist id="codes">${codes.map(c=>`<option value="${c.code}">${fmt(c.orders)} 笔</option>`).join('')}</datalist>
      <button>查看分时</button></form>
      ${record?`<h3>${code}　<span>${day}</span></h3>${chart(record.payload)}`:'<section class="empty">该日期或股票未收录。请重新选择，留空代码可查看当日首只股票。</section>'}`
  }
  const content = `<header><h1>大红球</h1><p>同花顺 Level2 · A 股分时大单</p></header>
    <div class="tabs"><a href="index.html" class="${detail?'':'active'}">入库概览</a>
    <a href="chart.html" class="${detail?'active':''}">分时大单</a></div>${body}`
  return renderShell({id:'dhq',title:'大红球 · '+(detail?'分时大单':'入库概览'),content,styles,
    script:readFileSync(new URL('./view.js',import.meta.url),'utf8'),
    footer:'<footer><strong>本地数据库</strong>dhq.sqlite · 手动更新</footer>'})
}

if (import.meta.main) {
  const dir=new URL('../../../data/dhq/output/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  writeFileSync(new URL('index.html',dir),await localPage(false,new URLSearchParams()))
  writeFileSync(new URL('chart.html',dir),await localPage(true,new URLSearchParams('demo=1')))
}
