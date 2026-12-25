# 开盘红 · 板块强度与题材库

本数据集 `kph` 记录[开盘红](https://www.kaipanhong.com/) APP 展示的板块行情和题材分类。与韭研公社每日异动解析分库保存，不读取其数据库，不用其他来源补齐字段。只保留来源数据，不计算强度、评判题材或生成选股建议。

## 首版范围

- 行情 → 板块 → 精选。只请求当前交易日强度前 20 名，保留同分原始次序。强度是来源指标，允许负数。板块排名和题材热度排名各自独立。
- 题材库。按关键词查题材和分支，再按题材 ID 获取整张小表格。保留题材、一级分支、二级分支、股票、关联理由和来源涨停标记。同一股票可出现在多个分支。参见[官网题材库教程](https://kaipanhong.com/article/38490)。
- 首次关注人形机器人（84）、量子科技（219）。这是按需求选取的两个题材，顺序不表示排名。首页按热度、按涨幅的全量榜单尚未接通。后续需单独保存排序方式、名次、上层分类和关联题材 ID。不得以搜索顺序、股票家数或板块强度推算。
- 只按需访问，无后台采集。使用开盘红域名的移动端接口，未见稳定性或配额承诺。板块榜、题材和时间轴可匿名读取。仅限本机核对，不转发。遇到限流、鉴权或结构变化停止。

## 股票池和爆发原因

板块详情和榜单保存在同一份日期快照，按板块 id 查找。旧版 244 条记录继续通过 history 读取，旧版没有下列字段，无需迁移。每次同步查看 coverage 的 boards、stock_pools、history_pages_complete，分别为榜单板块数、成功获取股票池数、成功校验历史的板块数。stock_rows 是各板块实际保存的股票行数之和，跨板块不去重。

- boards[].stocks 为股票池来源顺序前 30 只，少于 30 时按来源总数校验。rank 为板块内行号，code、name、sector、price、change_pct 分别为代码、名称、分类标签、价格（元）、涨幅（百分数）。rank_tag 是龙一等原始标签，limit_tag 是首板等原始标签，均不按位置推断。不同板块可包含同一只股票。
- stock_status 为 ok 表示已获取。stock_total 为板块股票池总数，stock_window.start 和 end 是来源返回的起止时刻（北京时间 HHmm）。categories 为来源分类原文，sector 优先取 App 展示分类。ZhiShuStockList_W8 使用 w47，按榜单 Min、Max 传 RStart、REnd，Type=6、Order=1、Index=0、st=30。不需要账号。日期、数量、代码或接口异常时整批不提交。旧版本 screenshot_partial 表示截图中可辨认的部分行，unavailable_1020 表示当时未取得列表。
- boards[].timeline 按条目日期降序排列。apphwshhq 的 GetBaseFaceListZDEvnArtNew 提供最新原因，apphis 的 GetDayBaseFaceListZDEvnArt 按 StockID、Day 和偏移取历史，不勾选“只看爆发”。同一板块以 date 和 id 区分条目。首次核对来源总数，日内复用已验证历史并更新最新条目。history_status 为 incomplete 时仅提供已核实部分，不能推断空缺日期没有事件。
- date 为来源时间轴日期，正文中的新闻日期原样保留。strength、limit_up_count、reason、title、is_boom 分别为该日强度、涨停家数、原因正文、来源标题和原始爆发标记。leaders 按展示顺序保存 code、name、limit_tag 及来源 LZInfo_ZF 的原值 source_zf。历史与实时数值口径可能不同，暂不将其解释为当日涨幅。领涨股列表与股票池独立。

## 分时回放与重新获取

「板块强度榜」「分时回放」「题材库」分开展示。日期两侧箭头跳转到相邻的已收录日期。分时回放中的时段卡片列出所选板块在该日各个已存区间的名次与强度，区间可能重叠。离线滑条按已存时段切换，青色圆点表示该板块已有对应区间的股票池。离线页不发起请求。

选择日期，拖动开始和结束滑块，松开后按北京时间获取该时段的强度榜，选中板块联动读取股票池。步长 5 分钟，午休压缩为一个点。下午起点 13:00 以上午最后行情 11:30 为计算基准。名次箭头与上一次查看的同日区间比较，“新入”只表示上一次未在展示范围。离开前 20 的已选板块可继续查看股票池。爆发原因属于整日记录，缺少对应日期快照时不会挪用今天的原因。

“重取今日全榜”更新今天前 20 个板块和各自股票池。“重新获取”强制重取当前区间的榜单和所选股票池，或当前题材。全天 / 最新重新定位到当天可用末端。查询题材可输入 ID 或关键词。来源 InfoGet 对传入历史日期仍返回当前详情，故历史题材只读当日已存版本。没有历史数据时不生成替代内容。

分时缓存位于 `data/kph/kph_replay.sqlite`，键为 `日期|起点|终点|boards或板块代码`，起止为来源 HHmm。与整日库分开备份，不改旧键。历史使用 apphis，今日使用 apphwshhq。区间强度取来源排序列，不能用全日强度替代。历史股票池可能每页仅返回 10 只，按偏移读取至 30 或来源总数。缺页、重复、错日不覆盖该项已有版本。部分上游空响应会有限重试。打开网页不采集，离线页可切换生成时携带的最近 500 份分时结果。参见[调用示例](../../docs/access.md#开盘红)。

## 操作

板块详情默认打开股票池。来源总数取 stock_total，本地收录数取 stocks 实际行数。行情时段取 stock_window，以北京时间显示。展示分类与分类原文不同时分两行展示。可在本板块已收录的行内按名称、代码、分类或标签搜索，并叠加来源标签筛选。切换至“爆发原因”可查看时间轴。

双击[打开开盘红.cmd](../../打开开盘红.cmd)进入[本机页面](http://127.0.0.1:8787/kph/output/index.html)，也可查看[离线快照](../../data/kph/output/index.html)。打开时读取最近 500 条当前版本记录，另从最近 50 条观察记录中提供对应日期的历史榜单。点选板块可切换爆发原因时间轴与股票池。时间轴支持按来源爆发标记、日期、原因、领涨股或代码过滤，每次追加 12 条。截图仅显示已辨认的部分行，未取得股票池时独立显示来源状态。板块榜按来源排名显示，横条以中线为零，左右分别表示负、正强度。题材库支持按分支、股票名、代码或关联理由筛选，分支内按代码去重计数。同步后重新打开本机页面即可读取新数据，离线页使用 `node frontend/datasets/kph/index.js` 重新生成。

在项目根目录用 Node.js 24+ 运行。先搜索可得到候选 ID，搜索不入库。sync 不带参数时取板块和上述两个题材，也可指定 boards 或单个题材 ID。

```powershell
node src/cli.js lookup kph 电子皮肤
node src/cli.js sync kph
node src/cli.js sync kph boards
node src/cli.js sync kph 84
node src/cli.js status kph
node src/cli.js read kph "2026-12-25|boards"
node src/cli.js history kph "2026-12-25|theme|219"
```

读取本机 HTTP 时使用完整键。例如查询落地应用分支。

```powershell
$r = Invoke-RestMethod 'http://127.0.0.1:8787/datasets/kph/records?key=2026-12-25%7Ctheme%7C219'
$r[0].payload.groups.children | Where-Object name -eq '落地应用' | Select-Object -ExpandProperty stocks
```

## 数据字典和版本

| 字段 | 说明 |
| --- | --- |
| key | 北京日期加 boards，或日期加 theme 和题材 ID，以竖线分隔 |
| captured / revision / current | UTC 入库时间、版本号、是否当前版本。盘中也保留观察版本，不能视作收盘结果 |
| payload.date / kind | 板块为来源交易日，题材为北京时间观察日。kind 取 boards 或 theme |
| boards[] | rank 从 1 开始，id 为来源板块代码，name 为名称，strength 为原值，change_pct 为涨跌幅百分数 |
| id / name / intro / updated_at | 题材 ID、名称、简介、来源更新时间（UTC）。不存富文本全文 |
| groups[] / children[] | 一级、二级分支，均含 id、name、stocks。无分组的股票在题材根 stocks |
| stocks[] | code 保留前导零，name 为简称，reason 为来源关联理由，limit_up 为来源 ZT 标记，未标注为 null。代码不直接充当跨库标识 |
| stock_count | 题材内按代码去重后的股票数 |

板块使用 apphwshhq.kaipanhong.com 的 ZhiShuRanking / RealRankingInfo，只取 Index=0、st=20，核对 Day、Count、唯一代码和降序。题材使用 applhb.kaipanhong.com 的 Theme / InfoSearch、InfoGet，核对请求 ID 及树内股票和 StockList 的代码集合。两者均为 HTTPS POST /w1/api/index.php。各请求之间行情会波动，无法保证同一秒。

独立库位于 `data/kph/kph.sqlite`。整批通过校验后事务写入。相同内容重采不新增版本，日内变动追加，跨日另建键。status.last_success 是最近成功同步时间，cursor 为最近同步的观察日，不代表全库覆盖。read、history、status 不联网。整日 records 未命中返回空数组。保留历史，停写后备份整个专库目录，恢复先在隔离副本核验。虚构示例见 [sample.json](sample.json)。
