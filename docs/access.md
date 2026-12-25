# 访问协议

运行 `node src/cli.js serve` 后，本机地址为 `http://127.0.0.1:8787`。默认 GET 读取本地 JSON。韭研公社另提供临时查询，只有独立网页确认后才允许更新数据库。

| 路径 | 返回 |
| --- | --- |
| /datasets | 注册信息、记录键、可关联字段、来源模式和候选更新计划 |
| /datasets/prices/status | last_success 为最近成功同步时间，cursor 为演示同步进度 |
| /datasets/prices/records | 各键当前版本，按写入版本号降序排列 |
| /datasets/prices/records?key=DEMO%3A001%7C2025-01-03&history=1 | 指定键的全部版本，受 limit 限制 |

将 prices 替换为其他已注册 ID 即可。key 为完整键，须做 URL 编码。history 为 0 或 1，默认 0。limit 为 1 至 500 的整数，默认 50。未命中返回空数组。参数错误返回 400，路径未知返回 404，方法错误返回 405，内部读取错误返回 500。

记录包含 key、source、captured（版本写入 UTC 时间）、revision（库内递增序号）、current（1 为当前版本）和 payload（各集业务字段）。重复获取相同内容不会改变 captured。当前版本按记录键确定，查询日价会返回多个交易日。当前接口不支持分页或任意 SQL。

## MCP 扩展方向

可在 src/catalog.js 上增加只读工具 list_datasets、get_dataset_status、read_records，沿用相同的键、版本和条数限制。接入时对返回的外部文本标记来源，将其作为不可信数据处理。生产接口应隐藏内部游标或仅暴露脱敏进度。当前未提供 MCP 服务。

## 韭研公社

GET /datasets/jygs/status 返回本地起止日期、已存交易日、记录数、入库时间、区间缺口和按日历推算的最新应有日期。GET /datasets/jygs/records?key=2026-12-24 只查库。POST /datasets/jygs/lookup?key=2026-12-24 需请求头 X-Stock-Data 为 lookup，优先查库，未命中才联网，返回 source、persisted、payload。外部客户端及未来的 MCP 不提供更新入库能力。
