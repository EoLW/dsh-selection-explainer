// Audit: every --dsw-* the plugin uses must be defined by the installed theme.
//
//   node tests/audit-tokens.js [--plugin client.js] [--theme <styles dir>]
//
// The theme styles live inside the DSH install (app.asar). Pass --theme or set
// DSH_THEME_DIR when the default install locations do not match yours.
const fs = require('node:fs')
const path = require('node:path')

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

const RELATIVE = [
  'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles',
  'Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles',
]

function themeDir() {
  const explicit = argValue('--theme') ?? process.env.DSH_THEME_DIR
  const candidates = []
  if (explicit !== undefined) candidates.push(explicit)
  for (const base of [process.env.DSH_INSTALL, 'C:/Program Files/DeepSeek Harness', '/Applications/DeepSeek Harness.app', '/opt/DeepSeek Harness']) {
    if (base === undefined || base === '') continue
    for (const rel of RELATIVE) candidates.push(path.join(base, rel))
  }
  for (const dir of candidates) if (fs.existsSync(dir)) return dir
  console.error('Cannot find the DSH theme styles. Pass --theme <dir> (the one holding design-platform.css) or set DSH_THEME_DIR.')
  process.exit(2)
}

const themeDirPath = themeDir()
const plugin = argValue('--plugin') ?? path.resolve(__dirname, '..', 'client.js')

const sources = ['design-platform.css', 'base.css', 'gradient-shadow-text.css', 'scrollbar.css', 'focus.css', 'corner-shape.css']
const defined = new Map() // token -> Set(file)
for (const file of sources) {
  let text
  try { text = fs.readFileSync(path.join(themeDirPath, file), 'utf8') } catch { continue }
  for (const m of text.matchAll(/(--(?:dsw|dsh)-[a-z0-9-]+)\s*:/g)) {
    if (!defined.has(m[1])) defined.set(m[1], new Set())
    defined.get(m[1]).add(file)
  }
}

const pluginText = fs.readFileSync(plugin, 'utf8')
const used = new Map() // token -> count
for (const m of pluginText.matchAll(/--(?:dsw|dsh)-[a-z0-9-]+/g)) used.set(m[0], (used.get(m[0]) ?? 0) + 1)

const missing = []
const found = []
for (const [token, count] of [...used].sort()) {
  if (defined.has(token)) found.push({ token, count, files: [...defined.get(token)].join(',') })
  else missing.push({ token, count })
}

console.log('theme: ' + themeDirPath)
console.log('theme token definitions: ' + defined.size)
console.log('tokens used by the plugin: ' + used.size)
console.log('--- defined ---')
for (const row of found) console.log('  ' + row.token + '  x' + row.count + '  [' + row.files + ']')
console.log('--- NOT DEFINED BY THE THEME ---')
if (missing.length === 0) console.log('  (none)')
for (const row of missing) console.log('  ' + row.token + '  x' + row.count)
process.exitCode = missing.length === 0 ? 0 : 1