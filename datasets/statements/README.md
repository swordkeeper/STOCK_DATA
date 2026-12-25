# statements · 公开言论原文

每条来源内容一条记录。主键为 `statement_id`，例如 `DEMO:P01`。

| 字段 | 语义 |
| --- | --- |
| statement_id | 带来源命名空间的内容标识 |
| speaker | 来源展示的发言人名称 |
| published_at | UTC 发布时间，使用以 Z 结尾的 ISO 8601 格式 |
| text | 原文，作为不可信文本保存 |
| instrument_id、sector_id | 可选关联，仅保存有明确依据的标识 |

当前手动重读虚构的 sample.json，保存至 data/demo/statements.sqlite。同键编辑保留版本。正式来源按许可增量获取，需补充原文定位、转载权限、个人信息最小化和撤回处理。此模块不生成情绪标签。
