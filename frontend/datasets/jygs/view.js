const DAYMAP = {};
DATA.days.forEach(function (d) { DAYMAP[d.date] = d; });
const WD = ['一', '二', '三', '四', '五', '六', '日'];
function pad(n) { return n < 10 ? '0' + n : '' + n; }
function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
let TODAY_ISO, expected, available, pending, liveDay = null;
function refreshClock() {
  const clock = new Date(Date.now()+28800000);
  TODAY_ISO = clock.toISOString().slice(0,10);
  if(clock.getUTCHours()*60+clock.getUTCMinutes()<930) clock.setUTCDate(clock.getUTCDate()-1);
  const cutoff = clock.toISOString().slice(0,10);
  available = Object.keys(DATA.cal).filter(date=>date<=cutoff);
  expected = cutoff>'2027-12-31' ? null : available.at(-1);
}
function pageDay(date) {
  return liveDay?.date === date ? liveDay : DAYMAP[date];
}
function queryToday() {
  if (busy) return;
  displayCoverage();
  if (weekly) changeView(false);
  pick(null,TODAY_ISO);
  if (!DAYMAP[TODAY_ISO]) lookupDay();
}

let curDate = DATA.focusDate;
if (!curDate) curDate = (DATA.days[0] || {}).date || TODAY_ISO;
let calMonth = curDate.slice(0, 7);
let allClosed = false;
let busy = false;

let full = false;
const $ = id => document.getElementById(id);
function displayCoverage() {
  refreshClock();
  pending = !expected ? [] : DATA.meta.latest ? available.filter(date=>date>DATA.meta.latest) : [expected];
$('coverage').textContent = DATA.days.length + ' 个交易日 · '+DATA.meta.stocks.toLocaleString('en-US')+' 条异动';
const meta = DATA.meta;
$('period').textContent = meta.first ? meta.first+' 至 '+meta.latest : '暂无数据';
const stamp = meta.last_write ? new Date(meta.last_write).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}) : '无';
$('fresh').textContent = (!expected ? '交易日历未覆盖当前日期' : pending.length ? '待更新 '+pending.length+' 个交易日' : '已覆盖至 '+expected)+
  (meta.gaps.length ? '　·　区间内缺失 '+meta.gaps.length+' 日' : '')+'　·　最后入库 '+stamp+'（北京时间）';
$('update').hidden = !pending.length;
}
displayCoverage();
function stepDay(delta) {
  if (weekly) return moveDays(-delta);
  const list = DATA.days.filter(d=>delta>0 ? d.date<curDate : d.date>curDate);
  const d = delta>0 ? list[0] : list.at(-1);
  if (d) pick(null,d.date);
}
const analysisObserver = new ResizeObserver(entries => {
  for (const {target} of entries) {
    if (!target.clientHeight) continue;
    const button = target.nextElementSibling;
    button.hidden = !target.classList.contains('complete') && target.scrollHeight <= target.clientHeight;
  }
});
function toggleArticle(button) {
  const complete = button.previousElementSibling.classList.toggle('complete');
  button.textContent = complete ? '收起全文' : '展开全文';
  button.setAttribute('aria-expanded', complete);
}
function setAnalysis(button, open) {
  button.setAttribute('aria-expanded', open);
  $(button.getAttribute('aria-controls')).hidden = !open;
}
function toggleText() {
  full = $('textBtn').textContent === '展开解析';
  document.querySelectorAll('.analysisToggle').forEach(button => setAnalysis(button, full));
  $('textBtn').textContent = full ? '收起解析' : '展开解析';
}


function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function monthTitle(m) { const p = m.split('-'); return p[0] + '年' + Number(p[1]) + '月'; }
function daysInMonth(m) { const p = m.split('-').map(Number); return new Date(p[0], p[1], 0).getDate(); }
function firstOffset(m) { const p = m.split('-').map(Number); const w = new Date(p[0], p[1] - 1, 1).getDay(); return (w + 6) % 7; }
function shiftMonth(m, d) { const p = m.split('-').map(Number); const t = new Date(p[0], p[1] - 1 + d, 1); return t.getFullYear() + '-' + pad(t.getMonth() + 1); }
function weekdayOf(iso) { const d = new Date(iso + 'T12:00:00'); return '周' + ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]; }

// 日历可自由切换年月：没有记录的日子按「周末/暂无数据」显示，点选后即可补抓
function isWeekendIso(iso) {
  const w = new Date(iso + 'T12:00:00').getDay();
  return w === 0 || w === 6;
}

// ---- 日历 ----
function togglePop(e) {
  displayCoverage();
  if (e) e.stopPropagation();
  const pop = document.getElementById('pop');
  if (pop.classList.contains('hide')) {
    calMonth = curDate.slice(0, 7);
    renderPop();
    pop.classList.remove('hide');
  } else pop.classList.add('hide');
}
document.addEventListener('click', function (e) {
  if (!e.target.closest('.datewrap')) document.getElementById('pop').classList.add('hide');
});

