// Render-path test: opaque card, follow/close, pin, drag, model, prompt preset.
const path = require('node:path')

// ---- fake DOM ---------------------------------------------------------------
function makeEmitter() {
  const handlers = new Map()
  return {
    addEventListener(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set())
      handlers.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      const set = handlers.get(type)
      if (set !== undefined) set.delete(fn)
    },
    dispatch(type, event) {
      const set = handlers.get(type)
      if (set === undefined) return
      for (const fn of [...set]) fn(event ?? {})
    },
  }
}
const documentEmitter = makeEmitter()
const windowEmitter = makeEmitter()

function makeSurface() {
  return {
    tag: 'div',
    children: [],
    hasAttribute: (name) => name === 'data-text-interaction-surface',
    appendChild(node) {
      this.children = this.children.filter(child => child !== node)
      this.children.push(node)
      node.parentElement = this
      return node
    },
    get lastElementChild() { return this.children[this.children.length - 1] ?? null },
  }
}
const surface = makeSurface()
const scroller = {
  getBoundingClientRect: () => ({ left: 0, top: 0, right: 1200, bottom: 900 }),
  closest: () => null,
}
const seat = {
  innerText: '运行命令 winget install --id Notion.Notion -e；退出码 1',
  closest(selector) {
    if (selector === '[data-slot="conversation.chat.node"]') return seat
    if (selector === '[data-conversation-scroll]') return scroller
    return null
  },
}
const hostSource = {
  innerText: '网络可达，但 winget 在这个环境里不可用（错误码 0x8A150001）。',
  closest(selector) {
    if (selector === '[data-text-interaction-source]') return hostSource
    return null
  },
}
const plainRow = {
  innerText: '运行命令 winget install --id Notion.Notion -e；退出码 1',
  closest(selector) {
    if (selector === '[data-slot="conversation.chat.node"]') return seat
    if (selector === '[data-conversation-scroll]') return scroller
    return null
  },
}
let owner = hostSource
const textNode = { nodeType: 3, get parentElement() { return owner } }
let rect = { width: 60, height: 18, top: 100, right: 300, left: 240, bottom: 118 }
const range = {
  startContainer: textNode,
  endContainer: textNode,
  commonAncestorContainer: textNode,
  getClientRects: () => [rect],
  getBoundingClientRect: () => rect,
  cloneRange() { return { ...this } },
}
let selectionText = 'winget'
let rangesRemoved = 0
const selection = {
  rangeCount: 1,
  isCollapsed: false,
  toString: () => selectionText,
  getRangeAt: () => range,
  removeAllRanges: () => { rangesRemoved += 1; selectionText = '' },
}

const body = {
  children: [],
  appendChild(node) {
    this.children = this.children.filter(child => child !== node)
    this.children.push(node)
    return node
  },
}
const appendedStyles = []
global.document = {
  getSelection: () => (selectionText === '' ? { rangeCount: 0, isCollapsed: true, toString: () => '' } : selection),
  activeElement: { closest: () => null },
  querySelector: (selector) => (selector === '[data-text-interaction-surface]' ? surface : null),
  createElement: () => ({ dataset: {}, textContent: '', remove() {} }),
  head: { appendChild: (tag) => { appendedStyles.push(tag) } },
  addEventListener: documentEmitter.addEventListener,
  removeEventListener: documentEmitter.removeEventListener,
  body,
}
global.Node = class Node {}
Object.defineProperty(global.Node.prototype, 'nodeType', { get: () => 1 })

const storage = new Map()
global.window = {
  innerWidth: 1200,
  innerHeight: 900,
  requestAnimationFrame: (fn) => { fn(); return 0 },
  cancelAnimationFrame: () => {},
  addEventListener: windowEmitter.addEventListener,
  removeEventListener: windowEmitter.removeEventListener,
  setTimeout: (fn) => { fn(); return 0 },
  clearTimeout: () => {},
  localStorage: {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, value) },
    removeItem: (key) => { storage.delete(key) },
  },
}
global.navigator = { clipboard: { writeText: () => Promise.resolve() } }
const observers = []
global.MutationObserver = class {
  constructor(fn) { this.fn = fn; observers.push(this) }
  observe() {}
  disconnect() {}
}

