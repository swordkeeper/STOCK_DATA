function time(value) {
  let s = String(value??'').trim()
  if (/^\d{10}(\d{3})?$/.test(s)) {
    const ms = Number(s)*(s.length===10?1000:1)
    s = new Date(ms+28800000).toISOString().slice(11,19)
  }
  if (/^\d{12}(\d{2})?$/.test(s)) s = s.slice(8)
  if (/^\d{5,6}$/.test(s)) s = s.padStart(6,'0').replace(/(..)(..)(..)/,'$1:$2:$3')
  if (/^\d{3,4}$/.test(s)) s = s.padStart(4,'0').replace(/(..)(..)/,'$1:$2')
  const m = s.match(/(?:^|[ T])(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/)
  if (!m) return null
  const n = +m[1]*60 + Number(m[2])
  const minute = n>=570&&n<=690 ? n-570 : n>=780&&n<=900 ? n-660 : null
  return {minute,label:m[0].trim().replace(/^T/,'')}
}
const num = v => v==null || v==='' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('zh-CN',{maximumFractionDigits:4})
const x = n => 72+n*3.8

export function chart(data) {
  const points = data.pricechange.map(p=>({t:time(p['1'])?.minute,v:Number(p['2525646'])}))
    .filter(p=>p.t!=null).sort((a,b)=>a.t-b.t)
  const values = new Map(points.map(p=>[p.t,p.v]))
  const bound = Math.max(1,Math.ceil(Math.max(...points.map(p=>Math.abs(p.v)))*1.1))
  const y = v=>176-v*148/bound
  const grid = [-1,-.5,0,.5,1].map(i=>`<path d="M72 ${y(i*bound)}H984" stroke="${i?'#526075':'#9faec2'}" stroke-dasharray="4 4"/>
    <text x="60" y="${y(i*bound)+4}" text-anchor="end">${i*bound}%</text>`).join('')+
    ['09:30','10:30','11:30 / 13:00','14:00','15:00'].map((s,i)=>`<path d="M${x(i*60)} 28V324" stroke="#526075"/>
    <text x="${x(i*60)}" y="350" text-anchor="middle">${s}</text>`).join('')
  const line = points.map(p=>x(p.t)+','+y(p.v)).join(' ')
  const dots = []
  const rows = data.list.map((o,i)=>{
    const t = time(o.ctime) ?? time(o.otime)
    const side = ({1:'买入',2:'卖出'})[Number(o.tradetype)] || '未知'
    const color = side==='买入'?'#ff898f':side==='卖出'?'#70e3bc':'#ced6e2'
    const v = values.get(t?.minute)
    const amount = num(o.money)
    if (v!=null) {
      const r = Math.min(17,4+Math.sqrt(Math.max(0,Number(o.money)||0)/30000))
      dots.push({r,html:`<a href="#o${i}"><circle cx="${x(t.minute)}" cy="${y(v)}" r="${r}" fill="${color}" fill-opacity=".78" stroke="${color}"><title>${t.label} · ${side} · ${amount} 元 · ${v}%</title></circle></a>`})
    }
    return `<tr id="o${i}" data-side="${side}" data-value="${Number(o.money)||0}"><td>${t?.label??'—'}</td><td style="color:${color}">${side}</td><td>${amount}</td><td>${num(o.volume)}</td><td>${num(o.avgprice)}</td><td>${v==null?'未定位':num(v)+'%'}</td></tr>`
  }).join('')
  return `<section><div class="caption"><b>分时涨跌幅</b><span><i>●</i> 买入　<em>●</em> 卖出　圆越大，金额越高</span></div>
    <div class="filters"><button aria-pressed="true">全部</button><button aria-pressed="false">买入</button><button aria-pressed="false">卖出</button>
    <label>最低金额（万元）<input id="minimum" type="number" min="0" step="10" value="0"></label><output id="shown"></output></div>
    <div class="scroll"><svg class="plot" viewBox="0 0 1020 370" aria-label="分时涨跌幅和大单标记">
    ${grid}<polyline points="${line}" stroke="#9bceff" stroke-width="2.4"/>
    ${dots.sort((a,b)=>b.r-a.r).map(d=>d.html).join('')}</svg></div>
    <p id="dotInfo">已定位 ${dots.length} / ${data.list.length} 笔。同分钟标记可能重叠，点击圆点可查看对应明细。</p></section>
    <section><h3>大单明细　${num(data.list.length)} 笔</h3><div class="scroll"><table>
    <thead><tr><th>时间</th><th>方向</th><th>金额（元）</th><th>数量（手）</th><th>均价</th><th>分钟涨跌幅</th></tr></thead>
    <tbody>${rows}</tbody></table></div>${rows?'':'<p>该股票当天没有大单。</p>'}</section>`
}
