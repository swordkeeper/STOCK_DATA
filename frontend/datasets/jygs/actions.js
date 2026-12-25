async function requestData(path, count) {
  if(location.protocol==='file:') throw Error('请双击项目目录中的「打开韭研公社.cmd」，在打开的网页上操作。')
  const r = await fetch(path,{method:'POST',headers:{'X-Stock-Data':'manual','X-Confirm-Count':String(count)}});
  const result = await r.json();
  if(!r.ok) throw Error(result.message || '操作失败');
  return result;
}
async function manualUpdate(one=false) {
  if(busy) return;
  const plan = one ? [curDate] : pending;
  if(!plan.length) return;
  if(location.protocol!=='file:' && !confirm('是否联网获取 '+plan[0]+(plan.length>1?' 至 '+plan.at(-1):'')+' 的数据并写入本地数据库？共 '+plan.length+' 个交易日。')) return;
  busy = true;
  $('notice').textContent='正在更新…';
  try {
    await requestData('/api/update?mode='+(one?'day':'latest')+'&date='+plan.at(-1),plan.length);
    location.reload();
  } catch(e) { $('notice').textContent=e.message; }
  finally { busy=false; }
}
async function lookupDay() {
  if(busy) return;
  busy = true;
  $('notice').textContent='正在临时查询…';
  try {
    const data = await requestData('/api/lookup?date='+curDate,0);
    const day = data.payload;
    temporary = {date:day.date,total:day.stocks.length,lianban:day.stocks.filter(s=>s.num).length,
      groups:day.groups.map(g=>({...g,stocks:day.stocks.filter(s=>s.group===g.name)}))};
    $('notice').textContent='';
    render();
  } catch(e) { $('notice').textContent=e.message; }
  finally { busy=false; }
}
