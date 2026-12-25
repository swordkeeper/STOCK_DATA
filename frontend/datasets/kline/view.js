const $ = id => document.getElementById(id)
const fmt = n => n.toLocaleString('zh-CN',{maximumFractionDigits:6})
const price = n => n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:6})
const label = b => b.trade_date+(b.minute?' '+b.minute:'')
const color = b => b.close>b.open?'#ff797f':b.close<b.open?'#43dfb3':'#d3dceb'
let mode='daily', demo=false, bars=[], first=0, count=0, selected=0, locked=false
let left=0, step=1, drag=null, priceY
const plot=$('plot')

// 独立的图形演示，不拼接样例或写入行情库。
function example(minute) {
  let close=23, seed=37
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const round=n=>Math.round(n*100)/100
  const rows=[]
  const date=new Date('2025-01-06T00:00:00Z')
  for(let i=0;i<(minute?240:96);i++) {
    const open=minute?close:round(close+(rand()-.5)*.48)
    const k=minute ? 0.12 : 1
    close=round(open+k*((rand()-.45)*1.1+Math.cos(i/(minute?14:7))*.15))
    const volume=Math.round((.4+rand())*(minute?2600:310000))
    const m=570+i+(i>=120?90:0)
    rows.push({instrument_id:'SIM:001',trade_date:date.toISOString().slice(0,10),
      minute:minute?String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'):undefined,
      open,close,high:round(Math.max(open,close)+rand()*.45*k),low:round(Math.min(open,close)-rand()*.45*k),
      volume,amount:round(volume*(open+close)/2),currency:'CNY'})
    if(!minute) do {date.setUTCDate(date.getUTCDate()+1)} while([0,6].includes(date.getUTCDay()))
  }
  return rows
}
function options(id,values) {
  const old=$(id).value
  $(id).replaceChildren(...values.map(v=>new Option(v,v)))
  if(values.includes(old)) $(id).value=old
}
function reset() {
  const perMinute=mode!=='daily'
  const id=perMinute?'kline_1m':'kline_daily'
  const source=sources[id]
  const data=demo?example(perMinute):source.rows
  $('dataset').textContent=demo?'图形演示':id
  $('source').textContent=demo?'虚构长序列 · 仅演示':source.label+' · 虚构数据'
  $('demo').textContent=demo?'返回数据集':'长序列演示'
  $('demo').setAttribute('aria-pressed',demo)
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  options('instrument',[...new Set(data.map(r=>r.instrument_id))].sort())
  const rows=data.filter(r=>r.instrument_id===$('instrument').value)
  options('day',[...new Set(rows.map(r=>r.trade_date))].sort().reverse())
  $('day').hidden=!perMinute
  bars=rows.filter(r=>!perMinute||r.trade_date===$('day').value).sort((a,b)=>label(a).localeCompare(label(b)))
  count=bars.length
  first=0
  selected=count-1
  locked=false
  $('unit').textContent=(bars[0]?.currency || '')+' · 成交量以股计'
  $('hint').textContent=mode==='line'?'连线取各分钟收盘价': '红涨绿跌 · 同周期成交量'
  $('rows').replaceChildren()
  bars.forEach((b,i)=>{
    const tr=document.createElement('tr')
    for(const v of [label(b),price(b.open),price(b.high),price(b.low),price(b.close),fmt(b.volume),fmt(b.amount)]) {
      tr.insertCell().textContent=v
    }
    tr.cells[4].style.color=color(b)
    tr.onclick=()=>{
      if(i<first||i>=first+count) first=Math.min(bars.length-count,Math.max(0,i-Math.floor(count/2)))
      selected=i;locked=true;draw()
    }
    $('rows').prepend(tr)
  })
  draw()
}
function inspect(i) {
  if(!bars[i]) return
  selected=i
  const b=bars[i]
  $('quote').replaceChildren(document.createTextNode(label(b)))
  for(const [key,value] of [['开',price(b.open)],['高',price(b.high)],['低',price(b.low)],['收',price(b.close)],['量',fmt(b.volume)],['额',fmt(b.amount)]]) {
    const item=document.createElement('span'),num=document.createElement('b')
    item.textContent=key;num.textContent=value
    if(key==='收') num.style.color=color(b)
    item.append(num);$('quote').append(item)
  }
  $('rows').querySelector('.current')?.classList.remove('current')
  $('rows').children[bars.length-1-i].classList.add('current')
  const cursor=$('cross')
  cursor.setAttribute('transform','translate('+(left+(i-first+.5)*step)+' 0)')
  cursor.setAttribute('visibility',locked||plot.matches(':hover,:focus')?'visible':'hidden')
  $('guide').setAttribute('transform','translate(0 '+priceY(b.close)+')')
  $('guide').setAttribute('visibility',cursor.getAttribute('visibility'))
  $('guide').querySelector('text').textContent=price(b.close)
}
function draw() {
  if(!count) {plot.textContent='暂无记录';return}
  const rows=bars.slice(first,first+count)
  const w=plot.clientWidth,h=plot.clientHeight,r=w-68,base=h-29,floor=Math.round(h*.68)
  const hi=Math.max(...rows.map(b=>b.high)),lo=Math.min(...rows.map(b=>b.low))
  const pad=Math.max((hi-lo)*.09,.01)
  const y=n=>12+(hi+pad-n)/(hi-lo+2*pad)*(floor-12)
  priceY=y
  const maxVol=Math.max(1,...rows.map(b=>b.volume))
  step=Math.min((r-6)/count,Math.max(80,(r-6)/3))
  left=(r+6-count*step)/2
  const x=i=>left+step*(i+.5)
  const body=Math.min(36,Math.max(.7,step*.62))
  $('range').textContent=label(rows[0])+' — '+(rows.at(-1).minute||rows.at(-1).trade_date)+' · '+count+' 条'
  $('zoomIn').disabled=count<=2
  $('zoomOut').disabled=$('all').disabled=count===bars.length
  let svg='<svg role="img" aria-label="价格与成交量" viewBox="0 0 '+w+' '+h+'">'
  for(let i=0;i<=5;i++){
    const p=lo-pad+(hi-lo+2*pad)*i/5
    svg+='<path d="M6 '+y(p)+' H'+r+'" stroke="#52657b" stroke-width=".7"/><text x="'+(r+8)+'" y="'+(y(p)+4)+'">'+p.toFixed(2)+'</text>'
  }
  svg+='<path d="M6 '+base+'H'+r+'" stroke="#52657b"/><text x="6" y="'+(floor+19)+'">成交量</text>'
  if(mode==='line'){
    const path=rows.map((b,i)=>(i?'L':'M')+x(i)+' '+y(b.close)).join('')
    svg+='<defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#53d9ff" stop-opacity=".28"/><stop offset="1" stop-color="#53d9ff" stop-opacity="0"/></linearGradient></defs><path fill="url(#shade)" d="'+path+'V'+floor+'H'+x(0)+'Z"/><path stroke="#62dcff" stroke-width="2" d="'+path+'"/>'
  }
  let last=-Infinity
  rows.forEach((b,i)=>{
    const c=color(b),cx=x(i),vol=b.volume/maxVol*(base-floor-27)
    svg+='<rect x="'+(cx-body/2)+'" width="'+body+'" y="'+(base-vol)+'" height="'+vol+'" fill="'+c+'" opacity=".65"/>'
    if(mode==='line') {
      if(step>10 || i===count-1)svg+='<circle cx="'+cx+'" cy="'+y(b.close)+'" r="3" fill="#81e6ff"/>'
    } else {
      svg+='<path d="M'+cx+' '+y(b.low)+'V'+y(b.high)+'" stroke="'+c+'"/><rect fill="'+c+'" x="'+(cx-body/2)+'" y="'+Math.min(y(b.open),y(b.close))+'" width="'+body+'" height="'+Math.max(1,Math.abs(y(b.open)-y(b.close)))+'"/>'
    }
    const tick=Math.min(r-22,Math.max(cx,27))
    if(tick-last>65) {
      svg+='<text text-anchor="middle" x="'+tick+'" y="'+(h-8)+'">'+(b.minute||b.trade_date.slice(5))+'</text>'
      last=tick
    }
    if(count<=5)svg+='<text text-anchor="middle" x="'+cx+'" y="'+(base-vol-5)+'">'+fmt(b.volume)+'</text>'
  })
  plot.innerHTML=svg+'<g id="cross"><path d="M0 0V'+base+'" stroke="#c2d8ed" stroke-dasharray="4 4"/></g>'+
    '<g id="guide"><path d="M6 0H'+r+'" stroke="#b8e3e7" stroke-dasharray="4 4"/><rect x="'+r+'" width="66" y="-10" height="20" rx="4" fill="#254157"/>'+
    '<text x="'+(r+6)+'" y="4" style="fill:#91f5dc"></text></g></svg>'
  inspect(Math.min(first+count-1,Math.max(first,selected)))
}
function indexAt(e) {
  return first+Math.max(0,Math.min(count-1,Math.floor((e.clientX-plot.getBoundingClientRect().left-left)/step)))
}
function zoom(next,anchor=selected) {
  next=Math.min(bars.length,Math.max(2,Math.round(next)))
  if(!count||next===count)return
  first=Math.max(0,Math.min(bars.length-next,Math.round(anchor-(anchor-first+.5)*next/count+.5)))
  count=next;draw()
}
plot.onwheel=e=>{
  if(e.ctrlKey||e.metaKey||!e.deltaY)return
  const before=count
  zoom(e.deltaY>0?count*1.25:count*.78,indexAt(e))
  if(before!==count)e.preventDefault()
}
plot.onpointerdown=e=>{drag={x:e.clientX,first,moved:false};plot.setPointerCapture(e.pointerId)}
plot.onpointermove=e=>{
  if(drag && Math.abs(e.clientX-drag.x)>4) {
    drag.moved=true
    first=Math.max(0,Math.min(bars.length-count,drag.first+Math.round((drag.x-e.clientX)/step)))
    draw()
  } else if(!locked)inspect(indexAt(e))
}
plot.onpointerup=e=>{if(drag&&!drag.moved){locked=!locked||indexAt(e)!==selected;inspect(indexAt(e))}drag=null}
plot.onpointercancel=()=>drag=null
plot.onpointerleave=()=>{if(!locked)inspect(first+count-1)}
plot.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  const i=selected+(e.key==='ArrowLeft'?-1:1)
  if(!bars[i])return
  if(i<first)first--
  if(i>=first+count)first++
  selected=i;locked=true;draw()
}
$('zoomIn').onclick=()=>zoom(count*.75)
$('zoomOut').onclick=()=>zoom(count*1.3)
$('all').onclick=()=>zoom(bars.length)
$('demo').onclick=()=>{demo=!demo;reset()}
$('day').onchange=$('instrument').onchange=reset
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;reset()})
reset()
new ResizeObserver(draw).observe(plot)
