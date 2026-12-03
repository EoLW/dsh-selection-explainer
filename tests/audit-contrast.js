// Resolve the card's surface and label tokens per theme and report contrast.
//
//   node tests/audit-contrast.js [--theme <styles dir>]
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

const text = fs.readFileSync(themeFile(), 'utf8')

// Every token may be defined once per theme; file order gives light then dark.
const defs = new Map()
for (const m of text.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
  if (!defs.has(m[1])) defs.set(m[1], [])
  defs.get(m[1]).push(m[2].trim())
}

function resolve(token, index, depth = 0) {
  const values = defs.get(token)
  if (values === undefined || depth > 4) return undefined
  const value = values[Math.min(index, values.length - 1)]
  const ref = value.match(/^var\((--[a-z0-9-]+)\)$/)
  if (ref !== null) return resolve(ref[1], index, depth + 1)
  return value
}

function rgb(value) {
  const hex = value.match(/^#([0-9a-f]{3,8})$/i)
  if (hex !== null) {
    const h = hex[1]
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h
    return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16))
  }
  const nums = value.match(/rgba?\(([^)]+)\)/)
  if (nums === null) return undefined
  return nums[1].split(',').slice(0, 3).map(part => Number(part.trim()))
}

function luminance([r, g, b]) {
  const channel = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const rows = ['label-primary', 'label-secondary', 'label-caption', 'label-tertiary']
for (const [name, index] of [['light', 0], ['dark', 1]]) {
  const surfaceValue = resolve('--dsw-alias-bg-layer-2', index)
  const surface = rgb(surfaceValue)
  console.log('--- ' + name + ' --- layer-2=' + JSON.stringify(surface) + ' (' + surfaceValue + ')')
  for (const row of rows) {
    const colorValue = resolve('--dsw-alias-' + row, index)
    const color = rgb(colorValue)
    console.log('  ' + row.padEnd(17) + 'contrast=' + contrast(surface, color).toFixed(2) + ':1   ' + colorValue)
  }
  const field = rgb(resolve('--dsw-alias-bg-layer-3', index))
  console.log('  textarea layer-3=' + JSON.stringify(field) + ' primary contrast=' + contrast(field, rgb(resolve('--dsw-alias-label-primary', index))).toFixed(2) + ':1')
}