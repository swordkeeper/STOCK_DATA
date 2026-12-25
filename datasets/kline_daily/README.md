# kline_daily · 股票日 K 线

每只股票每个交易日一条，主键为 `instrument_id|trade_date`。独立于 [日收盘价示例](../prices/README.md) 和 [一分钟 K 线](../kline_1m/README.md)，不依赖分钟数据合成。

## 样例数据字典

| 字段 | 含义 |
| --- | --- |
| instrument_id | 带命名空间的证券标识，如 DEMO:001，不含竖线 |
| trade_date | 交易所当地交易日，YYYY-MM-DD |
| open / high / low / close | 当日开盘价、最高价、最低价、收盘价，样例按未复权每股价格表示 |
| volume | 当日成交量，单位为股 |
| amount | 当日成交额，单位由 currency 指定 |
| currency | 价格和成交额的币种，如 CNY |

各字段必填。价格、成交量和成交额非负，开收盘价均在最低价与最高价之间。只校验日历日期，不判断交易日是否开市。

## 本地试用

仅手动读取虚构的 sample.json，写入 data/demo/kline_daily.sqlite。同键修订保留历史。真实来源、复权口径、精度、停牌处理和更新方式待定。

```powershell
node src/cli.js sync kline_daily
node src/cli.js read kline_daily "DEMO:001|2025-01-03"
```

[K 线页面](../../data/kline/output/index.html)的日 K 使用本集的开高低收与成交量，最多读取 500 条当前版本记录。长序列演示仅用于试用图表，不入库。
