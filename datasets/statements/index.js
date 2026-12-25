import { dataset, fixture, required } from '../../src/core/dataset.js'

export default dataset({
  id: 'statements', title: '公开言论原文', key: 'statement_id',
  links: ['instrument_id', 'sector_id'], mode: 'fixture', planned: '按来源许可增量拉取'
}, fixture(new URL('./sample.json', import.meta.url)), row => {
  const { statement_id, speaker, published_at, text, instrument_id, sector_id } = row
  required(statement_id, speaker, published_at, text)
  if (!published_at.endsWith('Z') || !Number.isFinite(Date.parse(published_at))) throw Error('发布时间无效')
  for (const link of [instrument_id, sector_id]) if (link != null) required(link)
  return { key: statement_id, payload: { statement_id, speaker, published_at, text, instrument_id, sector_id } }
})
