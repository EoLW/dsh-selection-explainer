// Host-side tests for the explain route: error codes, limits, prompt assembly.
// Loads index.js with a fake Cordis context, so no production code changes and
// no DSH runtime is needed.
//
//   node tests/explain-host.js

const path = require('node:path')
const { pathToFileURL } = require('node:url')

const indexPath = path.resolve(__dirname, '..', 'index.js')
const ROUTE = '/api/selection-explainer/explain'

const results = []
function check(name, condition, detail) {
  results.push({ name, ok: condition === true, detail })
  if (condition !== true) console.error('FAIL  ' + name + (detail === undefined ? '' : ' — ' + detail))
}

/** Async iterable of the given chunks, mimicking the llm stream contract. */
async function* streamOf(chunks) {
  for (const chunk of chunks) yield chunk
}

/** Register the route against a fake context and return the captured registration. */
async function boot(streamFactory) {
  const mod = await import(pathToFileURL(indexPath).href)
  let registered
  const calls = []
  const ctx = {
    effect: (fn) => {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    connection: {
      fetch: {
        register: (route) => {
          registered = route
          return async () => {}
        },
      },
    },
    llm: {
      stream: (options) => {
        calls.push(options)
        return streamFactory(options)
      },
    },
  }
  mod.apply(ctx)
  if (registered === undefined) throw new Error('the plugin registered no Fetch route')
  return { registered, calls, inject: mod.inject }
}

function post(body, raw) {
  const payload = raw === undefined ? JSON.stringify(body) : raw
  return new Request('http://dsh.local' + ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
  })
}

const base = {
  text: 'winget',
  context: '网络可达，但 winget 在这个环境里不可用（错误码 0x8A150001）。',
  provider: 'deepseek-account',
  model: 'deepseek-flash',
}

async function main() {
  // 1. registration shape
  {
    const { registered, inject } = await boot(() => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]))
    check('route path', registered.path === ROUTE, registered.path)
    check('route methods', Array.isArray(registered.methods) && registered.methods.join(',') === 'POST')
    check('route body mode', registered.requestBody === 'buffered')
    check('inject declares connection+llm', inject.join(',') === 'connection,llm')
  }

  // 2. happy path: text deltas are joined, model is echoed
  {
    const { registered } = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'winget 是 ' },
      { type: 'text-delta', index: 0, text: 'Windows 的包管理器。' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    const response = await registered.fetch(post(base))
    const body = await response.json()
    check('happy path status', response.status === 200, String(response.status))
    check('happy path text', body.text === 'winget 是 Windows 的包管理器。', JSON.stringify(body))
    check('happy path model echo', body.model === 'deepseek-account/deepseek-flash', JSON.stringify(body))
  }

  // 3. bad request: unparseable JSON
  {
    const { registered } = await boot(() => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]))
    const response = await registered.fetch(post(undefined, '{'))
    const body = await response.json()
    check('bad-request status', response.status === 400, String(response.status))
    check('bad-request code', body.error === 'bad-request', JSON.stringify(body))
  }

  // 4. empty selection
  {
    const { registered } = await boot(() => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]))
    const response = await registered.fetch(post({ ...base, text: '   \n  ' }))
    const body = await response.json()
    check('empty-selection status', response.status === 400, String(response.status))
    check('empty-selection code', body.error === 'empty-selection', JSON.stringify(body))
  }

  // 5. missing provider/model
  {
    const { registered } = await boot(() => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]))
    const response = await registered.fetch(post({ ...base, provider: '', model: '' }))
    const body = await response.json()
    check('model-required status', response.status === 400, String(response.status))
    check('model-required code', body.error === 'model-required', JSON.stringify(body))
  }

  // 6. model failure surfaces the provider message
  {
    const { registered } = await boot(() => streamOf([
      { type: 'finish', reason: { kind: 'error', failure: { message: 'no credentials' } } },
    ]))
    const response = await registered.fetch(post(base))
    const body = await response.json()
    check('model-failed status', response.status === 502, String(response.status))
    check('model-failed code', body.error === 'model-failed', JSON.stringify(body))
    check('model-failed message', body.message === 'no credentials', JSON.stringify(body))
  }

  // 7. empty answer
  {
    const { registered } = await boot(() => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]))
    const response = await registered.fetch(post(base))
    const body = await response.json()
    check('empty-answer status', response.status === 502, String(response.status))
    check('empty-answer code', body.error === 'empty-answer', JSON.stringify(body))
  }

  // 8. limits: selection 1200, context 4000, system 4000
  {
    const { registered, calls } = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    const response = await registered.fetch(post({
      ...base,
      text: 'A'.repeat(1300),
      context: 'B'.repeat(4100),
      system: 'C'.repeat(4100),
    }))
    const body = await response.json()
    const prompt = calls[0].messages[0].content[0].text
    const count = (ch) => prompt.split(ch).length - 1
    check('selection truncated to 1200', count('A') === 1200, String(count('A')))
    check('context truncated to 4000', count('B') === 4000, String(count('B')))
    check('system truncated to 4000', calls[0].system.length === 4000, String(calls[0].system.length))
    check('maxTokens is 700', calls[0].maxTokens === 700, String(calls[0].maxTokens))
    check('temperature is 0.2', calls[0].temperature === 0.2, String(calls[0].temperature))
    check('answer stays 200 on truncated input', response.status === 200 && body.ok === true, JSON.stringify(body))
  }

  // 9. answer capped at 4000 characters
  {
    const { registered } = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'D'.repeat(4100) },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    const response = await registered.fetch(post(base))
    const body = await response.json()
    check('answer capped at 4000', body.text.length === 4000, String(body.text.length))
  }

  // 10. custom system prompt wins; blank falls back to the built-in one
  {
    const custom = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    await custom.registered.fetch(post({ ...base, system: '只有一句话。' }))
    check('custom system prompt used', custom.calls[0].system === '只有一句话。', custom.calls[0].system)

    const fallback = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    await fallback.registered.fetch(post({ ...base, system: '   ' }))
    check('blank system falls back to built-in', fallback.calls[0].system.length > 20 && fallback.calls[0].system.includes('术语'),
      fallback.calls[0].system.slice(0, 40))
  }

  // 11. prompt carries the selection and the context
  {
    const { registered, calls } = await boot(() => streamOf([
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    await registered.fetch(post(base))
    const prompt = calls[0].messages[0].content[0].text
    check('prompt carries selection', prompt.includes('winget'), prompt.slice(0, 120))
    check('prompt carries context', prompt.includes('0x8A150001'), prompt.slice(0, 120))
  }

  const failed = results.filter(row => !row.ok)
  console.log('checks: ' + results.length + ', failed: ' + failed.length)
  for (const row of results) if (row.ok) console.log('pass  ' + row.name)
  if (failed.length > 0) process.exitCode = 1
  else console.log('HOST OK')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
