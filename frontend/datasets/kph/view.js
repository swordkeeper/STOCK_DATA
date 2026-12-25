const $ = id => document.getElementById(id)
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const dates = [...new Set([...records,...intervals].map(r => r.payload.date))].sort().reverse()
const time = stamp => new Date(stamp).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
const offline = location.protocol==='file:'
let kind = 'boards', themeId, replay, generation=0
const beijing = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
$('date').max = beijing()
$('date').value = dates[0] || beijing()
$('coverage').textContent = dates.length+' 个日期 · '+intervals.filter(r=>r.payload.kind==='boards').length+' 个回放时段'
$('mode').textContent = offline ? '离线快照' : '本机查询'
$('replayTab').onclick = () => switchView('replay')
$('boards').onclick = () => switchView('boards')
$('theme').onclick = () => switchView('theme')
$('search').oninput = render
$('themes').onclick = e => {
  const button = e.target.closest('button')
  if (button) { themeId = button.dataset.id; render() }
}

function switchView(next) {
  generation++
  feedback('')
  kind = next
  if (kind!=='replay') replay=lastPool=undefined
  $('search').value = ''
  render()
  if (kind==='replay' && !replay) openSaved()
}
function matches(...fields) {
  return fields.join(' ').toLowerCase().includes($('search').value.trim().toLowerCase())
}
function themeList(data) {
  const found = new Set()
  function stocks(list, path) {
    return list.filter(s => matches(data.name,path,s.name,s.code,s.reason)).map(s => {
      found.add(s.code)
      return '<div class="stock"><b>'+esc(s.name)+(s.limit_up===true?'<em>涨停</em>':'')+'</b><code>'+esc(s.code)+'</code><div>'+esc(s.reason || '暂无关联理由')+'</div></div>'
    }).join('')
  }
  function branch(group, parent = '') {
    const path = parent+' '+group.name
    const body = stocks(group.stocks,path)+(group.children || []).map(child=>branch(child,path)).join('')
    if (!body) return ''
    const count = new Set([...group.stocks,...(group.children || []).flatMap(child=>child.stocks)]
      .map(stock=>stock.code)).size
    const badge = $('search').value.trim() ? '' : '<small>'+count+' 只</small>'
    return '<details'+($('search').value.trim()?' open':'')+'><summary>'+esc(group.name)+badge+'</summary>'+body+'</details>'
  }
  const root = stocks(data.stocks,'')
  const html = root + data.groups.map(g=>branch(g)).join('')
  $('overview').innerHTML = '<strong>'+esc(data.name)+'</strong>　'+found.size+' / '+data.stock_count+' 只股票（去重）'+
    '<button id="expand">全部展开</button><p>'+esc(data.intro)+'</p>'
  return html
}
function render() {
  const day = records.filter(r=>r.payload.date===$('date').value)
  const versions = day.filter(r=>r.payload.kind==='boards').sort((a,b)=>b.revision-a.revision)
  const boards = replay || versions.find(r=>String(r.revision)===$('version').value) || versions[0]
  $('version').replaceChildren(...versions.map((r,i)=>new Option(
    (i===0?'最新':'历史')+' · v'+r.revision+' · '+r.payload.boards.length+' 个板块',r.revision)))

  if (boards && !replay) $('version').value = boards.revision
  const themes = day.filter(r=>r.payload.kind==='theme').sort((a,b)=>Number(a.payload.id)-Number(b.payload.id))
  const isBoard = kind!=='theme'
  $('playback').hidden = kind!=='replay'
  $('earlier').disabled = !dates.some(d=>d<$('date').value)
  $('later').disabled = !dates.some(d=>d>$('date').value)
  $('refresh').hidden = offline || kind==='boards' || (kind==='theme' && $('date').value!==beijing())
  $('refresh').textContent = isBoard ? '重取时段' : '重取题材'
  $('themeFetch').hidden = isBoard || offline
  $('syncToday').hidden = offline || kind!=='boards' || $('date').value!==beijing()
  $('version').hidden = kind!=='boards' || versions.length<2
  savedWindows()
  $('themes').innerHTML = ''
  $('stamp').textContent = $('overview').textContent = ''
  $('result').classList.toggle('boardMode', isBoard)
  const record = kind==='replay' ? replay : isBoard ? boards : themes.find(r=>r.payload.id===themeId) || themes[0]
  $('boards').setAttribute('aria-pressed',kind==='boards')
  $('replayTab').setAttribute('aria-pressed',kind==='replay')
  $('theme').setAttribute('aria-pressed',!isBoard)
  $('search').placeholder = isBoard ? '搜索板块名称或代码' : '搜索当前题材的分支、股票、代码或理由'
  if (!record) {
    $('result').classList.remove('boardMode')
    $('result').innerHTML = '<p class="empty">'+(kind==='replay' ? (offline?'当天没有已存时段，请通过「打开开盘红.cmd」查询。':'拖动滑块，或选择上方时段读取榜单。') : isBoard?'该日未保存整日榜单，可切换到分时回放。':'该日未留存题材，请切换日期。')+'</p>'
    return
  }
  const data = record.payload
  if (!isBoard) themeId = data.id
  if (isBoard && !replay) setRange(data.boards[0]?.stock_window || {start:'0925',end:'1500'})
  $('stamp').textContent = '本地入库 '+time(record.captured)+'（北京时间） · 版本 '+record.revision+(isBoard?' · 盘中快照可能变化':' · 来源更新 '+time(data.updated_at))
  if (isBoard && replay) $('stamp').textContent = data.date+' · '+rangeLabel(data)+' · '+(record.source==='online'?'刚获取':'已保存')+' · 北京时间'
  $('themes').innerHTML = isBoard ? '' : themes.map(({payload:t})=>'<button data-id="'+esc(t.id)+'" aria-pressed="'+(t.id===data.id)+'">'+esc(t.name)+'　'+t.stock_count+'</button>').join('')
  $('result').classList.toggle('boardMode', isBoard)
  $('result').innerHTML = (isBoard ? boardList(data.boards) : themeList(data)) || '<p class="empty">没有匹配的记录</p>'
  if (isBoard && $('panel')) showBoard()
  const expand = $('expand')
  if (expand) {
    const all = [...$('result').querySelectorAll('details')]
    expand.hidden = !all.length
    const update = () => expand.textContent = all.every(d=>d.open)?'全部收起':'全部展开'
    all.forEach(d=>d.ontoggle=update)
    expand.onclick = () => {
      const open = !all.every(d=>d.open)
      all.forEach(d=>d.open=open)
      update()
    }
    update()
  }
}