// 四态：local=本地已抓 / trading=交易日但本地没抓（可点选获取）/ nontrading=非交易日 / future=未来
function statusOf(iso) {
  if (DAYMAP[iso]) return 'local';
  if (iso > TODAY_ISO) return 'future';
  const s = DATA.cal[iso];
  if (s === 'nontrading') return 'nontrading';
  if (s === 'data') return 'trading';
  if (iso >= '2026-01-01' && iso <= '2027-12-31') return 'nontrading';
  // 缓存里没有：周末直接判非交易日，其余视为「可获取」
  return isWeekendIso(iso) ? 'nontrading' : 'trading';
}
function renderPop() {
  let h = '<div class="calhead">'
    + '<button onclick="navYear(-1,event)" title="上一年">«</button>'
    + '<button onclick="navMonth(-1,event)" title="上个月">‹</button>'
    + '<div class="m">' + monthTitle(calMonth) + '</div>'
    + '<button onclick="navMonth(1,event)" title="下个月">›</button>'
    + '<button onclick="navYear(1,event)" title="下一年">»</button>'
    + '</div><div class="calgrid">'
    + WD.map(function (w) { return '<div class="wd">' + w + '</div>'; }).join('') + '</div>';

  const off = firstOffset(calMonth), total = daysInMonth(calMonth);
  let g = '<div class="calgrid">';
  for (let i = 0; i < off; i++) g += '<div></div>';
  for (let d = 1; d <= total; d++) {
    const iso = calMonth + '-' + pad(d);
    const st = statusOf(iso);
    let cls = 'cd', dis = '', act = '', tip = '';
    if (st === 'local') { cls += ' ok has'; act = ' onclick="pick(event,&quot;' + iso + '&quot;)"'; tip = '已抓取'; }
    else if (st === 'future') { cls += ' nt'; dis = ' disabled'; tip = '未来日期'; }
    else if (st === 'nontrading') { cls += ' nt'; dis = ' disabled'; tip = '非交易日'; }
    else { cls += ' nd'; act = ' onclick="pick(event,&quot;' + iso + '&quot;)"'; tip = '点击查询，当日盘后交易结束前只显示快照'; }
    if (iso === curDate) cls += ' sel';
    if (iso === TODAY_ISO) cls += ' today';
    g += '<button class="' + cls + '"' + dis + act + ' title="' + tip + '">' + d + '</button>';
  }
  g += '</div>';
  h += g;
  h += '<div class="legend">'
     + '<span><i style="background:#4a86e8"></i>已抓取</span>'
     + '<span><i style="background:#59636f"></i>未收录 · 点击查询</span>'
     + '<span><i style="background:#2f3742"></i>非交易日</span></div>';
  document.getElementById('pop').innerHTML = h;
}
function navMonth(d, e) {
  if (e) e.stopPropagation();
  calMonth = shiftMonth(calMonth, d);
  renderPop();
}
function navYear(d, e) {
  if (e) e.stopPropagation();
  calMonth = (Number(calMonth.slice(0, 4)) + d) + '-' + calMonth.slice(5);
  renderPop();
}
function pick(e, iso) {
  if (e) e.stopPropagation();
  if (busy) return;
  $('notice').textContent='';
  lookupState = null;
  liveDay = null;
  curDate = iso;
  $('query').value = '';
  $('sector').value = '';
  document.getElementById('pop').classList.add('hide');
  render();
  if(e && !DAYMAP[iso]) lookupDay();
}

// ---- 主体 ----
function toggleAll() {
  allClosed = !allClosed;
  document.querySelectorAll('.grp').forEach(function (g) { g.classList.toggle('closed', allClosed); });
  document.getElementById('btnAll').textContent = allClosed ? '一键展开' : '一键收起';
}
function toggleGrp(el) { el.parentNode.classList.toggle('closed'); }

