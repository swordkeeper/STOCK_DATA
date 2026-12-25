# 大红球 · 同花顺 Level2 分时大单

第三个正式数据集。韭研公社记录按日发布的异动分类和原因，开盘红记录板块强度、题材与股票池，大红球保存单只股票每个交易日的分钟涨跌幅和逐笔大单。三个模块不打开彼此的库。大红球只提供来源数据、计数和回看。

## 使用

双击[打开大红球.cmd](../../打开大红球.cmd)进入入库概览。点某日的分时图，或切到分时大单，选择日期并输入六位代码。代码留空时默认显示该日大单笔数最多的股票，同笔数按代码升序。可在空库页面预览虚构的全天走势，它不会写入数据库。另有[精简字段样例](sample.json)。页面只查本地，关闭服务窗口或按 Ctrl+C 停止。

在项目根目录执行以下命令。第一行会联网，仅在有来源访问权限、确需采集时使用。

```powershell
node src/cli.js sync dhq
node src/cli.js status dhq
node src/cli.js sync dhq 2025-01-03
node src/cli.js read dhq "2025-01-03|000001"
node src/cli.js history dhq "2025-01-03|000001"
```

- 不带日期时，北京时间 15:30 起手动采集当天。来源只给当天，先以 000001 校验日期。股票池随[技能](../../.agents/skills/dhq/SKILL.md) v1.0.1 提供，过滤退市和 PT 后有 5,773 只，股票池是静态快照。可用 BIGORDER_STOCKS_JSON 指向更新的同格式文件。每秒约 2 次、并发 3，按包内估计约 45–50 分钟。保持窗口开启，不设自动任务。
- 需要 Node.js 24+ 和 Python 3.8+ 标准库。项目优先使用 DHQ_PYTHON 指定的解释器，再尝试本机 Codex 自带 Python，最后使用 PATH 中的 python。按 UTF-8 调用。
- 带日期的 sync 只导入已有归档，不请求历史数据。当天已有完成标记也只重读本地。盘中临时取数用技能的 temp 子命令，结果仅驻留内存，不能重定向到文件或入库。
- [HTTP 查询与页面](../../docs/access.md#大红球)均不发起采集。

## 存储与校验

原始归档在 data/dhq/raw/YYYY-MM-DD/，每只股票一个六位代码.json。_meta.json 中 complete=true 代表全池已尝试，失败数另列。未完成、抽样、空批、成功文件数不符、跨日、分钟字段或大单数组异常均拒绝整批。停牌等无响应内容的股票不产生文件。完成且部分请求失败时发布已验证的数据，页面列出失败数，不能视作全市场无遗漏。

独立库 data/dhq/dhq.sqlite 的 snapshots 表以 day 和 code 标识单股单日。raw 为原始响应文本，orders 为 list 长度，captured 是 UTC 入库时间，revision 为版本号，current=1 表示当前版本。重复导入相同正文跳过，正文变化保留旧版，缺失不删除旧记录。batches 按 day 保存最近导入时间 imported 和失败数 failed。按日统计仅使用当前版本，有有效分钟记录但 list 为空的日期计一天、零笔。

| 来源字段 | 含义 |
| --- | --- |
| pricechange[].1 | 北京时间 YYYYMMDDHHmm，午休在横轴压缩 |
| pricechange[].2525646 | 相对昨收的分钟涨跌幅，单位 %，不计为大单 |
| list[].ctime、otime | 优先用 ctime，无法解析时用 otime，匹配同分钟涨跌幅。无匹配仅显示明细 |
| list[].tradetype、nature | 1 买入、2 卖出，nature 为来源主被动分类 |
| list[].money、volume、avgprice | 金额（元）、数量（手）、均价。红买绿卖，标记半径随金额平方根增大并设上限 |
| title.price、profit、mainbuy、mainsell | 来源当前价或收盘价、涨跌幅及主买主卖汇总 |

同一分钟多笔可重叠，每一笔都计数并列在表中。来源为同花顺 mainMonitorDetail，详见[技能字段说明](../../.agents/skills/dhq/references/数据源与字段.md)。

## 恢复

停止写入和服务后整体备份 data/dhq。中断时先确认采集进程已退出，若有遗留空锁目录 collect.lock 可移除。保留异常归档，核对 _meta.json 和文件数，在隔离副本用带日期的 sync 验证。历史响应无法通过当天接口回补，勿覆盖原库或原始文件。

[离线概览](../../data/dhq/output/index.html)提供导出时的统计与虚构分时示例。本机分时页和预览均可按买卖方向及最低金额（万元）筛选，图表和逐笔表同步变化。未定位大单仍保留在表格中。
