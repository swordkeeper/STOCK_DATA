let visibleBoards = [], selectedBoard, panelMode = 'pool'
const numberText = n => n == null ? '—' : esc(n.toLocaleString('en-US'))
const percent = n => n == null ? '—' : '<span class="'+(n>0?'up':n<0?'down':'')+'">'+(n>0?'+':'')+esc(n)+'%</span>'

function boardList(boards) {
  visibleBoards = boards.filter(b => matches(b.name,b.id))
  const pinned = replay?.payload.pinned?.id===selectedBoard && selectedBoard && !$('search').value
  if (!pinned && !visibleBoards.some(b=>b.id===selectedBoard)) selectedBoard = visibleBoards[0]?.id
  const checked = boards.filter(b=>b.history_status==='ok').length
  const pools = boards.filter(b=>b.stock_status==='ok').length
  const partial = boards.filter(b=>b.stock_status==='screenshot_partial').length
  const stockRows = boards.reduce((sum,b)=>sum+(b.stocks?.length || 0),0)
  $('overview').innerHTML = '<strong>精选板块</strong>　'+visibleBoards.length+' / '+boards.length+
    (boards[0]?.interval ? '　·　分时排名，点选板块查看股票池' : boards.some(b=>b.timeline) ? '　·　时间轴已核验 '+checked+' 个　·　股票池已获取 '+pools+' 个'+(partial?'，另有 '+partial+' 个部分可见':'')+
      '　·　共 '+stockRows+' 行（跨板块未去重）' : '　·　旧版榜单')
  if (!visibleBoards.length) return ''
  const max = Math.max(1,...boards.map(b=>Math.abs(b.strength)))
  return '<div class="ranks"><div class="rank"><span>排名</span><span>板块</span><span>强度</span><span>涨跌幅</span></div>'+
    visibleBoards.map((b,i)=>`<button class="rank" data-board="${i}" aria-pressed="${b.id===selectedBoard}">
      <span>${esc(b.rank)}${b.move?'<span class="move">'+esc(b.move)+'</span>':''}</span><b>${esc(b.name)}${b.interval && b.stocks?'<i class="cached" title="已保存股票池"></i>':''}<small>${esc(b.id)}</small></b>
      <span>${numberText(b.strength)}<i class="${b.strength<0?'negative':''}" style="--bar:${Math.abs(b.strength)/max*50}%"></i></span>
      ${percent(b.change_pct)}</button>`).join('')+'</div><section id="panel"></section>'
}

function poolMatches(s,q,tag) {
  return (!tag || s.rank_tag===tag || s.limit_tag===tag) &&
    [s.code,s.name,s.sector,s.categories,s.rank_tag,s.limit_tag].join(' ').toLowerCase().includes(q)
}

function stockPool(b) {
  if (b.stock_status==='unavailable_1020') return '<p class="empty">来源接口返回 1020，本次未取得股票池。<br>时间轴中的领涨股可单独查看。</p>'
  if (b.interval && !b.stocks) return '<p class="empty">'+(offline?'该板块的股票池未保存。带青色圆点的板块可离线查看。':'该时段尚未载入股票池')+'</p>'
  if (!b.stocks) return '<p class="empty">该版本未收录股票池</p>'
  const clock = value => esc(String(value).padStart(4,'0').replace(/^(\d\d)(\d\d)$/,'$1:$2'))
  const range = b.stock_window ? clock(b.stock_window.start)+' – '+clock(b.stock_window.end) : '—'
  const tags = [...new Set(b.stocks.flatMap(s=>[s.rank_tag,s.limit_tag]).filter(Boolean))]
  const note = b.stock_status==='screenshot_partial'
    ? '<p class="notice">截图仅显示部分股票 · '+(b.observed_at?esc(time(b.observed_at)):'时间未知')+' · 遮挡字段用 — 表示</p>'
    : `<div class="poolStats"><span>来源总数<b>${numberText(b.stock_total)} 只</b></span>
        <span>本地收录<b>${b.stock_total>b.stocks.length?'前 ':''}${b.stocks.length} 只</b></span>
        <span>行情时段（北京时间）<b>${range}</b></span></div>`
  return note+`<div class="filters"><input type="search" id="poolSearch" aria-label="搜索股票池" placeholder="股票名称、代码、分类或标签">
    <select id="poolTag" aria-label="筛选来源标签"><option value="">全部标签</option>${tags.map(t=>'<option>'+esc(t)+'</option>').join('')}</select>
    <output id="poolCount">${b.stocks.length} 只</output></div>
    <div class="poolScroll"><table><thead><tr><th>序号</th><th>股票</th><th>展示分类 / 来源原文</th><th>价格（元）</th><th>涨跌幅</th><th>来源标签</th></tr></thead><tbody>`+
    b.stocks.map(s=>`<tr><td>${numberText(s.rank)}${s.move?'<span class="move">'+esc(s.move)+'</span>':''}</td><td><b>${esc(s.name)}</b><small>${esc(s.code || '—')}</small></td>
      <td class="category">${esc(s.sector || '—')}${s.categories && s.categories!==s.sector?'<small>'+esc(s.categories)+'</small>':''}</td>
      <td>${numberText(s.price)}</td><td>${percent(s.change_pct)}</td>
      <td>${s.rank_tag?'<span class="rankTag">'+esc(s.rank_tag)+'</span>':''}${s.limit_tag?'<span class="limitTag">'+esc(s.limit_tag)+'</span>':''}${!s.limit_tag&&!s.rank_tag?'—':''}</td></tr>`).join('')+
    '</tbody></table></div><p class="empty" id="noStocks" hidden>本地收录的股票中没有匹配项</p>'
}