// ---- fake fetch ------------------------------------------------------------
const requests = []
let nextResponse = { ok: true, status: 200, json: async () => ({ ok: true, text: 'winget 是 Windows 的包管理器。', model: 'deepseek-account/deepseek-flash' }) }
global.fetch = (url, init) => {
  requests.push({ url, body: JSON.parse(init.body) })
  return Promise.resolve(nextResponse)
}

// ---- minimal hooks runtime ---------------------------------------------------
function sameDeps(a, b) {
  if (a === undefined || b === undefined) return false
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
}
function createHooks() {
  const slots = []
  const cleanups = []
  let index = 0
  let pending = []
  const api = {
    createElement(type, props, ...children) {
      const element = {
        type,
        props: props ?? {},
        children,
        parentElement: null,
        offsetWidth: 360,
        offsetHeight: 160,
        getBoundingClientRect: () => ({ left: 300, top: 200, width: 360, height: 160, right: 660, bottom: 360 }),
        setPointerCapture: () => {},
        releasePointerCapture: () => {},
        closest: () => null,
      }
      if (props !== null && props !== undefined && props.ref !== null && typeof props.ref === 'object') {
        props.ref.current = element
      }
      return element
    },
    useState(initial) {
      const at = index++
      if (!(at in slots)) slots[at] = typeof initial === 'function' ? initial() : initial
      return [slots[at], (value) => { slots[at] = typeof value === 'function' ? value(slots[at]) : value }]
    },
    useEffect(fn, deps) {
      const at = index++
      const previous = slots[at]
      if (previous !== undefined && sameDeps(previous.deps, deps)) return
      slots[at] = { deps }
      pending.push({ at, fn })
    },
    useRef(initial) {
      const at = index++
      if (!(at in slots)) slots[at] = { current: initial }
      return slots[at]
    },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  }
  return {
    api,
    begin() { index = 0; pending = [] },
    end() { index = 0 },
    flush() {
      for (const { at, fn } of pending) {
        if (typeof cleanups[at] === 'function') cleanups[at]()
        cleanups[at] = fn()
      }
      pending = []
    },
    reset() { slots.length = 0; cleanups.length = 0 },
  }
}
const hooks = createHooks()

const reactDom = { createPortal: (node, target) => { target.appendChild(node); return node } }
const required = (id) => {
  if (id === 'react') return { ...hooks.api, Fragment: Symbol('Fragment') }
  if (id === 'react-dom') return reactDom
  throw new Error('unexpected require: ' + id)
}

let mod
global.window.__ModuleLoader__ = { load: ({ factory }) => { mod = factory(required) } }
require(path.resolve(process.argv[2]))

// ---- registration -----------------------------------------------------------
let entry
const ctx = {
  effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
  locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
  get: () => undefined,
  slots: {
    inject: (owner, cb) => cb(),
    register: (options, component) => { entry = { options, component }; return () => {} },
  },
  sessions: { binding: () => undefined },
}
mod.apply(ctx)
if (entry === undefined) throw new Error('slot not registered')
const face = entry.options.inject('session-1')
console.log('registered in', entry.options.name, '| inject:', Object.keys(face).join(','))

// ---- assertions -------------------------------------------------------------
const assert = (condition, message) => { if (!condition) throw new Error(message) }
const styleText = appendedStyles.map(tag => tag.textContent).join('\n')
assert(styleText.includes('--dsw-alias-bg-layer-2'), 'card must use the opaque layer-2 surface')
assert(!styleText.includes('--dsw-alias-bg-elevated'), 'card must not use the undefined elevated token')
console.log('0 opaque surface token: ok')

