const colors = new Map()
const palette = ['#31f3d0','#ffbe49','#c59aff','#50caff','#ff7296','#b5ef61','#ff95ed','#ffe36a']
function lineColor(name) {
  if (!colors.has(name)) {
    const index = colors.size
    colors.set(name, palette[index] || 'hsl(' + Math.round(index * 137.508 % 360) + ' 93% 72%)')
  }
  return colors.get(name)
}

const strokes = [
  ['none', '<circle r="3.3"/>'],
  ['10 5', '<rect x="-3" y="-3" width="6" height="6" rx=".6"/>'],
  ['1 4', '<path d="M0 -4.4L4.4 0 0 4.4 -4.4 0Z"/>'],
  ['9 4 1 4', '<path d="M0 -4.4L4 3H-4Z"/>'],
  ['4 4', '<path d="M-4 -3H4L0 4.4Z"/>'],
  ['12 4 3 4 3 4', '<path d="M-4 0L-2 -3.5H2L4 0 2 3.5H-2Z"/>']
]
const slots = new Map()
function assignStrokes(names) {
  const used = new Set(names.map(name => slots.get(name)).filter(i => i !== undefined))
  for (const name of slots.keys()) if (!names.includes(name)) slots.delete(name)
  for (const name of names) {
    if (slots.has(name)) continue
    const slot = strokes.findIndex((_, i) => !used.has(i))
    slots.set(name, slot)
    used.add(slot)
  }
}

// 等距交易日上的单调三次插值。转折处切线水平，不跨缺口，不产生额外峰谷。
function smoothPath(points, x, y) {
  const slopes = points.map((n, i) => {
    if (n == null) return 0
    const left = points[i-1], right = points[i+1]
    if (left == null) return right == null ? 0 : right - n
    if (right == null) return n - left
    const a = n - left, b = right - n
    return a * b > 0 ? 2 * a * b / (a + b) : 0
  })
  let path = ''
  points.forEach((n, i) => {
    if (n == null) return
    const prev = points[i-1]
    if (prev == null) {
      path += `M${x(i)} ${y(n)}`
      return
    }
    const w = (x(i) - x(i-1)) / 3
    path += `C${x(i-1)+w} ${y(prev+slopes[i-1]/3)} ${x(i)-w} ${y(n-slopes[i]/3)} ${x(i)} ${y(n)}`
  })
  return path
}

function marker(shape, x, y) {
  return `<g transform="translate(${x} ${y})" fill="var(--ink)" stroke="#24374d" stroke-width="1" paint-order="stroke">${shape}</g>`
}
function swatch({dash, shape}) {
  return `<svg class="swatch" viewBox="0 0 46 14" aria-hidden="true"><path class="curve" d="M1 7H45" stroke-dasharray="${dash}"/>${marker(shape,23,7)}</svg>`
}

function trendData(days) {
  const dates = days.filter(d => d.groups || DATA.cal[d.date] === 'data')
  const totals = new Map()
  for (const {groups} of dates) {
    for (const g of groups || []) totals.set(g.name, (totals.get(g.name) || 0) + g.stocks.length)
  }
  const names = [...totals.keys()].sort((a,b) => totals.get(b) - totals.get(a))
  const values = name => dates.map(({ groups }) =>
    groups ? groups.find(g => g.name === name)?.stocks.length ?? 0 : null)
  return { dates, names, values }
}

let trend, selectedLines, solo
function focusLine(name) {
  solo = name
  document.querySelectorAll('#weeks summary').forEach(item =>
    item.classList.toggle('match', item.querySelector('span').textContent === name))
  drawTrend()
}

function prepareTrend(days) {
  trend = trendData(days)
  trend.names.forEach(lineColor)
  $('resetLines').onclick = () => {
    selectedLines = null
    focusLine(null)
  }
  $('addLine').onchange = event => {
    const name = event.target.value
    if (!name) return
    const previous = solo ? [solo] : selectedLines || trend.names.slice(0,4)
    selectedLines = [...previous, name]
    focusLine(null)
  }
}

