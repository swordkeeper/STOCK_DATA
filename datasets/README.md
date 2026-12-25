# 股票数据 · 数据集与查询入口

完整的服务启动、客户端配置与错误码见[系统接口文档](../docs/access.md)。HTTP 通用入口为 GET /datasets、GET /datasets/{id}/status 和 GET /datasets/{id}/records。

| 数据集 | 查询键 | HTTP 示例 | MCP |
| --- | --- | --- | --- |
| [jygs 韭研公社](jygs/README.md) | YYYY-MM-DD 或 today | GET /datasets/jygs/lookup?date=2026-12-24 | jygs_lookup、jygs_live、jygs_status |
| [kph 开盘红](kph/README.md) | 日期、时段、板块或题材 ID | GET /datasets/kph/boards?date=today | kph_boards、kph_stocks、kph_theme、kph_search、kph_sync |
| [kline_daily 日 K 线](kline_daily/README.md) | 股票与交易日 | GET /datasets/kline_daily/records | 暂无 |
| [kline_1m 一分钟 K 线](kline_1m/README.md) | 股票、交易日与分钟 | GET /datasets/kline_1m/records | 暂无 |
| [dhq 大红球](dhq/README.md) | YYYY-MM-DD\|六位股票代码 | GET /datasets/dhq/status | 暂无 |
| [prices 日收盘价](prices/README.md) | 股票与日期 | GET /datasets/prices/records | 暂无 |
| [sectors 板块成员](sectors/README.md) | 板块、股票与快照日 | GET /datasets/sectors/records | 暂无 |
| [statements 公开言论](statements/README.md) | 内容 ID | GET /datasets/statements/records | 暂无 |

两套 K 线仅提供虚构样例，尚未接入行情源。分时图复用一分钟 K 线。

专用实时接口 GET /datasets/jygs/live 和 MCP 工具 jygs_live（无参数）只返回 AI 快照，永不写库。普通日期查询从北京时间 15:30 起才允许保存当日人工版。

韭研公社使用独立数据库 data/jygs/jygs.sqlite。HTTP 的 date 与 MCP 工具 jygs_lookup 的 date 含义一致。历史日期或今日已收盘时，先查库，缺失才联网并保存。只有查今天才区分盘前、盘中、午休和收盘。盘前报未开盘，盘中、午休和盘后交易期间读取“AI实时异动”列表，仅返回涨停及大涨快照（payload.feed 为 ai_live）。交易已全部结束的日期沿用人工异动解析。检查 persisted 判断是否已入库。只查本地范围可用 GET /datasets/jygs/status 或 jygs_status。

开盘红独立保存在 data/kph/kph.sqlite。手动同步允许日内留存版本。分时榜单与股票池按需获取并保存在 data/kph/kph_replay.sqlite，历史题材只读已存快照。大红球使用 data/dhq/dhq.sqlite 独立存储逐笔大单和分钟涨跌幅，按日统计当前版本的大单笔数。prices、sectors、statements 仍是隔离的本地示例。
