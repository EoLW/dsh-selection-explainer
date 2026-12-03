// Purge tool: the pure parts. Nothing here touches a real profile directory.
const path = require('node:path')
const zlib = require('node:zlib')
const { pathToFileURL } = require('node:url')

const toolPath = path.resolve(__dirname, '..', 'scripts', 'purge-sidechats.mjs')

const results = []
function check(name, condition, detail) {
  results.push({ name, ok: condition === true, detail })
  if (condition === true) console.log('pass  ' + name)
  else console.log('FAIL  ' + name + (detail === undefined ? '' : ' :: ' + detail))
}

/** One zstd frame holding a session header line, the way DSH writes it. */
function frame(header) {
  return zlib.zstdCompressSync(Buffer.from(JSON.stringify(header) + '\n{"type":"event"}\n', 'utf8'))
}

;(async () => {
  const tool = await import(pathToFileURL(toolPath).href)

  // parseHeader
  const header = { type: 'session', version: 4, id: 'abc', origin: 'subagent', isSeeded: true, parentSession: 'session-p' }
  const parsed = tool.parseHeader(frame(header))
  check('parse: reads the first line', parsed !== null && parsed.id === 'abc', JSON.stringify(parsed))
  check('parse: garbage is null', tool.parseHeader(Buffer.from('not zstd at all')) === null)

  // isSideChat
  check('side chat: seeded subagent', tool.isSideChat(header) === true)
  check('side chat: unseeded subagent is not one', tool.isSideChat({ origin: 'subagent', isSeeded: false }) === false)
  check('side chat: a user session is not one', tool.isSideChat({ origin: 'user', isSeeded: true }) === false)
  check('side chat: missing header is not one', tool.isSideChat(null) === false)

  // selectTargets
  const rows = [
    { id: 'a', header: { origin: 'subagent', isSeeded: true }, archived: true },
    { id: 'b', header: { origin: 'subagent', isSeeded: true }, archived: false },
    { id: 'c', header: { origin: 'subagent', isSeeded: false }, archived: true },
    { id: 'd', header: { origin: 'user', isSeeded: true }, archived: true },
  ]
  const archivedOnly = tool.selectTargets(rows, {})
  check('select: archived side chats only', archivedOnly.length === 1 && archivedOnly[0].id === 'a', JSON.stringify(archivedOnly))
  const allSideChats = tool.selectTargets(rows, { all: true })
  check('select: --all takes live ones too', allSideChats.length === 2, JSON.stringify(allSideChats.map(row => row.id)))

  // removeFromStore
  const store = {
    unit: { name: 'workspace' },
    global: { archivedSessionIds: ['session-a', 'session-z'] },
    tables: {
      workspaces: {
        w1: { sessionIds: ['session-a', 'session-q', 'b'] },
        w2: { sessionIds: ['session-z'] },
      },
    },
  }
  const next = tool.removeFromStore(store, ['a', 'b'])
  check('store: archived list pruned', JSON.stringify(next.global.archivedSessionIds) === JSON.stringify(['session-z']),
    JSON.stringify(next.global.archivedSessionIds))
  check('store: workspace rows pruned', JSON.stringify(next.tables.workspaces.w1.sessionIds) === JSON.stringify(['session-q']),
    JSON.stringify(next.tables.workspaces.w1.sessionIds))
  check('store: other workspaces untouched', JSON.stringify(next.tables.workspaces.w2.sessionIds) === JSON.stringify(['session-z']))
  check('store: the input is not mutated', store.global.archivedSessionIds.length === 2)
  check('store: unknown tables survive', typeof next.unit === 'object' && next.unit.name === 'workspace')

  const failed = results.filter(entry => !entry.ok)
  if (failed.length > 0) {
    console.log('\n' + failed.length + ' check(s) failed')
    process.exitCode = 1
  } else {
    console.log('\nPURGE OK')
  }
})().catch(error => {
  console.error(error)
  process.exitCode = 1
})