function drawTrend() {
  const {dates, names, values} = trend
  const active = solo ? [solo] : selectedLines || names.slice(0,4)
  const options = names.filter(n => !active.includes(n))
  $('addLine').innerHTML = '<option value="">＋ 添加板块</option>' +
    options.map(n => '<option>' + esc(n) + '</option>').join('')
  $('addLine').disabled = !options.length || active.length >= 6
  $('addLine').title = '最多同时对比 6 个板块'
  $('resetLines').disabled = !solo && !selectedLines
  if (!solo) assignStrokes(active)
  const series = active.map(name => {
    const [dash, shape] = strokes[slots.get(name) ?? 0]
    return {name, color: lineColor(name), points: values(name), dash, shape}
  })
  $('lineKeys').innerHTML = series.map((s, i) =>
    `<span style="--ink:${s.color}"><button data-solo="${i}">${swatch(s)}${esc(s.name)}</button>${!solo && active.length > 1 ?
      '<button data-remove="'+i+'" aria-label="移除'+esc(s.name)+'">×</button>' : ''}</span>`).join('') +
    (solo ? '<button class="backLines">返回对比</button>' : '')
  $('lineKeys').onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.remove !== undefined) {
      selectedLines = active.filter((_,i) => i !== Number(button.dataset.remove))
      focusLine(null)
    } else focusLine(solo ? null : active[button.dataset.solo])
  }
  const plot = $('plot')
  let pinned = -1
  function highlight(index) {
    plot.querySelectorAll('.series').forEach((line,i) => {
      line.classList.toggle('muted', index >= 0 && i !== index)
      line.classList.toggle('lit', i === index)
    })
    $('lineKeys').querySelectorAll('span').forEach((el,i) => el.classList.toggle('lit', i === index))
  }
  $('lineKeys').querySelectorAll('[data-solo]').forEach((button, i) => {
    button.onpointerenter = button.onfocus = () => highlight(i)
    button.onpointerleave = button.onblur = () => highlight(pinned)
  })
  plot.onclick = plot.ondblclick = plot.onpointermove = plot.onpointerdown = plot.onpointerleave = null
  if (!series.length || !dates.some(d => d.groups)) {
    plot.innerHTML = '<div class="noDay">所选区间暂无涨停数据</div>'
    return
  }
  const width = Math.max(plot.clientWidth, dates.length * 46 + 50, 260)
  const dx = (width - 68) / Math.max(1, dates.length - 1)
  const x = i => dates.length === 1 ? width / 2 : 40 + dx * i
  const peak = Math.max(...series.flatMap(s => s.points), 1)
  const step = [1,2,3,4,5,10,15,20,25,50,100].find(v => v * 4 >= peak) || Math.ceil(peak / 4)
  const y = n => 200 - 43 * n / step
  let svg = ''
  for (let tick = 0; tick <= 4; tick++) {
    const h = y(tick * step)
    svg += `<path d="M40 ${h} H${width-28}" class="gridLine"/><text x="25" y="${h+4}" text-anchor="end">${tick*step}</text>`
  }
  dates.forEach(({date,groups}, i) => {
    svg += `<text x="${x(i)}" y="224" text-anchor="middle">${date.slice(5).replace('-','/')}</text>`
    if (!groups) svg += `<text x="${x(i)}" y="114" text-anchor="middle">无数据</text>`
  })
  let hits = '', lines = ''
  for (const [index,{color,points,dash,shape}] of series.entries()) {
    let dots = ''
    points.forEach((n,i) => {
      if (n === null) return
      dots += marker(shape, x(i), y(n))
      hits += `<circle data-line="${index}" cx="${x(i)}" cy="${y(n)}" r="8" fill="transparent"/>`
      if (series.length === 1) dots += `<text x="${x(i)}" y="${y(n)-12}" text-anchor="middle" style="fill:${color};font-weight:bold">${n}</text>`
    })
    const path = smoothPath(points,x,y)
    hits += `<path data-line="${index}" d="${path}" stroke="transparent" stroke-width="14"/>`
    lines += `<g data-line="${index}" class="series" style="--ink:${color}"><path class="curve" d="${path}" stroke-dasharray="${dash}"/>${dots}</g>`
  }
  plot.innerHTML = `<svg width="${width}" height="236" role="img" aria-label="横轴交易日，纵轴涨停家数">${svg}${hits}${lines}<path id="cursorLine" /></svg><div id="trendTip" hidden></div>`
  const hit = event => Number(event.target.closest('[data-line]')?.dataset.line ?? -1)
  plot.onclick = event => {
    const index = hit(event)
    pinned = pinned === index ? -1 : index
    highlight(pinned)
  }
  plot.ondblclick = event => {
    const index = hit(event)
    if (index >= 0) focusLine(solo ? null : series[index].name)
  }
  plot.onpointermove = plot.onpointerdown = event => {
    const hovered = hit(event)
    const current = hovered >= 0 ? hovered : pinned
    highlight(current)
    const i = Math.max(0,Math.min(dates.length-1,Math.round((event.clientX - plot.getBoundingClientRect().left - 40) / dx)))
    const tip = $('trendTip')
    tip.innerHTML = '<strong>'+dates[i].date+'</strong>' + series.map((s,j) =>
      `<div class="${j === current ? 'lit' : ''}" style="--ink:${s.color}">${swatch(s)}${esc(s.name)}<b>${s.points[i] ?? '—'}</b></div>`).join('')
    tip.hidden = false
    const scroller = plot.parentElement
    const right = scroller.scrollLeft + scroller.clientWidth
    const left = x(i) + 14 + tip.offsetWidth > right ? x(i) - tip.offsetWidth - 14 : x(i) + 14
    tip.style.left = Math.max(scroller.scrollLeft, left) + 'px'
    $('cursorLine').setAttribute('d','M'+x(i)+' 20 V200')
  }
  plot.onpointerleave = () => {
    highlight(pinned)
    $('trendTip').hidden = true
    $('cursorLine').removeAttribute('d')
  }
}

const plotObserver = new ResizeObserver(() => {
  if (!weekly || !trend) return
  if ($('weeks').clientWidth !== dayWidth) renderDays()
  else drawTrend()
})
plotObserver.observe(document.getElementById('plot'))

