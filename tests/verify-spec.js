// Verify that the shipped CSS matches the reviewed design spec.
// Loads the client module with stubs, captures the injected stylesheet, then
// checks each design decision against the real CSS text.
const path = require('node:path')

const plugin = process.argv[2]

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
require(path.resolve(plugin))

const ctx = {
  effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
  locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
  get: () => undefined,
  slots: { inject: (_owner, cb) => cb(), register: () => () => {} },
}
mod.apply(ctx)

const css = styles.map(tag => tag.textContent).join('\n')
if (css === '') throw new Error('the plugin injected no stylesheet')

/** Body of one rule, regardless of declaration order. */
function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = css.match(new RegExp(escaped + '\\{([^}]*)\\}', 's'))
  return match === null ? '' : match[1]
}
const has = (selector, ...declarations) => {
  const body = rule(selector)
  return body !== '' && declarations.every(d => body.includes(d))
}

/**
 * Value of one declaration in the LAST rule that sets it for this exact
 * selector — a stand-in for cascade order among equal-specificity rules.
 */
function lastDeclaration(selector, property) {
  let value
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(',').map(part => part.trim())
    if (!selectors.includes(selector)) continue
    const declaration = match[2].match(new RegExp(property + '\\s*:\\s*([^;}]+)'))
    if (declaration !== null) value = declaration[1].trim()
  }
  return value
}

const checks = [
  ['card surface is the opaque layer-2 token', has('.dsh-se-card', 'background:var(--dsw-alias-bg-layer-2)')],
  ['card radius uses radius-lg', has('.dsh-se-card', 'border-radius:var(--dsw-radius-lg)')],
  ['card elevation uses elevation-prominent', has('.dsh-se-card', 'box-shadow:var(--dsw-elevation-prominent)')],
  ['card has solid l4 border', has('.dsh-se-card', 'border:1px solid var(--dsw-alias-border-l4)')],
  ['card stroke uses border-l1', has('.dsh-se-card', '--dsw-elevation-stroke-color:var(--dsw-alias-border-l1)')],
  ['card padding is 12/15/11', has('.dsh-se-card', 'padding:12px 15px 11px')],
  ['card gap is 10px', has('.dsh-se-card', 'gap:10px')],
  ['card width is capped at 380px', has('.dsh-se-card', 'width:min(380px,calc(100vw - 24px))')],
  ['card type is font-xs-13', has('.dsh-se-card', 'font:var(--dsw-font-xs-13)')],
  ['card scrollbars use the dsh-scrollbar contract',
    has('.dsh-se-card', '--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2)', '--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)')],
  ['header has inset l2 bottom divider', has('.dsh-se-head', 'padding-bottom:8px', 'border-bottom:1px solid var(--dsw-alias-border-l2)')],
  ['title uses strong 14px lexicon heading', has('.dsh-se-term', 'font:var(--dsw-font-s-strong-14)', 'font-weight:600')],
  ['header controls are ghost with radius-sm',
    has('.dsh-se-pin,.dsh-se-preset,.dsh-se-close', 'background:transparent', 'border-radius:var(--dsw-radius-sm)')],
  ['header labels use the secondary label level',
    has('.dsh-se-pin,.dsh-se-preset,.dsh-se-close', 'color:var(--dsw-alias-label-secondary)')],
  ['active pin/preset controls use ghost-active-fill',
    has('.dsh-se-pin[data-pinned="true"],.dsh-se-preset[data-open="true"]', 'background:var(--dsw-alias-button-ghost-active-fill)')],
  ['hover/focus share interactive-bg-hover',
    /\.dsh-se-pin:hover[^{]*\{[^}]*background:var\(--dsw-alias-interactive-bg-hover\)/s.test(css)],
  ['no native focus outline is drawn', (css.match(/outline:none/g) ?? []).length >= 4],
  ['textarea sits on markdown-code-block with an l2 border',
    has('.dsh-se-textarea', 'background:var(--dsw-alias-markdown-code-block)', 'border:1px solid var(--dsw-alias-border-l2)')],
  ['textarea uses radius-sm', has('.dsh-se-textarea', 'border-radius:var(--dsw-radius-sm)')],
  ['preset save button uses primary fill',
    has('.dsh-se-save', 'background:var(--dsw-alias-button-primary-fill)', 'color:var(--dsw-alias-label-primary-foreground)')],
  ['selection action keeps the host floating material',
    has('.dsh-se-action', 'background:var(--dsw-alias-button-floating-fill)', 'box-shadow:var(--dsw-elevation-panel)')],
  ['icon controls are 24px squares',
    has('.dsh-se-pin,.dsh-se-preset,.dsh-se-close', 'width:24px', 'height:24px', 'padding:0')],
  ['pin glyph is a 14px inline icon', has('.dsh-se-icon', 'width:14px', 'height:14px')],
  ['pinned state is not expressed by colour',
    !/\.dsh-se-pin\[data-pinned="true"\][^{]*\{[^}]*\bcolor\s*:/.test(css)
      && !css.includes('state-business-primary')],
  ['title is one ellipsised line', has('.dsh-se-term', 'white-space:nowrap', 'text-overflow:ellipsis')
    && !css.includes('-webkit-line-clamp')],
  ['title is reachable by keyboard', has('.dsh-se-term:focus-visible', 'outline:none', 'background:var(--dsw-alias-interactive-bg-hover)')],
  ['tooltip rides on layer-2 with l4 border and md radius',
    has('.dsh-se-tip', 'background:var(--dsw-alias-bg-layer-2)', 'border:1px solid var(--dsw-alias-border-l4)', 'border-radius:var(--dsw-radius-md)', 'max-height:40vh')],
  ['footer carries no copy affordance', !css.includes('dsh-se-grow') && !css.includes('dsh-se-foot button')],
  ['body keeps a three-line floor and 21.5px leading', has('.dsh-se-body', 'min-height:72px', 'line-height:21.5px')],
  ['inline code uses markdown-inline-code token', has('.dsh-se-code', 'background:var(--dsw-alias-markdown-inline-code)', 'font:var(--dsw-font-markdown-code)')],
  ['loading skeleton uses bg-skeleton token', has('.dsh-se-bone', 'background:var(--dsw-alias-bg-skeleton)')],
  ['footer anchors the floating menu', has('.dsh-se-foot', 'position:relative')],
  ['model button is a bordered pill', has('.dsh-se-model', 'border:1px solid var(--dsw-alias-border-l2)', 'border-radius:999px')],
  ['model menu is right-aligned overlay with l4 border and md radius',
    has('.dsh-se-picker', 'position:absolute', 'right:0', 'bottom:calc(100% + 6px)', 'border:1px solid var(--dsw-alias-border-l4)', 'border-radius:var(--dsw-radius-md)', 'box-shadow:var(--dsw-elevation-prominent)')],
  ['standalone action is a fixed overlay', has('.dsh-se-fallback', 'position:fixed')],
  ['card ignores the transparent elevated token', !css.includes('--dsw-alias-bg-elevated')],
  ['no literal colors in the shipped CSS', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css)],
  ['every rule the spec covers exists', rule('.dsh-se-card') !== '' && rule('.dsh-se-textarea') !== '' && rule('.dsh-se-action') !== ''],
]

let failed = 0
for (const [label, ok] of checks) {
  if (!ok) failed++
  console.log((ok ? 'pass  ' : 'FAIL  ') + label)
}
console.log(failed === 0 ? 'spec: all checks passed' : 'spec: ' + failed + ' check(s) failed')
process.exitCode = failed === 0 ? 0 : 1
