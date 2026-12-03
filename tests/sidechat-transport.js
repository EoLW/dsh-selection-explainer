// Side-chat carry: probe branches, thread creation, composer wait, and the three
// fallbacks. Drives the real client module through its slot `inject` face, so no
// React render is involved: `sidebar()` and `carrySelection()` are the contract.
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
    // Immediate timers keep the poll loops bounded in wall-clock time.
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
  const calls = { openTab: [], activateTab: [], openRightbar: 0, emitted: [], inserted: [], fetched: [], retained: [], released: 0, prompted: [] }
  const tabs = []
  const thread = { id: '' }
  let polls = 0
  let draftRev = 1
  let draft = options.draft ?? ''
  const reads = () => ({ phase: 'idle', draft, draftRev: options.noRev === true ? undefined : draftRev })

  const actx = {
    emit: (name, payload) => {
      calls.emitted.push({ name, payload })
      if (options.emitThrows === true) throw new Error('emit refused')
      draftRev += 1
      draft = draft + payload.text
    },
  }
  const input = {
    state: { getSnapshot: () => reads() },
    setDraft: value => {
      if (options.draftThrows === true) throw new Error('draft refused')
      calls.draftAfter = value
      draft = value
      draftRev += 1
    },
    insertReference: (chip, span) => {
      calls.inserted.push({ chip, span })
      if (options.chipThrows === true) throw new Error('chip refused')
      return options.chipResult === true
    },
  }
  const conversation = { input: { for: () => (options.noComposer === true ? undefined : input) } }
  const binding = {
    ctx: actx,
    session: {
      prompt: async content => {
        calls.prompted.push(content)
        if (options.promptOk === false) return { ok: false }
        return { ok: true, value: { accepted: true } }
      },
    },
  }

  const service = options.service === null ? undefined : {
    version: options.version,
    hostRouteUrl: route => 'http://dsh.local/' + route,
    isTabEnabled: () => options.tabEnabled !== false,
    openTab(seed, scope) {
      calls.openTab.push({ seed, scope })
      tabs.push({ id: seed.id, type: 'sidechat', meta: seed.meta ?? { autoCreate: true } })
    },
    activateTab(id) { calls.activateTab.push(id) },
    getSnapshot() {
      polls += 1
      if (options.bindsThread === true && polls > (options.bindAfter ?? 1) && tabs.length > 0) {
        thread.id = options.threadId ?? 'child-1'
        tabs[tabs.length - 1].meta = { threadId: thread.id }
      }
      return { sessionId: 'session-1', state: { bottomSplits: { kind: 'leaf', id: 'pane-1', tabs, active: '' } } }
    },
  }

  const childId = options.childId ?? ''
  global.fetch = async (url, init) => {
    calls.fetched.push({ url: String(url), body: init === undefined ? '' : String(init.body) })
    const payload = childId === ''
      ? { ok: false, error: { code: 'unavailable', message: 'no side chat' } }
      : { ok: true, value: { childId } }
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
      if (name === 'conversation') return conversation
      return undefined
    },
    layout: { openRightbar: () => { calls.openRightbar += 1 } },
    sessions: {
      retain: id => {
        if (options.retainFails === true) throw new Error('retain refused')
        const known = id === thread.id || (childId !== '' && id === childId)
        calls.retained.push(String(id))
        return {
          ready: Promise.resolve(known ? binding : undefined),
          release: () => { calls.released += 1 },
        }
      },
      binding: id => (id === thread.id || (childId !== '' && id === childId) ? binding : undefined),
      scope: id => (id === thread.id || (childId !== '' && id === childId) ? actx : undefined),
    },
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

  // 5. happy path: child minted by the host route, tab seeded with it, chip in
  //    that child's composer, nothing sent
  {
    const { face, calls } = boot({
      version: '0.32.1',
      childId: 'child-7',
      chipResult: true,
      draft: 'hello',
    })
    const result = await face.carrySelection('winget install')
    check('chip: outcome', result.outcome === 'chip', JSON.stringify(result))
    check('chip: created through the host route', calls.fetched.length === 1
      && calls.fetched[0].url === 'http://dsh.local/sidebar/api/sidechat.start', JSON.stringify(calls.fetched))
    check('chip: route asked for the parent session', calls.fetched[0].body.includes('session-1'))
    check('chip: one tab', calls.openTab.length === 1, String(calls.openTab.length))
    const seed = calls.openTab[0].seed
    check('chip: tab type', seed.type === 'sidechat', String(seed.type))
    check('chip: tab id is ours', typeof seed.id === 'string' && seed.id.startsWith('selection-explainer:'), String(seed.id))
    check('chip: tab seeded with the child', seed.meta !== undefined && seed.meta.threadId === 'child-7', JSON.stringify(seed.meta))
    check('chip: scoped to the parent session', calls.openTab[0].scope.sessionId === 'session-1')
    check('chip: tab activated', calls.activateTab.length === 1)
    check('chip: right bar opened', calls.openRightbar === 1)
    const inserted = calls.inserted[0]
    check('chip: ref is the selection', inserted.chip.ref === 'winget install', String(inserted.chip.ref))
    check('chip: clipboard fallback text', inserted.chip.clipboardText === 'winget install')
    check('chip: label is a short caption', typeof inserted.chip.label === 'string' && inserted.chip.label !== '')
    check('chip: no source field', inserted.chip.source === undefined)
    check('chip: no appearance field', inserted.chip.appearance === undefined)
    check('chip: appended at the draft end', inserted.span.start === 5 && inserted.span.end === 5, JSON.stringify(inserted.span))
    check('chip: nothing emitted', calls.emitted.length === 0)
    check('chip: child session retained', calls.retained.length === 1 && calls.retained[0] === 'child-7', JSON.stringify(calls.retained))
    check('chip: reference released', calls.released === 1, String(calls.released))
  }

  // 6. chip refused -> plain text into the same composer
  {
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7', chipResult: false })
    const result = await face.carrySelection('some text')
    check('text: outcome', result.outcome === 'text', JSON.stringify(result))
    check('text: emitted once', calls.emitted.length === 1, String(calls.emitted.length))
    check('text: channel name', calls.emitted[0].name === 'slash/input-insert-text')
    check('text: payload text', calls.emitted[0].payload.text === 'some text')
  }

  // 6b. this host publishes no draft revision at all -> plain setDraft still lands
  {
    const { face, calls } = boot({
      version: '0.32.1',
      childId: 'child-7',
      chipResult: true,
      noRev: true,
      draft: 'typed',
    })
    const result = await face.carrySelection('no rev')
    check('no revision: outcome', result.outcome === 'text', JSON.stringify(result))
    check('no revision: chip skipped', calls.inserted.length === 0)
    check('no revision: draft written', calls.draftAfter === 'typed no rev', String(calls.draftAfter))
  }

  // 7. chip and text both refused -> clipboard
  {
    const writes = []
    const { face } = boot({ version: '0.32.1', childId: 'child-7', chipResult: false, emitThrows: true, draftThrows: true, promptOk: false })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('keep me')
    check('clipboard: outcome', result.outcome === 'clipboard', JSON.stringify(result))
    check('clipboard: exact text', writes[0] === 'keep me', String(writes[0]))
  }

  // 7b. every composer channel refuses -> send it as the first user message
  {
    const { face, calls } = boot({
      version: '0.32.1',
      childId: 'child-7',
      chipResult: false,
      emitThrows: true,
      draftThrows: true,
    })
    const result = await face.carrySelection('send me')
    check('sent: outcome', result.outcome === 'sent', JSON.stringify(result))
    check('sent: one prompt', calls.prompted.length === 1, String(calls.prompted.length))
    check('sent: carries the selection', calls.prompted[0][0].text === 'send me', JSON.stringify(calls.prompted[0]))
    check('sent: reference released', calls.released === 1)
  }

  // 8. the host route refuses and the tab never binds -> timeout, text kept safe
  {
    const writes = []
    const { face, calls } = boot({ version: '0.32.1', childId: '', bindsThread: false })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('orphan')
    check('timeout: failed', result.outcome === 'failed', JSON.stringify(result))
    check('timeout: reason', result.reason === 'timeout', String(result.reason))
    check('timeout: clipboard kept', writes[0] === 'orphan', String(writes[0]))
    check('timeout: tab not seeded', calls.openTab[0].seed.meta === undefined)
  }

  // 8b. the tab binds its own child late -> that id is used
  {
    const { face, calls } = boot({
      version: '0.32.1',
      childId: '',
      bindsThread: true,
      bindAfter: 2,
      threadId: 'child-9',
      chipResult: true,
    })
    const result = await face.carrySelection('late child')
    check('late bind: outcome', result.outcome === 'chip', JSON.stringify(result))
    check('late bind: composer is the bound child', calls.inserted.length === 1)
  }

  // 9. the composer never appears -> clipboard instead of a broken chip
  {
    const writes = []
    const { face } = boot({ version: '0.32.1', childId: 'child-7', noComposer: true })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('no composer')
    check('no composer: failed', result.outcome === 'failed', JSON.stringify(result))
    check('no composer: names the composer', result.reason === 'composer', String(result.reason))
    check('no composer: text', writes[0] === 'no composer')
  }

  // 10. the tab type is switched off in the settings -> no thread, no tab
  {
    const writes = []
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7', tabEnabled: false })
    global.navigator.clipboard.writeText = async text => { writes.push(text) }
    const result = await face.carrySelection('disabled tab')
    check('tab disabled: failed', result.outcome === 'failed', JSON.stringify(result))
    check('tab disabled: reason', result.reason === 'tab-disabled', String(result.reason))
    check('tab disabled: no route call', calls.fetched.length === 0)
    check('tab disabled: no tab opened', calls.openTab.length === 0)
    check('tab disabled: clipboard kept', writes[0] === 'disabled tab')
  }

  // 11. one carry never touches the explain endpoint
  {
    const { face, calls } = boot({ version: '0.32.1', childId: 'child-7', chipResult: true })
    await face.carrySelection('offline')
    const foreign = calls.fetched.filter(entry => !entry.url.endsWith('/sidebar/api/sidechat.start'))
    check('no foreign requests', foreign.length === 0, JSON.stringify(foreign))
  }

  // 12. every new user-facing string exists in all three dictionaries
  for (const key of [
    'action.ask', 'action.askTitle',
    'ask.unavailable.missing', 'ask.unavailable.outdated', 'ask.unavailable.error',
    'ask.copied', 'ask.clipboard', 'ask.notReady', 'ask.done', 'ask.noSelection', 'ask.sent',
    'ask.reason.timeout', 'ask.reason.unknown', 'ask.reason.tabDisabled', 'ask.reason.noComposer',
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
