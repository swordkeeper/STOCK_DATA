# 前端目录

## 开盘红

板块强度榜与分时回放分别使用整日快照和区间数据。回放控件及同日时段对比见 [replay.js](datasets/kph/replay.js)。本机页可按五分钟调整区间，离线页只选择已有时段。

[开盘红前端](datasets/kph/) 独立管理板块榜和题材库。双击打开开盘红.cmd 进入[本机页面](http://127.0.0.1:8787/kph/output/index.html)。打开时仅读本地；选日期、松开滑条、选分时板块、查题材和重新获取可按需访问来源。运行 `node frontend/datasets/kph/index.js` 可在同步数据后单独生成开盘红离线页。

公共页面由 [shell/index.js](shell/index.js) 拼装，侧栏和雾蓝灰主题由 [shell/theme.css](shell/theme.css) 控制。导航只列出 [pages.js](pages.js) 中已有页面的数据集，与后端数据目录分开维护。

每个数据集使用独立的 datasets/<id>/ 文件夹。以 [韭研公社](datasets/jygs/) 为例：

| 文件 | 职责 |
| --- | --- |
| index.js | 接收发布方传入的快照，整理展示字段，生成自包含 HTML |
| view.html、footer.html | 主内容与侧栏底部的本地覆盖信息 |
| view.css | 日期选择、统计、题材分组和个股表格样式 |
| view.js | 日期切换、搜索、筛选及展开收起 |

日复盘的解析标题保留在股票行内。展开的正文跨七列，按内容高度显示，超过六行可点“展开全文”原位阅读，无内部滚动条。

| 日览和操作文件 | 职责 |
| --- | --- |
| weekly.html、weekly.css、weekly.js | 板块日览、按交易日平移和滚轮缩放、涨停家数对比与展开明细 |
| trend.js、trend.css | 日览内的平滑曲线、六种线型与标记、图例与曲线悬停、单击锁定高亮、双击切换单线对比 |
| actions.js | 点选缺失日期即查，只有已收盘数据保存，批量更新需确认 |

新增页面时在对应文件夹内按数据特点设计展示方式，调用 renderShell 传入 id、title、content 和可选的 footer、styles、script。外部文本作为数据转义后展示。页面可访问后，将 id、title 和链接登记到 pages.js。离线链接相对于 data/<id>/output/index.html 解析，本机服务另需提供相应的页面路径。

data/ 下的 HTML 是生成产物。原发布入口通过兼容文件调用前端，页面不直接打开数据库。测试运行 node --test test/frontend.test.js。

## 单日查询

使用 [本机页面](http://127.0.0.1:8788/) 或新版本地 HTML 时，需保持「打开韭研公社.cmd」启动的服务运行。主动选择未收录的交易日后，页面向本机 POST /api/lookup?date=YYYY-MM-DD，收到结果后原位展示。失败时页面显示原因，可手动重试。历史或已收盘数据按接口返回的 persisted 更新本地覆盖信息，盘中快照只在页面中展示。打开页面、缩放日览和切换视图均不发起采集。

## 大红球

[独立前端](datasets/dhq/)通过本机 HTTP 服务提供两个页面。index.js 根据本地状态生成入库概览和日期、代码选择器，chart.js 用 SVG 绘制分钟涨跌幅和买卖标记，view.css 控制两页布局。点击每日行内的分时图进入该日，指向圆点看金额，点击跳到对应明细。双击[打开大红球.cmd](../打开大红球.cmd)即可使用。

## K 线与大红球

[datasets/kline/](datasets/kline/) 为日 K 和一分钟 K 提供共用行情图，分时线取分钟收盘价。用 node frontend/datasets/kline/index.js 生成离线页。长序列为独立的虚构演示，不写入样例库。

[datasets/dhq/](datasets/dhq/) 展示大单归档统计、分时标记和可筛选的逐笔明细。用 node frontend/datasets/dhq/index.js 导出概览与虚构图例。真实单股归档通过本机页面查询。
