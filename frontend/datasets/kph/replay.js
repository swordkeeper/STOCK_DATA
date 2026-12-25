const formatTime = t => t.slice(0,2)+':'+t.slice(2)
const minute = t => Number(t.slice(0,2))*60+Number(t.slice(2))-565-(t>='1300'?90:0)
const slot = (value,left) => {
  const m = value+565+(value>125 || (value===125 && left)?90:0)
  return String(Math.floor(m/60)).padStart(2,'0')+String(m%60).padStart(2,'0')
}
function feedback(message,error=false) {
  $('feedback').textContent = message
  $('feedback').classList.toggle('error',error)
}
function setRange({start,end}) {
  $('from').value=minute(start)
  $('until').value=minute(end)
  paint()
}
function paint() {
  const a=+$('from').value, b=+$('until').value
  $('track').style.setProperty('--a',a/245*100+'%')
  $('track').style.setProperty('--b',b/245*100+'%')
  $('window').value=formatTime(slot(a,true))+' – '+formatTime(slot(b,false))
  $('back').disabled=b<=a+5
  $('forward').disabled=b>=245
}
function savedRows() {
  return intervals.filter(r=>r.payload.kind==='boards' && r.payload.date===$('date').value)
    .sort((a,b)=>a.payload.end.localeCompare(b.payload.end) || a.payload.start.localeCompare(b.payload.start))
}
function rangeLabel(p) {
  return formatTime(slot(minute(p.start),true))+' – '+formatTime(p.end)
}
function poolFor(p,id) {
  const start=p.start==='1300'?'1130':p.start
  return intervals.find(r=>r.key===[p.date,start,p.end,id].join('|'))?.payload
}
function openSaved() {
  const windows = savedRows()
  const row = windows.find(r=>r.payload.start==='0925' && r.payload.end==='1500') || windows.at(-1)
  if (!row) return setRange({start:'0925',end:'1500'})
  setRange(row.payload)
  loadBoards()
}
function savedWindows() {
  const windows=savedRows()
  const root=$('saved')
  root.replaceChildren()
  const slider=$('savedSlider')
  slider.hidden=!offline || windows.length<2
  if (!slider.hidden) {
    slider.max=windows.length-1
    slider.value=Math.max(0,windows.findIndex(row=>row.key===replay?.key))
    slider.setAttribute('aria-valuetext',rangeLabel(windows[slider.value].payload))
    slider.oninput=()=>{setRange(windows[slider.value].payload);loadBoards()}
  }
  if (!windows.length) return
  const selected=replay?.payload.boards.find(b=>b.id===selectedBoard) || replay?.payload.pinned
  const label=document.createElement('strong')
  label.textContent=selected ? selected.name+' · 已存时段对比' : '已存时段'
  root.append(label)
  for (const row of windows) {
    const p=row.payload
    const board=p.boards.find(b=>b.id===selectedBoard)
    const button=document.createElement('button')
    button.setAttribute('aria-pressed',row.key===replay?.key)
    button.textContent=rangeLabel(p)
    if (selected) {
      const stat=document.createElement('small')
      stat.textContent=board?'第 '+board.rank+' 名 · 强度 '+board.strength.toLocaleString('en-US'):'未进前 20'
      button.append(stat)
    }
    button.onclick=()=>{setRange(p);loadBoards()}
    root.append(button)
  }
}
async function requestKph(action,params,refresh=false) {
  const date=$('date').value
  if (!date) throw Error('请选择交易日期')
  const args={date,...params}
  if (offline && action==='boards' && !args.end) {
    const row=savedRows().filter(r=>r.payload.start==='0925').at(-1)
    if (row) return {...row,source:'sqlite'}
  }
  if (action==='boards' || action==='stocks') {
    const key=[date,args.start==='13:00'?'1130':args.start.replace(':',''),args.end?.replace(':',''),args.id||'boards'].join('|')
    const cached=intervals.find(r=>r.key===key)
    if (cached && !refresh) return {...cached,source:'sqlite'}
  }
  if (location.protocol==='file:') throw Error('离线页只能回放已存时段。请打开本机网页获取新数据。')
  const res=await fetch('/datasets/kph/'+action+'?'+new URLSearchParams(args),
    refresh?{method:'POST',headers:{'X-Stock-Data':'refresh'}}:{})
  const row=await res.json()
  if (!res.ok) throw Error(row.error||'查询失败')
  if (action==='boards' || action==='stocks') {
    const i=intervals.findIndex(r=>r.key===row.key)
    if (i>=0) intervals.splice(i,1)
    intervals.unshift(row)
  }
  return row
}

