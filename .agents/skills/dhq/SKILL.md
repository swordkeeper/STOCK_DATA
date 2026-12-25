---
name: dhq
description: 获取大红球数据、同花顺 Level2 分时大单。支持手动全市场归档、盘中指定股票临时查询和本地统计。
---

# 大红球 v1.0.1 项目适配

先读 [数据字典](../../../datasets/dhq/README.md)。用 Node.js 24+，采集另需 Python 标准库。禁止定时、后台或打开页面时采集。

- 统计只运行 `node src/cli.js status dhq`。双击打开大红球.cmd 查看本地统计和分时标记。
- 仅用户要求采集时，北京时间 15:30 后手动运行 `node src/cli.js sync dhq`。通过 scripts/bigorder.py 的 scheduled 子命令探测 000001 当日日期，按随包 assets/stocks.json 股票池逐股归档原始响应。并发 3、每秒约 2 次、失败退避。complete 为真则不重复采集。禁止强制覆盖。仅导入本地已有归档可追加 YYYY-MM-DD。
- 盘中明确要求临时查询时，用 Python 的 scripts/bigorder.py temp 加六位代码，或调用 fetch_temp。缓存 45 秒，仅内存返回，不写文件、不进数据库。
- 来源、字段见 [字段说明](references/数据源与字段.md)，存储见 [归档约定](references/存储约定.md)。原始数据只留本机。
