// Side-chat carry: probe branches, seeded thread creation, and the tab binding.
// Drives the real client module through its slot `inject` face, so no React
// render is involved: `sidebar()` and `carrySelection()` are the contract.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const clientPath = path.resolve(process.argv[2] ?? path.join(__dirname, '..', 'client.js'))
const source = fs.readFileSync(clientPath, 'utf8')

let failures = 0
function check(name, condition, detail) {
  if (condition === true) {
    console.log('pass  ' + name)
    return
  }
  failures += 1
  console.log('FAIL  ' + name + (detail === undefined ? '' : ' :: ' + detail))
}

// ---- fakes ------------------------------------------------------------------
function makeWindow() {
  const store = new Map()
  return {
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)) },
      removeItem: key => { store.delete(key) },
    },
    innerWidth: 1280,
    innerHeight: 900,
    setTimeout: fn => { fn(); return 0 },
    clearTimeout: () => {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  }
}

function makeDocument() {
  return {
    body: { appendChild: () => {}, removeChild: () => {} },
    head: { appendChild: () => {}, removeChild: () => {} },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({
      dataset: {},
      style: {},
      setAttribute: () => {},
      appendChild: () => {},
      remove: () => {},
      addEventListener: () => {},
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
    getSelection: () => null,
  }
}

/** The module table the plugin asks for; nothing here renders in this test. */
const required = id => {
  if (id === 'react') {
    return {
      createElement: () => ({}),
      Fragment: Symbol('Fragment'),
      useCallback: fn => fn,
      useEffect: () => {},
      useRef: () => ({ current: null }),
      useState: value => [value, () => {}],
      useSyncExternalStore: subscribe => (subscribe(), undefined),
    }
  }
  if (id === 'react-dom') return { createPortal: node => node }
  throw new Error('unexpected require: ' + id)
}

/** Load one fresh copy of the module: top-level bindings must not leak between cases. */
function loadModule() {
  let mod
  global.window = makeWindow()
  global.document = makeDocument()
  // Node ships a read-only `navigator`; replace the whole binding, not a property.
  Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { writeText: async () => {} } },
    configurable: true,
    writable: true,
  })
  global.MutationObserver = class { observe() {} disconnect() {} }
  window.__ModuleLoader__ = { load: ({ factory }) => { mod = factory(required) } }
  vm.runInThisContext(source, { filename: clientPath })
  if (mod === undefined) throw new Error('module did not register')
  return mod
}

/** Boot the plugin with one fake context and return the slot face. */
function boot(options) {
  const calls = { openTab: [], activateTab: [], openRightbar: 0, fetched: [], archived: [] }
  const service = options.service === null ? undefined : {
    version: options.version,
    hostRouteUrl: route => 'http://dsh.local/' + route,
    isTabEnabled: () => options.tabEnabled !== false,
    openTab(seed, scope) { calls.openTab.push({ seed, scope }) },
    activateTab(id) { calls.activateTab.push(id) },
  }

  const childIds = options.childIds ?? []
  let childSeq = 0
  global.fetch = async (url, init) => {
    calls.fetched.push({ url: String(url), body: init === undefined ? '' : String(init.body) })
    const next = childIds.length > 0 ? childIds[Math.min(childSeq, childIds.length - 1)] : (options.childId ?? '')
    childSeq += 1
    const payload = next === ''
      ? { ok: false, error: { code: 'unavailable', message: 'no side chat' } }
      : { ok: true, value: { childId: next } }
    return { ok: true, json: async () => payload }
  }

  const ctx = {
    effect: fn => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
    get(name) {
      if (name === 'betterSidebar') {
        if (options.serviceThrows === true) throw new Error('no service')
        return service
      }
      return undefined
    },
    layout: { openRightbar: () => { calls.openRightbar += 1 } },
    workspaces: {
      archiveSession: (id, archiveOptions) => {
        calls.archived.push({ id: String(id), stop: archiveOptions !== undefined && archiveOptions.stopActivity === true })
        return Promise.resolve()
      },
    },
    sessions: { scope: () => undefined, binding: () => undefined },
    slots: {
      inject: (owner, register) => register(),
      register: (slotOptions, component) => { ctx.entry = { options: slotOptions, component }; return () => {} },
    },
  }
  const mod = loadModule()
  ctx.entry = undefined
  mod.apply(ctx)
  if (ctx.entry === undefined) throw new Error('slot not registered')
  const face = ctx.entry.options.inject('session-1')
  return { ctx, calls, face, mod }
}

