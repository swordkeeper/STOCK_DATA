# STOCK_DATA（股票数据）

获取、按需更新、保存并提供股票及相关数据。项目负责让使用者查到一条数据、知道它来自哪里、何时获取、是否修订过。情绪判断、投资分析和交易决策由下游完成。

双击[打开开盘红.cmd](打开开盘红.cmd)可按交易日回放板块与股票池，拖动滑条切换时段。见 [HTTP 和 MCP 示例](docs/access.md#开盘红)。[开盘红](datasets/kph/README.md)支持手动同步精选板块强度榜、搜索题材和按 ID 保存题材详情。运行 `node src/cli.js sync kph` 保存当前榜单、人形机器人和量子科技。每次同步保留有变化的观察版本。

[韭研公社异动](datasets/jygs/README.md)可双击[打开韭研公社.cmd](打开韭研公社.cmd)按日查询并保存，批量更新需确认，也可查看[离线网页](data/jygs/output/index.html)和[本地元数据](data/jygs/metadata.json)。

[大红球](datasets/dhq/README.md)收录同花顺 Level2 分时大单。双击[打开大红球.cmd](打开大红球.cmd)查看累计笔数、收录天数和每日笔数，按交易日和代码查看分时大单。北京时间 15:30 后手动运行 `node src/cli.js sync dhq` 归档当天数据。三个正式数据集分别存放在 data/jygs、data/kph、data/dhq，各用独立 SQLite 文件。

日 K、一分钟 K、日收盘价、板块成员和公开言论使用虚构样例。项目提供手动同步、独立 SQLite 存储、历史版本查询、命令行和本机 HTTP 查询接口。韭研公社同时提供 MCP 工具 jygs_lookup、jygs_live 和 jygs_status。韭研公社查今天的盘中、午休或盘后交易数据，只返回实时快照，不入库。

[系统文档](docs/README.md) · [HTTP API 与 MCP](docs/access.md) · [数据集清单](datasets/README.md) · [韭研公社调用示例](datasets/jygs/README.md)

## 本地试用

使用 Node.js 24 或以上版本，在仓库根目录运行。演示数据无第三方依赖。韭研公社联网采集另需 playwright-core 和本机浏览器。

```powershell
node --test
node src/cli.js list
node src/cli.js sync prices
node src/cli.js sync sectors
node src/cli.js sync statements
node src/cli.js status prices
node src/cli.js read prices "DEMO:001|2025-01-03"
node src/cli.js history prices "DEMO:001|2025-01-03"
```

空库首次同步 prices 写入两条，重复执行返回 `changed = 0`。数据位于 `data/demo/<id>.sqlite`，不进入 Git。查询未同步的数据集会初始化空库。命令失败时返回非零退出码。

需要本地 API 时运行 `node src/cli.js serve`，访问 [数据目录](http://127.0.0.1:8787/datasets)，按 Ctrl+C 停止。接口无认证，仅监听本机。

## 从哪里开始

| 目标 | 入口 |
| --- | --- |
| 确定项目边界与验收条件 | [需求](docs/requirements.md) |
| 新增数据、替换来源或存储 | [架构与扩展](docs/architecture.md) |
| 设计按需更新与恢复流程 | [更新与运维](docs/operations.md) |
| 调用 HTTP API 或 MCP | [访问协议](docs/access.md) |
| 让 AI 协助修改 | [仓库工作指南](AGENTS.md) |

## 数据目录

| 数据集 | 样例粒度 | 关联方式 |
| --- | --- | --- |
| [jygs](datasets/jygs/README.md) | 韭研公社每日分类、个股、解析 | 交易日、股票代码、原文 ID |
| [kph](datasets/kph/README.md) | 开盘红精选板块强度榜、题材分支和个股 | 观察日、来源板块或题材 ID |
| [kline_daily](datasets/kline_daily/README.md) | 股票日 K 线（虚构样例） | 股票、交易日 |
| [kline_1m](datasets/kline_1m/README.md) | 股票一分钟 K 线（虚构样例，供分时图使用） | 股票、交易日、分钟 |
| [dhq](datasets/dhq/README.md) | 大红球单股单日分时与逐笔大单 | 交易日、六位股票代码 |
| [prices](datasets/prices/README.md) | 一只股票一个交易日的收盘价 | 股票 |
| [sectors](datasets/sectors/README.md) | 一个快照日的一条板块成员关系 | 股票、板块 |
| [statements](datasets/statements/README.md) | 一条公开言论 | 可选的股票、板块 |

例如，先读 sectors 中的示例板块成员，再用同一 `instrument_id` 查找对应交易日价格。任何一个数据集都可单独更新，其余数据集缺失时仍可使用。
