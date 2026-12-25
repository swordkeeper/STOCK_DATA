# prices · 股票日收盘价

每只股票每个交易日一条记录。主键为 `instrument_id|trade_date`，例如 `DEMO:001|2025-01-03`。

| 字段 | 语义 |
| --- | --- |
| instrument_id | 带市场或来源命名空间的证券标识 |
| trade_date | 交易所当地日期 YYYY-MM-DD |
| close | 非负数，样例为每股未复权收盘价 |
| currency | 计价币种，样例为 CNY |

当前手动重读 sample.json，保存至 data/demo/prices.sqlite。同键价格更正保留修订。拟在每个交易日收盘后更新。正式接入需约定停牌、复权口径和价格精度，不将缺失价格填为零。
