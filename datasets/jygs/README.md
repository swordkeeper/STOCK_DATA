# 韭研公社 · 异动解析

来自桌面迁移包的项目级 [jygs Skill](../../.agents/skills/jygs/SKILL.md)。只处理[韭研公社异动栏目](https://www.jiuyangongshe.com/action)按日期发布的分类与个股解析。保留 ST。网页支持当日全文检索，未实现全站文章搜索。

## 仅在网页确认后保存

双击[打开韭研公社.cmd](../../打开韭研公社.cmd)启动本机页面，关闭命令窗口或按 Ctrl+C 停止。打开网页、浏览本地数据和检查状态都不会访问上游。也可双击[离线复盘网页](../../data/jygs/output/index.html)只读浏览。

- [metadata.json](../../data/jygs/metadata.json) 根据 SQLite 当前版本生成。first、latest、days、stocks、dates、gaps、last_write 表示起止日、交易日数、个股记录数、已存日期、区间内缺日和最后实际入库时间（UTC）。旧 plan.json 与 progress.json 仅是首次采集历史，不再使用。
- 按上海时间 16 点及交易日历估算最近应有日期，不代表供应商已经发布。若有新增日期，点“更新至最新”并确认后再联网。仅补最新节点之后的日期。选日历中的空白交易日可单独临时查询或确认补采。校验通过的数据才保存，遇网站限额停止，不安排后续任务。
- 交易日历依据上交所 [2026 年](https://www.sse.com.cn/disclosure/announcement/general/c/c_20251222_10802507.shtml)与 [2027 年](https://www.sse.com.cn/disclosure/announcement/general/c/c_20261223_10841920.shtml)公告。没有定时任务。
- 其他软件使用[查询接口](../../docs/access.md)。命令行 status 和 read 仅查本地，lookup 未命中才联网，不会写入业务数据。

```powershell
node src/cli.js status jygs
node src/cli.js read jygs 2026-12-24
node src/cli.js lookup jygs 2026-12-24
# 从 SQLite 离线重建网页、元数据及 JSONL
node datasets/jygs/publish.js
```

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

