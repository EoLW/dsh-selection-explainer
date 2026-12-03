#!/usr/bin/env node
/**
 * Delete side-chat sessions (the child conversations an "ask in side chat" leaves
 * behind) and their log directories from this machine.
 *
 * DSH exposes no session-delete API, so this reaches into `~/.dsh` directly.
 * That is why it is a manual tool with a dry run by default:
 *
 *   node scripts/purge-sidechats.mjs                 # list what would go, change nothing
 *   node scripts/purge-sidechats.mjs --yes           # delete what the dry run listed
 *   node scripts/purge-sidechats.mjs --all           # include side chats that are not archived
 *   node scripts/purge-sidechats.mjs --workspace plug # only session buckets matching a path fragment
 *
 * Close DSH first: the workspace store is rewritten from memory at runtime, so a
 * purge while the app is open can be undone (or leave the store ahead of disk).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { pathToFileURL } from 'node:url'

/** First frame of a session log, or null when it is unreadable. */
export function parseHeader(buffer) {
  let text
  try {
    // A session log is a zstd frame chain; the header is the first line of the
    // first frame, which is all this needs.
    text = zlib.zstdDecompressSync(buffer).toString('utf8')
  } catch (_notZstd) {
    return null
  }
  const line = text.split('\n')[0]
  if (typeof line !== 'string' || !line.startsWith('{')) return null
  try {
    const header = JSON.parse(line)
    return header !== null && typeof header === 'object' && header.type === 'session' ? header : null
  } catch (_notJson) {
    return null
  }
}

/** Side chats are seeded subagent sessions; everything else is left alone. */
export function isSideChat(header) {
  if (header === null || header === undefined) return false
  if (header.origin !== 'subagent') return false
  return header.isSeeded === true
}

/**
 * Pick the rows to delete.
 * @param rows - `{ id, header, archived, bucket, dir, bytes }` per session log.
 * @param options - `{ all }`; by default only archived rows are eligible.
 */
export function selectTargets(rows, options = {}) {
  return rows.filter(row => {
    if (!isSideChat(row.header)) return false
    if (options.all === true) return true
    return row.archived === true
  })
}

/** Drop ids from the workspace store: archived list and every workspace row. */
export function removeFromStore(store, ids) {
  const wanted = new Set(ids)
  const bare = new Set([...ids].map(id => id.replace(/^session-/u, '')))
  const matches = value => typeof value === 'string' && (wanted.has(value) || bare.has(value.replace(/^session-/u, '')))
  const next = JSON.parse(JSON.stringify(store))
  if (Array.isArray(next?.global?.archivedSessionIds)) {
    next.global.archivedSessionIds = next.global.archivedSessionIds.filter(id => !matches(id))
  }
  for (const workspace of Object.values(next?.tables?.workspaces ?? {})) {
    if (workspace === null || typeof workspace !== 'object' || !Array.isArray(workspace.sessionIds)) continue
    workspace.sessionIds = workspace.sessionIds.filter(id => !matches(id))
  }
  return next
}

/** Every session directory of every bucket, with its header and size. */
function collect(sessionsRoot, bucketFragment) {
  const rows = []
  let buckets
  try {
    buckets = fs.readdirSync(sessionsRoot, { withFileTypes: true }).filter(entry => entry.isDirectory())
  } catch (_noRoot) {
    return rows
  }
  for (const bucket of buckets) {
    if (bucketFragment !== undefined && !bucket.name.includes(bucketFragment)) continue
    const bucketDir = path.join(sessionsRoot, bucket.name)
    for (const entry of fs.readdirSync(bucketDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = path.join(bucketDir, entry.name)
      const file = path.join(dir, 'session.v4.jsonl.zstd')
      if (!fs.existsSync(file)) continue
      const bytes = fs.statSync(file).size
      let header = null
      try {
        header = parseHeader(fs.readFileSync(file))
      } catch (_unreadable) {
        header = null
      }
      rows.push({ id: entry.name, dir, bucket: bucket.name, bytes, header })
    }
  }
  return rows
}

function main(argv) {
  const yes = argv.includes('--yes')
  const all = argv.includes('--all')
  const workspaceAt = argv.indexOf('--workspace')
  const fragment = workspaceAt === -1 ? undefined : argv[workspaceAt + 1]
  const home = os.homedir()
  const sessionsRoot = path.join(home, '.dsh', 'sessions')
  const storePath = path.join(home, '.dsh', 'storages', 'workspace.json')

  let store = null
  let archived = new Set()
  try {
    store = JSON.parse(fs.readFileSync(storePath, 'utf8'))
    for (const id of store?.global?.archivedSessionIds ?? []) archived.add(String(id))
  } catch (_noStore) {
    store = null
  }

  const rows = collect(sessionsRoot, fragment).map(row => ({
    ...row,
    archived: archived.has(row.id) || archived.has('session-' + row.id),
  }))
  const targets = selectTargets(rows, { all })
  const totalBytes = targets.reduce((sum, row) => sum + row.bytes, 0)

  console.log(`sessions scanned : ${rows.length}`)
  console.log(`side chats found : ${rows.filter(row => isSideChat(row.header)).length}`)
  console.log(`would delete     : ${targets.length}  (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`)
  console.log(all ? 'mode             : --all (archived and live)' : 'mode             : archived only')
  for (const row of targets.slice(0, 40)) {
    const parent = row.header?.parentSession ?? '?'
    console.log(`  - ${row.id}  parent=${parent}  ${(row.bytes / 1024 / 1024).toFixed(2)} MB`)
  }
  if (targets.length > 40) console.log(`  … and ${targets.length - 40} more`)

  if (!yes) {
    console.log('\ndry run: nothing was deleted. Re-run with --yes to delete these.')
    return 0
  }
  if (targets.length === 0) return 0

  const ids = targets.map(row => row.id)
  try {
    if (store !== null) {
      fs.copyFileSync(storePath, storePath + '.bak')
      fs.writeFileSync(storePath, JSON.stringify(removeFromStore(store, ids), null, 1))
      console.log(`workspace store rewritten (backup: ${storePath}.bak)`)
    }
  } catch (error) {
    console.error('could not rewrite the workspace store: ' + error.message)
    console.error('refusing to delete logs while the store still lists them.')
    return 1
  }
  for (const row of targets) {
    try {
      fs.rmSync(row.dir, { recursive: true, force: true })
    } catch (error) {
      console.error(`failed to delete ${row.id}: ${error.message}`)
    }
  }
  console.log(`deleted ${targets.length} side chat(s)`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
