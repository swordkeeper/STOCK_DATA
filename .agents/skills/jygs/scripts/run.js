// Compatibility entry point. Historical write commands are disabled.
const args = process.argv.slice(2)
async function main() {
  const {run} = await import('../../../../src/catalog.js')
  const index = args.indexOf('--date')
  if (index < 0) return console.log(await run('jygs','status'))
  const key = args[index+1]
  console.log(JSON.stringify(await run('jygs','lookup',{key})))
}
main().catch(e=>{ console.error(e.message); process.exitCode=1 })
