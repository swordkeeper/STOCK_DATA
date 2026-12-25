import { DatabaseSync } from 'node:sqlite'
import { existsSync, rmdirSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'

const home = fileURLToPath(new URL('../../data/dhq/', import.meta.url))
const skill = fileURLToPath(new URL('../../.agents/skills/dhq/', import.meta.url))
const meta = {id:'dhq', title:'大红球', key:'YYYY-MM-DD|code', links:['trade_date','code'], mode:'manual', planned:'北京时间 15:30 后手动归档当天数据'}

async function collect(dir, date) {
  const bundled = join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe')
  const python = process.env.DHQ_PYTHON || (existsSync(bundled) ? bundled : 'python')
  console.error('正在采集 '+date+' 全市场大单，预计需 45–50 分钟，请保持窗口打开。')
  const {stdout} = await promisify(execFile)(python,[join(skill,'scripts/bigorder.py'),'scheduled','--date',date],
    {env:{...process.env,PYTHONUTF8:'1',BIGORDER_DATA_DIR:dir},maxBuffer:8*1024*1024})
  const result = JSON.parse(stdout)
  if (result.status !== 'ok' && !result.meta?.complete) throw Error(result.reason || '采集未完成')
}

export function open(root=home) {
  mkdirSync(root,{recursive:true})
  const db = new DatabaseSync(join(root,'dhq.sqlite'))
  db.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS snapshots(
      revision INTEGER PRIMARY KEY, day TEXT, code TEXT, captured TEXT, raw TEXT, orders INTEGER, current INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS latest ON snapshots(day,code) WHERE current=1;
    CREATE INDEX IF NOT EXISTS counts ON snapshots(day,orders,code) WHERE current=1;
    CREATE TABLE IF NOT EXISTS batches(day TEXT PRIMARY KEY, failed INTEGER, imported TEXT);
  `)
  const archive = join(root,'raw')
  function importDay(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0,10)!==day) throw Error('归档日期无效')
    const dir = join(archive,day)
    const batch = JSON.parse(readFileSync(join(dir,'_meta.json'),'utf8'))
    const files = readdirSync(dir).filter(f=>/^\d{6}\.json$/.test(f))
    if (![batch.success,batch.failed,batch.empty,batch.pool].every(n=>Number.isInteger(n)&&n>=0) ||
        batch.date!==day || batch.complete!==true || batch.sample || !files.length ||
        files.length!==batch.success ||
        batch.attempted!==batch.pool || batch.success+batch.empty+batch.failed!==batch.pool)
      throw Error('归档未完成或文件数不符')
    const same = db.prepare('SELECT 1 FROM snapshots WHERE day=? AND code=? AND current=1 AND raw=?')
    const retire = db.prepare('UPDATE snapshots SET current=0 WHERE day=? AND code=? AND current=1')
    const insert = db.prepare('INSERT INTO snapshots(day,code,captured,raw,orders,current) VALUES(?,?,?,?,?,1)')
    const now = new Date().toISOString()
    let changed = 0
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const file of files) {
        const code = file.slice(0,6)
        const raw = readFileSync(join(dir,file),'utf8')
        if (same.get(day,code,raw)) continue
        const d = JSON.parse(raw)
        if (String(d.errorcode??0)!=='0' || !Array.isArray(d.list) ||
            !d.list.every(x=>x && typeof x==='object' && !Array.isArray(x)) ||
            !Array.isArray(d.pricechange) || !d.pricechange.length ||
            !d.pricechange.every(p=>String(p?.['1']).startsWith(day.replaceAll('-','')) &&
              /^\d{8}(09[3-5]\d|10[0-5]\d|11([0-2]\d|30)|1[34][0-5]\d|1500)$/.test(p['1']) &&
              ['string','number'].includes(typeof p['2525646']) && String(p['2525646']).trim()!=='' && Number.isFinite(Number(p['2525646']))))
          throw Error(file+' 日期或字段异常')
        retire.run(day,code)
        insert.run(day,code,now,raw,d.list.length)
        changed++
      }
      db.prepare('INSERT OR REPLACE INTO batches VALUES(?,?,?)').run(day,batch.failed,now)
      db.exec('COMMIT')
      return {day,changed,stocks:files.length,failed:batch.failed}
    } catch(e) { db.exec('ROLLBACK'); throw e }
  }
  return {
    async sync(day) {
      if (day) return importDay(day)
      const bj = new Date(Date.now()+8*3600000).toISOString()
      if (bj.slice(11,16)<'15:30') throw Error('请在北京时间 15:30 后手动归档')
      const today = bj.slice(0,10)
      const lock = join(root,'collect.lock')
      try { mkdirSync(lock) } catch (e) {
        if (e.code==='EEXIST') throw Error('已有采集任务或上次中断，请检查 collect.lock')
        throw e
      }
      try {
        if (!existsSync(join(archive,today,'_meta.json'))) await collect(archive,today)
        return importDay(today)
      } finally { rmdirSync(lock) }
    },
    status() {
      const daily = db.prepare(`SELECT day, count(*) stocks, sum(orders) orders, failed, imported
        FROM snapshots JOIN batches USING(day) WHERE current=1 GROUP BY day ORDER BY day DESC`).all()
      return {days:daily.length,orders:daily.reduce((s,d)=>s+d.orders,0),daily}
    },
    query(action,{day}) {
      if (action!=='codes') throw Error('未知操作')
      return db.prepare('SELECT code,orders FROM snapshots WHERE current=1 AND day=? ORDER BY orders DESC,code').all(day)
    },
    read({key,history=false,limit=50}={}) {
      if (!Number.isInteger(limit)||limit<1||limit>500) throw Error('limit 无效')
      const args = key===undefined ? [] : String(key).split('|')
      if (key!==undefined && args.length!==2) return []
      return db.prepare(`SELECT revision,day||'|'||code AS key,captured,current,raw FROM snapshots
        WHERE 1 ${history?'':'AND current=1'} ${args.length?'AND day=? AND code=?':''}
        ORDER BY revision DESC LIMIT ?`).all(...args,limit)
        .map(({raw,...row})=>({...row,source:'10jqka/mainMonitorDetail',payload:JSON.parse(raw)}))
    },
    close:()=>db.close()
  }
}
export default {meta,open}