const DEFAULT_PROMPT = '你是术语讲解助手。只解释选中内容里的术语。'
const labels = {
  'action.explain': '解释',
  'action.explainTitle': '解释选中内容',
  'panel.loading': '正在结合上下文解释…',
  'panel.error': '解释失败',
  'panel.retry': '重试',
  'panel.close': '关闭',
  'panel.pin': '固定',
  'panel.pinned': '已固定',
  'panel.pinTitle': '固定窗口',
  'panel.preset': '预设',
  'panel.follow': '跟随会话模型',
  'panel.choose': '选择模型',
  'panel.noModel': '当前会话还没有选择模型。',
  'panel.pickerTitle': '解释用哪个模型',
  'preset.title': '提问预设（只影响解释，保存在本机）',
  'preset.save': '保存并重试',
  'preset.reset': '恢复默认',
  'preset.default': DEFAULT_PROMPT,
}
const models = {
  current: { provider: 'deepseek-account', model: 'deepseek-flash', name: 'DeepSeek Flash' },
  groups: [{ id: 'deepseek-account', name: 'DeepSeek 账号', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }, { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' }] }],
}
const props = (writable) => ({
  sessionId: 'session-1',
  useSession: (selector) => selector(writable
    ? { removed: false, subagent: null }
    : { removed: false, subagent: { address: { mode: 'direct' } } }),
  t: key => labels[key] ?? key,
  getModels: () => models,
  subscribeModels: () => () => {},
  currentLang: () => 'zh',
})
function render(next = props(true)) {
  hooks.begin()
  const out = entry.component(next)
  hooks.end()
  hooks.flush()
  return out
}
const childrenOf = (node) => (Array.isArray(node.children) ? node.children : [])
const findCard = (node) => childrenOf(node ?? { children: [] })
  .find(child => child !== null && child.props !== undefined && child.props.className === 'dsh-se-card')
const cardTop = (card) => parseFloat(card.props.style.top)
const cardLeft = (card) => parseFloat(card.props.style.left)
const waitTick = () => new Promise(resolve => setImmediate(resolve))
const headerOf = (card) => card.children[0]
const footerOf = (card) => card.children[3]
const panelOf = (card) => card.children[2]

;(async () => {
  // 1. selection -> action in the host surface
  let out = render()
  assert(out === null, 'expected nothing before the selection is read')
  out = render()
  const action = childrenOf(out)[0]
  assert(action.props.className === 'dsh-se-action', 'action missing')
  assert(action.parentElement === surface, 'action not portalled into the host surface')
  console.log('1 action in surface: ok')

  // 2. open: request carries the built-in prompt and the selection
  action.props.onClick()
  assert(rangesRemoved === 1, 'selection was not cleared')
  assert(requests.length === 1, 'no request')
  assert(requests[0].body.text === 'winget', 'selection missing from payload')
  assert(requests[0].body.context.includes('0x8A150001'), 'context missing from payload')
  assert(requests[0].body.system === DEFAULT_PROMPT, 'default prompt missing from payload')
  await waitTick()
  out = render()
  let card = findCard(out)
  assert(card !== undefined, 'card did not open')
  assert(cardTop(card) === rect.bottom + 10, 'card not placed below the selection')
  const header = headerOf(card)
  assert(header.children.length === 5, 'header must hold term, pin, preset, close, tip')
  assert(header.children[1].props.className === 'dsh-se-pin', 'pin is not first action')
  assert(header.children[2].props.className === 'dsh-se-preset', 'preset must sit between pin and close')
  assert(header.children[3].props.className === 'dsh-se-close', 'close must be the last header action')
  assert(header.children[4] === null, 'tooltip must stay closed until hovered')
  assert(footerOf(card).children[1].props.className === 'dsh-se-model', 'model seat must live in the footer')
  console.log('2 open + payload + header order: ok')

  // 3. follow: scrolling moves the card with the text
  rect = { ...rect, top: 260, bottom: 278 }
  documentEmitter.dispatch('scroll')
  card = findCard(render())
  assert(card !== undefined, 'card vanished while the selection is visible')
  assert(cardTop(card) === 288, 'card did not follow the selection (top=' + cardTop(card) + ')')
  console.log('3 follow on scroll: ok')

  // 4. following mode closes when the selection scrolls out of view
  rect = { ...rect, top: -400, bottom: -380 }
  documentEmitter.dispatch('scroll')
  assert(findCard(render()) === undefined, 'card should close after the selection scrolled away')
  console.log('4 auto-close when scrolled out: ok')

  // 5. reopen, pin, and stay while the selection is gone
  rect = { width: 60, height: 18, top: 100, right: 300, left: 240, bottom: 118 }
  selectionText = 'winget'
  documentEmitter.dispatch('selectionchange')
  out = render()
  childrenOf(out)[0].props.onClick()
  await waitTick()
  card = findCard(render())
  card = findCard(render())
  headerOf(card).children[1].props.onClick()
  card = findCard(render())
  assert(headerOf(card).children[1].props['data-pinned'] === 'true', 'pin button must expose data-pinned=true')
  const pinnedTop = cardTop(card)
  rect = { ...rect, top: -500, bottom: -480 }
  documentEmitter.dispatch('scroll')
  card = findCard(render())
  assert(card !== undefined, 'pinned card closed when the selection scrolled away')
  assert(cardTop(card) === pinnedTop, 'pinned card moved while scrolling')
  console.log('5 pin survives scroll-out: ok')

  // 6. drag the pinned card and remember the position
  const dragHeader = headerOf(card)
  dragHeader.props.onPointerDown({ button: 0, pointerId: 7, clientX: 100, clientY: 100, target: dragHeader.children[0], currentTarget: dragHeader, preventDefault: () => {} })
  dragHeader.props.onPointerMove({ pointerId: 7, clientX: 160, clientY: 140 })
  card = findCard(render())
  assert(cardLeft(card) === 360 && cardTop(card) === 240, 'drag did not move the card (' + cardLeft(card) + ',' + cardTop(card) + ')')
  dragHeader.props.onPointerUp({ pointerId: 7 })
  const storedWindow = JSON.parse(storage.get('dsh.selection-explainer.window'))
  assert(storedWindow.pinned === true && storedWindow.left === 360 && storedWindow.top === 240, 'position was not persisted: ' + JSON.stringify(storedWindow))
  console.log('6 drag + persist: ok')

  // 7. a new explanation while pinned updates content but not position
  rect = { width: 60, height: 18, top: 120, right: 300, left: 240, bottom: 138 }
  selectionText = 'UAC'
  documentEmitter.dispatch('selectionchange')
  childrenOf(render())[0].props.onClick()
  await waitTick()
  card = findCard(render())
  assert(headerOf(card).children[0].children[0] === 'UAC', 'title did not update')
  assert(cardLeft(card) === 360 && cardTop(card) === 240, 'pinned card jumped on new content')
  console.log('7 pinned content update keeps position: ok')

  // 8. preset: open, edit, save -> next request carries the custom prompt
  headerOf(findCard(render())).children[2].props.onClick()
  card = findCard(render())
  let panel = panelOf(card)
  assert(panel !== null && panel !== undefined, 'preset panel did not open')
  const textarea = panel.children[1]
  assert(textarea.type === 'textarea', 'preset editor missing')
  assert(textarea.props.value === DEFAULT_PROMPT, 'editor must start from the built-in prompt')
  textarea.props.onChange({ target: { value: '请用一句话解释选中的术语，并给出官方文档链接。' } })
  panel = panelOf(findCard(render()))
  panel.children[2].children[0].props.onClick()
  await waitTick()
  const last = requests[requests.length - 1]
  assert(last.body.system === '请用一句话解释选中的术语，并给出官方文档链接。', 'custom prompt was not sent: ' + JSON.stringify(last.body.system))
  assert(storage.get('dsh.selection-explainer.preset') === '请用一句话解释选中的术语，并给出官方文档链接。', 'custom prompt was not persisted')
  assert(panelOf(findCard(render())) === null, 'panel must close after saving')
  console.log('8 preset save + send + persist: ok')

  // 9. preset reset -> built-in prompt returns
  headerOf(findCard(render())).children[2].props.onClick()
  card = findCard(render())
  panelOf(card).children[2].children[1].props.onClick()
  await waitTick()
  assert(!storage.has('dsh.selection-explainer.preset'), 'reset did not clear the stored prompt')
  assert(requests[requests.length - 1].body.system === DEFAULT_PROMPT, 'reset did not restore the built-in prompt')
  console.log('9 preset reset: ok')

  // 10. unpinning returns to following
  headerOf(findCard(render())).children[1].props.onClick()
  card = findCard(render())
  assert(cardTop(card) === rect.bottom + 10, 'unpin did not re-anchor (top=' + cardTop(card) + ')')
  console.log('10 unpin re-anchors: ok')

  // 11. close
  headerOf(findCard(render())).children[3].props.onClick()
  assert(findCard(render()) === undefined, 'card did not close')
  console.log('11 close: ok')

  // 12. read-only session renders nothing
  selectionText = 'winget'
  documentEmitter.dispatch('selectionchange')
  render()
  assert(render(props(false)) === null, 'read-only session must not render')
  console.log('12 read-only: ok')

  // 13. a selection the host does not serve (tool row / reasoning summary)
  //     still gets its own floating action, and opening it explains the row.
  owner = plainRow
  rect = { width: 60, height: 18, top: 400, right: 300, left: 240, bottom: 418 }
  selectionText = 'winget'
  documentEmitter.dispatch('selectionchange')
  render()
  let standaloneOut = render()
  const floating = childrenOf(standaloneOut)[0]
  assert(floating.props.className === 'dsh-se-fallback', 'standalone action missing outside host sources')
  assert(floating.props.style.top === '424px', 'standalone action not placed under the selection: ' + floating.props.style.top)
  const chip = floating.children[0]
  assert(chip.props.className === 'dsh-se-action', 'standalone action must reuse the host pill')
  chip.props.onClick()
  await waitTick()
  const standaloneRequest = requests[requests.length - 1]
  assert(standaloneRequest.body.context.includes('Notion') || standaloneRequest.body.context.includes('退出码'), 'row context missing: ' + standaloneRequest.body.context)
  card = findCard(render())
  assert(card !== undefined, 'card did not open for a standalone selection')
  console.log('13 standalone action outside host sources: ok')

  headerOf(card).children[3].props.onClick()

  // 14. title tooltip: hover/focus shows the full quote; Esc and drag hide it
  owner = hostSource
  const quote = '长'.repeat(120)
  selectionText = quote
  rect = { width: 60, height: 18, top: 120, right: 300, left: 240, bottom: 138 }
  documentEmitter.dispatch('selectionchange')
  childrenOf(render())[0].props.onClick()
  await waitTick()
  card = findCard(render())
  let term = headerOf(card).children[0]
  assert(headerOf(card).children[4] === null, 'tooltip must start closed')
  term.props.onMouseEnter({ currentTarget: term })
  card = findCard(render())
  assert(headerOf(card).children[4] !== null, 'tooltip did not open on hover')
  assert(headerOf(card).children[4].props.role === 'tooltip', 'tooltip must expose role=tooltip')
  assert(headerOf(card).children[4].children[0] === quote, 'tooltip must carry the full quote')
  term.props.onMouseLeave()
  assert(headerOf(findCard(render())).children[4] === null, 'tooltip must close on leave')
  term.props.onFocus({ currentTarget: term })
  assert(headerOf(findCard(render())).children[4] !== null, 'tooltip must open on focus')
  documentEmitter.dispatch('keydown', { key: 'Escape' })
  card = findCard(render())
  assert(card !== undefined, 'Esc must not close the card while the tooltip is open')
  assert(headerOf(card).children[4] === null, 'Esc must close the tooltip first')
  headerOf(card).children[1].props.onClick()
  card = findCard(render())
  term = headerOf(card).children[0]
  term.props.onMouseEnter({ currentTarget: term })
  assert(headerOf(findCard(render())).children[4] !== null, 'tooltip must open while pinned')
  const pinnedHeader = headerOf(findCard(render()))
  pinnedHeader.props.onPointerDown({ button: 0, pointerId: 9, clientX: 10, clientY: 10, target: pinnedHeader.children[0], currentTarget: pinnedHeader, preventDefault: () => {} })
  assert(headerOf(findCard(render())).children[4] === null, 'starting a drag must hide the tooltip')
  headerOf(findCard(render())).children[3].props.onClick()
  console.log('14 title tooltip: ok')

  // 15. overlays: the model menu floats inside the footer; the preset editor
  //     replaces the body and the footer while the header stays.
  selectionText = 'winget'
  rect = { width: 60, height: 18, top: 120, right: 300, left: 240, bottom: 138 }
  documentEmitter.dispatch('selectionchange')
  childrenOf(render())[0].props.onClick()
  await waitTick()
  card = findCard(render())
  assert(card.children.length === 4, 'card must keep header/body/panel/footer slots')
  const footer = footerOf(card)
  footer.children[1].props.onClick({ currentTarget: { getBoundingClientRect: () => ({ top: 300 }) } })
  card = findCard(render())
  const picker = footerOf(card).children[2]
  assert(picker !== null && picker !== undefined, 'model menu must render inside the footer')
  assert(picker.props.className === 'dsh-se-picker', 'model menu class changed')
  assert(picker.props.style && picker.props.style.maxHeight === '240px', 'menu height must clamp to 240px')
  assert(card.children.length === 4, 'the menu must not add a card row')
  assert(card.children[1].props.style === undefined, 'body must stay visible under the menu')
  console.log('15a model menu floats in the footer: ok')

  headerOf(card).children[2].props.onClick()
  card = findCard(render())
  assert(panelOf(card) !== null, 'preset editor did not open')
  assert(card.children[1].props.style.display === 'none', 'body must hide under the editor')
  assert(card.children[3].props.style.display === 'none', 'footer must hide under the editor')
  const actions = panelOf(card).children[2]
  assert(actions.children.length === 3, 'editor needs save/reset/cancel')
  const before = requests.length
  actions.children[2].props.onClick()
  card = findCard(render())
  assert(panelOf(card) === null, 'cancel must close the editor')
  assert(card.children[1].props.style === undefined, 'body must come back after cancel')
  assert(requests.length === before, 'cancel must not re-run the explanation')
  headerOf(card).children[3].props.onClick()
  console.log('15b preset editor covers body and footer: ok')

  // 16a. loading state renders the three-bar skeleton
  let resolveSlow
  nextResponse = new Promise(resolve => { resolveSlow = resolve })
  selectionText = 'dsh.bundle'
  rect = { width: 60, height: 18, top: 120, right: 300, left: 240, bottom: 138 }
  documentEmitter.dispatch('selectionchange')
  childrenOf(render())[0].props.onClick()
  card = findCard(render())
  assert(card.children[1].props['aria-busy'] === 'true', 'loading body must expose aria-busy=true')
  const skeleton = card.children[1].children[0]
  assert(skeleton.props.className === 'dsh-se-skeleton' && skeleton.children.length === 3, 'loading state must render 3 skeleton bars')
  console.log('16a loading skeleton: ok')

  // 16b. ready state renders inline code chips for backticks and identifiers
  resolveSlow({
    ok: true,
    status: 200,
    json: async () => ({
      ok: true,
      text: 'dsh.bundle 是 `package.json` 里的 `patch` 字段。',
      model: 'deepseek-account/deepseek-flash',
    }),
  })
  await waitTick()
  card = findCard(render())
  const codes = childrenOf(card.children[1]).filter(n => n !== null && typeof n === 'object' && n.type === 'code' && n.props.className === 'dsh-se-code')
  assert(codes.length === 3 && codes[0].children[0] === 'dsh.bundle' && codes[1].children[0] === 'package.json' && codes[2].children[0] === 'patch',
    'inline code chips missing or mismatched: ' + codes.length)
  console.log('16b inline code chips: ok')

  // 16c. model menu highlights only one active row (follow vs explicit override)
  footerOf(card).children[1].props.onClick({ currentTarget: { getBoundingClientRect: () => ({ top: 300 }) } })
  card = findCard(render())
  let options = footerOf(card).children[2].children.filter(n => n !== null && typeof n === 'object' && n.props.className === 'dsh-se-option')
  assert(options.filter(o => o.props['data-active'] === true).length === 1 && options[0].props['data-active'] === true,
    'only follow row should be active when override is null')
  nextResponse = { ok: true, status: 200, json: async () => ({ ok: true, text: 'ok', model: 'deepseek-account/deepseek-reasoner' }) }
  options[2].props.onClick()
  await waitTick()
  card = findCard(render())
  footerOf(card).children[1].props.onClick({ currentTarget: { getBoundingClientRect: () => ({ top: 300 }) } })
  card = findCard(render())
  options = footerOf(card).children[2].children.filter(n => n !== null && typeof n === 'object' && n.props.className === 'dsh-se-option')
  assert(options.filter(o => o.props['data-active'] === true).length === 1 && options[0].props['data-active'] === false && options[2].props['data-active'] === true,
    'only the chosen model row should be active after override')
  assert(options[2].children[1] !== null && options[2].children[1].props.className === 'dsh-se-check', 'active option must render check icon')
  headerOf(card).children[3].props.onClick()
  console.log('16c single active model mark: ok')
  console.log('RENDER OK')
})().catch((error) => { console.error(error); process.exitCode = 1 })
