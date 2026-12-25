if (location.protocol==='file:') {
  const tips = document.createElement('p')
  tips.className='offline'
  tips.textContent='离线预览 · 双击「打开大红球.cmd」查询本地归档'
  document.querySelector('header').append(tips)
  for (const a of document.querySelectorAll('a[href^="chart.html?date="]')) {
    a.href='http://127.0.0.1:8787/dhq/output/'+a.getAttribute('href')
  }
  const back=document.querySelector('h3 a')
  if(back){back.href='index.html';back.textContent='返回入库概览'}
  const tab=document.querySelector('.tabs a:nth-child(2)')
  tab.textContent='分时大单 · 示例'
}
const input = document.getElementById('minimum')
if(input) {
  const buttons=document.querySelectorAll('.filters button')
  const info=document.getElementById('dotInfo')
  const initial=info.textContent
  const dots=new Map([...document.querySelectorAll('.plot a')].map(a=>[a.getAttribute('href').slice(1),a]))
  const rows=document.querySelectorAll('tr[data-side]')
  let side='全部'
  function filter() {
    let count=0, located=0
    const min=Math.max(0,input.valueAsNumber||0)*10000
    for(const row of rows) {
      const show=(side==='全部'||row.dataset.side===side) && Number(row.dataset.value)>=min
      row.hidden=!show
      if(show) count++
      const dot=dots.get(row.id)
      if(dot) {
        dot.style.display=show?'':'none'
        if(show) located++
      }
    }
    document.getElementById('shown').textContent='显示 '+count+' / '+rows.length+' 笔'
    info.textContent=initial.replace(/^已定位 [0-9]+ \/ [0-9]+/,'已定位 '+located+' / '+count)
  }
  buttons.forEach(button=>button.onclick=()=>{
    side=button.textContent
    buttons.forEach(b=>b.setAttribute('aria-pressed',b===button))
    filter()
  })
  input.oninput=filter
  for(const [id,dot] of dots) {
    const row=document.getElementById(id)
    const text=dot.querySelector('title').textContent
    dot.onpointerenter=row.onpointerenter=()=>{info.textContent=text;dot.classList.add('active');row.classList.add('active')}
    dot.onpointerleave=row.onpointerleave=()=>{dot.classList.remove('active');row.classList.remove('active');filter()}
  }
  filter()
}
