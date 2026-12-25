# 前端目录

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
| actions.js | 用户主动操作、确认弹窗和既有接口调用 |

新增页面时在对应文件夹内按数据特点设计展示方式，调用 renderShell 传入 id、title、content 和可选的 footer、styles、script。外部文本作为数据转义后展示。页面可访问后，将 id、title 和链接登记到 pages.js。离线链接相对于 data/<id>/output/index.html 解析，本机服务另需提供相应的页面路径。

data/ 下的 HTML 是生成产物。原发布入口通过兼容文件调用前端，页面不直接打开数据库。测试运行 node --test test/frontend.test.js。
