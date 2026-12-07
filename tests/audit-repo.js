// Repo audit: bundle identity drift, private machine paths, ignored artifacts,
// CHANGELOG drift.
//
//   node tests/audit-repo.js
//
// The npm package ships tests, docs and the bundle manifest, so a stale
// identity or a machine-specific path reaches users. Exit code 1 lists every
// finding as file:line.
const fs = require('node:fs')
const path = require('node:path')

const repo = path.resolve(__dirname, '..')
const SKIP_DIRS = new Set(['.git', 'node_modules', 'coverage', '.cache'])
const SKIP_PATHS = new Set(['tests/results'])
const TEXT_EXT = new Set(['.js', '.json', '.md', '.yml', '.yaml', '.txt', '.css', '.html', '.svg'])

// Only paths that are private to one machine. A default install location such
// as C:\Program Files\DeepSeek Harness is legitimate documentation.
const FORBIDDEN = [
  { pattern: /C:\\Users\\/i, why: 'Windows user home' },
  { pattern: /D:\\ProgramsData/i, why: 'machine-specific data root' },
  { pattern: /\/Users\/[A-Za-z0-9._-]+\//, why: 'macOS user home' },
  { pattern: /\/home\/[A-Za-z0-9._-]+\//, why: 'Linux user home' },
]

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const rel = path.relative(repo, full).split(path.sep).join('/')
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || SKIP_PATHS.has(rel)) continue
      walk(full, out)
    } else if (TEXT_EXT.has(path.extname(entry.name))) {
      out.push(rel)
    }
  }
  return out
}

const findings = []
for (const rel of walk(repo, [])) {
  const lines = fs.readFileSync(path.join(repo, rel), 'utf8').split('\n')
  lines.forEach((line, index) => {
    for (const rule of FORBIDDEN) {
      if (rule.pattern.test(line)) {
        findings.push(rel + ':' + (index + 1) + ' [' + rule.why + '] ' + line.trim().slice(0, 120))
      }
    }
  })
}

// tests/results holds session ids and absolute paths; it must stay ignored.
const ignore = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8')
if (!ignore.includes('tests/results')) {
  findings.push('.gitignore: missing tests/results (session data must stay untracked)')
}

// package.json.name, the patch entry name and the client module id all decide
// whether the host mounts this bundle; a rename must move all three together.
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'))
const patchName = /name:\s*'([^']+)'/.exec(fs.readFileSync(path.join(repo, 'cordis.patch.yml'), 'utf8'))
const clientId = /id:\s*'([^']+)'/.exec(fs.readFileSync(path.join(repo, 'client.js'), 'utf8'))
const names = [pkg.name, patchName === null ? undefined : patchName[1], clientId === null ? undefined : clientId[1]]
if (new Set(names).size !== 1 || names.some(name => typeof name !== 'string' || name === '')) {
  findings.push('identity: package.json.name=' + names[0] + ', cordis.patch.yml name=' + names[1] + ', client.js id=' + names[2])
}

// package.json / tag / CHANGELOG must agree (AGENTS.md 发版). The release
// workflow only checks the tag against package.json; this is the third leg.
const headings = fs.readFileSync(path.join(repo, 'CHANGELOG.md'), 'utf8')
  .split('\n')
  .map((line, index) => ({ at: index + 1, name: line }))
  .filter(entry => /^##\s+/.test(entry.name))
  .map(entry => ({ at: entry.at, token: entry.name.replace(/^##\s+/, '').trim().split(/\s+/)[0] }))
if (!headings.some(h => h.token === pkg.version)) {
  findings.push('CHANGELOG.md: missing "## ' + pkg.version + '" (package.json version)')
}
const unreleased = headings.findIndex(h => h.token === 'Unreleased')
if (unreleased > 0) {
  findings.push('CHANGELOG.md:' + headings[unreleased].at + ' "## Unreleased" must come before released versions')
}

// The README install line is the command users copy; it carries the package
// name, so a rename must reach it too.
const readme = fs.readFileSync(path.join(repo, 'README.md'), 'utf8')
const installLine = 'dsh plugin --profile web add ' + pkg.name
if (!readme.includes(installLine)) {
  findings.push('README.md: missing install command "' + installLine + '"')
}

for (const finding of findings) console.log('FAIL  ' + finding)
console.log('files scanned: ' + walk(repo, []).length + ', findings: ' + findings.length)
console.log(findings.length === 0 ? 'REPO OK' : 'REPO FAILED')
process.exitCode = findings.length === 0 ? 0 : 1