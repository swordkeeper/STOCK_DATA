import { dataset, fixture, required } from '../../src/core/dataset.js'

export default dataset({
  id: 'sectors', title: '板块成员快照', key: 'sector_id|instrument_id|as_of',
  links: ['sector_id', 'instrument_id'], mode: 'fixture', planned: '每日核对分类变动'
}, fixture(new URL('./sample.json', import.meta.url)), row => {
  const { sector_id, name, instrument_id, as_of } = row
  required(sector_id, name, instrument_id, as_of)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(as_of) || new Date(as_of).toISOString().slice(0, 10) !== as_of)
    throw Error('快照日期无效')
  return { key: [sector_id, instrument_id, as_of].join('|'), payload: { sector_id, name, instrument_id, as_of } }
})