const title = '关于这段选中的内容：'
const preset = '你是术语讲解助手，用简体中文回答。'

// ---- assertions -------------------------------------------------------------
;(async () => {
  // 1. service absent -> disabled with the "not installed" reason
  {
    const { face } = boot({ service: null, version: '' })
    const state = face.sidebar()
    check('missing: unavailable', state.available === false)
    check('missing: reason', state.reason === 'missing', state.reason)
  }

  // 2. service too old -> disabled, and the version is reported
  {
    const { face } = boot({ version: '0.30.0' })
    const state = face.sidebar()
    check('outdated: unavailable', state.available === false)
    check('outdated: reason', state.reason === 'outdated', state.reason)
    check('outdated: keeps version', state.version === '0.30.0', state.version)
  }

  // 3. lookup itself throws -> reported as an error, never as "not installed"
  {
    const { face } = boot({ service: null, version: '', serviceThrows: true })
    const state = face.sidebar()
    check('lookup error: unavailable', state.available === false)
    check('lookup error: reason', state.reason === 'error', state.reason)
  }

  // 3b. service readable but its version accessor throws -> error reason
  {
    const mod = loadModule()
    let entry
    const ctx = {
      effect: fn => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
      locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
      get: name => (name === 'betterSidebar'
        ? { get version() { throw new Error('boom') } }
        : undefined),
      layout: { openRightbar: () => {} },
      sessions: { scope: () => undefined, binding: () => undefined },
      slots: { inject: (owner, register) => register(), register: (o, c) => { entry = { options: o, component: c }; return () => {} } },
    }
    mod.apply(ctx)
    const state = entry.options.inject('session-1').sidebar()
    check('error: unavailable', state.available === false)
    check('error: reason', state.reason === 'error', state.reason)
  }

  // 4. supported version -> enabled
  {
    const { face } = boot({ version: '0.32.1' })
    check('supported: available', face.sidebar().available === true)
  }

  // 5. happy path: the host route seeds the selection, the tab is bound to it
  {
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7' })
    const result = await face.carrySelection('winget install', title, preset)
    check('seeded: outcome', result.outcome === 'seeded', JSON.stringify(result))
    check('seeded: created through the host route', calls.fetched.length === 1
      && calls.fetched[0].url === 'http://dsh.local/sidebar/api/sidechat.start', JSON.stringify(calls.fetched))
    const body = JSON.parse(calls.fetched[0].body)
    check('seeded: asks for the parent session', body.sessionId === 'session-1', JSON.stringify(body))
    check('seeded: title line first', body.question.startsWith(title), body.question)
    check('seeded: quote block follows the title', body.question.includes('\n\n> winget install\n\n'), body.question)
    check('seeded: preset carried as user text', body.question.endsWith(preset), body.question)
    check('seeded: one tab', calls.openTab.length === 1, String(calls.openTab.length))
    const seed = calls.openTab[0].seed
    check('seeded: tab type', seed.type === 'sidechat', String(seed.type))
    check('seeded: tab id follows the upstream shape', seed.id === 'sidechat:child-7', String(seed.id))
    check('seeded: tab bound to the child', seed.meta !== undefined && seed.meta.threadId === 'child-7', JSON.stringify(seed.meta))
    check('seeded: scoped to the parent session', calls.openTab[0].scope.sessionId === 'session-1')
    check('seeded: tab activated', calls.activateTab.length === 1)
    check('seeded: right bar opened', calls.openRightbar === 1)
  }

  // 5b. a multi-line selection becomes one quoted line per source line; an empty
  //     title and preset leave a bare quote block
  {
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7' })
    await face.carrySelection('first\nsecond', '', '')
    const body = JSON.parse(calls.fetched[0].body)
    check('multi-line: every line quoted', body.question === '> first\n> second', body.question)
  }

  // 6. a second carry retires the thread the first one left behind
  {
    const { face, calls } = boot({ version: '0.32.1', childIds: ['c1', 'c2'] })
    await face.carrySelection('one', title, preset)
    check('retire: first carry archives nothing', calls.archived.length === 0, JSON.stringify(calls.archived))
    await face.carrySelection('two', title, preset)
    check('retire: previous thread archived', calls.archived.length === 1 && calls.archived[0].id === 'c1', JSON.stringify(calls.archived))
    check('retire: asks to stop its activity', calls.archived[0].stop === true)
    check('retire: current thread kept', calls.archived.every(entry => entry.id !== 'c2'))
    check('retire: second tab bound to the new child', calls.openTab[1].seed.meta.threadId === 'c2', JSON.stringify(calls.openTab[1].seed.meta))
  }

  // 7. the host route refuses -> failed with a timeout, text kept on the clipboard
  {
    const writes = []
    const { face, calls } = boot({ version: '0.32.1', childId: '' })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('orphan', title, preset)
    check('timeout: failed', result.outcome === 'failed', JSON.stringify(result))
    check('timeout: reason', result.reason === 'timeout', String(result.reason))
    check('timeout: clipboard kept', writes[0] === 'orphan', String(writes[0]))
    check('timeout: no tab opened', calls.openTab.length === 0)
  }

  // 7. the tab type is switched off in the settings -> no thread, no tab
  {
    const writes = []
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7', tabEnabled: false })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('disabled tab', title, preset)
    check('tab disabled: failed', result.outcome === 'failed', JSON.stringify(result))
    check('tab disabled: reason', result.reason === 'tab-disabled', String(result.reason))
    check('tab disabled: no route call', calls.fetched.length === 0)
    check('tab disabled: no tab opened', calls.openTab.length === 0)
    check('tab disabled: clipboard kept', writes[0] === 'disabled tab')
  }

  // 8. one carry never touches the explain endpoint
  {
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7' })
    await face.carrySelection('offline', title, preset)
    const foreign = calls.fetched.filter(entry => !entry.url.endsWith('/sidebar/api/sidechat.start'))
    check('no foreign requests', foreign.length === 0, JSON.stringify(foreign))
  }

  // 9. no composer plumbing is left: the carry must not reach for a draft
  {
    const { face } = boot({ version: '0.32.1', childId: 'child-7' })
    const result = await face.carrySelection('composer free', title, preset)
    check('composer free: still seeded', result.outcome === 'seeded', JSON.stringify(result))
  }

  // 10. every user-facing string exists in all three dictionaries
  for (const key of [
    'action.ask', 'action.askTitle',
    'ask.unavailable.missing', 'ask.unavailable.outdated', 'ask.unavailable.error',
    'ask.seedTitle', 'ask.done', 'ask.noSelection', 'ask.notReady',
    'preset.default', 'preset.ask.default',
    'ask.reason.timeout', 'ask.reason.unknown', 'ask.reason.tabDisabled',
  ]) {
    const hits = source.split("'" + key + "':").length - 1
    check('dictionary x3: ' + key, hits === 3, String(hits))
  }

  if (failures > 0) {
    console.log('\n' + failures + ' check(s) failed')
    process.exitCode = 1
  } else {
    console.log('\nSIDECHAT OK')
  }
})().catch(error => {
  console.error(error)
  process.exitCode = 1
})
