let weekly = false
let requestedDays = 8
const calendarDates = Object.keys(DATA.cal).sort()

function changeView(showWeeks) {
  weekly = showWeeks
  $('daily').hidden = weekly
  $('weekly').hidden = $('weekOptions').hidden = !weekly
  $('dailyTab').setAttribute('aria-pressed', !weekly)
  $('weeklyTab').setAttribute('aria-pressed', weekly)
  $('viewHint').textContent = weekly
    ? '点击板块展开涨停股并高亮同名板块，点击日期返回当日复盘'
    : '异动复盘　·　点击股票名称查看原文'
  render()
}

// 用交易日历补出区间内缺失的交易日，避免把缺数据当成休市。
function tradingWindow(dates, end, count) {
  const last = dates.indexOf(end)
  if (last < 0) return [end]
  const start = Math.max(0, last - count + 1)
  return dates.slice(start, start + count)
}

let dayLimit = 1
let visibleDays = 1
let dayWidth = 0
function zoomDays(delta) {
  const next = Math.max(Math.min(2, dayLimit), Math.min(dayLimit, visibleDays + delta))
  if (next === visibleDays) return false
  requestedDays = next
  renderDays()
  return true
}

function openDaily(date) {
  curDate = date
  $('query').value = $('sector').value = ''
  changeView(false)
}

function rankedGroups(day) {
  return day.groups.map(group => {
    const stocks = new Map()
    for (const stock of group.stocks) {
      if (stock.code && stock.time?.trim()) stocks.set(stock.code, stock)
    }
    return { name: group.name, stocks: [...stocks.values()] }
  }).filter(group => group.stocks.length)
    .sort((a, b) => b.stocks.length - a.stocks.length)
}

function groupCard(group, max) {
  const count = group.stocks.length
  return `<details class="weekGroup">
    <summary title="${esc(group.name)}" style="--ink:${lineColor(group.name)};--share:${100 * count / max}%"><span>${esc(group.name)}</span><b>${count}</b></summary>
    <ul>${group.stocks.map(s => `<li>${esc(s.name)}</li>`).join('')}</ul>
  </details>`
}

function dayCard({ date, groups }, max) {
  const label = date.slice(5).replace('-', '/') + '<small>' + weekdayOf(date) + '</small>'
  const status = date > TODAY_ISO ? '尚未到来' : DATA.cal[date] === 'data' ? '未收录'
    : !calendarDates.length || date < calendarDates[0] || date > calendarDates.at(-1) ? '日历未覆盖' : '休市'
  return `<article class="weekDay ${date === curDate ? 'chosen' : ''}">
    <button class="dayLink" data-date="${date}" ${groups ? '' : 'disabled'}>${label}</button>
    ${temporary?.date === date && !DAYMAP[date] ? '<small>临时查询</small>' : ''}
    ${groups?.length ? groups.map(g => groupCard(g, max)).join('')
      : '<div class="noDay">' + (groups ? '无涨停记录' : status) + '</div>'}
  </article>`
}

function renderDays() {
  const root = $('weeks')
  const first = DATA.days.at(-1)?.date || curDate
  const last = DATA.days[0]?.date || curDate
  const dates = [...new Set([...calendarDates, ...Object.keys(DAYMAP), curDate])].sort()
    .filter(d => (d >= first || d >= curDate) && (d <= last || d <= curDate))
  dayWidth = root.clientWidth
  dayLimit = Math.min(dates.length, Math.max(2, Math.floor(dayWidth / 62)))
  const shown = tradingWindow(dates, curDate, Math.min(requestedDays, dayLimit))
  visibleDays = shown.length
  $('dayCount').value = shown.length + ' 天'
  $('fewerDays').disabled = shown.length <= 2
  $('moreDays').disabled = shown.length >= dayLimit
  $('curDateTxt').textContent = shown[0] + ' 至 ' + shown.at(-1)
  $('prev').disabled = shown[0] <= first
  $('next').disabled = shown.at(-1) >= last
  const days = shown.map(date => {
    const day = DAYMAP[date] || (temporary?.date === date ? temporary : null)
    return { date, groups: day ? rankedGroups(day) : null }
  })
  const max = Math.max(1, ...days.map(d => d.groups?.[0]?.stocks.length || 0))
  const key = el => el.closest('article').querySelector('button').dataset.date + el.querySelector('summary span').textContent
  const opened = new Set([...root.querySelectorAll('details[open]')].map(key))
  root.onwheel = scrollDays
  prepareTrend(days)
  root.style.setProperty('--days', days.length)
  root.innerHTML = days.map(day => dayCard(day, max)).join('')
  if (opened.size) root.querySelectorAll('details').forEach(el => el.open = opened.has(key(el)))
  focusLine(solo || null)
  root.onclick = event => {
    const link = event.target.closest('.dayLink')
    if (link) return openDaily(link.dataset.date)
    const summary = event.target.closest('summary')
    if (!summary) return
    const name = summary.parentElement.open ? null : summary.querySelector('span').textContent
    focusLine(name)
  }
}

function moveDays(direction) {
  if ($(direction < 0 ? 'prev' : 'next').disabled) return
  const dates = [...document.querySelectorAll('#weeks .dayLink')].map(b => b.dataset.date)
  const next = direction < 0 ? dates.at(-2) : calendarDates.find(d => d > dates.at(-1))
  if (next) pick(null, next)
}

let wheelDistance = 0
let lastWheel = 0
function scrollDays(event) {
  if (event.ctrlKey || event.metaKey) return
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
  const delta = horizontal ? event.deltaX : event.deltaY
  if (!delta) return
  const pan = horizontal || event.shiftKey
  const control = pan ? (delta < 0 ? 'prev' : 'next') : (delta < 0 ? 'fewerDays' : 'moreDays')
  if ($(control).disabled) return
  event.preventDefault()
  if (event.timeStamp - lastWheel > 200 || wheelDistance * delta < 0) wheelDistance = 0
  lastWheel = event.timeStamp
  wheelDistance += delta * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 100 : 1)
  if (Math.abs(wheelDistance) < 50) return
  wheelDistance = 0
  if (pan) moveDays(Math.sign(delta))
  else zoomDays(Math.sign(delta))
}
