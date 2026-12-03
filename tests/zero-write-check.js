// Zero-write check: prove that explaining a selection writes nothing to any
// Session log of the workspace.
//
//   node tests/zero-write-check.js --workspace <workspace> --save <file>
//   (click "解释" in the page, wait for the card)
//   node tests/zero-write-check.js --workspace <workspace> --compare <file>
//
// Scope is the PARENT Session: click "解释" only. Clicking "追问" opens a side
// chat, and the plugin that owns that feature (dsh-better-sidebar) creates and
// persists a child Session on purpose — that legitimately changes the hashes
// and is not what this script measures.
//
// The plugin may live outside the workspace (e.g. ...\plugins\<name>), so pass
// --workspace explicitly; without it the script infers "two levels up", which
// only works when the plugin sits inside the workspace.
//
// The logs are multi-frame zstd, so event counts are not readable in one
// decompress pass; byte size + SHA-256 over every log in the workspace proves
// "nothing was written", which is the property under test.

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

/** Every Session log of the workspace, keyed by the sessions-dir bucket name. */
function collectLogs() {
  const root = path.join(os.homedir(), '.dsh', 'sessions')
  const explicit = argValue('--workspace')
  const workspace = explicit === undefined
    ? path.basename(path.resolve(__dirname, '..', '..'))
    : path.basename(path.resolve(explicit))
  const files = []
  for (const bucket of fs.readdirSync(root, { withFileTypes: true })) {
    if (!bucket.isDirectory() || !bucket.name.includes(workspace)) continue
    const dir = path.join(root, bucket.name)
    for (const session of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!session.isDirectory()) continue
      const file = path.join(dir, session.name, 'session.v4.jsonl.zstd')
      if (fs.existsSync(file)) files.push(file)
    }
  }
  if (files.length === 0) {
    throw new Error('no session log for workspace "' + workspace + '" under ' + root
      + (explicit === undefined ? ' — pass --workspace <path> when the plugin lives outside the workspace' : ''))
  }
  return files.sort()
}

function fingerprint(file) {
  const bytes = fs.readFileSync(file)
  return {
    file,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  }
}

function snapshot() {
  const files = collectLogs().map(fingerprint)
  const total = files.reduce((sum, row) => sum + row.bytes, 0)
  return { workspaceLogs: files.length, totalBytes: total, files }
}

function main() {
  const current = snapshot()
  const compareWith = argValue('--compare')
  if (compareWith === undefined) {
    const save = argValue('--save')
    if (save !== undefined) fs.writeFileSync(path.resolve(save), JSON.stringify(current, null, 2) + '\n', 'utf8')
    console.log(JSON.stringify({
      workspaceLogs: current.workspaceLogs,
      totalBytes: current.totalBytes,
      files: current.files.map(row => ({ file: path.basename(path.dirname(row.file)), bytes: row.bytes })),
    }, null, 2))
    return
  }
  const baseline = JSON.parse(fs.readFileSync(path.resolve(compareWith), 'utf8'))
  const before = new Map(baseline.files.map(row => [row.file, row]))
  const after = new Map(current.files.map(row => [row.file, row]))
  const changed = []
  for (const [file, row] of after) {
    const previous = before.get(file)
    if (previous === undefined) { changed.push({ file, reason: 'new log' }); continue }
    if (previous.bytes !== row.bytes || previous.sha256 !== row.sha256) {
      changed.push({ file, reason: 'written', beforeBytes: previous.bytes, afterBytes: row.bytes })
    }
  }
  for (const [file] of before) if (!after.has(file)) changed.push({ file, reason: 'removed' })
  const verdict = changed.length === 0 ? 'unchanged (zero write)' : 'CHANGED'
  console.log(JSON.stringify({
    workspaceLogs: { before: baseline.workspaceLogs, after: current.workspaceLogs },
    totalBytes: { before: baseline.totalBytes, after: current.totalBytes },
    changed,
    verdict,
  }, null, 2))
  process.exitCode = changed.length === 0 ? 0 : 1
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
