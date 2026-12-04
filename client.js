/**
 * Selection explainer: adds an "Explain" action to the floating surface the
 * host shows for a text selection in the conversation. The action opens a small
 * card next to the selection and asks the Host for one explanation through a
 * single model call. Nothing is written to the Session.
 *
 * The card follows the selected text while it is visible, closes when the
 * selection scrolls out of the transcript, and can be pinned, dragged, and
 * remembered across reloads.
 */
window.__ModuleLoader__.load({
  id: 'dsh-selection-explainer',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement

    const NS = 'selectionExplainer'
    const ENDPOINT = '/api/selection-explainer/explain'
    const OVERRIDE_KEY = 'dsh.selection-explainer.model'
    const WINDOW_KEY = 'dsh.selection-explainer.window'
    const PRESET_KEY = 'dsh.selection-explainer.preset'

    const zh = {
      'action.explain': '解释',
      'action.explainTitle': '结合当前对话解释选中的内容（不会发消息）',
      'panel.loading': '正在结合上下文解释…',
      'panel.error': '解释失败',
      'panel.retry': '重试',
      'panel.close': '关闭',
      'panel.pin': '固定',
      'panel.pinned': '已固定',
      'panel.pinTitle': '固定窗口，不再跟随选区滚动；可按 Esc 关闭',
      'panel.unpin': '取消固定',
      'panel.unpinTitle': '取消固定，卡片重新跟随选区滚动',
      'panel.follow': '跟随会话模型',
      'panel.choose': '选择模型',
      'panel.noModel': '当前会话还没有选择模型，请先用模型控件选一个。',
      'panel.pickerTitle': '解释用哪个模型（只影响这个卡片）',
      'panel.preset': '预设',
      'preset.title': '提问预设（只影响解释，保存在本机）',
      'preset.save': '保存并重试',
      'preset.cancel': '取消',
      'preset.reset': '恢复默认',
      'preset.default': '你是术语讲解助手。用户会给你一段选中的文本，以及它所在消息的上下文。只解释选中内容里出现的英文术语、缩写、技术名词、命令、报错码或标识符，面向新手，用简体中文回答：先用一句话说明它是什么、在这里指什么；若有英文全称或展开说法就补上；再结合上下文说明它为什么出现在这里。全文不超过 200 字。只输出纯文本，不要 Markdown 标题、列表或代码块，不要复述原文。',
    }

    const en = {
      'action.explain': 'Explain',
      'action.explainTitle': 'Explain the selected text in this conversation (sends no message)',
      'panel.loading': 'Explaining with the conversation context…',
      'panel.error': 'Explanation failed',
      'panel.retry': 'Retry',
      'panel.close': 'Close',
      'panel.pin': 'Pin',
      'panel.pinned': 'Pinned',
      'panel.pinTitle': 'Pin the card so it stops following the selection; close with Esc',
      'panel.unpin': 'Unpin',
      'panel.unpinTitle': 'Unpin the card so it follows the selection again',
      'panel.follow': 'Follow conversation model',
      'panel.choose': 'Choose a model',
      'panel.noModel': 'This conversation has no model selected yet; pick one in the composer first.',
      'panel.pickerTitle': 'Model used for explanations (this card only)',
      'panel.preset': 'Preset',
      'preset.title': 'Prompt preset (explanations only, stored on this device)',
      'preset.save': 'Save and retry',
      'preset.cancel': 'Cancel',
      'preset.reset': 'Restore default',
      'preset.default': 'You explain terms. You receive a selected snippet and the message it came from. Explain only the English term, acronym, technical word, command, error code, or identifier inside the selection, for a newcomer, in English: one sentence on what it is and what it means here; expand the acronym or full name when it has one; then say why it appears in this context. Keep the whole answer under 150 words. Return plain text only, with no Markdown headings, lists, or code blocks, and do not repeat the original text.',
    }

    const ja = {
      'action.explain': '解説',
      'action.explainTitle': 'この会話の文脈で選択した内容を解説する（メッセージは送信しません）',
      'panel.loading': '文脈を踏まえて解説しています…',
      'panel.error': '解説に失敗しました',
      'panel.retry': '再試行',
      'panel.close': '閉じる',
      'panel.pin': '固定',
      'panel.pinned': '固定中',
      'panel.pinTitle': 'カードを固定して選択範囲への追従を止める（Esc で閉じる）',
      'panel.unpin': '固定を解除',
      'panel.unpinTitle': '固定を解除して選択範囲への追従に戻す',
      'panel.follow': '会話のモデルに従う',
      'panel.choose': 'モデルを選択',
      'panel.noModel': 'この会話にはまだモデルが選択されていません。先に入力欄で選んでください。',
      'panel.pickerTitle': '解説に使うモデル（このカードのみ）',
      'panel.preset': 'プリセット',
      'preset.title': '質問プリセット（解説のみ・この端末に保存）',
      'preset.save': '保存して再実行',
      'preset.cancel': 'キャンセル',
      'preset.reset': '既定に戻す',
      'preset.default': 'あなたは用語解説の助手です。ユーザーは選択したテキストと、そのメッセージの文脈を渡します。選択範囲に含まれる英語の用語・略語・技術用語・コマンド・エラーコード・識別子だけを、初心者向けに日本語で解説してください：まず一文でそれが何で、ここでは何を指すのかを示す；英語の正式名称や展開があれば補う；次に文脈上なぜ出てくるのかを説明する。全体で 200 字以内。プレーンテキストのみを出力し、Markdown の見出し・箇条書き・コードブロックは使わず、原文を繰り返さないでください。',
    }

    const STYLE_ID = 'dsh-selection-explainer/action.css'
    const STYLE_TEXT = [
      /* Action pill: same material as the host's own selection action. */
      '.dsh-se-action{margin-left:4px;padding:5px 10px;border:none;border-radius:999px;corner-shape:round;',
      'background:var(--dsw-alias-button-floating-fill);',
      '--dsw-elevation-stroke-color:var(--dsw-alias-border-l3);',
      'box-shadow:var(--dsw-elevation-panel);color:var(--dsw-alias-label-primary);',
      'font:var(--dsw-font-xs-13);cursor:pointer;white-space:nowrap}',
      '.dsh-se-action:disabled{cursor:progress;opacity:.72}',
      '.dsh-se-action:focus-visible{background:var(--dsw-alias-button-floating-hover);outline:none}',
      '@media (hover:hover){.dsh-se-action:hover:not(:disabled){background:var(--dsw-alias-button-floating-hover)}}',
      '.dsh-se-fallback{position:fixed;z-index:30}',
      /* Card: floating-surface material with a solid l4 border, breathing
         padding, and themed scrollbar contract. */
      '.dsh-se-card{position:fixed;z-index:1200;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;',
      'width:min(380px,calc(100vw - 24px));padding:12px 15px 11px;border-radius:var(--dsw-radius-lg);',
      'background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l4);',
      '--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);',
      '--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);',
      '--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);',
      'box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
      '.dsh-se-head{position:relative;display:flex;align-items:center;gap:2px;min-width:0;',
      'padding-bottom:8px;border-bottom:1px solid var(--dsw-alias-border-l2);user-select:none}',
      '.dsh-se-head[data-pinned="true"]{cursor:grab}',
      '.dsh-se-head[data-dragging="true"]{cursor:grabbing}',
      '.dsh-se-term{flex:1 1 auto;min-width:0;margin-right:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      'color:var(--dsw-alias-label-primary);font:var(--dsw-font-s-strong-14);font-weight:600;',
      'letter-spacing:-0.01em;border-radius:var(--dsw-radius-xs)}',
      '.dsh-se-term:focus-visible{outline:none;background:var(--dsw-alias-interactive-bg-hover)}',
      /* The full quote on demand: same surface with l4 border and md radius,
         scrolling inside, flipping above the header near the viewport edge. */
      '.dsh-se-tip{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:2;max-height:40vh;overflow:auto;',
      'padding:10px 12px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);',
      'border:1px solid var(--dsw-alias-border-l4);box-shadow:var(--dsw-elevation-prominent);',
      'color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12);white-space:pre-wrap;word-break:break-word;user-select:text}',
      '.dsh-se-tip[data-side="up"]{top:auto;bottom:calc(100% + 6px)}',
      /* Header affordances: three equal 24px icon buttons. */
      '.dsh-se-pin,.dsh-se-preset,.dsh-se-close{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;',
      'width:24px;height:24px;padding:0;border:none;border-radius:var(--dsw-radius-sm);',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}',
      '.dsh-se-icon{display:block;width:14px;height:14px}',
      '.dsh-se-pin:hover,.dsh-se-preset:hover,.dsh-se-close:hover,',
      '.dsh-se-pin:focus-visible,.dsh-se-preset:focus-visible,.dsh-se-close:focus-visible{',
      'background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);outline:none}',
      '.dsh-se-pin[data-pinned="true"],.dsh-se-preset[data-open="true"]{',
      'background:var(--dsw-alias-button-ghost-active-fill)}',
      '.dsh-se-pin[data-pinned="true"]:hover,.dsh-se-preset[data-open="true"]:hover{',
      'background:var(--dsw-alias-button-ghost-active-hover)}',
      '.dsh-se-body{min-height:72px;max-height:260px;overflow:auto;line-height:21.5px;white-space:pre-wrap;word-break:break-word;user-select:text}',
      '.dsh-se-code{padding:1px 5px;margin:0 1px;border-radius:var(--dsw-radius-xs);',
      'background:var(--dsw-alias-markdown-inline-code);color:var(--dsw-alias-label-primary);font:var(--dsw-font-markdown-code)}',
      '.dsh-se-loading{color:var(--dsw-alias-label-tertiary)}',
      '.dsh-se-skeleton{display:flex;flex-direction:column;justify-content:center;gap:10px;min-height:72px}',
      '.dsh-se-bone{height:12px;border-radius:var(--dsw-radius-xs);background:var(--dsw-alias-bg-skeleton)}',
      '.dsh-se-error{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-se-detail{margin-top:4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:pre-wrap}',
      '.dsh-se-foot{position:relative;display:flex;align-items:center;gap:6px;min-height:24px}',
      '.dsh-se-retry{padding:2px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-strong-12);cursor:pointer}',
      '.dsh-se-retry:hover,.dsh-se-retry:focus-visible{',
      'background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);outline:none}',
      '.dsh-se-model{margin-left:auto;flex:0 1 auto;display:inline-flex;align-items:center;gap:4px;max-width:74%;',
      'padding:2px 8px 2px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12);cursor:pointer;overflow:hidden}',
      '.dsh-se-model-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-se-chevron{flex:0 0 auto;display:block;width:12px;height:12px}',
      '.dsh-se-chevron[data-open="true"]{transform:rotate(180deg)}',
      '.dsh-se-model:hover,.dsh-se-model:focus-visible,.dsh-se-model[aria-expanded="true"]{',
      'background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);outline:none}',
      /* Right-aligned model menu with concentric radii and solid l4 border. */
      '.dsh-se-picker{position:absolute;right:0;bottom:calc(100% + 6px);z-index:3;display:flex;flex-direction:column;',
      'gap:1px;padding:4px;min-width:216px;max-width:min(290px,calc(100vw - 48px));max-height:240px;overflow:auto;',
      'border:1px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);',
      'background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);transform-origin:bottom right}',
      '.dsh-se-divider{flex:0 0 auto;height:1px;margin:4px 6px 2px;background:var(--dsw-alias-border-l2)}',
      '.dsh-se-group{padding:6px 8px 3px;color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxxs-strong-11)}',
      '.dsh-se-option{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;',
      'text-align:left;padding:5px 8px;border:none;border-radius:var(--dsw-radius-sm);',
      'background:transparent;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-12);cursor:pointer}',
      '.dsh-se-option:hover,.dsh-se-option:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}',
      '.dsh-se-option[data-active="true"]{background:var(--dsw-alias-interactive-bg-hover);font-weight:500}',
      '.dsh-se-check{flex:0 0 auto;display:block;width:14px;height:14px}',
      '.dsh-se-panel{display:flex;flex-direction:column;gap:8px;padding-top:2px}',
      '.dsh-se-panel-title{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxxs-11)}',
      '.dsh-se-textarea{box-sizing:border-box;width:100%;height:132px;resize:none;padding:8px 10px;',
      'border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);',
      'background:var(--dsw-alias-markdown-code-block);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
      '.dsh-se-textarea:focus-visible{outline:none;border-color:var(--dsw-alias-border-selected)}',
      '.dsh-se-panel-actions{display:flex;align-items:center;gap:6px;padding-top:2px;flex-wrap:wrap}',
      '.dsh-se-save{order:3;padding:4px 11px;border:none;border-radius:var(--dsw-radius-sm);',
      'background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);',
      'font:var(--dsw-font-xxs-strong-12);cursor:pointer}',
      '.dsh-se-save:hover,.dsh-se-save:focus-visible{background:var(--dsw-alias-button-primary-hover);outline:none}',
      '.dsh-se-reset{order:1;margin-right:auto;margin-left:-8px;padding:4px 8px;border:none;border-radius:var(--dsw-radius-sm);',
      'background:transparent;color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12);cursor:pointer}',
      '.dsh-se-reset:hover,.dsh-se-reset:focus-visible{',
      'background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);outline:none}',
      '.dsh-se-cancel{order:2;padding:4px 10px;border:none;border-radius:var(--dsw-radius-sm);',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12);cursor:pointer}',
      '.dsh-se-cancel:hover,.dsh-se-cancel:focus-visible{',
      'background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);outline:none}',
      '@media (prefers-reduced-motion:no-preference){',
      '.dsh-se-pin,.dsh-se-preset,.dsh-se-close,.dsh-se-retry,.dsh-se-model,.dsh-se-save,.dsh-se-reset,.dsh-se-cancel{',
      'transition:background-color 100ms ease,border-color 100ms ease,color 100ms ease}',
      '.dsh-se-chevron{transition:transform 140ms ease}}',
    ].join('')

    /** Register the action and card styles; the disposer removes them on unload. */
    function installStyles() {
      if (typeof document === 'undefined') return () => {}
      if (document.querySelector('style[data-plugin-css="' + STYLE_ID + '"]') !== null) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-selection-explainer'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = STYLE_TEXT
      document.head.appendChild(tag)
      return () => { tag.remove() }
    }

    /** No live selection. */
    const EMPTY = { text: '', context: '', rect: null, source: null, range: null }
    /** Stable empty model snapshot for the no-directory case. */
    const EMPTY_MODELS = { current: null, groups: [] }
    /** Content the host does not offer its own text actions for. */
    const EXCLUDED = '[data-text-interaction-exclude], button, input, textarea, select, [contenteditable="true"]'
    /** Longest selection sent to the Host. */
    const MAX_TEXT = 1200
    /** Longest surrounding message sent to the Host. */
    const MAX_CONTEXT = 4000
    /** Card width decisions shared by placement and dragging. */
    const CARD_WIDTH = 380
    const CARD_MARGIN = 12
    const CARD_GAP = 10
    const CARD_ESTIMATED_HEIGHT = 240

    /** Clamp one number into a closed range. */
    function clamp(value, min, max) {
      return Math.max(min, Math.min(value, max))
    }

    /** Compact one line of text for a card heading. */
    function truncate(text, max) {
      const single = text.replace(/\s+/gu, ' ').trim()
      return single.length > max ? single.slice(0, max) + '…' : single
    }

    /** Persisted explainer-only model override. */
    function readOverride() {
      try {
        const raw = window.localStorage.getItem(OVERRIDE_KEY)
        if (raw === null) return null
        const parsed = JSON.parse(raw)
        if (parsed !== null && typeof parsed === 'object'
          && typeof parsed.provider === 'string' && typeof parsed.model === 'string') {
          return { provider: parsed.provider, model: parsed.model }
        }
      } catch (_unreadable) { /* ignore a corrupt or unavailable store */ }
      return null
    }

    /** Persist (or clear) the explainer-only model override. */
    function writeOverride(value) {
      try {
        if (value === null) window.localStorage.removeItem(OVERRIDE_KEY)
        else window.localStorage.setItem(OVERRIDE_KEY, JSON.stringify(value))
      } catch (_unwritable) { /* a blocked storage keeps the in-memory choice */ }
    }

    /** Persisted pinned state and last card position. */
    function readWindow() {
      const fallback = { pinned: false, left: null, top: null }
      try {
        const raw = window.localStorage.getItem(WINDOW_KEY)
        if (raw === null) return fallback
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object') return fallback
        return {
          pinned: parsed.pinned === true,
          left: typeof parsed.left === 'number' && Number.isFinite(parsed.left) ? parsed.left : null,
          top: typeof parsed.top === 'number' && Number.isFinite(parsed.top) ? parsed.top : null,
        }
      } catch (_unreadable) { return fallback }
    }

    /** Persist the pinned state and card position. */
    function writeWindow(value) {
      try {
        window.localStorage.setItem(WINDOW_KEY, JSON.stringify({
          pinned: value.pinned === true,
          left: value.left,
          top: value.top,
        }))
      } catch (_unwritable) { /* a blocked storage keeps the in-memory state */ }
    }

    /** Whether two viewport rectangles overlap. */
    function intersects(a, b) {
      return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom
    }

    /** Persisted custom explanation prompt, or null to use the built-in one. */
    function readPreset() {
      try {
        const raw = window.localStorage.getItem(PRESET_KEY)
        return typeof raw === 'string' && raw.trim() !== '' ? raw : null
      } catch (_unreadable) { return null }
    }

    /** Persist (or clear) the custom explanation prompt. */
    function writePreset(value) {
      try {
        if (value === null || value.trim() === '') window.localStorage.removeItem(PRESET_KEY)
        else window.localStorage.setItem(PRESET_KEY, value)
      } catch (_unwritable) { /* a blocked storage keeps the in-memory prompt */ }
    }

    /** Visible transcript bounds for one source node, clamped to the viewport. */
    function visibleBoundsOf(source) {
      const view = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
      let scroller = null
      try {
        scroller = source === null || typeof source.closest !== 'function'
          ? null : source.closest('[data-conversation-scroll]')
      } catch (_detached) { scroller = null }
      if (scroller === null) return view
      const rect = scroller.getBoundingClientRect()
      return {
        left: Math.max(view.left, rect.left),
        top: Math.max(view.top, rect.top),
        right: Math.min(view.right, rect.right),
        bottom: Math.min(view.bottom, rect.bottom),
      }
    }

    /**
     * Locate a stored range on screen.
     * @returns the first visible rectangle, or null when the range is gone or out of view.
     */
    function anchorOf(stored) {
      if (stored === null) return null
      let rects = []
      try {
        rects = Array.from(stored.range.getClientRects()).filter(rect => rect.width > 1 && rect.height > 1)
      } catch (_detached) {
        return null
      }
      if (rects.length === 0) {
        try {
          const box = stored.range.getBoundingClientRect()
          if (box === undefined || box === null || (box.width === 0 && box.height === 0)) return null
          rects = [box]
        } catch (_detachedBox) { return null }
      }
      const bounds = visibleBoundsOf(stored.source)
      const visible = rects.find(rect => intersects(rect, bounds))
      if (visible === undefined) return null
      return {
        left: visible.left,
        right: visible.right,
        top: visible.top,
        bottom: visible.bottom,
      }
    }

    /**
     * Read the live selection the way the host defines it, and also accept
     * selections the host does not serve (reasoning summaries, tool rows, code
     * blocks) as long as both endpoints sit in one chat node.
     * @returns the excerpt, its message text, its first rectangle, its optional
     * host source, and a cloned range.
     */
    function readSelection() {
      const selection = typeof document === 'undefined' ? null : document.getSelection()
      if (selection === null || selection === undefined) return EMPTY
      if (selection.rangeCount === 0 || selection.isCollapsed) return EMPTY
      const raw = selection.toString().trim()
      if (raw === '') return EMPTY
      const range = selection.getRangeAt(0)
      const startNode = range.startContainer
      const endNode = range.endContainer
      const start = startNode.nodeType === 1 ? startNode : startNode.parentElement
      const end = endNode.nodeType === 1 ? endNode : endNode.parentElement
      if (start === null || end === null) return EMPTY
      if (start.closest(EXCLUDED) !== null) return EMPTY
      let source = start.closest('[data-text-interaction-source]')
      let context = source
      if (source !== null) {
        if (end.closest('[data-text-interaction-source]') !== source) return EMPTY
      } else {
        const common = range.commonAncestorContainer
        const commonElement = common.nodeType === 1 ? common : common.parentElement
        if (commonElement === null) return EMPTY
        const seat = commonElement.closest('[data-slot="conversation.chat.node"]')
        if (seat === null || commonElement.closest('[data-conversation-scroll]') === null) return EMPTY
        context = seat
        source = null
      }
      const rects = Array.from(range.getClientRects()).filter(rect => rect.width > 1 && rect.height > 1)
      const anchor = rects.length === 0 ? range.getBoundingClientRect() : rects[0]
      const last = rects.length === 0 ? anchor : rects[rects.length - 1]
      const text = typeof context.innerText === 'string' ? context.innerText : ''
      return {
        text: raw.slice(0, MAX_TEXT),
        context: text.replace(/[ \t]+/gu, ' ').trim().slice(0, MAX_CONTEXT),
        rect: {
          left: anchor.left,
          right: last.right,
          top: anchor.top,
          bottom: last.bottom,
        },
        source,
        range: range.cloneRange(),
      }
    }

    /** Whether two readings describe the same selection at the same place. */
    function sameSelection(a, b) {
      if (a.text !== b.text) return false
      if (a.rect === null || b.rect === null) return a.rect === b.rect
      return Math.abs(a.rect.left - b.rect.left) < 0.5 && Math.abs(a.rect.top - b.rect.top) < 0.5
    }

    /** The floating host surface that currently owns the gesture. */
    function surfaceOf() {
      return typeof document === 'undefined' ? null : document.querySelector('[data-text-interaction-surface]')
    }

    /** Place the card below the anchor, or above it when there is no room. */
    function place(rect) {
      const width = Math.min(CARD_WIDTH, Math.max(240, window.innerWidth - CARD_MARGIN * 2))
      const left = rect === null
        ? CARD_MARGIN
        : clamp(rect.left, CARD_MARGIN, Math.max(CARD_MARGIN, window.innerWidth - width - CARD_MARGIN))
      if (rect === null) return { left: left + 'px', top: CARD_MARGIN + 'px' }
      const below = rect.bottom + CARD_GAP
      if (below + CARD_ESTIMATED_HEIGHT <= window.innerHeight - CARD_MARGIN) {
        return { left: left + 'px', top: below + 'px' }
      }
      const above = rect.top - CARD_GAP - CARD_ESTIMATED_HEIGHT
      return { left: left + 'px', top: Math.max(CARD_MARGIN, above) + 'px' }
    }

    /** Display name of one selection from the shared catalog. */
    function modelName(models, selection, t) {
      if (selection === null || selection === undefined) return t('panel.choose')
      for (const group of models.groups) {
        if (group.id !== selection.provider) continue
        for (const model of group.models) if (model.id === selection.model) return model.name
      }
      return selection.model
    }

    /** Inline 14px glyph on a 24-unit grid. */
    function glyph(...children) {
      return h('svg', {
        className: 'dsh-se-icon',
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        'aria-hidden': 'true',
        focusable: 'false',
      }, children)
    }

    /** Pushpin: hollow while following, filled while pinned. */
    function pinIcon(pinned) {
      const body = 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12'
        + 'a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v3.76'
      return glyph(
        h('path', { d: 'M12 17v5', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', fill: 'none' }),
        h('path', {
          d: body,
          fill: pinned ? 'currentColor' : 'none',
          stroke: 'currentColor',
          strokeWidth: pinned ? 1 : 1.75,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    /** Sliders: the preset shapes how the question is asked. */
    function presetIcon() {
      const stroke = { stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round' }
      return glyph(
        h('path', { d: 'M3 6h4M11 6h10M3 12h7M14 12h7M3 18h9M16 18h5', ...stroke }),
        h('path', { d: 'M9 4v4M13 10v4M15 16v4', ...stroke }),
      )
    }

    /** X: the conventional dismiss affordance. */
    function closeIcon() {
      return glyph(
        h('path', { d: 'M18 6L6 18M6 6l12 12', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', fill: 'none' }),
      )
    }

    /** Small upward chevron on the model pill. */
    function chevronIcon(open) {
      return h('svg', {
        className: 'dsh-se-chevron',
        'data-open': open ? 'true' : 'false',
        viewBox: '0 0 24 24',
        width: 12,
        height: 12,
        'aria-hidden': 'true',
        focusable: 'false',
      }, h('path', {
        d: 'M6 15l6-6 6 6',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'none',
      }))
    }

    /** Single active checkmark inside the model menu. */
    function checkIcon() {
      return h('svg', {
        className: 'dsh-se-check',
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        'aria-hidden': 'true',
        focusable: 'false',
      }, h('path', {
        d: 'M5 13l4 4L19 7',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'none',
      }))
    }

    /** Whether motion animations are allowed by the host environment. */
    function prefersMotion() {
      return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: no-preference)').matches
    }

    /** Segment inline code spans (backticked or bare technical identifiers). */
    const INLINE_CODE_RE = /`([^`\n]+)`|(?<=^|[\s(（[【「『：:，,、])(--?[A-Za-z][A-Za-z0-9_-]{1,})|\b(0x[0-9A-Fa-f]+|[A-Za-z_$][\w$-]*(?:\.[A-Za-z_$][\w$-]+)+(?:\(\))?|[A-Za-z_$][A-Za-z0-9_$]*_[A-Za-z0-9_$]+|[A-Za-z_$][\w$]*\(\))/g

    /** Render plain text with lightweight inline code chips for identifiers. */
    function renderAnswer(text) {
      if (typeof text !== 'string' || text === '') return text
      const out = []
      let last = 0
      let key = 0
      INLINE_CODE_RE.lastIndex = 0
      let match
      while ((match = INLINE_CODE_RE.exec(text)) !== null) {
        if (match.index > last) out.push(text.slice(last, match.index))
        const token = match[1] ?? match[2] ?? match[3]
        out.push(h('code', { key: 'c' + key++, className: 'dsh-se-code' }, token))
        last = match.index + match[0].length
      }
      if (out.length === 0) return text
      if (last < text.length) out.push(text.slice(last))
      return out
    }

    /**
     * Render the action for the live selection and its explanation card.
     * @param props - Session selector, translator, model source, and locale reader.
     */
    function SelectionExplainer({ useSession, t, getModels, subscribeModels, currentLang }) {
      const writable = useSession(snapshot => !snapshot.removed
        && (snapshot.subagent === null || snapshot.subagent.address.mode === 'continuable'))
      const models = React.useSyncExternalStore(subscribeModels, getModels)
      const [selection, setSelection] = React.useState(EMPTY)
      const [card, setCard] = React.useState(null)
      const [anchor, setAnchor] = React.useState(null)
      const [windowState, setWindowState] = React.useState(readWindow)
      const [dragging, setDragging] = React.useState(false)
      const [override, setOverride] = React.useState(readOverride)
      const [preset, setPreset] = React.useState(readPreset)
      const [presetOpen, setPresetOpen] = React.useState(false)
      const [presetDraft, setPresetDraft] = React.useState('')
      const [picker, setPicker] = React.useState(false)
      const [pickerMax, setPickerMax] = React.useState(240)
      const [tip, setTip] = React.useState(null)
      const presetBtnRef = React.useRef(null)
      const textareaRef = React.useRef(null)
      const presetWasOpen = React.useRef(false)
      const nodeRef = React.useRef(null)
      const cardRef = React.useRef(null)
      const pickerRef = React.useRef(null)
      const skeletonRef = React.useRef(null)
      const requestRef = React.useRef(null)
      const rangeRef = React.useRef(null)
      const dragRef = React.useRef(null)
      const presetRef = React.useRef(preset)
      presetRef.current = preset
      const pinnedRef = React.useRef(windowState.pinned)
      pinnedRef.current = windowState.pinned

      const pinned = windowState.pinned

      React.useEffect(() => {
        if (!writable) {
          setSelection(EMPTY)
          return
        }
        let frame = 0
        const read = () => {
          frame = 0
          const next = readSelection()
          setSelection(previous => (sameSelection(previous, next) ? previous : next))
        }
        const schedule = () => {
          if (frame === 0) frame = window.requestAnimationFrame(read)
        }
        document.addEventListener('selectionchange', schedule)
        document.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        schedule()
        return () => {
          document.removeEventListener('selectionchange', schedule)
          document.removeEventListener('scroll', schedule, true)
          window.removeEventListener('resize', schedule)
          if (frame !== 0) window.cancelAnimationFrame(frame)
        }
      }, [writable])

      // The host appends its own action after ours; keep this one last so the
      // Quote action stays first in the surface.
      React.useEffect(() => {
        const node = nodeRef.current
        if (node === null) return
        const parent = node.parentElement
        if (parent === null || !parent.hasAttribute('data-text-interaction-surface')) return
        const ensureLast = () => {
          if (node.parentElement === parent && parent.lastElementChild !== node) parent.appendChild(node)
        }
        ensureLast()
        const observer = new MutationObserver(ensureLast)
        observer.observe(parent, { childList: true })
        return () => { observer.disconnect() }
      }, [selection.text])

      // Follow the selected text while the card is open and the card is not pinned.
      React.useEffect(() => {
        if (card === null) return
        let frame = 0
        const sync = () => {
          frame = 0
          const stored = rangeRef.current
          if (stored === null) return
          const next = anchorOf(stored)
          if (next === null) {
            if (!pinnedRef.current) closeCard()
            return
          }
          setAnchor(previous => (previous !== null
            && Math.abs(previous.left - next.left) < 0.5
            && Math.abs(previous.top - next.top) < 0.5
            && Math.abs(previous.bottom - next.bottom) < 0.5
            ? previous : next))
        }
        const schedule = () => {
          if (frame === 0) frame = window.requestAnimationFrame(sync)
        }
        document.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        schedule()
        return () => {
          document.removeEventListener('scroll', schedule, true)
          window.removeEventListener('resize', schedule)
          if (frame !== 0) window.cancelAnimationFrame(frame)
        }
      }, [card === null, pinned])

      React.useEffect(() => {
        if (card === null) return
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          if (tip !== null) { setTip(null); return }
          if (picker) { setPicker(false); return }
          if (presetOpen) { setPresetOpen(false); return }
          closeCard()
        }
        const onDown = (event) => {
          const node = cardRef.current
          const target = event.target
          const closest = target !== null && typeof target.closest === 'function' ? target.closest.bind(target) : null
          if (node !== null && target instanceof Node && node.contains(target)) {
            // A press inside the card dismisses an open overlay, never the card.
            if (closest !== null && closest('.dsh-se-model, .dsh-se-preset') !== null) return
            if (picker && (closest === null || closest('.dsh-se-picker') === null)) { setPicker(false); return }
            if (presetOpen && (closest === null || closest('.dsh-se-panel') === null)) { setPresetOpen(false); return }
            return
          }
          if (pinnedRef.current) return
          closeCard()
        }
        document.addEventListener('keydown', onKey)
        const timer = window.setTimeout(() => {
          document.addEventListener('pointerdown', onDown, true)
        }, 0)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('keydown', onKey)
          document.removeEventListener('pointerdown', onDown, true)
        }
      }, [card === null, picker, presetOpen, tip !== null])

      // Move focus into the editor when it opens and back to its trigger after.
      React.useEffect(() => {
        if (presetOpen) {
          const node = textareaRef.current
          if (node !== null && typeof node.focus === 'function') node.focus()
        } else if (presetWasOpen.current) {
          const node = presetBtnRef.current
          if (node !== null && typeof node.focus === 'function') node.focus()
        }
        presetWasOpen.current = presetOpen
      }, [presetOpen])

      // Subtle 120ms entrance motion when the card opens.
      React.useEffect(() => {
        if (card === null || !prefersMotion()) return
        const node = cardRef.current
        if (node === null || typeof node.animate !== 'function') return
        node.animate(
          [{ opacity: 0, transform: 'translateY(4px) scale(0.985)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
          { duration: 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' },
        )
      }, [card === null])

      // Subtle 120ms scale-in from bottom right when the model menu opens.
      React.useEffect(() => {
        if (!picker || !prefersMotion()) return
        const node = pickerRef.current
        if (node === null || typeof node.animate !== 'function') return
        node.animate(
          [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 120, easing: 'ease-out', fill: 'both' },
        )
      }, [picker])

      // Gentle breathing pulse on the three-line skeleton while loading.
      const isLoading = card !== null && card.status === 'loading' && !presetOpen
      React.useEffect(() => {
        if (!isLoading || !prefersMotion()) return
        const node = skeletonRef.current
        if (node === null || typeof node.animate !== 'function') return
        const anim = node.animate(
          [{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }],
          { duration: 1400, easing: 'ease-in-out', iterations: Infinity },
        )
        return () => { if (anim !== null && typeof anim.cancel === 'function') anim.cancel() }
      }, [isLoading])

      /** Drop the card and abandon any in-flight request. */
      function closeCard() {
        if (requestRef.current !== null) {
          requestRef.current.abort()
          requestRef.current = null
        }
        rangeRef.current = null
        dragRef.current = null
        setDragging(false)
        setTip(null)
        setCard(null)
        setPicker(false)
        setPresetOpen(false)
      }

      /** Ask the Host for one explanation and fold the outcome into the card. */
      async function ask(entry, target) {
        if (requestRef.current !== null) requestRef.current.abort()
        const controller = new AbortController()
        requestRef.current = controller
        setCard(previous => (previous === null ? previous : { ...previous, status: 'loading', error: '' }))
        if (target === null || target === undefined) {
          setCard(previous => (previous === null ? previous : { ...previous, status: 'error', error: t('panel.noModel') }))
          return
        }
        const locale = currentLang()
        try {
          const response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              text: entry.text,
              context: entry.context,
              provider: target.provider,
              model: target.model,
              lang: locale === '' || locale.startsWith('zh') ? 'zh' : 'en',
              system: presetRef.current === null ? t('preset.default') : presetRef.current,
            }),
            signal: controller.signal,
          })
          const payload = await response.json().catch(() => null)
          if (controller.signal.aborted) return
          if (!response.ok || payload === null || payload.ok !== true) {
            const detail = payload !== null && typeof payload === 'object'
              ? (payload.message ?? payload.error ?? '') : ''
            setCard(previous => (previous === null ? previous : {
              ...previous, status: 'error', error: String(detail === '' ? 'HTTP ' + response.status : detail),
            }))
            return
          }
          setCard(previous => (previous === null ? previous : {
            ...previous, status: 'ready', answer: String(payload.text ?? ''), used: payload.model ?? null,
          }))
        } catch (error) {
          if (controller.signal.aborted) return
          const message = error !== null && typeof error === 'object' && typeof error.message === 'string'
            ? error.message : String(error)
          setCard(previous => (previous === null ? previous : { ...previous, status: 'error', error: message }))
        } finally {
          if (requestRef.current === controller) requestRef.current = null
        }
      }

      /** Open the card for the current (or the last read) selection. */
      function openCard() {
        const live = readSelection()
        const entry = live.text === '' ? selection : live
        if (entry.text === '') return
        const selectionState = document.getSelection()
        if (selectionState !== null) selectionState.removeAllRanges()
        rangeRef.current = entry.range === null || entry.range === undefined
          ? null : { range: entry.range, source: entry.source }
        setAnchor(entry.rect)
        setTip(null)
        setPicker(false)
        setCard({ text: entry.text, context: entry.context, status: 'loading', answer: '', error: '' })
        void ask(entry, override ?? models.current)
      }

      /** Re-run the last question, optionally with a newly chosen model. */
      function retry(target) {
        if (card === null) return
        setTip(null)
        void ask({ text: card.text, context: card.context }, target ?? (override ?? models.current))
      }

      /** Remember an explainer-only model choice for this browser. */
      function chooseModel(next) {
        setOverride(next)
        writeOverride(next)
        setPicker(false)
        if (card !== null) retry(next)
      }

      /** Open or close the model menu, clamped to the room above the seat. */
      function togglePicker(event) {
        setTip(null)
        if (picker) { setPicker(false); return }
        const node = event === null || event === undefined ? null : (event.currentTarget ?? event.target)
        const box = node !== null && typeof node.getBoundingClientRect === 'function'
          ? node.getBoundingClientRect() : null
        if (box !== null && box.top !== undefined) {
          setPickerMax(Math.max(140, Math.min(240, box.top - 8)))
        }
        setPicker(true)
      }

      /** Open the prompt preset editor with the effective prompt. */
      function openPreset() {
        setTip(null)
        setPresetDraft(preset === null ? t('preset.default') : preset)
        setPresetOpen(true)
        setPicker(false)
      }

      /** Persist the edited prompt; an empty or default prompt clears the override. */
      function savePreset() {
        const text = presetDraft.trim()
        const isDefault = text === '' || text === t('preset.default').trim()
        const next = isDefault ? null : text
        writePreset(next)
        presetRef.current = next
        setPreset(next)
        setPresetOpen(false)
        if (card !== null) retry()
      }

      /** Close the editor and discard the draft. */
      function cancelPreset() {
        setPresetDraft(preset === null ? t('preset.default') : preset)
        setPresetOpen(false)
      }

      /** Drop the custom prompt and re-run with the built-in one. */
      function resetPreset() {
        writePreset(null)
        presetRef.current = null
        setPreset(null)
        setPresetDraft(t('preset.default'))
        setPresetOpen(false)
        if (card !== null) retry()
      }

      /** Persist one window state and mirror it into React. */
      function applyWindow(next) {
        writeWindow(next)
        setWindowState(next)
      }

      /** Toggle between following the selection and staying pinned where it is. */
      function togglePin() {
        if (card === null) return
        if (pinned) {
          const stored = rangeRef.current
          const next = stored === null ? null : anchorOf(stored)
          if (next === null) {
            applyWindow({ pinned: false, left: windowState.left, top: windowState.top })
            closeCard()
            return
          }
          setAnchor(next)
          applyWindow({ pinned: false, left: windowState.left, top: windowState.top })
          return
        }
        const position = place(anchor)
        applyWindow({
          pinned: true,
          left: Math.round(parseFloat(position.left)),
          top: Math.round(parseFloat(position.top)),
        })
      }

      /**
       * Show the full quote. Prefer the space under the header; flip above it
       * when there is almost nothing below, and never grow past the viewport.
       */
      function openTip(event) {
        const node = event === null || event === undefined ? null : (event.currentTarget ?? event.target)
        const box = node !== null && typeof node.getBoundingClientRect === 'function'
          ? node.getBoundingClientRect() : null
        if (box === null || box.bottom === undefined) {
          setTip({ side: 'down', max: null })
          return
        }
        const below = window.innerHeight - box.bottom - 8
        const above = box.top - 8
        const side = below >= 160 || below >= above ? 'down' : 'up'
        const room = Math.min(window.innerHeight * 0.4, side === 'down' ? below : above)
        setTip({ side, max: Math.max(80, room) })
      }

      /** Hide the full quote. */
      function closeTip() { setTip(null) }

      /** Start dragging the pinned card from anywhere on its header. */
      function startDrag(event) {
        if (!pinned || card === null || event.button !== 0) return
        const target = event.target
        if (target !== null && typeof target.closest === 'function' && target.closest('button, .dsh-se-tip') !== null) return
        setTip(null)
        const node = cardRef.current
        if (node === null) return
        const rect = node.getBoundingClientRect()
        event.preventDefault()
        dragRef.current = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          left: rect.left,
          top: rect.top,
          current: { left: Math.round(rect.left), top: Math.round(rect.top) },
          node: event.currentTarget,
        }
        if (typeof event.currentTarget.setPointerCapture === 'function') {
          try { event.currentTarget.setPointerCapture(event.pointerId) } catch (_unsupported) { /* optional */ }
        }
        setDragging(true)
      }

      /** Track one drag step, clamped to the viewport. */
      function moveDrag(event) {
        const drag = dragRef.current
        if (drag === null || drag.id !== event.pointerId) return
        const node = cardRef.current
        const width = node === null ? CARD_WIDTH : node.offsetWidth
        const height = node === null ? 160 : node.offsetHeight
        const left = clamp(drag.left + (event.clientX - drag.startX), 8, Math.max(8, window.innerWidth - width - 8))
        const top = clamp(drag.top + (event.clientY - drag.startY), 8, Math.max(8, window.innerHeight - height - 8))
        drag.current = { left: Math.round(left), top: Math.round(top) }
        setWindowState(previous => ({ ...previous, left: drag.current.left, top: drag.current.top }))
      }

      /** Settle one drag and remember the final position. */
      function endDrag(event) {
        const drag = dragRef.current
        if (drag === null || drag.id !== event.pointerId) return
        dragRef.current = null
        setDragging(false)
        if (drag.node !== null && typeof drag.node.releasePointerCapture === 'function') {
          try { drag.node.releasePointerCapture(event.pointerId) } catch (_unsupported) { /* optional */ }
        }
        applyWindow({ pinned: true, left: drag.current.left, top: drag.current.top })
      }

      const button = writable && selection.text !== '' ? h('button', {
        ref: nodeRef,
        type: 'button',
        className: 'dsh-se-action',
        title: t('action.explainTitle'),
        'aria-label': t('action.explainTitle'),
        onPointerDown: event => { event.preventDefault() },
        onClick: openCard,
      }, t('action.explain')) : null

      let cardNode = null
      if (card !== null) {
        const active = override ?? models.current
        const position = pinned && windowState.left !== null && windowState.top !== null
          ? {
            left: clamp(windowState.left, 8, Math.max(8, window.innerWidth - CARD_WIDTH - 8)) + 'px',
            top: clamp(windowState.top, 8, Math.max(8, window.innerHeight - 160 - 8)) + 'px',
          }
          : place(anchor)
        const tipNode = tip === null ? null : h('div', {
          id: 'dsh-se-tip',
          className: 'dsh-se-tip',
          role: 'tooltip',
          'data-side': tip.side,
          style: tip.max === null ? undefined : { maxHeight: Math.floor(tip.max) + 'px' },
        }, card.text)
        const header = h('div', {
          className: 'dsh-se-head',
          'data-pinned': pinned ? 'true' : 'false',
          'data-dragging': dragging ? 'true' : 'false',
          onPointerDown: startDrag,
          onPointerMove: moveDrag,
          onPointerUp: endDrag,
          onPointerCancel: endDrag,
        },
        h('span', {
          className: 'dsh-se-term',
          tabIndex: 0,
          'aria-describedby': tip === null ? undefined : 'dsh-se-tip',
          onMouseEnter: openTip,
          onMouseLeave: closeTip,
          onFocus: openTip,
          onBlur: closeTip,
        }, card.text),
        h('button', {
          type: 'button',
          className: 'dsh-se-pin',
          'data-pinned': pinned ? 'true' : 'false',
          'aria-pressed': pinned,
          title: pinned ? t('panel.unpinTitle') : t('panel.pinTitle'),
          'aria-label': pinned ? t('panel.unpin') : t('panel.pin'),
          onClick: () => { togglePin() },
        }, pinIcon(pinned)),
        h('button', {
          ref: presetBtnRef,
          type: 'button',
          className: 'dsh-se-preset',
          'data-open': presetOpen ? 'true' : 'false',
          'aria-expanded': presetOpen,
          'aria-label': t('panel.preset'),
          title: t('preset.title'),
          onClick: () => { if (presetOpen) setPresetOpen(false); else openPreset() },
        }, presetIcon()),
        h('button', {
          type: 'button',
          className: 'dsh-se-close',
          'aria-label': t('panel.close'),
          title: t('panel.close'),
          onClick: () => { closeCard() },
        }, closeIcon()),
        tipNode,
        )
        const hidden = presetOpen ? { display: 'none' } : undefined
        const answerNodes = card.status === 'ready' ? renderAnswer(card.answer) : null
        const body = card.status === 'loading'
          ? h('div', {
            className: 'dsh-se-body dsh-se-loading',
            style: hidden,
            'aria-busy': 'true',
            'aria-label': t('panel.loading'),
          }, h('div', { ref: skeletonRef, className: 'dsh-se-skeleton' },
            h('div', { className: 'dsh-se-bone', style: { width: '92%' } }),
            h('div', { className: 'dsh-se-bone', style: { width: '78%' } }),
            h('div', { className: 'dsh-se-bone', style: { width: '54%' } }),
          ))
          : card.status === 'error'
            ? h('div', { className: 'dsh-se-body dsh-se-error', style: hidden },
              h('div', null, t('panel.error')),
              h('div', { className: 'dsh-se-detail' }, card.error))
            : h('div', { className: 'dsh-se-body', style: hidden },
              ...(Array.isArray(answerNodes) ? answerNodes : [answerNodes]))
        let pickerNode = null
        if (picker) {
          const followActive = override === null
          const rows = [
            h('button', {
              key: 'follow',
              type: 'button',
              className: 'dsh-se-option',
              'data-active': followActive,
              onClick: () => { chooseModel(null) },
            }, h('span', null, t('panel.follow')), followActive ? checkIcon() : null),
            h('div', { key: 'divider', className: 'dsh-se-divider', role: 'separator' }),
          ]
          for (const group of models.groups) {
            rows.push(h('div', { key: 'g:' + group.id, className: 'dsh-se-group' }, group.name || group.id))
            for (const model of group.models) {
              const isActive = override !== null
                && override.provider === group.id && override.model === model.id
              rows.push(h('button', {
                key: group.id + '/' + model.id,
                type: 'button',
                className: 'dsh-se-option',
                'data-active': isActive,
                onClick: () => { chooseModel({ provider: group.id, model: model.id }) },
              }, h('span', null, model.name || model.id), isActive ? checkIcon() : null))
            }
          }
          pickerNode = h('div', { ref: pickerRef, className: 'dsh-se-picker', style: { maxHeight: pickerMax + 'px' } }, ...rows)
        }
        const footer = h('div', { className: 'dsh-se-foot', style: hidden },
          card.status === 'error'
            ? h('button', { type: 'button', className: 'dsh-se-retry', onClick: () => { retry() } }, t('panel.retry'))
            : null,
          h('button', {
            type: 'button',
            className: 'dsh-se-model',
            title: t('panel.pickerTitle'),
            'aria-expanded': picker,
            onClick: togglePicker,
          }, h('span', { className: 'dsh-se-model-label' }, modelName(models, active, t)), chevronIcon(picker)),
          pickerNode,
        )
        let panelNode = null
        if (presetOpen) {
          panelNode = h('div', { className: 'dsh-se-panel' },
            h('div', { className: 'dsh-se-panel-title' }, t('preset.title')),
            h('textarea', {
              ref: textareaRef,
              className: 'dsh-se-textarea',
              value: presetDraft,
              rows: 6,
              maxLength: 4000,
              spellCheck: false,
              onChange: event => { setPresetDraft(event.target.value) },
            }),
            h('div', { className: 'dsh-se-panel-actions' },
              h('button', { type: 'button', className: 'dsh-se-save', onClick: savePreset }, t('preset.save')),
              h('button', { type: 'button', className: 'dsh-se-reset', onClick: resetPreset }, t('preset.reset')),
              h('button', { type: 'button', className: 'dsh-se-cancel', onClick: cancelPreset }, t('preset.cancel')),
            ),
          )
        }
        cardNode = h('div', {
          ref: cardRef,
          className: 'dsh-se-card',
          style: position,
          'data-pinned': pinned ? 'true' : 'false',
          role: 'dialog',
          'aria-label': truncate(card.text, 48),
        }, header, body, panelNode, footer)
      }

      if (button === null && cardNode === null) return null
      const surface = button === null || selection.source === null ? null : surfaceOf()
      const actionNode = button === null ? null : surface !== null
        ? createPortal(button, surface)
        : createPortal(h('div', {
          className: 'dsh-se-fallback',
          style: {
            left: clamp(selection.rect === null ? 8 : selection.rect.left, 8, Math.max(8, window.innerWidth - 110)) + 'px',
            top: (selection.rect === null ? 8 : selection.rect.bottom + 6) + 'px',
          },
        }, button), document.body)
      return h(React.Fragment, null, actionNode, cardNode === null ? null : createPortal(cardNode, document.body))
    }

    const name = 'selection-explainer'
    const inject = ['slots', 'locale', 'sessions']

    /**
     * Register the selection action, the card, and its model source.
     * @param ctx - Client root context owning the registration.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en, ja }), 'selection-explainer: dictionaries')
      ctx.effect(() => installStyles(), 'selection-explainer: action styles')
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
        name: 'conversation.input.dock',
        id: 'selection-explainer',
        order: 90,
        locale: NS,
        inject: (sessionId) => {
          let directory
          try {
            const resolver = ctx.get('modelDirectories')
            directory = resolver === undefined ? undefined : resolver.directoryFor(sessionId)
          } catch (_noDirectory) {
            directory = undefined
          }
          const store = directory === undefined ? null : directory.store
          return {
            getModels: store === null ? () => EMPTY_MODELS : () => store.getSnapshot(),
            subscribeModels: store === null ? () => () => {} : listener => store.subscribe(listener),
            currentLang: () => {
              try {
                const snapshot = ctx.locale.getSnapshot()
                return typeof snapshot.active === 'string' ? snapshot.active : ''
              } catch (_noLocale) {
                return ''
              }
            },
          }
        },
      }, SelectionExplainer))
    }

    return { name, inject, apply }
  },
})
