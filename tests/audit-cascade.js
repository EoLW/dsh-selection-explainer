// Cascade audit: parse the plugin stylesheet and report places where a later
// rule with equal-or-higher specificity overwrites an earlier declared value.
//
//   node tests/audit-cascade.js
//
// Exits non-zero when the same exact selector declares one property twice, or
// when a later rule overwrites an earlier one for the same exact selector.

const path = require('node:path')

const plugin = process.argv[2] === undefined
  ? path.resolve(__dirname, '..', 'client.js')
  : path.resolve(process.argv[2])

// --- load the stylesheet without a browser -------------------------------
const styles = []
global.document = {
  querySelector: () => null,
  createElement: () => ({ dataset: {}, textContent: '', remove() {} }),
  head: { appendChild: (tag) => { styles.push(tag) } },
  getSelection: () => null,
  addEventListener: () => {},
  removeEventListener: () => {},
}
global.window = {
  __ModuleLoader__: { load: ({ factory }) => { mod = factory(required) } },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
}
global.navigator = { clipboard: { writeText: () => Promise.resolve() } }
global.MutationObserver = class { observe() {} disconnect() {} }

const required = (id) => {
  if (id === 'react') {
    return {
      createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
      useState: (initial) => [initial, () => {}],
      useEffect: () => {},
      useRef: () => ({ current: null }),
      useSyncExternalStore: (_s, get) => get(),
      Fragment: 'fragment',
    }
  }
  if (id === 'react-dom') return { createPortal: (node) => node }
  throw new Error('unexpected require: ' + id)
}

let mod
require(plugin)
mod.apply({
  effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
  locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
  get: () => undefined,
  slots: { inject: (_owner, cb) => cb(), register: () => () => {} },
})
const css = styles.map(tag => tag.textContent).join('\n')

// --- parse ---------------------------------------------------------------
function parseDeclarations(body) {
  return body.split(';')
    .map(part => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colon = part.indexOf(':')
      return { property: part.slice(0, colon).trim(), value: part.slice(colon + 1).trim() }
    })
}

function parseRules(text, media = null, start = 0) {
  const rules = []
  let index = start
  while (index < text.length) {
    const open = text.indexOf('{', index)
    if (open === -1) break
    const prelude = text.slice(index, open).trim()
    let depth = 1
    let cursor = open + 1
    while (cursor < text.length && depth > 0) {
      if (text[cursor] === '{') depth++
      else if (text[cursor] === '}') depth--
      cursor++
    }
    const body = text.slice(open + 1, cursor - 1)
    if (prelude.startsWith('@media')) {
      rules.push(...parseRules(body, prelude, 0))
    } else {
      rules.push({ selectors: prelude.split(',').map(part => part.trim()).filter(Boolean), declarations: parseDeclarations(body), media })
    }
    index = cursor
  }
  return rules
}

function specificity(selector) {
  const attrs = (selector.match(/\[[^\]]*\]/g) ?? []).length
  const classes = (selector.match(/\.[A-Za-z0-9_-]+/g) ?? []).length
  const pseudoElements = (selector.match(/::[a-z-]+/g) ?? []).length
  const pseudoClasses = (selector.match(/(?<!:):[a-z-]+/g) ?? []).length
  const stripped = selector.replace(/\[[^\]]*\]/g, '').replace(/\.[A-Za-z0-9_-]+/g, '')
  const elements = (stripped.match(/(^|[\s>+~])[a-z][a-z0-9-]*/g) ?? []).length
  return (classes + attrs + pseudoClasses) * 100 + (elements + pseudoElements)
}

const rules = parseRules(css)
console.log('rules parsed: ' + rules.length)

// --- 1. duplicate declarations inside one rule ---------------------------
let duplicates = 0
for (const rule of rules) {
  const seen = new Map()
  for (const declaration of rule.declarations) {
    if (seen.has(declaration.property)) {
      console.log('DUPLICATE  ' + rule.selectors.join(', ') + ' :: ' + declaration.property
        + ' (' + seen.get(declaration.property) + ' -> ' + declaration.value + ')')
      duplicates++
    }
    seen.set(declaration.property, declaration.value)
  }
}

