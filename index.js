/**
 * Host half of the selection explainer: one authenticated Fetch route that
 * answers a selection question with a single model call.
 *
 * The route lives on the shared `/api` channel, so it is reached only by the
 * owner Peer (the authenticated browser connection) and never writes to any
 * Session: no prompt, no plugin record, no child Session.
 */

/** Services this plugin contributes to; both are part of the standard Web composition. */
export const inject = ['connection', 'llm']

/** Exact path on the shared API channel. */
const ROUTE = '/api/selection-explainer/explain'
/** Longest selection carried into one request. */
const MAX_TEXT = 1200
/** Longest surrounding message carried into one request. */
const MAX_CONTEXT = 4000
/** Requested output cap for the explanation. */
const MAX_OUTPUT_TOKENS = 700
/** Hard deadline for one explanation, including provider admission. */
const TIMEOUT_MS = 45_000
/** Longest answer returned to the browser. */
const MAX_ANSWER = 4000
/** Longest client-supplied system prompt accepted. */
const MAX_SYSTEM = 4000

const SYSTEM = {
  zh: '你是术语讲解助手。用户会给你一段选中的文本，以及它所在消息的上下文。'
    + '只解释选中内容里出现的英文术语、缩写、技术名词、命令、报错码或标识符，面向新手，用简体中文回答：'
    + '先用一句话说明它是什么、在这里指什么；若有英文全称或展开说法就补上；再结合上下文说明它为什么出现在这里。'
    + '全文不超过 200 字。只输出纯文本，不要 Markdown 标题、列表或代码块，不要复述原文。',
  en: 'You explain terms. You receive a selected snippet and the message it came from. '
    + 'Explain only the English term, acronym, technical word, command, error code, or identifier inside the selection, '
    + 'for a newcomer, in English: one sentence on what it is and what it means here; expand the acronym or full name when it has one; '
    + 'then say why it appears in this context. Keep the whole answer under 150 words. '
    + 'Return plain text only, with no Markdown headings, lists, or code blocks, and do not repeat the original text.',
}

/**
 * Collapse whitespace without destroying paragraph boundaries.
 * @param value - untrusted request field.
 * @param max - maximum UTF-16 code units kept.
 * @returns normalized text, empty when absent.
 */
function normalize(value, max) {
  if (typeof value !== 'string') return ''
  return value.replace(/[ \t]+/gu, ' ').replace(/\n{3,}/gu, '\n\n').trim().slice(0, max)
}

/** Short, safe description of one failure. */
function describe(error) {
  let message
  if (error instanceof Error) message = error.message
  else if (error !== null && typeof error === 'object') {
    const candidate = error.message ?? error.code ?? error.reason
    message = typeof candidate === 'string' ? candidate : JSON.stringify(error)
  } else message = String(error)
  const single = String(message ?? '').replace(/\s+/gu, ' ').trim()
  return single === '' ? 'unknown error' : (single.length > 300 ? single.slice(0, 300) + '…' : single)
}

/** JSON response helper. */
function reply(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** One user message carrying the context and the selection. */
function userPrompt(text, context, lang) {
  const heading = lang === 'en' ? 'The message the selection comes from:' : '选中内容所在的消息：'
  const label = lang === 'en' ? 'Selected text:' : '选中的内容：'
  const body = context === '' ? '' : `${heading}\n"""\n${context}\n"""\n\n`
  return `${body}${label}\n"""\n${text}\n"""`
}

/**
 * Answer one explain request with a single auxiliary model call.
 * @param ctx - plugin context carrying the llm service.
 * @param request - authenticated Fetch request from the browser.
 * @returns JSON answer or a JSON failure with a stable code.
 */
async function explain(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return reply(400, { ok: false, error: 'bad-request' })
  }
  if (body === null || typeof body !== 'object') return reply(400, { ok: false, error: 'bad-request' })

  const text = normalize(body.text, MAX_TEXT)
  if (text === '') return reply(400, { ok: false, error: 'empty-selection' })
  const context = normalize(body.context, MAX_CONTEXT)
  const provider = typeof body.provider === 'string' ? body.provider.trim() : ''
  const model = typeof body.model === 'string' ? body.model.trim() : ''
  if (provider === '' || model === '') return reply(400, { ok: false, error: 'model-required' })
  const lang = body.lang === 'en' ? 'en' : 'zh'
  const requested = typeof body.system === 'string' ? body.system.trim().slice(0, MAX_SYSTEM) : ''
  const system = requested === '' ? SYSTEM[lang] : requested

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)])
  let answer = ''
  let failure
  let finishKind
  try {
    const stream = ctx.llm.stream({
      provider,
      model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: userPrompt(text, context, lang) }] }],
      maxTokens: MAX_OUTPUT_TOKENS,
      temperature: 0.2,
      signal,
    })
    for await (const chunk of stream) {
      if (chunk.type === 'text-delta') answer += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason
        if (reason !== null && typeof reason === 'object') {
          finishKind = reason.kind
          if (reason.kind === 'error' || reason.kind === 'aborted') failure = reason.failure
        }
      }
      if (answer.length > MAX_ANSWER) break
    }
  } catch (error) {
    return reply(502, { ok: false, error: 'model-failed', message: describe(error) })
  }

  if (failure !== undefined) {
    return reply(502, { ok: false, error: 'model-failed', message: describe(failure) })
  }
  const value = answer.trim().slice(0, MAX_ANSWER)
  if (value === '') {
    return reply(502, {
      ok: false,
      error: 'empty-answer',
      message: finishKind === undefined ? 'model returned no text' : `model finished with "${String(finishKind)}"`,
    })
  }
  return reply(200, { ok: true, text: value, model: `${provider}/${model}` })
}

/**
 * Register the explain route for this plugin's lifetime.
 * @param ctx - Host plugin context.
 */
export function apply(ctx) {
  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: request => explain(ctx, request),
    })
    return () => { void dispose() }
  }, 'selection-explainer: explain route')
}
