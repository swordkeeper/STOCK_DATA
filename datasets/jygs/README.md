# 韭研公社 · 异动解析

来自桌面迁移包的项目级 [jygs Skill](../../.agents/skills/jygs/SKILL.md)。只处理[韭研公社异动栏目](https://www.jiuyangongshe.com/action)按日期发布的分类与个股解析。保留 ST。网页支持当日全文检索，未实现全站文章搜索。

## API 和 MCP

[系统接口文档](../../docs/access.md)包含接入步骤、请求格式、错误码和示例。[全部数据集](../README.md)列出可用接口。

| 目的 | HTTP GET | MCP 工具和参数 |
| --- | --- | --- |
| 查历史 | /datasets/jygs/lookup?date=2026-12-24 | jygs_lookup `{"date":"2026-12-24"}` |
| 只查 AI 实时快照 | /datasets/jygs/live | jygs_live `{}` |
| 查今天 | /datasets/jygs/lookup?date=today | jygs_lookup `{"date":"today"}` |
| 查库范围 | /datasets/jygs/status | jygs_status `{}` |

HTTP 服务由 `node src/cli.js serve` 在 127.0.0.1:8787 启动。双击[打开韭研公社.cmd](../../打开韭研公社.cmd)可在 127.0.0.1:8788 同时使用网页和 API。关闭窗口或按 Ctrl+C 停止。直接打开[本地 HTML](../../data/jygs/output/index.html)可离线浏览已保存数据，查询缺失日期和今日快照需本机网页服务运行。MCP 通过 [stdio 配置](../../.mcp.json)启动 [src/mcp.js](../../src/mcp.js)，无需 HTTP 服务。

## 日期与保存规则

查询结果包含 source、phase、persisted 和 payload。source 为 sqlite 或 online，payload 内有 date、groups、stocks。网页点击“查询今日”或日历中的日期即可查询。只打开页面不触发采集。

- **历史日期**始终先读库。缺失才查网站，通过校验后按日期保存并返回。回填旧日不会让最新节点倒退。
- **仅查询今天**按北京时间分段。09:30 前返回未开盘。09:30 至 15:30 之间每次请求都实时查询，午休同样不入库。phase 为 intraday、lunch 或 after_hours，persisted 为 false。即使查询跨过收盘时间也不保存。
- **15:30 起**先读库，缺失则重新查询，校验通过才入库。不会把之前的盘中快照转存为收盘版本。网站无数据返回 404，查阅额度用尽返回 429。
- 批量更新仍需网页确认，仅涵盖交易已全部结束的日期，不设定时任务。交易日历依据上交所 [2026 年](https://www.sse.com.cn/disclosure/announcement/general/c/c_20251222_10802507.shtml)与 [2027 年](https://www.sse.com.cn/disclosure/announcement/general/c/c_20261223_10841920.shtml)公告。更早的工作日可按日查询，内置日历之外的缺口未统计。
- [元数据](../../data/jygs/metadata.json)来自[专属 SQLite](../../data/jygs/jygs.sqlite)。first、latest、days、stocks、dates、gaps、last_write 分别表示最早和最新交易日、天数、个股条数、已存日期、范围内缺日及最后实际入库时间。盘中结果不改变这些字段。旧 plan.json 与 progress.json 不再使用。

```powershell
node src/cli.js status jygs
node src/cli.js lookup jygs today
node src/cli.js read jygs 2026-12-24
# 从 SQLite 离线重建网页、元数据和 JSONL
node datasets/jygs/publish.js
```

## AI实时异动

专用 HTTP 入口 `GET /datasets/jygs/live` 和 MCP 工具 `jygs_live` 均无参数。只查交易日 09:30 至 15:30 之间的今天，时段外返回错误。快照永不转存。15:30 不触发采集，只有之后再次使用 lookup 查询，才可保存校验通过的人工版。来源没有明确的最终锁定标记，不保证之后不再修订。

仅在查询今天且处于盘中、午休或盘后交易时，从网页的“AI实时异动”读取数据。此时 payload.feed 为 ai_live，observed_at 为 UTC 采集时间，limit_up 和 large_gain 分列涨停与大涨数量。个股 movement 区分 limit_up 和 large_gain，market 表示市场，sector 表示二级板块。time 仅保留实际涨停时间。页面没有展示最新价和文章 ID 时不填这两个字段。expound 取页面可见摘要，不获取订阅限制的深度报告。

使用 [live.js](live.js) 核对页面日期和每组家数。数据不一致时返回错误，不能把人工版或空结果冒充盘中快照。历史及盘后交易结束后仍走 [backfill.js](backfill.js)。

## 板块日览

趋势图横轴为交易日，纵轴为各板块当日涨停家数。标记为实际统计值，平滑连线仅辅助阅读。各板块以不同线型和点形区分，悬停图例或曲线可突出对应板块。单击曲线锁定高亮，双击曲线或标记单独查看，再双击返回对比。默认展示所选时段累计涨停家次最多的四个板块，可自行增减至最多六条线。点击图例可单独查看每日数量。已收录日没有该板块涨停记录时显示 0，缺少整日数据时断线，休市日跳过。

在“异动复盘”旁切换到“板块日览”。交易日连续横排，跳过休市日。鼠标在日期列表上向下滚动增加天数，向上滚动减少天数，也可用加减按钮调整。按住 Shift 滚动或点日期左右箭头逐日平移。默认显示 8 天，最大天数根据可用宽度调整。按当日原始分类名分组，取 time 非空且有 code 的记录，在各组内按 code 去重，按家数降序展示非零板块。该口径依赖来源标注，未独立核验收盘封板状态。不同日期仅匹配同名板块。个股默认收起，点击板块仅展开股票名称，点击日期回到日复盘。未收录日期不按零家计算。

## 读取约定

雾蓝灰主题页面的“数据集”导航目前只展示韭研公社。后续有独立页面的数据集可在 [前端导航](../../frontend/pages.js) 中追加入口。侧栏的交易日数和异动条数为本地全量统计，右侧分类、个股与连板数量按所选日期统计，连板个股按 num 非空计数。搜索和题材筛选仅影响下方列表。

- 每日 output/YYYY-MM-DD/data.json 为原始业务快照，含 date、groups 和 stocks。CSV 为同目录异动长表。分组的 id、name、count、reason 表示来源标识、分类名、个股数和导语。
- stocks.jsonl 每行一个 UTF-8 JSON 对象。trade_date 为交易日，code 保留前导零，name、group、group_reason 为名称、分类与导语，price 和 zdf 是元及百分数的十进制字符串，time 是涨停时间，num 是来源连板文案，articleId、url、expound 对应原文标识、链接和解析。空字符串表示来源缺失。code 未含交易所，不直接等同于其他来源的 instrument_id。
- SQLite records 按交易日保存整日版本，captured 是该版本入库时间。status 的 last_success 为最近一次记录写入时间，cursor 为已存最新交易日。stock_events 视图按个股展开当前版本。默认 HTTP 接口按日期访问，例如 /datasets/jygs/records?key=2026-12-24。
- 同日按原文 ID、股票代码、分类去重；内容冲突、分组数不符时停止发布。保留 SQLite 历史，JSONL 和页面展示各日当前版本。备份应包括每日快照和数据库。

```sql
SELECT trade_date, category, explanation FROM stock_events
WHERE code = '002547' ORDER BY trade_date DESC;
```

## 本机依赖与凭证

Node.js 24、Chrome 或 Edge，当前项目使用本机 playwright-core 1.62.1。迁移后可在 .agents/skills/jygs 目录执行 npm install。账号保存在 data/jygs/account.json，字段 phone 和 pass 均为字符串，明文文件已限制为当前用户访问，登录态保存在 cache。可通过 JYGS_DATA_DIR 切换整个运行目录。凭证与网页均不进版本库，切勿上传或转发。

