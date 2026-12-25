import { required } from './dataset.js'

export function normalizeBar(row, period) {
  const { instrument_id, trade_date, minute, open, high, low, close, volume, amount, currency } = row
  required(instrument_id, trade_date, currency)
  if (instrument_id.includes('|')) throw Error('证券标识含分隔符')
  const date = Date.parse(trade_date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trade_date) || !Number.isFinite(date) ||
      new Date(date).toISOString().slice(0, 10) !== trade_date) throw Error('交易日无效')

  const identity = { instrument_id, trade_date }
  if (period === '1m') {
    if (typeof minute !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(minute)) throw Error('分钟无效')
    identity.minute = minute
  } else if (period !== 'daily' || minute !== undefined) {
    throw Error('K 线周期不匹配')
  }
  if (![open, high, low, close, volume, amount].every(n => Number.isFinite(n) && n >= 0) ||
      !Number.isSafeInteger(volume) || low > Math.min(open, close) || high < Math.max(open, close)) {
    throw Error('K 线价格或成交数据无效')
  }
  return {
    key: Object.values(identity).join('|'),
    payload: { ...identity, open, high, low, close, volume, amount, currency }
  }
}