function movement(current,previous,field) {
  if (!previous?.length) return
  for (const r of current) {
    const prior=previous.find(x=>x[field]===r[field])
    const diff=prior?.rank-r.rank
    r.move=!prior?'新入':diff>0?'↑'+diff:diff<0?'↓'+(-diff):''
  }
}
let lastPool
async function loadPool(refresh,compare='') {
  const ticket=++generation
  const {start,end,boards}=replay.payload
  const board=boards.find(b=>b.id===selectedBoard) || replay.payload.pinned
  if (!board) return
  if (offline && !poolFor(replay.payload,board.id)) {
    feedback(compare || '仅展示已存板块排名')
    return
  }
  feedback('正在获取 '+board.name+' 的股票池…')
  try {
    const result=await requestKph('stocks',{start:formatTime(slot(minute(start),true)),end:formatTime(end),id:board.id},refresh)
    if (ticket!==generation) return
    Object.assign(board,structuredClone(result.payload))
    if (lastPool?.id===board.id && lastPool.date===board.date) movement(board.stocks,lastPool.stocks,'code')
    lastPool=structuredClone(board)
    showBoard()
    feedback((compare || '已载入所选时段')+' · '+board.name+' '+board.stocks.length+' 只')
  } catch(e) {
    if (ticket===generation) feedback(board.name+' 股票池 · '+e.message,true)
  }
}

