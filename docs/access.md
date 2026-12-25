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
