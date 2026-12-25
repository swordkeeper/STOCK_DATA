# sectors · 板块成员快照

每个快照日期、板块、股票的组合一条记录。主键为 `sector_id|instrument_id|as_of`，例如 `DEMO:S01|DEMO:001|2025-01-03`。

| 字段 | 语义 |
| --- | --- |
| sector_id | 含分类体系命名空间的板块标识 |
| name | 快照当日的板块名称 |
| instrument_id | 与 prices 共用的证券标识 |
| as_of | 快照生效日 YYYY-MM-DD |

当前手动重读 sample.json，保存至 data/demo/sectors.sqlite。拟每天核对来源。证券可属于多个板块。新快照保留旧日关系，不能从不完整批次推断成员被移除。正式接入需记录分类版本及快照完整性。
