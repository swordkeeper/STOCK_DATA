# 架构与扩展

采用按数据集划分的模块化单体。每个目录拥有自己的来源、字段、键、更新策略与访问实现。默认使用同一套轻量工具，部署时可以逐个替换。

```text
frontend/shell/           公共页面框架、侧栏与主题
frontend/pages.js         前端导航，仅登记可用页面
frontend/datasets/<id>/   各数据集独立的视图、样式和交互
datasets/<id>/            README.md 数据字典、index.js 实现、sample.json 示例
src/catalog.js            注册数据集，分派请求并释放连接
src/core/dataset.js       默认批次校验与同步流程
src/core/store.js         SQLite 默认实现
src/cli.js  src/http.js   调用注册表的入口
test/                     使用隔离临时库的验证
data/demo/                本地运行数据，禁止入库到 Git
```

## 模块约定

注册对象暴露 `meta` 和 `open(root)`。前者包含 id、title、key、links、mode、planned，后者返回 sync、status、read、close 四个方法。可直接实现该约定，支持专用数据库、文件或独立访问逻辑。方法由注册表调用，每次请求完成后关闭连接。

默认工厂 `dataset(meta, fetchBatch, normalize, openStore)` 提供以下流程。

1. 读取上次成功游标，调用 `fetchBatch(cursor)` 获取一个有界批次，返回 `{ source, items, cursor }`。游标用字符串或 null，每次调用处理一个批次。来源标识不得含密钥。
2. `normalize(item)` 返回 `{ key, payload }`。按固定顺序构造 JSON 字段，整批校验后才入库。同批重复键会拒绝整个批次。复合键各段不得含分隔符，真实来源须在映射时校验或编码。
3. 默认存储在事务内比对当前记录的来源和序列化内容。相同则跳过，变化则保留旧版本并追加新版本。成功时一并记录游标和同步时间。不会因快照中缺失某条记录而自动删除。
4. 可提供第四个参数 `openStore(root, id)` 替换存储，需返回可直接调用的 status、save、read、close 函数。默认工厂要求 status 同步返回。异步存储可直接实现完整模块约定。

## 关联规则

以带命名空间的稳定标识关联，不能用股票简称、板块名称或发言人显示名连接。交易日采用市场本地日期，发布时间和采集时间使用 UTC。跨时间查询板块成员时应选择当时已生效且完整的快照。未知关联允许留空，禁止猜测。多个供应商对同一指标存在不同口径时分开建集或把来源纳入键，保留映射依据。

## 新增一个数据集

例如增加公告时，创建 `datasets/announcements/`，按已有目录填写数据字典和虚构样例，定义公告来源与公告 ID 的组合键。实现模块并在 src/catalog.js 导入、注册。若需多个文件，可把采集、校验、存储拆在该目录内。添加正常、空批、重复、修订和异常用例，更新根目录表格。生产数据目录须与演示库隔离。

当前默认实现每批放入内存，SQLite 同步调用适合本地试验。高频逐笔数据、大规模全文检索应先测量吞吐与查询需求，再为相关模块选择专用存储。
