# kline_1m · 股票一分钟 K 线

每只股票每个交易分钟一条，主键为 `instrument_id|trade_date|minute`。分时图直接使用此数据集，不另建分时图数据集。与 [日 K 线](../kline_daily/README.md) 独立存储。

## 样例数据字典

| 字段 | 含义 |
| --- | --- |
| instrument_id | 带命名空间的证券标识，如 DEMO:001，不含竖线 |
| trade_date | 交易所当地交易日，YYYY-MM-DD |
| minute | 当地时间 HH:mm，按分钟起点标记，09:30 包含 09:30:00 至 09:31:00 之前的成交 |
| open / high / low / close | 该分钟首价、最高价、最低价、末价，样例按未复权每股价格表示 |
| volume | 该分钟成交股数，不累计 |
| amount | 该分钟成交额，不累计，单位由 currency 指定 |
| currency | 价格和成交额的币种，如 CNY |

各字段必填。价格、成交量和成交额非负，首末价均在最低价与最高价之间。只校验日期和时分，不判断交易时段或补齐缺失分钟。

## 本地试用

仅手动读取虚构的 sample.json，写入 data/demo/kline_1m.sqlite。同键修订保留历史。真实来源、分钟边界映射、集合竞价、复权口径、精度和更新方式待定。

```powershell
node src/cli.js sync kline_1m
node src/cli.js read kline_1m "DEMO:001|2025-01-03|09:30"
```

[K 线页面](../../data/kline/output/index.html)的一分钟 K 与分时线共用本集，按证券和交易日选择，分时线取每分钟收盘价。仅展示已有时间点，最多读取 500 条当前版本记录。
