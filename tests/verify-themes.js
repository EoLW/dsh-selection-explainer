// Verify every alias token the plugin uses is defined for both themes,
// and that the shipped CSS contains no literal color values.
//
//   node tests/verify-themes.js [--plugin client.js] [--theme <styles dir>]
const fs = require('node:fs')
const path = require('node:path')

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

const RELATIVE = [
  'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles/design-platform.css',
  'Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles/design-platform.css',
]

function themeFile() {
  const explicit = argValue('--theme') ?? process.env.DSH_THEME_DIR
  const candidates = []
  if (explicit !== undefined) {
    candidates.push(fs.existsSync(explicit) && explicit.endsWith('.css') ? explicit : path.join(explicit, 'design-platform.css'))
  }
  for (const base of [process.env.DSH_INSTALL, 'C:/Program Files/DeepSeek Harness', '/Applications/DeepSeek Harness.app', '/opt/DeepSeek Harness']) {
    if (base === undefined || base === '') continue
    for (const rel of RELATIVE) candidates.push(path.join(base, rel))
  }
  for (const file of candidates) if (fs.existsSync(file)) return file
  console.error('Cannot find design-platform.css. Pass --theme <dir> or set DSH_THEME_DIR.')
  process.exit(2)
}

const theme = themeFile()
const plugin = argValue('--plugin') ?? path.resolve(__dirname, '..', 'client.js')

const css = fs.readFileSync(theme, 'utf8')
const source = fs.readFileSync(plugin, 'utf8')
const used = [...new Set(source.match(/--dsw-[a-z0-9-]+/g) ?? [])].sort()
const alias = used.filter(token => token.includes('--dsw-alias-'))

let bad = 0
for (const token of alias) {
  const definitions = (css.match(new RegExp(token.replace(/[-]/g, '\\-') + '\\s*:', 'g')) ?? []).length
  const ok = definitions >= 2
  if (!ok) bad++
  console.log((ok ? 'both themes  ' : 'ONE THEME    ') + token + '  (definitions=' + definitions + ')')
}

const literals = source.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) ?? []
console.log('theme: ' + theme)
console.log('alias tokens missing one theme: ' + bad)
console.log('literal colors in the client module: ' + literals.length)
process.exitCode = bad === 0 && literals.length === 0 ? 0 : 1