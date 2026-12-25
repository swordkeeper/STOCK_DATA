import dhq from '../datasets/dhq/index.js'
import jygs from '../datasets/jygs/index.js'
import kph from '../datasets/kph/index.js'
import daily from '../datasets/kline_daily/index.js'
import minute from '../datasets/kline_1m/index.js'
import prices from '../datasets/prices/index.js'
import sectors from '../datasets/sectors/index.js'
import statements from '../datasets/statements/index.js'
import { fileURLToPath } from 'node:url'

export const catalog = new Map()
for (const entry of [jygs, kph, dhq, daily, minute, prices, sectors, statements]) {
  if (catalog.has(entry.meta.id)) throw Error('数据集标识重复')
  catalog.set(entry.meta.id, entry)
}
export const list = () => Array.from(catalog.values(), d => d.meta)
export const defaultRoot = fileURLToPath(new URL('../data/demo/', import.meta.url))

export async function run(id, action, options, root = defaultRoot) {
  const entry = catalog.get(id)
  if (!entry) throw Error('未知数据集')
  const data = entry.open(root === defaultRoot && ['jygs','kph','dhq'].includes(id) ? undefined : root)
  try {
    switch (action) {
      case 'intervals': return data.intervals()
      case 'query': return await data.query(options.action,options)
      case 'sync': return await data.sync(options?.key)
      case 'read': return await data.read(options)
      case 'live': return await data.live()
      case 'lookup': return await data.lookup(options.key)
      case 'status': return await data.status()
      default: throw Error('未知操作')
    }
  } finally {
    data.close()
  }
}
