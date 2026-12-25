import { readFileSync } from 'node:fs'
import { sqliteStore } from './store.js'

// Sample sources are full snapshots. A live adapter may use the previous cursor.
export function fixture(url) {
  return () => ({
    source: 'fixture:' + url.pathname.split('/').slice(-2).join('/'),
    cursor: null,
    items: JSON.parse(readFileSync(url, 'utf8'))
  })
}

export function dataset(meta, fetchBatch, normalize, open = sqliteStore) {
  if (!/^[a-z][a-z0-9_]*$/.test(meta.id)) throw Error('数据集标识无效')
  return {
    meta,
    open(root) {
      const store = open(root, meta.id)
      return {
        read: store.read,
        status: store.status,
        close: store.close,
        async sync() {
          const { cursor } = store.status()
          const batch = await fetchBatch(cursor)
          if (!batch.source || !Array.isArray(batch.items)) throw Error('来源或批次格式无效')
          const keys = new Set()
          const rows = batch.items.map(item => {
            const { key, payload } = normalize(item)
            if (!key || keys.has(key)) throw Error('批次中存在空键或重复键')
            keys.add(key)
            return { key, payload }
          })
          return store.save({ rows, source: batch.source, cursor: batch.cursor ?? null }, cursor)
        }
      }
    }
  }
}

export function required(...values) {
  if (values.some(v => typeof v !== 'string' || !v.trim())) throw Error('必填文本无效')
}
