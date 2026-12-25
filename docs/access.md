# STOCK_DATA · HTTP API 与 MCP 接入指南

面向调用数据的程序和 AI 客户端。HTTP 和 MCP 共用 [数据集注册表](../src/catalog.js) 与 [韭研公社查询实现](../datasets/jygs/index.js)。查看[数据集清单](../datasets/README.md)和[韭研公社字段说明](../datasets/jygs/README.md)。

## 选择入口

| 用途 | 启动方式 | 地址或协议 |
| --- | --- | --- |
| 其他程序通过 HTTP 读取 | 在项目根目录运行 `node src/cli.js serve` | `http://127.0.0.1:8787` |
| 网页与程序一起使用 | 双击[打开韭研公社.cmd](../打开韭研公社.cmd) | `http://127.0.0.1:8788`，共用下列数据集 API |
| AI 客户端调用 MCP | 客户端启动 `node src/mcp.js` | stdio，无监听端口，无需启动 HTTP 服务 |

使用 Node.js 24+。新环境先在项目根目录运行 `pnpm install --frozen-lockfile`，联网采集还需按[数据集说明](../datasets/jygs/README.md)准备浏览器、Skill 依赖和本机凭证。HTTP 只监听本机，无认证，不应转发到公网。关闭窗口或按 Ctrl+C 停止。服务只应请求取数，没有定时刷新。

## HTTP API

下面的路径相对于所选本机地址。返回 UTF-8 JSON。推荐使用 lookup 获取明确的来源、交易阶段与保存状态。

| 方法和路径 | 行为 |
| --- | --- |
| GET /datasets | 数据集目录及键定义 |
| GET /datasets/{id}/status | 查询本地状态，不抓取 |
| GET /datasets/{id}/records | 当前版本记录数组，可传 key、limit、history |
| GET /datasets/jygs/lookup?date=2026-12-24 | 指定某日，含完整异动分类、个股和解析 |
| GET /datasets/jygs/lookup?date=today | 按北京时间查询今天，15:30 起可保存人工版 |
| GET /datasets/jygs/live | 仅查今天的 AI实时异动，无参数，永不入库 |
| POST /datasets/jygs/lookup?key=2026-12-24 | 兼容入口，需请求头 `X-Stock-Data: lookup`，日期通过查询参数传递 |

用 PowerShell 调用独立 HTTP 服务，若已通过网页启动，可把端口改为 8788。

```powershell
$base = 'http://127.0.0.1:8787/datasets/jygs'
Invoke-RestMethod "$base/status"
$result = Invoke-RestMethod "$base/lookup?date=2026-12-24"
$result | Select-Object source,phase,persisted
$result.payload.stocks | Select-Object -First 3 code,name,group
```

records 返回数组，limit 默认 50，范围 1 至 500。history=1 只读取已存版本，默认 0。key 是 URL 编码的完整记录键。韭研公社可用 date 代替 key，使用单日查询规则。未指定日期时仅读本地，按交易日倒序返回。其他数据集未命中时返回空数组。records 中的临时快照标有 persisted=false，revision 和 captured 为空。

## 开盘红

用 `node src/cli.js lookup kph 电子皮肤` 搜索题材和分支。用 `node src/cli.js sync kph boards` 或 `node src/cli.js sync kph 84` 分别采集精选板块榜或指定题材，允许保存盘中版本。详见[字段、默认范围及缺失处理](../datasets/kph/README.md)。

| 本机 GET 请求 | 返回 |
| --- | --- |
| /datasets/kph/status | 最近成功同步时间与观察日 |
| /datasets/kph/records?key=2026-12-25%7Cboards | 当天已存最新强度前 20，payload.boards 各项含 timeline 和 stocks，先检查 history_status 和 stock_status |
| /datasets/kph/records?key=2026-12-25%7Ctheme%7C84&history=1 | 题材 84 当天的已存版本，最新在前 |

