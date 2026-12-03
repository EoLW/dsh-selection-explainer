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
function makeWindow(intervals) {
  const store = new Map()
  return {
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)) },
      removeItem: key => { store.delete(key) },
    },
    innerWidth: 1280,
    innerHeight: 900,
    // Deferred timers, but long guards (the 30-minute watcher) never fire:
    // a synchronous fake would let the guard cancel the watcher immediately.
    setTimeout: (fn, ms) => (typeof ms === 'number' && ms >= 5000 ? 0 : setImmediate(fn)),
    clearTimeout: handle => { if (handle !== undefined && handle !== null && handle !== 0) clearImmediate(handle) },
    setInterval: fn => { intervals.push(fn); return intervals.length },
    clearInterval: () => {},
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
function loadModule(intervals = []) {
  let mod
  global.window = makeWindow(intervals)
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
  const calls = { openTab: [], activateTab: [], openRightbar: 0, fetched: [], archived: [], renamed: [], forgot: [] }
  const intervals = []
  const service = options.service === null ? undefined : {
    version: options.version,
    hostRouteUrl: route => 'http://dsh.local/' + route,
    isTabEnabled: () => options.tabEnabled !== false,
    openTab(seed, scope) { calls.openTab.push({ seed, scope }) },
    activateTab(id) { calls.activateTab.push(id) },
    forgetSidechatThread(sessionId) { calls.forgot.push(String(sessionId)) },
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

  const watchers = []
  const rows = { byId: {} }
  Object.assign(rows.byId, options.rows ?? {})
  const sessions = {
    list: {
      getSnapshot: () => ({ byId: rows.byId, projectionsBySession: {} }),
      subscribe: () => () => {},
    },
    retainInfo: id => {
      let count = 0
      const listeners = new Set()
      watchers.push({
        id: String(id),
        set: value => {
          count = value
          for (const listener of [...listeners]) listener()
        },
      })
      return {
        getSnapshot: () => ({ referenceCount: count, retainedBy: {} }),
        subscribe: listener => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    },
    scope: () => undefined,
    binding: () => undefined,
    retain: id => ({
      ready: Promise.resolve({
        ctx: {},
        session: {
          rename: title => {
            calls.renamed.push({ id: String(id), title })
            return Promise.resolve({ ok: true, value: { title } })
          },
        },
      }),
      release: () => {},
    }),
  }

  const ctx = {
    effect: fn => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    locale: { register: () => () => {}, getSnapshot: () => ({ active: 'zh' }) },
    get(name) {
      if (name === 'betterSidebar') {
        if (options.serviceThrows === true) throw new Error('no service')
        return service
      }
      if (name === 'workspaces') return ctx.workspaces
      if (name === 'sessions') return ctx.sessions
      return undefined
    },
    layout: { openRightbar: () => { calls.openRightbar += 1 } },
    sessions,
    workspaces: {
      archiveSession: (id, archiveOptions) => {
        calls.archived.push({ id: String(id), stop: archiveOptions !== undefined && archiveOptions.stopActivity === true })
        return Promise.resolve()
      },
    },
    slots: {
      inject: (owner, register) => register(),
      register: (slotOptions, component) => { ctx.entry = { options: slotOptions, component }; return () => {} },
    },
  }
  const mod = loadModule(intervals)
  ctx.entry = undefined
  mod.apply(ctx)
  if (ctx.entry === undefined) throw new Error('slot not registered')
  const face = ctx.entry.options.inject('session-1')
  return { ctx, calls, face, mod, watchers, rows, intervals }
}

const title = '关于这段选中的内容：'
const preset = '你是术语讲解助手，用简体中文回答。'
const retired = '已结束的追问'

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
    check('seeded: thread renamed away from the Side: prefix',
      calls.renamed.length === 1 && calls.renamed[0].id === 'child-7' && calls.renamed[0].title === title,
      JSON.stringify(calls.renamed))
    check('dump: published', typeof window.__selectionExplainerDump === 'function')
    const dump = window.__selectionExplainerDump()
    check('dump: names this session', dump.sessionId === 'session-1', JSON.stringify(dump))
    check('dump: reports the created thread', dump.lastThreadId === 'child-7', JSON.stringify(dump))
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
    await face.carrySelection('two', title, preset, retired)
    check('retire: previous thread archived', calls.archived.length === 1 && calls.archived[0].id === 'c1', JSON.stringify(calls.archived))
    const retiredRename = calls.renamed.find(entry => entry.title === retired)
    check('retire: previous thread retitled first', retiredRename !== undefined && retiredRename.id === 'c1',
      JSON.stringify(calls.renamed))
    check('retire: asks to stop its activity', calls.archived[0].stop === true)
    check('retire: forgets the hint through the service when it can', calls.forgot.length === 1 && calls.forgot[0] === 'session-1',
      JSON.stringify(calls.forgot))
    check('retire: current thread kept', calls.archived.every(entry => entry.id !== 'c2'))
    check('retire: second tab bound to the new child', calls.openTab[1].seed.meta.threadId === 'c2', JSON.stringify(calls.openTab[1].seed.meta))
  }

  // 6b. closing the tab releases the last holder -> the thread is archived
  {
    const { face, calls, watchers } = boot({ version: '0.32.1', childId: 'c1' })
    await face.carrySelection('closable', title, preset)
    check('watch: registered for the child', watchers.length === 1 && watchers[0].id === 'c1',
      JSON.stringify(watchers.map(entry => entry.id)))
    watchers[0].set(1)
    await new Promise(resolve => setImmediate(resolve))
    check('watch: open tab is left alone', calls.archived.length === 0, JSON.stringify(calls.archived))
    watchers[0].set(0)
    await new Promise(resolve => setImmediate(resolve))
    check('watch: archived once closed', calls.archived.length === 1 && calls.archived[0].id === 'c1',
      JSON.stringify(calls.archived))
  }

  // 6c. retention check: a thread that vanishes from the visible list is archived
  {
    const { face, calls, intervals, rows } = boot({ version: '0.32.1', childId: 'c1' })
    await face.carrySelection('listed', title, preset)
    rows.byId.c1 = { id: 'c1', parentSessionId: 'session-1' }
    for (const tick of intervals) tick()
    await new Promise(resolve => setImmediate(resolve))
    check('retention: a listed thread is kept', calls.archived.length === 0, JSON.stringify(calls.archived))
    delete rows.byId.c1
    for (const tick of intervals) tick()
    await new Promise(resolve => setImmediate(resolve))
    check('retention: a vanished thread is archived', calls.archived.some(entry => entry.id === 'c1'),
      JSON.stringify(calls.archived))
  }

  // 6d. every older side chat of this parent is swept, and nothing else is
  {
    const stale = {
      old1: { id: 'old1', origin: 'subagent', parentId: 'session-1', displayTitle: 'Side: 旧问题一' },
      old2: { id: 'old2', origin: 'subagent', parentId: 'session-1', displayTitle: '已结束的追问' },
      other: { id: 'other', origin: 'subagent', parentId: 'session-x', displayTitle: 'Side: 别的会话' },
      plain: { id: 'plain', origin: 'user', parentId: 'session-1', displayTitle: 'Side: 不是子代理' },
    }
    const { face, calls } = boot({ version: '0.32.1', childId: 'c1', rows: stale })
    await face.carrySelection('sweep', title, preset, retired)
    check('sweep: stale side chat retired', calls.archived.some(entry => entry.id === 'old1'),
      JSON.stringify(calls.archived.map(entry => entry.id)))
    check('sweep: already-retired title skipped', !calls.archived.some(entry => entry.id === 'old2'))
    check('sweep: another session left alone', !calls.archived.some(entry => entry.id === 'other'))
    check('sweep: non-subagent row left alone', !calls.archived.some(entry => entry.id === 'plain'))
    check('sweep: the fresh thread is kept', !calls.archived.some(entry => entry.id === 'c1'))
  }

  // 6e. upstream's remembered side chat is forgotten for the swept thread only
  {
    const stale = {
      old1: { id: 'old1', origin: 'subagent', parentId: 'session-1', displayTitle: 'Side: 旧问题一' },
    }
    const { face } = boot({ version: '0.32.1', childId: 'c1', rows: stale })
    window.localStorage.setItem('dsh-sidebar:v1:sidechat-thread', JSON.stringify({ 'session-1': 'old1', other: 'kept' }))
    await face.carrySelection('sweep', title, preset, retired)
    const remembered = JSON.parse(window.localStorage.getItem('dsh-sidebar:v1:sidechat-thread'))
    check('remembered: swept thread forgotten', remembered['session-1'] === undefined, JSON.stringify(remembered))
    check('remembered: other sessions untouched', remembered.other === 'kept', JSON.stringify(remembered))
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
    'ask.reason.timeout', 'ask.reason.unknown', 'ask.reason.tabDisabled', 'ask.archivedTitle',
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
