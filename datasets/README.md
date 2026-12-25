# 股票数据 · 数据集与查询入口

完整的服务启动、客户端配置与错误码见[系统接口文档](../docs/access.md)。HTTP 通用入口为 GET /datasets、GET /datasets/{id}/status 和 GET /datasets/{id}/records。

| 数据集 | 查询键 | HTTP 示例 | MCP |
| --- | --- | --- | --- |
| [jygs 韭研公社](jygs/README.md) | YYYY-MM-DD 或 today | GET /datasets/jygs/lookup?date=2026-12-24 | jygs_lookup、jygs_live、jygs_status |
| [prices 日收盘价](prices/README.md) | 股票与日期 | GET /datasets/prices/records | 暂无 |
| [sectors 板块成员](sectors/README.md) | 板块、股票与快照日 | GET /datasets/sectors/records | 暂无 |
| [statements 公开言论](statements/README.md) | 内容 ID | GET /datasets/statements/records | 暂无 |

专用实时接口 GET /datasets/jygs/live 和 MCP 工具 jygs_live（无参数）只返回 AI 快照，永不写库。普通日期查询从北京时间 15:30 起才允许保存当日人工版。

韭研公社使用独立数据库 data/jygs/jygs.sqlite。HTTP 的 date 与 MCP 工具 jygs_lookup 的 date 含义一致。历史日期或今日已收盘时，先查库，缺失才联网并保存。只有查今天才区分盘前、盘中、午休和收盘。盘前报未开盘，盘中、午休和盘后交易期间读取“AI实时异动”列表，仅返回涨停及大涨快照（payload.feed 为 ai_live）。交易已全部结束的日期沿用人工异动解析。检查 persisted 判断是否已入库。只查本地范围可用 GET /datasets/jygs/status 或 jygs_status。

其余数据集仍是隔离的本地示例，不访问韭研公社。