// --- 2. same exact selector, same property, declared more than once ------
const bySelector = new Map()
rules.forEach((rule, ruleIndex) => {
  for (const selector of rule.selectors) {
    const key = selector.replace(/\s+/g, ' ')
    const list = bySelector.get(key) ?? []
    for (const declaration of rule.declarations) {
      list.push({ ...declaration, ruleIndex, media: rule.media })
    }
    bySelector.set(key, list)
  }
})
let overrides = 0
const INTENTIONAL = [
  { selector: '.dsh-se-pin', property: 'padding', from: '3px 8px', to: '0', why: 'icon button sizing' },
  { selector: '.dsh-se-model', property: 'flex', from: '0 0 auto', to: '0 1 auto', why: 'model label shrinks' },
  {
    selector: '.dsh-se-pin[data-pinned="true"]', property: 'color',
    from: 'var(--dsw-alias-label-primary)', to: 'var(--dsw-alias-state-business-primary)',
    why: 'pinned accent must win over the active-state rule',
  },
  { selector: '.dsh-se-panel', property: 'gap', from: '2px', to: '6px', why: 'panel gap is wider than the picker gap' },
]
let unexpected = 0
for (const [selector, declarations] of bySelector) {
  const seen = new Map()
  for (const declaration of declarations) {
    const previous = seen.get(declaration.property)
    if (previous !== undefined && previous.value !== declaration.value) {
      const allowed = INTENTIONAL.find(row => row.selector === selector
        && row.property === declaration.property
        && row.from === previous.value && row.to === declaration.value)
      console.log((allowed === undefined ? 'UNEXPECTED ' : 'intentional ')
        + selector + ' :: ' + declaration.property
        + ' ("' + previous.value + '" -> "' + declaration.value + '")'
        + (allowed === undefined ? '' : '  [' + allowed.why + ']'))
      if (allowed === undefined) unexpected++
      else overrides++
    }
    seen.set(declaration.property, declaration)
  }
}

// --- 3. equal-specificity overwrite across overlapping class selectors ---
// Only compares rules whose selectors share the same leading class (same
// element family), which is where an unintended cascade bug can hide.
const family = (selector) => (selector.match(/\.dsh-se-[a-z-]+/) ?? [''])[0]
const declarationsByProperty = new Map()
rules.forEach((rule, ruleIndex) => {
  for (const selector of rule.selectors) {
    for (const declaration of rule.declarations) {
      const list = declarationsByProperty.get(declaration.property) ?? []
      list.push({ selector, value: declaration.value, ruleIndex, specificity: specificity(selector), media: rule.media, family: family(selector) })
      declarationsByProperty.set(declaration.property, list)
    }
  }
})
const suspicious = []
for (const [property, list] of declarationsByProperty) {
  for (let later = 0; later < list.length; later++) {
    for (let earlier = 0; earlier < later; earlier++) {
      const a = list[earlier]
      const b = list[later]
      if (a.family !== b.family || a.selector === b.selector) continue
      if (a.value === b.value) continue
      if (a.media !== b.media) continue
      // Later rule wins only when its specificity is not lower.
      if (b.specificity < a.specificity) continue
      // State-only differences are intentional (hover/focus/disabled/data-*).
      if (/[:[]/.test(a.selector) || /[:[]/.test(b.selector)) continue
      suspicious.push({ property, a, b })
    }
  }
}
console.log('--- equal-specificity overwrites across different selectors ---')
for (const row of suspicious) {
  console.log('  ' + row.property + ': ' + row.a.selector + ' (' + row.a.value + ')  ->  '
    + row.b.selector + ' (' + row.b.value + ')')
}
if (suspicious.length === 0) console.log('  (none)')

console.log('duplicate declarations: ' + duplicates
  + ', intentional overrides: ' + overrides
  + ', unexpected overrides: ' + unexpected
  + ', suspicious cross-selector: ' + suspicious.length)
const ok = duplicates === 0 && unexpected === 0 && suspicious.length === 0
console.log(ok ? 'CASCADE OK' : 'CASCADE FAILED')
process.exitCode = ok ? 0 : 1
