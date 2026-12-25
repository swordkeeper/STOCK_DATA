import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

// One file per dataset. Each key has a current row and zero or more prior revisions.
export function sqliteStore(root, id, readOnly = false) {
  if (!readOnly) mkdirSync(root, { recursive: true })
  const db = new DatabaseSync(join(root, id + '.sqlite'), {readOnly})
  if (!readOnly) db.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS records (
      revision INTEGER PRIMARY KEY, key TEXT NOT NULL, source TEXT NOT NULL,
      captured TEXT NOT NULL, payload TEXT NOT NULL, current INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS latest ON records(key) WHERE current=1;
    CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, last_success TEXT, cursor TEXT);
  `)
  function status() {
    return db.prepare('SELECT last_success, cursor FROM state WHERE id=1').get()
      ?? { last_success: null, cursor: null }
  }
  return {
    status,
    save(batch, cursorBefore) {
      db.exec('BEGIN IMMEDIATE')
      try {
        if (status().cursor !== cursorBefore) throw Error('更新进度已变化，请重新同步')
        const current = db.prepare('SELECT payload, source FROM records WHERE key=? AND current=1')
        const retire = db.prepare('UPDATE records SET current=0 WHERE key=? AND current=1')
        const insert = db.prepare('INSERT INTO records(key, source, captured, payload, current) VALUES (?,?,?,?,1)')
        const now = new Date().toISOString()
        let changed = 0
        for (const { key, payload } of batch.rows) {
          const json = JSON.stringify(payload)
          const prev = current.get(key)
          if (prev?.payload === json && prev.source === batch.source) continue
          retire.run(key)
          insert.run(key, batch.source, now, json)
          changed++
        }
        db.prepare('INSERT OR REPLACE INTO state VALUES (1,?,?)').run(now, batch.cursor)
        db.exec('COMMIT')
        return { changed, last_success: now }
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },
    read({ key, history = false, limit = 50, byKey = false } = {}) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw Error('limit 范围为 1 至 500')
      const filters = []
      if (!history) filters.push('current=1')
      if (key !== undefined) filters.push('key=?')
      const where = filters.length ? ' WHERE ' + filters.join(' AND ') : ''
      const order = byKey ? 'key DESC, revision DESC' : 'revision DESC'
      return db.prepare('SELECT * FROM records' + where + ' ORDER BY ' + order + ' LIMIT ?')
        .all(...(key === undefined ? [] : [key]), limit)
        .map(row => ({ ...row, payload: JSON.parse(row.payload) }))
    },
    close: () => db.close()
  }
}
