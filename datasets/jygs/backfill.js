import J from '../../.agents/skills/jygs/scripts/lib/jygs.js'
import paths from '../../.agents/skills/jygs/scripts/lib/paths.js'
import { setTimeout as sleep } from 'node:timers/promises'

export function dates(end, count) {
  if (!Number.isInteger(count) || count < 1) throw Error('交易日数无效')
  const holidays = {2026: ['0101','0102','0216','0217','0218','0219','0220','0223','0406','0501','0504','0505','0619','0925','1001','1002','1005','1006','1007'],
    2027: ['0101','0205','0208','0209','0210','0211','0212','0405','0503','0504','0505','0609','0915','1001','1004','1005','1006','1007']}

  const result = []
  for (let day = new Date(end); result.length < count; day.setUTCDate(day.getUTCDate()-1)) {
    const iso = day.toISOString().slice(0,10)
    const closed = holidays[day.getUTCFullYear()]
    if (!closed) throw Error('请更新交易日历')
    if ([0,6].includes(day.getUTCDay()) || closed.includes(iso.slice(5).replace('-',''))) continue
    result.push(iso)
  }
  return result
}

export async function collect(days, accept) {
  paths.ensureDirs()
  const missing = []
  let session, renewed = false
  async function login() {
    if (renewed || !await J.autoLogin({quiet:true})) throw Error('登录失败')
    renewed = true
  }
  try {
    for (const date of days) {
      if (!session) {
        if (!J.hasState()) await login()
        session = await J.open()
      }
      let result
      try {
        result = await J.fetchDays(session,[date])
      } catch(e) {
        if (e.code !== 'JYGS_NO_LOGIN') throw e
        await session.close()
        await login()
        session = await J.open()
        result = await J.fetchDays(session,[date])
      }
      const day = result[date]
      if (day.error) throw Error(date + ' ' + day.error)
      if (!day.stocks.length || !day.groups.length) {
        missing.push(date)

        if (missing.length >= 4) throw Error('多个日期无数据，暂停核查')
      } else {
        accept(day)
        await session.ctx.storageState({path:J.STATE})
      }
      await sleep(450)
    }
  } finally { await session?.close() }
  if (missing.length) throw Object.assign(Error('韭研公社没有该日数据 ' + missing.join(',')), {status:404})
}

