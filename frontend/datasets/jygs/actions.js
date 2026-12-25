async function requestData(path, count) {
  const file = location.protocol==='file:';
  const headers = {'X-Stock-Data':'manual','X-Confirm-Count':String(count)};
  if(file) {
    if (!path.startsWith('/api/lookup?')) throw Error('请从「打开韭研公社.cmd」进入批量更新页面。');
    headers['X-Local-Page'] = DATA.localPage;
  }
  let r;
  try {
    r = await fetch((file?'http://127.0.0.1:8788':'')+path,{method:'POST',headers,cache:'no-store'});
  } catch {
    throw Error('无法连接本机服务，请双击项目中的「打开韭研公社.cmd」并保留服务窗口。');
  }
  if (file && r.status === 403) throw Error('本地页面已失效，请刷新页面或打开本机服务页面。');
  const result = await r.json();
  if(!r.ok) throw Error(result.message || result.error || '本机查询失败（'+r.status+'）');
  return result;
}
async function manualUpdate() {
  if(busy) return;
  displayCoverage();
  const plan = pending;
  if(!plan.length) return;
  if(location.protocol!=='file:' && !confirm('是否联网获取 '+plan[0]+(plan.length>1?' 至 '+plan.at(-1):'')+' 的数据并写入本地数据库？共 '+plan.length+' 个交易日。')) return;
  busy = true;
  $('notice').textContent='正在更新…';
  try {
    await requestData('/api/update?mode=latest&date='+plan.at(-1),plan.length);
    location.reload();
  } catch(e) { $('notice').textContent=e.message; }
  finally { busy=false; }
}
let lookupState = null;
async function lookupDay() {
  if(busy || DAYMAP[curDate]) return;
  const date = curDate;
  busy = true;
  lookupState = {date, loading:true};
  if (!weekly) render();
  $('notice').textContent = '正在查询 '+date+'…';
  try {
    const data = await requestData('/api/lookup?date='+encodeURIComponent(date),0);
    const day = data.payload;
    if(day.date!==date) throw Error('返回日期不匹配');
    if(!day.stocks?.length) throw Error('韭研公社没有该日数据');
    const entry = {date,feed:day.feed,limit_up:day.limit_up,large_gain:day.large_gain,total:day.stocks.length,lianban:day.stocks.filter(s=>s.num).length,
      groups:day.groups.map(g=>({...g,stocks:day.stocks.filter(s=>s.group===g.name)})).sort((a,b)=>b.count-a.count)};
    if(data.persisted) {
      liveDay = null;
      DAYMAP[date] = entry;
      DATA.days = Object.values(DAYMAP).sort((a,b)=>b.date.localeCompare(a.date));
      DATA.meta = data.meta;
      displayCoverage();
      $('notice').textContent = date + (data.source==='online' ? ' 已查询并保存' : ' 已从本地读取');
    } else {
      liveDay = entry;
      const stamp = new Date(day.observed_at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
      $('notice').textContent = 'AI实时异动 · '+date+' '+stamp+(data.phase==='lunch' ? ' 午休快照' : data.phase==='after_hours' ? ' 盘后交易快照' : ' 盘中快照')+' · 未入库';
    }
    lookupState = null;
    render();
  } catch(e) {
    lookupState = {date, error:e.message};
    $('notice').textContent = date+' · '+e.message;
    if (!weekly) render();
  } finally { busy=false; }
}