function render() {
  if (weekly) return renderDays();
  const d = pageDay(curDate);
  const ai = d?.feed === 'ai_live';
  $('stat').parentElement.hidden = !d;
  $('curDateTxt').textContent = curDate + ' ' + weekdayOf(curDate);
  $('prev').disabled = !DATA.days.some(x=>x.date < curDate);
  $('next').disabled = !DATA.days.some(x=>x.date > curDate);
  document.querySelector('.toolbar').hidden = !d;
  document.querySelector('.toolbar').style.display = d ? 'flex' : 'none';
  const series = DATA.days.filter(x=>x.date <= curDate).slice(0,20).reverse();
  const max = Math.max(...series.map(x=>x.total));
  $('stat').innerHTML = d ? '<section>异动分类<b>'+d.groups.length+'</b></section><section>异动个股<b>'+d.total+'</b></section>'
    + (ai ? '<section>涨停 / 大涨<em>'+d.limit_up+' / '+d.large_gain+'</em></section>' : '<section>连板个股<em>'+d.lianban+'</em></section>')
    + '<aside class="spark">异动个股数 · 近 '+series.length+' 个收录日<div>'+series.map(x=>'<i title="'+x.date+' · '+x.total+' 只" style="height:'+Math.round(100*x.total/max)+'%"></i>').join('')+'</div></aside>' : '暂无异动数据';
  const selected = $('sector').value;
  const q = $('query').value.trim().toLowerCase();
  if (d) {
    $('sector').innerHTML = '<option value="">全部题材</option>'+d.groups.map(g=>'<option>'+esc(g.name)+'</option>').join('');
    $('sector').value = selected;
  }
  if (!d) {
    const state = lookupState?.date === curDate ? lookupState : null;
    const message = state?.loading ? '正在向韭研公社查询，请稍候…' :
      state?.error || '本地尚未收录，点击下方按钮查询该日。';
    document.getElementById('main').innerHTML =
      '<div class="empty">'
      + '<div class="etitle">' + curDate + ' ' + weekdayOf(curDate) + '</div>'
      + '<div class="edesc">' + esc(message) + '</div>'
      + (state?.loading ? '' : '<button class="btn" id="retryLookup" onclick="lookupDay()">'+(state?.error ? '重试' : '查询当日数据')+'</button>')
      + (state?.error && location.protocol === 'file:' ? ' <a class="btn" href="http://127.0.0.1:8788/">打开本机查询页</a>' : '')
      + '</div>';
    document.getElementById('btnAll').style.display = 'none';
    return;
  }
  document.getElementById('btnAll').style.display = '';
  let h = '';
  let analysisIndex = 0;
  const expanded = full || Boolean(q);
  $('textBtn').textContent = expanded ? '收起解析' : '展开解析';
  for (const g of d.groups) {
    if(selected && selected !== g.name) continue;
    const matches = g.stocks.filter(s=>[s.name,s.code,s.sector,s.expound,g.name,g.reason].join(' ').toLowerCase().includes(q));
    if(!matches.length) continue;
    const isST = /ST/.test(g.name);
    h += '<div class="grp' + (isST ? ' st' : '') + (allClosed ? ' closed' : '') + '">'
      + '<div class="grp-h" onclick="toggleGrp(this)">'
      + '<span class="caret">⌄</span>'
      + '<span class="nm">' + esc(g.name) + '</span><span class="ct">' + matches.length + '</span>'
      + '<span class="reason">' + (g.reason ? esc(g.reason) : '') + '</span></div>'
      + '<div class="stocks"><table><tr><th>股票名称</th><th>代码</th><th class="num">' + (ai ? '异动类型' : '最新价') + '</th>'
      + '<th class="num">涨跌幅</th><th class="num">涨停时间</th><th>连板</th><th style="width:46%">解析</th></tr>';
    for (const s of matches) {
      const zdf = parseFloat(s.zdf);
      const [headline,...body] = s.expound.trim().split('\n');
      const content = body.join('\n').trim() || (headline.length > 30 ? headline : '');
      const id = 'analysis-' + analysisIndex++;
      const detail = content
        ? `<button class="analysisToggle" title="${esc(headline)}" aria-expanded="${expanded}" aria-controls="${id}"
             onclick="setAnalysis(this,this.getAttribute('aria-expanded')!=='true')">${esc(headline)}</button>`
        : esc(headline);
      h += '<tr><td><div class="stock-nm">'
        + (s.articleId ? '<a href="https://www.jiuyangongshe.com/a/' + encodeURIComponent(s.articleId) + '" target="_blank">' + esc(s.name) + '</a>' : esc(s.name))
        + '</div></td><td class="stock-cd">' + esc(s.code) + '</td>'
        + '<td class="num">' + (ai ? (s.movement==='limit_up' ? '涨停' : '大涨') : esc(s.price)) + '</td>'
        + '<td class="num' + (zdf > 0 ? ' up' : zdf < 0 ? ' down' : '') + '">' + (s.zdf ? esc(s.zdf) + '%' : '') + '</td>'
        + '<td class="num">' + esc(s.time || '—') + '</td>'
        + '<td>' + (s.num ? '<span class="tag">' + esc(s.num) + '</span>' : '') + '</td>'
        + '<td class="expound">' + detail + '</td></tr>';
      if (content) h += `<tr class="analysisRow" id="${id}" ${expanded ? '' : 'hidden'}>
        <td colspan="7"><div class="analysisBody" id="${id}-text" aria-label="${esc(s.name)}解析">${esc(content)}</div>
        <button class="articleMore" hidden aria-expanded="false" aria-controls="${id}-text" onclick="toggleArticle(this)">展开全文</button></td></tr>`;
    }
    h += '</table></div></div>';
  }
  analysisObserver.disconnect();
  document.getElementById('main').innerHTML = h || '<div class="empty">当日没有匹配的记录</div>';
  document.querySelectorAll('.analysisBody').forEach(body => analysisObserver.observe(body));
  document.getElementById('btnAll').textContent = allClosed ? '一键展开' : '一键收起';
}
render();
