import J from '../../.agents/skills/jygs/scripts/lib/jygs.js'

const pageUrl = 'https://www.jiuyangongshe.com/action'
const error = (status,message)=>Object.assign(Error(message),{status})

// Read only the visible AI tab. Do not open paid reports or use the historical feed.
async function readPage(page) {
  const box = page.locator('.transaction-box.yd-box').first()
  const tab = box.locator('.ai-feature-tab')
  await tab.waitFor({state:'visible',timeout:15000})
  if (!await tab.evaluate(el=>el.classList.contains('is-active'))) await tab.click()
  const list = box.locator('.ai-anomaly-list')
  await list.waitFor({state:'visible',timeout:10000})
  try {
    await list.locator('.ai-stock').first().waitFor({state:'visible',timeout:8000})
  } catch {
    const message = await list.innerText()
    if (/查阅次数|达到上限/.test(message)) throw error(429,'AI实时异动当日查阅额度已用完')
    if (/暂无|没有数据|涨停\s*0\s*·\s*大涨\s*0/.test(message)) throw error(404,'AI实时异动暂无当日数据')
    throw error(502,'AI实时异动未加载，请检查登录或页面状态')
  }
  return box.evaluate(root=>{
    const text = (el,selector)=>el.querySelector(selector)?.innerText.trim() || ''
    const content = root.querySelector('.ai-anomaly-list')
    return {
      label: root.querySelector('.date-box input')?.value,
      heading: text(content,'.ai-list-heading'),
      sections: Array.from(content.querySelectorAll('.ai-sector-section'),section=>({
        name:text(section,'.ai-sector-heading strong'),
        heading:text(section,'.ai-sector-heading small'),
        reason:text(section,'.ai-sector-reason'),
        rows:Array.from(section.querySelectorAll('.ai-stock'),stock=>({
          name:text(stock,'.ai-stock-name'), symbol:text(stock,'.ai-stock-code'),
          boards:text(stock,'.ai-stock-boards'), change:text(stock,'.ai-stock-change'),
          sector:text(stock,'.ai-stock-sector'), time:text(stock,'.ai-stock-time'),
          summary:text(stock,'.ai-stock-summary')
        }))
      }))
    }
  })
}

function totals(heading) {
  const match = /涨停\s*(\d+)\s*·\s*大涨\s*(\d+)/.exec(heading)
  if (!match) throw error(502,'AI实时异动统计格式异常')
  return {limit_up:Number(match[1]),large_gain:Number(match[2])}
}

export function parseLive(date, snapshot) {
  const md = /^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日$/.exec(snapshot.label)
  if (!md || (md[1] && md[1]!==date.slice(0,4)) ||
      +md[2]!==+date.slice(5,7) || +md[3]!==+date.slice(8))
    throw error(502,'AI实时异动页面日期与请求不一致')
  const groups = [], stocks = []
  const total = totals(snapshot.heading)
  for (const section of snapshot.sections) {
    const counts = totals(section.heading)
    const codes = new Set()
    let limits = 0
    for (const row of section.rows) {
      const symbol = /^(SH|SZ|BJ)(\d{6})$/.exec(row.symbol)
      if (!symbol || !row.name || !section.name || codes.has(row.symbol))
        throw error(502,'AI实时异动个股信息不完整或重复')
      codes.add(row.symbol)
      const time = row.time.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || ''
      if (time) limits++
      stocks.push({
        code:symbol[2], market:symbol[1], name:row.name, group:section.name,
        sector:row.sector, movement:time?'limit_up':'large_gain',
        price:'', zdf:row.change.replace(/^\+/,'').replace(/%$/,''),
        time, num:row.boards, articleId:'',
        expound:row.summary.replace(/\s*查看全文\s*[›>]?$/,'').trim()
      })
    }
    if (limits!==counts.limit_up || codes.size-limits!==counts.large_gain)
      throw error(502,'AI实时异动分类正在变化，请重新查询')
    groups.push({id:section.name,name:section.name,reason:section.reason,count:codes.size,...counts})
  }
  if (!stocks.length) throw error(404,'AI实时异动暂无当日数据')
  if (groups.reduce((n,g)=>n+g.limit_up,0)!==total.limit_up ||
      groups.reduce((n,g)=>n+g.large_gain,0)!==total.large_gain)
    throw error(502,'AI实时异动汇总与明细不一致，请重新查询')
  return {date,feed:'ai_live',observed_at:new Date().toISOString(),...total,groups,stocks}
}

export async function collectLive([date], accept) {
  const browser = await J.launchBrowser()
  try {
    const context = await browser.newContext({
      ...(J.hasState()?{storageState:J.STATE}:{}),timezoneId:'Asia/Shanghai'
    })
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    await page.goto(pageUrl,{waitUntil:'load',timeout:45000})
    const tab = page.locator('.ai-feature-tab').first()
    await tab.waitFor({state:'visible'})
    const login = page.getByText('登录注册',{exact:true}).first()
    const passwordTab = page.getByText('账号密码登录',{exact:true}).first()
    await page.locator('.ai-anomaly-list .ai-stock').first().waitFor({timeout:3000}).catch(()=>{})
    const signIn = !await page.locator('.ai-anomaly-list .ai-stock').count() &&
      (await login.isVisible() || await passwordTab.isVisible())
    if (signIn) {
      const account = J.loadAccount()
      if (!account) throw error(502,'AI实时异动需要登录')
      if (!await passwordTab.isVisible()) await login.click()
      await passwordTab.click()
      if (new URL(page.url()).origin!==new URL(pageUrl).origin) throw error(502,'登录页面不匹配')
      await page.locator('input[placeholder="请输入手机号"]:visible').last().fill(account.phone)
      await page.locator('input[type="password"]:visible').first().fill(account.pass)
      await page.locator('button:has-text("登录"):visible').last().click()
      await page.locator('input[type="password"]:visible').first().waitFor({state:'hidden'})
    }
    const snapshot = await readPage(page)
    const result = parseLive(date,snapshot)
    if (signIn) {
      // Keep only site session cookies, never the contents of browser local storage.
      const { cookies } = await context.storageState()
      const { writeFileSync } = await import('node:fs')
      writeFileSync(J.STATE, JSON.stringify({cookies,origins:[]}),{mode:0o600})
    }
    accept(result)
  } catch (e) {
    if (e.status) throw e
    throw error(502,'AI实时异动页面访问失败，请检查账号登录和网络')
  } finally { await browser.close() }
}
