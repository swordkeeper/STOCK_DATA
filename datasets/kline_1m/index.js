import { dataset, fixture } from '../../src/core/dataset.js'
import { normalizeBar } from '../../src/core/kline.js'

export default dataset({
  id: 'kline_1m', title: '股票一分钟 K 线', key: 'instrument_id|trade_date|minute',
  links: ['instrument_id'], mode: 'fixture', planned: '待确定数据来源与更新方式'
}, fixture(new URL('./sample.json', import.meta.url)), row => normalizeBar(row, '1m'))
