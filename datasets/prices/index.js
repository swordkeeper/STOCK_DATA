import { dataset, fixture, required } from '../../src/core/dataset.js'

export default dataset({
  id: 'prices', title: '股票日收盘价', key: 'instrument_id|trade_date',
  links: ['instrument_id'], mode: 'fixture', planned: '每个交易日收盘后'
}, fixture(new URL('./sample.json', import.meta.url)), row => {
  const { instrument_id, trade_date, close, currency } = row
  required(instrument_id, trade_date, currency)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trade_date) ||
      new Date(trade_date).toISOString().slice(0, 10) !== trade_date ||
      !Number.isFinite(close) || close < 0) throw Error('交易日或收盘价无效')
  return { key: instrument_id + '|' + trade_date, payload: { instrument_id, trade_date, close, currency } }
})
