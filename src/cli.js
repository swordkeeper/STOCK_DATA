import { list, run } from './catalog.js'
import { api } from './http.js'

const [action, id, key] = process.argv.slice(2)
function print(value) {
  console.log(JSON.stringify(value, null, 2))
}

try {
  if (action === 'list') print(list())
  else if (action === 'serve') {
    const server = api()
    server.listen(8787, '127.0.0.1', () => console.log('http://127.0.0.1:8787/datasets'))
  } else if (['lookup','sync','read','history','status'].includes(action) && id) {
    print(await run(id, action === 'history' ? 'read' : action, { key, history: action === 'history' }))
  } else throw Error('node src/cli.js list | serve | lookup/sync/read/history/status <数据集> [记录键]')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