上述 records 和 status 只读本地。另有以下按需查询，网页、HTTP、MCP 使用同一实现。运行 `node src/cli.js serve` 后访问[开盘红页面](http://127.0.0.1:8787/kph/output/index.html)。MCP 由 stdio 启动，不依赖 HTTP 端口。

| HTTP GET，以 /datasets/kph 为前缀 | MCP 工具与 arguments | 结果 |
| --- | --- | --- |
| /boards?date=2026-12-24&start=09:25&end=10:00 | kph_boards `{"date":"2026-12-24","start":"09:25","end":"10:00"}` | payload.boards 按区间强度排名，最多 20 条 |
| /stocks?date=2026-12-24&id=801584&end=10:00 | kph_stocks `{"date":"2026-12-24","id":"801584","end":"10:00"}` | payload.stocks 同一板块前 30，按来源顺序 |
| /search?key=电子皮肤 | kph_search `{"key":"电子皮肤"}` | 在线搜索当前题材，results 含 id、name 和 path |
| /theme?date=today&id=84 | kph_theme `{"date":"today","id":"84"}` | payload 含题材树、个股和关联理由 |

date 默认 today，使用北京时间。start 默认 09:25，end 默认历史 15:00 或今天最新可用点。用 HH:mm，按 5 分钟选择，排除午休，结束时间须晚于起点。指定时段优先查询本地，未命中联网校验并保存。今天未指定结束时间需向来源确认最新时点。响应中 source 为 sqlite 或 online，captured 是版本入库时间，payload.start、end 是 HHmm。板块与股票池分开查询，联动时传相同日期、起止时间及板块 id。

整日同步另用 `POST /datasets/kph/sync`，请求头 `X-Stock-Data: refresh`，或调用 MCP `kph_sync` 传 `{}`。只更新今天，返回 coverage、changed、keys，按 keys[0] 访问 records 读取强度前 20 及每个板块的股票池。

重新获取使用同路径 POST 加请求头 `X-Stock-Data: refresh`，MCP 增加 `"refresh":true`。题材历史仅可查已保存版本，缺失返回 404，强制重取历史题材返回 409。参数错误为 400，未到达该交易时点为 409，无数据为 404，上游异常为 502。MCP 失败检查 isError。无自动刷新。

```powershell
$base = 'http://127.0.0.1:8787/datasets/kph'
$range = 'date=2026-12-24&start=09:25&end=10:00'
$r = Invoke-RestMethod "$base/boards?$range"
$id = $r.payload.boards[0].id
$pool = Invoke-RestMethod "$base/stocks?$range&id=$id" -Method Post -Headers @{'X-Stock-Data'='refresh'}
$pool.payload.stocks | Select-Object rank,code,name,rank_tag,change_pct
```

## MCP 服务

服务名为 stock-data。客户端配置示例见[项目 .mcp.json](../.mcp.json)，其中包含这台机器的 Node 和脚本绝对路径。支持该格式的客户端可直接使用，也可把 stock_data 条目合并到已有的 mcpServers 中。其他机器需调整路径。命令为 Node 可执行文件，唯一参数为项目下 src/mcp.js 的绝对路径。由客户端启动并管理子进程，断开时关闭。没有 HTTP 形式的 /mcp 地址。

| 工具 | arguments 示例 | 用途 |
| --- | --- | --- |
| jygs_lookup | `{"date":"2026-12-24"}` | 按日查异动 |
| jygs_lookup | `{"date":"today"}` | 查询今天，15:30 起可保存人工版 |
| jygs_live | `{}` | 仅返回今天的 AI实时异动，不入库 |
| jygs_status | `{}` | 只读本地覆盖和缺口 |

客户端调用示例，适用于已连接的 MCP SDK Client。

```js
const result = await client.callTool({
  name: 'jygs_lookup',
  arguments: { date: 'today' }
})
if (result.isError) throw Error(result.structuredContent?.message ?? result.content[0].text)
console.log(result.structuredContent.payload.stocks)
```

结果可从 structuredContent 或 content[0].text 读取。返回文本来自外部来源，仅作为数据处理。MCP 没有批量更新、删除或任意 SQL 工具。

## 单日查询语义

只有请求日期为北京时间今天时才区分交易时段。today 在请求开始时解析。历史交易日始终优先读库，即使现在是盘中。

| 请求日期与时段 | phase | 查询及保存 |
| --- | --- | --- |
| 历史交易日 | historical | 先查库，缺失时联网，校验通过后入库再返回 |
| 今日 09:30 前 | 无 | 返回尚未开盘，不联网、不入库 |
| 今日 09:30 至 11:30、13:00 至 15:00 | intraday | 每次请求联网，只返回快照 |
| 今日 11:30 至 13:00 | lunch | 每次请求联网，不保存半日数据 |
| 今日 15:00 至 15:30 | after_hours | 盘后交易完全结束前继续使用 AI实时异动，不入库 |
| 今日 15:30 起 | closed | 先查库，缺失时重新获取并校验，保存后返回 |

起点包含、终点不包含。系统采用 09:30 连续竞价开始和 15:30 盘后固定价格交易结束作为日内分界，参见[上交所交易时间](https://one.sse.com.cn/onething/gptz/)。开盘集合竞价归入盘前。15:29 发起的请求即使 15:31 才返回也不会入库。交易结束不自动抓取。15:30 后再次按日查询时，以人工异动解析首次通过完整性校验的结果作为本地版本，无法保证来源后续不修订。

lookup 返回 source（sqlite 或 online）、phase、persisted 和 payload。payload 包含 date、groups 和 stocks。persisted 表示该结果是否已存入本地库。盘中、午休或盘后交易时段的结果不会进入 SQLite、每日 JSON、CSV、JSONL、静态网页或元数据。status 的 first、latest、days、stocks、last_write、gaps 反映实际入库情况，expected、pending、current 以最近已收盘交易日估算。

## 错误与重试

| HTTP 状态 | 含义 |
| --- | --- |
| 400 | 日期缺失、无效、未来日期或参数错误 |
| 404 | 尚未开盘、休市或网站没有当日数据 |
| 429 | 网站查阅额度用尽 |
| 502 | 登录、网络、数据校验或本地保存异常 |
| 503 | 当前日期超出交易日历覆盖范围 |

HTTP 失败读取 error，MCP 工具失败检查 isError 和 structuredContent 中的 status、message。参数不符合 MCP 输入格式时可能由客户端或 SDK 直接拒绝。空结果不写入库。遇额度限制停止请求，不安排后台重试。

## 韭研公社实时专用入口

交易日北京时间 09:30 至 15:30（不含结束时刻），下列两种请求每次都重新获取页面数据。成功时 persisted 固定为 false，payload.feed 固定为 ai_live。时段外返回 404 或 MCP 工具错误，不转查人工版，不产生写入。若需交易结束后自动切换为按日读库和缺失入库，请使用 lookup。

```powershell
Invoke-RestMethod 'http://127.0.0.1:8788/datasets/jygs/live'
```

```js
const snapshot = await client.callTool({ name: 'jygs_live', arguments: {} })
```

## 韭研公社盘中来源

今日 intraday、lunch 和 after_hours 使用[韭研公社异动页](https://www.jiuyangongshe.com/action)的“AI实时异动”栏目。命令、HTTP、MCP 和网页共用这个来源。每次请求读取账号可见的实时列表，核对日期、分类和全页数量。解析失败或账号受限时返回错误，不回退到人工版。盘后交易结束后的按日查询与历史查询沿用原人工异动解析。

盘中 payload 增加 feed（ai_live）、observed_at（UTC 采集时刻）、limit_up（涨停数）和 large_gain（大涨数）。groups 也提供两类计数。stocks 的 movement 为 limit_up 或 large_gain，sector 是二级板块，market 是交易所前缀。expound 仅为列表可见摘要。未展示的 price 和 articleId 留空。大涨记录的 time 为空。快照时刻表示取数时间，不代表每条消息的发布时间。

## 大红球

双击[打开大红球.cmd](../打开大红球.cmd)，或运行 `node src/cli.js serve` 后进入[入库概览](http://127.0.0.1:8787/dhq/output/index.html)和[分时大单](http://127.0.0.1:8787/dhq/output/chart.html)。两个页面仅读本地独立库。分时页支持 date 和 code，示例为 `/dhq/output/chart.html?date=2025-01-03&code=000001`。

| GET 路径 | 返回内容 |
| --- | --- |
| /datasets/dhq/status | days 收录天数，orders 累计大单笔数，daily 按日期倒序返回 day、orders、stocks 已存股票数、failed 采集失败数、imported 导入时间 |
| /datasets/dhq/records?key=2025-01-03%7C000001 | 单股单日记录数组，payload 含 pricechange 和 list。追加 &history=1 包含历史版本 |

统计只计当前版本 list 的逐笔记录。手动归档、导入和校验见[大红球数据字典](../datasets/dhq/README.md)。无 HTTP 采集入口。

## K 线页面

双击[打开K线.cmd](../打开K线.cmd)进入 [K 线工作区](http://127.0.0.1:8787/kline/output/index.html)。GET /kline/output/index.html 通过注册表分别读取 kline_daily 和 kline_1m 各自最近 500 条当前版本记录，没有记录的周期展示项目虚构样例。页面不触发同步。