function showPool(b) {
  $('panel').insertAdjacentHTML('beforeend',stockPool(b))
  if (!$('poolSearch')) return
  const rows = $('panel').querySelectorAll('tbody tr')
  $('poolSearch').oninput = $('poolTag').onchange = () => {
    const q = $('poolSearch').value.trim().toLowerCase()
    let count = 0
    rows.forEach((row,i)=>{
      row.hidden = !poolMatches(b.stocks[i],q,$('poolTag').value)
      if (!row.hidden) count++
    })
    $('poolCount').textContent = count+' 只'
    $('noStocks').hidden = count>0
  }
}

function eventCard(e) {
  const leaders = (e.leaders || []).map(s=>`<span class="leader">${esc(s.name)} <code>${esc(s.code)}</code>${s.limit_tag?'<em>'+esc(s.limit_tag)+'</em>':''}</span>`).join('')
  return `<article class="event">
    <div class="eventTop"><time>${esc(e.date)}</time>${Number(e.is_boom)===1?'<strong>爆发</strong>':''}
      <span>强度 <b>${numberText(e.strength)}</b></span><span>涨停 <b>${numberText(e.limit_up_count)}</b> 家</span></div>
    <p>${esc(e.reason || e.title || '来源未提供正文')}</p>
    ${leaders?'<div class="leaders">领涨股 '+leaders+'</div>':''}</article>`
}

function showBoard() {
  if (replay) savedWindows()
  const b = visibleBoards.find(row=>row.id===selectedBoard) || replay?.payload.pinned
  const events = b.timeline || []
  const timeline = panelMode==='timeline'
  const poolBadge = b.stock_status==='screenshot_partial'?'部分':b.stock_status==='ok'?b.stocks.length:'未获取'
  $('panel').innerHTML = `<div class="boardTitle"><h3>${esc(b.name)}</h3><code>${esc(b.id)}</code>
    ${b.rank===null?'<span>本时段未进前 20</span>':'<span>强度 <b>'+numberText(b.strength)+'</b></span>'+percent(b.change_pct)}</div>
    <div class="subTabs"><button id="poolTab" aria-pressed="${!timeline}">股票池 · ${poolBadge}</button>
    <button id="eventsTab" aria-pressed="${timeline}">爆发原因 · ${events.length}</button></div>`
  $('eventsTab').onclick = () => {panelMode='timeline';showBoard()}
  $('poolTab').onclick = () => {panelMode='pool';showBoard()}
  if (!timeline) return showPool(b)
  if (b.interval && b.timeline) $('panel').insertAdjacentHTML('beforeend','<p class="notice">爆发原因来自整日快照，不随分时时段变化。</p>')
  if (b.interval && !b.timeline) return $('panel').insertAdjacentHTML('beforeend','<p class="notice">该日没有已存的爆发原因，分时回放仅包含行情与股票池。</p>')
  if (b.history_status==='incomplete') $('panel').insertAdjacentHTML('beforeend','<p class="notice">历史记录不完整，仅展示已核实的条目。</p>')
  if (!events.length) return $('panel').insertAdjacentHTML('beforeend','<p class="empty">'+(b.timeline?'本次没有收录时间轴条目':'该版本未收录时间轴')+'</p>')
  $('panel').insertAdjacentHTML('beforeend',`<div class="filters"><input id="eventSearch" type="search" aria-label="搜索时间轴" placeholder="日期、原因、领涨股或代码">
    <label><input type="checkbox" id="boomOnly"> 只看爆发</label><span id="total"></span></div><div id="events"></div>`)
  function filterEvents() {
    const q = $('eventSearch').value.trim().toLowerCase()
    const rows = events.filter(e=>(!$('boomOnly').checked || Number(e.is_boom)===1) &&
      [e.date,e.title,e.reason,...(e.leaders||[]).flatMap(s=>[s.name,s.code,s.limit_tag])].join(' ').toLowerCase().includes(q))
    $('total').textContent = rows.length+' 条'
    let end = 0
    function more() {
      $('moreEvents')?.remove()
      $('events').insertAdjacentHTML('beforeend',rows.slice(end,end+12).map(eventCard).join(''))
      end += 12
      if (end<rows.length) {
        $('events').insertAdjacentHTML('beforeend','<button id="moreEvents">显示更早记录</button>')
        $('moreEvents').onclick = more
      }
    }
    $('events').innerHTML = rows.length?'':'<p class="empty">没有匹配的记录</p>'
    more()
  }
  $('eventSearch').oninput = $('boomOnly').onchange = filterEvents
  filterEvents()
}
document.addEventListener('click', e=>{
  const target = e.target.closest('[data-board]')
  if (!target) return
  selectedBoard = visibleBoards[Number(target.dataset.board)].id
  document.querySelectorAll('[data-board]').forEach(el=>el.setAttribute('aria-pressed',el===target))
  showBoard()
  if (replay) { delete replay.payload.pinned; loadPool(false) }
  if (matchMedia('(max-width:1100px)').matches || $('panel').getBoundingClientRect().top < 0)
    $('panel').scrollIntoView({block:'start'})
})
document.getElementById('version').onchange = () => {
  generation++
  replay = undefined
  feedback('')
  render()
}
