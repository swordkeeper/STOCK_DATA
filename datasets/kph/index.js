import { query } from './replay.js'
import { ranking } from './boards.js'
import { fileURLToPath } from 'node:url'
import { sqliteStore } from '../../src/core/store.js'
import { required } from '../../src/core/dataset.js'

const meta = {
  id:'kph', title:'开盘红 · 板块强度与题材库', key:'YYYY-MM-DD|boards 或 YYYY-MM-DD|theme|id',
  links:[], mode:'manual', planned:'手动获取精选板块、按题材 ID 更新详情'
}
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
const directory = fileURLToPath(new URL('../../data/kph/',import.meta.url))

async function request(params,archive=false) {
  const host = archive || params.c === 'ZhiShuKLine' ? 'apphis' : params.c === 'Theme' ? 'applhb' : 'apphwshhq'
  const response = await fetch('https://' + host + '.kaipanhong.com/w1/api/index.php', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({PhoneOSNew:1, VerSion:'6.0.6', Red:1, apiv:'w45', ...params})
  })
  if (!response.ok) throw Error('开盘红 HTTP ' + response.status)
  const result = await response.json()
  if (![0,'0'].includes(result.errcode)) throw Object.assign(Error('开盘红错误 '+result.errcode),{code:String(result.errcode)})
  return result
}

function detail(data, date, id) {
  if (data.ID !== id || !Array.isArray(data.Table) || !Array.isArray(data.StockList) ||
      !data.ZT || typeof data.ZT !== 'object') throw Error('题材详情结构异常')
  required(data.Name)
  const codes = new Set(), branches = new Set()
  function stocks(rows) {
    const seen = new Set()
    return rows.map(({StockID:code,prod_name:name,Reason:reason}) => {
      required(code,name)
      if (!/^\d{6}$/.test(code) || seen.has(code)) throw Error('股票代码无效或分支内重复')
      seen.add(code)
      codes.add(code)
      return {code,name:name.trim(),reason:reason ?? '',limit_up:data.ZT[code]?.[0] === '1' ? true : null}
    })
  }
  function branch(row) {
    required(row.ID,row.Name)
    if (branches.has(row.ID)) throw Error('题材分支重复')
    branches.add(row.ID)
    return {id:row.ID,name:row.Name,stocks:stocks(row.Stocks)}
  }
  const root = stocks(data.Stocks)
  const groups = data.Table.map(({Level1,Level2}) => ({...branch(Level1),children:Level2.map(branch)}))
  const expected = new Set(data.StockList.map(s => s.StockID))
  if (!codes.size || expected.size !== codes.size || [...expected].some(code => !codes.has(code)))
    throw Error('题材股票集合不完整')
  return {date,kind:'theme',id,name:data.Name,intro:data.BriefIntro ?? '',
    updated_at:new Date(Number(data.UpdateTime)*1000).toISOString(),stock_count:codes.size,stocks:root,groups}
}

export function open(root = directory, get = request, day = today) {
  const store = sqliteStore(root,meta.id)
  return {
    ...store,
    intervals() {
      const cache = sqliteStore(root,'kph_replay')
      try { return cache.read({limit:500}).filter(r=>!r.key.includes('|1300|')) } finally { cache.close() }
    },
    query(action,args) { return query(root,get,day,this,action,args) },
    async lookup(key) {
      required(key)
      const {List,SList = []} = await get({c:'Theme',a:'InfoSearch',key:key.trim()})
      return [...List,...SList].map(({ID:id,Name:name,LName:path = []}) => {
        required(id,name)
        return {id,name,path}
      })
    },
    async sync(target) {
      const date = day(), before = store.status().cursor, rows = []
      for (const item of target === undefined ? ['boards','84','219'] : [target]) {
        if (item === 'boards') rows.push({key:date+'|boards',payload:await ranking(get,date,store.read({key:date+'|boards'})[0]?.payload.boards)})
        else {
          if (!/^[1-9]\d*$/.test(item)) throw Error('请指定 boards 或题材 ID')
          const data = await get({c:'Theme',a:'InfoGet',ID:item})
          rows.push({key:date+'|theme|'+item,payload:detail(data,date,item)})
        }
      }
      if (day() !== date) throw Error('采集跨日，请重新执行')
      const boards = rows.find(r=>r.payload.kind==='boards')?.payload.boards
      const coverage = boards && {boards:boards.length,stock_pools:boards.filter(b=>b.stock_status==='ok').length,
        stock_rows:boards.reduce((n,b)=>n+b.stocks.length,0),
        history_pages_complete:boards.filter(b=>b.history_status==='ok').length,
        stock_status:[...new Set(boards.map(b=>b.stock_status))]}
      return {coverage,...store.save({source:'kaipanhong.com',cursor:date,rows},before),keys:rows.map(r=>r.key)}
    }
  }
}

export default {meta,open}