async function loadBoards(refresh=false,latest=false) {
  const ticket=++generation
  const date=$('date').value
  const start=formatTime(slot(+$('from').value,true))
  const args={start}
  if (!latest) args.end=formatTime(slot(+$('until').value,false))
  const prior=replay?.payload.date===date?replay.payload:null
  const priorId=selectedBoard
  feedback('正在获取板块排名…')
  try {
    const row=structuredClone(await requestKph('boards',args,refresh))
    if (ticket!==generation) return
    const p=row.payload
    const daily=records.find(r=>r.current && r.payload.date===date && r.payload.kind==='boards')
    for (const b of p.boards) {
      b.interval=true
      const pool=poolFor(p,b.id)
      if (pool) Object.assign(b,structuredClone(pool))
      const local=daily?.payload.boards.find(x=>x.id===b.id)
      if (local?.timeline) {
        b.timeline=local.timeline
        b.history_status=local.history_status
      }
    }
    if (offline && !prior && !poolFor(p,priorId)) {
      selectedBoard=p.boards.find(b=>b.stocks)?.id || p.boards[0]?.id
    }
    if (prior) movement(p.boards,prior.boards,'id')
    const pinned=prior?.boards.find(b=>b.id===priorId) || prior?.pinned ||
      daily?.payload.boards.find(b=>b.id===priorId)
    if (pinned && selectedBoard===priorId && !p.boards.some(b=>b.id===priorId)) {
      p.pinned={id:pinned.id,name:pinned.name,interval:true,rank:null,
        timeline:pinned.timeline,history_status:pinned.history_status}
    }
    replay=row
    panelMode='pool'
    $('search').value=''
    setRange(p)
    render()
    const dropped=p.pinned
    const label=prior?'名次对比 '+rangeLabel(prior):''
    await loadPool(refresh,(dropped?'原板块已离开前 20 · ':'')+label)
  } catch(e) {
    if (ticket!==generation) return
    render()
    if (replay) setRange(replay.payload)
    feedback(e.message+'，未替换已显示的数据。',true)
  }
}
async function loadTheme(id,refresh=false) {
  const ticket=++generation
  feedback('正在读取题材…')
  try {
    const row=await requestKph('theme',{id},refresh)
    if (ticket!==generation) return
    const pos=records.findIndex(r=>r.key===row.key)
    if (pos>=0) records.splice(pos,1)
    records.unshift(row)
    themeId=id
    $('search').value=''
    render()
    feedback(row.source==='online'?'题材已重新获取':'已读取当日题材快照')
  } catch(e) { if (ticket===generation) feedback(e.message,true) }
}
$('findTopic').onclick=async()=>{
  const key=$('topic').value.trim()
  if (!key) return feedback('请输入题材 ID 或关键词',true)
  if (/^\d+$/.test(key)) return loadTheme(key)
  const ticket=++generation
  $('matches').replaceChildren()
  try {
    const {results}=await requestKph('search',{key})
    if (ticket!==generation) return
    const options=new Map(results.map(x=>[x.id,x.name]))
    feedback(options.size?'选择题材查看指定日期详情':'没有匹配的题材')
    for (const [id,name] of options) {
      const button=document.createElement('button')
      button.textContent=name+' '+id
      button.onclick=()=>loadTheme(id)
      $('matches').append(button)
    }
  } catch(e){if(ticket===generation)feedback(e.message,true)}
}
$('date').onchange=()=>{
  generation++
  replay=lastPool=undefined
  $('version').replaceChildren()
  $('matches').replaceChildren()
  if (kind==='boards' && !records.some(r=>r.payload.date===$('date').value && r.payload.kind==='boards')) kind='replay'
  switchView(kind)
  if (kind==='replay' && !offline && !savedRows().length) loadBoards(false,true)
}
function goDate(date) {
  if (!date) return
  $('date').value=date
  $('date').onchange()
}
$('earlier').onclick=()=>goDate(dates.find(d=>d<$('date').value))
$('later').onclick=()=>goDate(dates.filter(d=>d>$('date').value).at(-1))
$('topic').onkeydown=e=>{if(e.key==='Enter') $('findTopic').click()}
$('syncToday').onclick=async()=>{
  const ticket=++generation
  const button=$('syncToday')
  if (location.protocol==='file:') return feedback('请在本机网页重取今日全榜。',true)
  button.disabled=true
  feedback('正在获取今日强度榜、各板块股票池和爆发原因…')
  try {
    const res=await fetch('/datasets/kph/sync',{method:'POST',headers:{'X-Stock-Data':'refresh'}})
    const summary=await res.json()
    if (!res.ok) throw Error(summary.error)
    const saved=await fetch('/datasets/kph/records?key='+encodeURIComponent(summary.keys[0]))
    const [row]=await saved.json()
    if (ticket!==generation) return
    if (!row) throw Error('未能读回今日全榜')
    if (!records.some(r=>r.revision===row.revision)) {
      for (const r of records) if (r.key===row.key) r.current=0
      records.unshift(row)
    }
    replay=lastPool=undefined
    $('date').value=row.payload.date
    $('version').replaceChildren()
    $('search').value=''
    render()
    feedback('已重取今日全榜 · '+summary.coverage.stock_pools+' 个股票池 · '+summary.coverage.stock_rows+' 行')
  } catch(e) {
    if (ticket===generation) feedback(e.message,true)
  } finally {button.disabled=false}
}
$('refresh').onclick=()=>{
  if (kind==='theme') return loadTheme(/^\d+$/.test($('topic').value)?$('topic').value:themeId || '84',true)
  loadBoards(true,!replay && $('date').value===beijing() && +$('from').value===0 && +$('until').value===245)
}
for (const id of ['from','until']) {
  $(id).oninput=()=>{
    if (+$('from').value>=+$('until').value) $(id).value=id==='from'?+$('until').value-5:+$('from').value+5
    paint()
  }
  $(id).onchange=()=>loadBoards()
}
$('morning').onclick=()=>{setRange({start:'0925',end:'1130'});loadBoards()}
$('afternoon').onclick=()=>{setRange({start:'1300',end:'1500'});loadBoards()}
$('latest').onclick=()=>{setRange({start:'0925',end:'1500'});loadBoards(false,true)}
for (const [id,step] of [['back',-5],['forward',5]]) $(id).onclick=()=>{
  $('until').value=Math.max(+$('from').value+5,+$('until').value+step)
  paint()
  loadBoards()
}
if (offline) {
  for (const id of ['morning','afternoon','back','forward','latest','track']) $(id).hidden=true
  document.querySelector('.ticks').hidden=true
}
if (!records.some(r=>r.payload.date===$('date').value && r.payload.kind==='boards') && savedRows().length) switchView('replay')
else render()
paint()
