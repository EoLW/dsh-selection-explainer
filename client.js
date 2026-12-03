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
      'action.ask': '追问',
      'action.askTitle': '把选中的内容带进侧边对话继续追问（不会发到当前会话）',
      'ask.unavailable.missing': '需要 dsh-better-sidebar ≥ 0.32.1（当前：未安装）',
      'ask.unavailable.outdated': '需要 dsh-better-sidebar ≥ 0.32.1（当前：{version}）',
      'ask.unavailable.error': '无法读取侧边对话能力，请重启应用后重试',
      'ask.seedTitle': '关于这段选中的内容：',
      'ask.notReady': '侧边对话未就绪：{reason}',
      'ask.reason.timeout': '子会话没有在预期时间内创建',
      'ask.reason.unknown': '未知原因',
      'ask.reason.tabDisabled': '侧边对话页签已在侧边栏设置里关闭',
      'ask.archivedTitle': '已结束的追问',
      'ask.done': '已把选中文本放进侧边对话',
      'ask.noSelection': '没有读到选中的文本，请重新选择',
      'panel.loading': '正在结合上下文解释…',
      'panel.error': '解释失败',
      'panel.copy': '复制',
      'panel.copied': '已复制',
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
      'preset.reset': '恢复默认',
      'preset.hint': '这是发给模型的系统提示，可自由改写；留空保存等同于恢复默认。',
      'preset.default': '你是术语讲解助手。用户会给你一段选中的文本，以及它所在消息的上下文。只解释选中内容里出现的英文术语、缩写、技术名词、命令、报错码或标识符，面向新手，用简体中文回答：先用一句话说明它是什么、在这里指什么；若有英文全称或展开说法就补上；再结合上下文说明它为什么出现在这里。全文不超过 200 字。只输出纯文本，不要 Markdown 标题、列表或代码块，不要复述原文。',
      'preset.ask.default': '你在一个「侧边对话」里，它是父会话的延续。用户的第一条消息引用了他从父会话中选中的一段内容。第一条回复：用两三句话说清这段内容在这里是什么、承接的是什么、有什么值得注意的点；不要复述原文，不要写成长篇。之后用户会继续提问，按下面的方式回答：优先结合父会话的上下文说明「为什么是这样」「接下来该做什么」，不要重新介绍这段内容；需要时可以展开，可以写代码块、列表和表格，篇幅以把问题讲清为准，不设硬上限；遇到没有依据的细节，直接说不知道或指明缺什么信息，不要编造。',
    }

    const en = {
      'action.explain': 'Explain',
      'action.explainTitle': 'Explain the selected text in this conversation (sends no message)',
      'action.ask': 'Ask in side chat',
      'action.askTitle': 'Carry the selection into a side chat and keep asking there (never posts here)',
      'ask.unavailable.missing': 'Requires dsh-better-sidebar ≥ 0.32.1 (currently: not installed)',
      'ask.unavailable.outdated': 'Requires dsh-better-sidebar ≥ 0.32.1 (currently: {version})',
      'ask.unavailable.error': 'Could not read the side-chat capability; restart the app and retry',
      'ask.seedTitle': 'About this selected passage:',
      'ask.notReady': 'The side chat is not ready: {reason}',
      'ask.reason.timeout': 'the child session did not start in time',
      'ask.reason.unknown': 'unknown reason',
      'ask.reason.tabDisabled': 'the side-chat tab is disabled in the sidebar settings',
      'ask.archivedTitle': 'Ended side chat',
      'ask.done': 'Selection placed in the side chat',
      'ask.noSelection': 'No selected text was readable; select again',
      'panel.loading': 'Explaining with the conversation context…',
      'panel.error': 'Explanation failed',
      'panel.copy': 'Copy',
      'panel.copied': 'Copied',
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
      'preset.reset': 'Restore default',
      'preset.hint': 'This system prompt is sent with each explanation; edit it freely. Saving an empty prompt restores the default.',
      'preset.default': 'You explain terms. You receive a selected snippet and the message it came from. Explain only the English term, acronym, technical word, command, error code, or identifier inside the selection, for a newcomer, in English: one sentence on what it is and what it means here; expand the acronym or full name when it has one; then say why it appears in this context. Keep the whole answer under 150 words. Return plain text only, with no Markdown headings, lists, or code blocks, and do not repeat the original text.',
      'preset.ask.default': 'You are in a side chat that continues the parent conversation. The user’s first message quotes a passage they selected there. First reply: in two or three sentences, say what the passage is here, what it belongs to, and what is worth noticing; do not repeat it and do not write an essay. The user will then keep asking. When answering: lean on the parent conversation for why things are this way and what to do next instead of re-introducing the passage; expand when needed, and use code blocks, lists and tables freely — there is no length cap, only "clear enough"; when a detail has no basis in the context, say you do not know or what is missing rather than inventing it.',
    }

    const ja = {
      'action.explain': '解説',
      'action.explainTitle': 'この会話の文脈で選択した内容を解説する（メッセージは送信しません）',
      'action.ask': 'サイドチャットで質問',
      'action.askTitle': '選択した内容をサイドチャットへ持ち込み、そこで質問を続ける（この会話には送信しません）',
      'ask.unavailable.missing': 'dsh-better-sidebar ≥ 0.32.1 が必要です（現在：未インストール）',
      'ask.unavailable.outdated': 'dsh-better-sidebar ≥ 0.32.1 が必要です（現在：{version}）',
      'ask.unavailable.error': 'サイドチャットの機能を取得できませんでした。アプリを再起動して再試行してください',
      'ask.seedTitle': '選択した内容について：',
      'ask.notReady': 'サイドチャットの準備ができていません：{reason}',
      'ask.reason.timeout': '子セッションが時間内に作成されませんでした',
      'ask.reason.unknown': '不明な理由',
      'ask.reason.tabDisabled': 'サイドバー設定でサイドチャットのタブが無効です',
      'ask.archivedTitle': '終了したサイドチャット',
      'ask.done': '選択したテキストをサイドチャットに入れました',
      'ask.noSelection': '選択したテキストを読み取れませんでした。選び直してください',
      'panel.loading': '文脈を踏まえて解説しています…',
      'panel.error': '解説に失敗しました',
      'panel.copy': 'コピー',
      'panel.copied': 'コピーしました',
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
      'preset.reset': '既定に戻す',
      'preset.hint': 'モデルへ送るシステムプロンプトです。自由に書き換えられます。空で保存すると既定に戻ります。',
      'preset.default': 'あなたは用語解説の助手です。ユーザーは選択したテキストと、そのメッセージの文脈を渡します。選択範囲に含まれる英語の用語・略語・技術用語・コマンド・エラーコード・識別子だけを、初心者向けに日本語で解説してください：まず一文でそれが何で、ここでは何を指すのかを示す；英語の正式名称や展開があれば補う；次に文脈上なぜ出てくるのかを説明する。全体で 200 字以内。プレーンテキストのみを出力し、Markdown の見出し・箇条書き・コードブロックは使わず、原文を繰り返さないでください。',
      'preset.ask.default': 'あなたは親会話の続きである「サイドチャット」にいます。ユーザーの最初のメッセージは、親会話で選択した抜粋を引用しています。最初の返信では、その抜粋がここでは何で、何を受けているのか、何に注意すべきかを二、三文で述べてください。原文を繰り返さず、長文にもしないこと。その後ユーザーは質問を続けます。回答では、抜粋を説明し直すのではなく親会話の文脈から「なぜそうなのか」「次に何をすべきか」を優先し、必要なら展開し、コードブロック・箇条書き・表も使ってよい（長さの上限はなく、伝わることを基準にする）。根拠のない細部は、推測せず分からない／何が足りないかを伝えてください。',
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
      /* Second selection action: the same floating pill material, declared in its
         own rule so the first action's rule body stays byte-identical. */
      '.dsh-se-ask{margin-left:4px;padding:5px 10px;border:none;border-radius:999px;corner-shape:round;',
      'background:var(--dsw-alias-button-floating-fill);',
      '--dsw-elevation-stroke-color:var(--dsw-alias-border-l3);',
      'box-shadow:var(--dsw-elevation-panel);color:var(--dsw-alias-label-primary);',
      'font:var(--dsw-font-xs-13);cursor:pointer;white-space:nowrap}',
      '.dsh-se-ask:disabled{cursor:not-allowed;opacity:.5}',
      '.dsh-se-ask:focus-visible{background:var(--dsw-alias-button-floating-hover);outline:none}',
      '@media (hover:hover){.dsh-se-ask:hover:not(:disabled){background:var(--dsw-alias-button-floating-hover)}}',
      /* Transient status line for a carry that could not use the quote chip. */
      '.dsh-se-toast{position:fixed;z-index:1210;left:50%;bottom:24px;transform:translateX(-50%);',
      'box-sizing:border-box;max-width:min(420px,calc(100vw - 32px));padding:8px 12px;',
      'border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-2);',
      '--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);',
      'box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);',
      'font:var(--dsw-font-xs-13);white-space:pre-wrap;word-break:break-word}',
      /* Severity is text colour only: the surface stays the themed layer-2 card. */
      '.dsh-se-toast[data-severity="warning"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-se-toast[data-severity="error"]{color:var(--dsw-alias-state-error-primary)}',
      /* Card: the host's floating-surface material (opaque layer, lg radius,
         prominent elevation) plus the themed scrollbar contract. */
      '.dsh-se-card{position:fixed;z-index:1200;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;',
      'width:min(360px,calc(100vw - 24px));padding:10px 12px 9px;border-radius:var(--dsw-radius-lg);',
      'background:var(--dsw-alias-bg-layer-2);',
      '--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);',
      '--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);',
      '--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);',
      'box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
      '.dsh-se-head{display:flex;align-items:center;gap:6px;min-width:0;user-select:none}',
      '.dsh-se-head[data-pinned="true"]{cursor:grab}',
      '.dsh-se-head[data-dragging="true"]{cursor:grabbing}',
      '.dsh-se-term{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      'color:var(--dsw-alias-label-secondary);font-weight:600}',
      /* Header affordances stay ghost until hover/focus/active, like the
         composer's own model seat. */
      '.dsh-se-pin,.dsh-se-preset,.dsh-se-model{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;',
      'padding:3px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;white-space:nowrap}',
      '.dsh-se-model{flex:0 1 auto;max-width:44%;overflow:hidden;text-overflow:ellipsis}',
      '.dsh-se-pin{width:22px;height:22px;padding:0;display:inline-flex;align-items:center;justify-content:center}',
      '.dsh-se-icon{display:block;width:14px;height:14px}',
      '.dsh-se-pin:hover,.dsh-se-preset:hover,.dsh-se-model:hover,',
      '.dsh-se-pin:focus-visible,.dsh-se-preset:focus-visible,.dsh-se-model:focus-visible,',
      '.dsh-se-pin[data-pinned="true"],.dsh-se-preset[data-open="true"]{',
      'background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);outline:none}',
      /* Keep this last: the pinned accent must win over the active-state rule
         above, which has the same specificity and sets color. */
      '.dsh-se-pin[data-pinned="true"]{color:var(--dsw-alias-state-business-primary)}',
      '.dsh-se-body{max-height:260px;overflow:auto;line-height:20px;white-space:pre-wrap;word-break:break-word;user-select:text}',
      '.dsh-se-loading{color:var(--dsw-alias-label-tertiary)}',
      '.dsh-se-error{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-se-detail{margin-top:4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:pre-wrap}',
      '.dsh-se-foot{display:flex;align-items:center;gap:6px}',
      '.dsh-se-foot button{padding:3px 9px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}',
      '.dsh-se-foot button:hover,.dsh-se-foot button:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}',
      '.dsh-se-foot button:disabled{opacity:.5;cursor:default;background:transparent}',
      '.dsh-se-grow{margin-left:auto;color:var(--dsw-alias-label-secondary)}',
      '.dsh-se-picker,.dsh-se-panel{display:flex;flex-direction:column;gap:2px;border-top:1px solid var(--dsw-alias-border-l1);',
      'margin-top:2px;padding-top:6px}',
      '.dsh-se-picker{max-height:220px;overflow:auto}',
      '.dsh-se-panel{gap:6px}',
      '.dsh-se-group{margin:6px 0 2px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
      '.dsh-se-option{width:100%;text-align:left;padding:5px 8px;border:none;border-radius:var(--dsw-radius-sm);',
      'background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}',
      '.dsh-se-option:hover,.dsh-se-option:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}',
      '.dsh-se-option[data-active="true"]{background:var(--dsw-alias-interactive-bg-hover);font-weight:600}',
      '.dsh-se-panel-title{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
      '.dsh-se-textarea{box-sizing:border-box;width:100%;min-height:120px;max-height:200px;resize:vertical;padding:6px 8px;',
      'border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);',
      'background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
      '.dsh-se-textarea:focus-visible{outline:none;border-color:var(--dsw-alias-border-l3)}',
      '.dsh-se-panel-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.dsh-se-panel-actions button{padding:3px 9px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}',
      '.dsh-se-panel-actions button:hover,.dsh-se-panel-actions button:focus-visible{',
      'background:var(--dsw-alias-interactive-bg-hover);outline:none}',
      '.dsh-se-hint{flex:1 1 100%;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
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
    const CARD_MARGIN = 12
    const CARD_GAP = 10
    const CARD_ESTIMATED_HEIGHT = 240
    /** Oldest `dsh-better-sidebar` whose side-chat service this build can drive. */
    const SIDECHAT_MIN_VERSION = [0, 32, 1]
    /** How long an unavailable side-chat probe stays cached before re-reading. */
    const SIDECHAT_PROBE_TTL = 2000
    /** How long one close watcher lives before it gives up on its own. */
    const SIDECHAT_MAX_LIFETIME_MS = 30 * 60 * 1000
    /** How often the retention check re-reads the visible side-chat list. */
    const SIDECHAT_RETENTION_MS = 4000
    /** Upstream's memory of the last side chat per session (its private key). */
    const REMEMBERED_THREAD_KEY = 'dsh-sidebar:v1:sidechat-thread'
    /** How long one status toast stays on screen. */
    const TOAST_DURATION = 2600
    /** Probe result used before the optional service has ever been inspected. */
    const EMPTY_SIDECHAT = { service: null, available: false, reason: 'missing', version: '' }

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
      const width = Math.min(360, Math.max(240, window.innerWidth - CARD_MARGIN * 2))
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

    /** Conventional thumbtack glyph for the pin toggle, drawn inline. */
    function pinIcon() {
      return h('svg', {
        className: 'dsh-se-icon',
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('rect', { x: 3.6, y: 2, width: 8.8, height: 1.8, rx: 0.9, fill: 'currentColor' }),
      h('path', { d: 'M4.4 3.8h7.2l-2.2 5.6H6.6z', fill: 'currentColor' }),
      h('path', { d: 'M8 9.4v4', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      )
    }

    /** Fill `{name}` placeholders in one dictionary string. */
    function fill(template, values) {
      return String(template).replace(/\{(\w+)\}/gu, (whole, key) => (
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : whole
      ))
    }

    /** Parse `x.y.z` into three numbers, or null when this is not a version. */
    function parseVersion(value) {
      const match = /^(\d+)\.(\d+)\.(\d+)/u.exec(String(value === undefined ? '' : value))
      return match === null ? null : [Number(match[1]), Number(match[2]), Number(match[3])]
    }

    /** Negative when the first version predates the second. */
    function compareVersions(a, b) {
      for (let index = 0; index < 3; index += 1) {
        if (a[index] !== b[index]) return a[index] - b[index]
      }
      return 0
    }

    /** One readable line for a thrown value. */
    function messageOf(error) {
      if (error === null || error === undefined) return ''
      return error instanceof Error ? error.message : String(error)
    }

    /**
     * Read the optional side-chat service this plugin drives.
     * @returns the service, or a throw reason when the lookup itself fails.
     */
    function readSidebar(ctx) {
      try {
        return { service: ctx.get('betterSidebar') ?? null, failed: false }
      } catch (_noService) {
        return { service: null, failed: true }
      }
    }

    /** Decide whether the side-chat carry can run at all. */
    function probeSidebar(ctx) {
      const probe = readSidebar(ctx)
      if (probe.failed === true) return { service: null, available: false, reason: 'error', version: '' }
      const service = probe.service
      if (service === null || service === undefined) return EMPTY_SIDECHAT
      let version = ''
      try {
        version = typeof service.version === 'string' ? service.version : ''
      } catch (_noVersion) {
        return { service, available: false, reason: 'error', version: '' }
      }
      const parsed = parseVersion(version)
      if (parsed === null || compareVersions(parsed, SIDECHAT_MIN_VERSION) < 0) {
        return { service, available: false, reason: 'outdated', version }
      }
      return { service, available: true, reason: '', version }
    }

    // Probed lazily and cached: a missing service is re-read after a short TTL so
    // a plugin that finishes loading after us still lights the action up.
    let sidechatProbe = { at: 0, value: null }

    /** Cached probe result for one render pass. */
    function sidebarState(ctx) {
      const now = Date.now()
      if (sidechatProbe.value !== null
        && (sidechatProbe.value.available || now - sidechatProbe.at < SIDECHAT_PROBE_TTL)) {
        return sidechatProbe.value
      }
      sidechatProbe.value = probeSidebar(ctx)
      sidechatProbe.at = now
      return sidechatProbe.value
    }

    /**
     * Create the child Session ourselves, through the same host route the upstream
     * client uses — and hand it the selection as the seed question, so the text is
     * part of the conversation regardless of any composer.
     * @returns the child Session id, or '' when the route is unavailable.
     */
    async function startSidechatThread(service, sessionId, question) {
      try {
        if (typeof service.hostRouteUrl !== 'function') return ''
        const url = service.hostRouteUrl('sidebar/api/sidechat.start')
        if (typeof url !== 'string' || url === '') return ''
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId, question }),
        })
        const payload = await response.json().catch(() => null)
        if (payload === null || payload.ok !== true) return ''
        const value = payload.value
        const childId = value === null || value === undefined ? '' : value.childId
        return typeof childId === 'string' ? childId : ''
      } catch (_noRoute) {
        return ''
      }
    }

    /**
     * The first user message that carries the selection.
     *
     * The upstream side chat accepts a seed question and admits it *before* the tab
     * renders (`sidechat.start { sessionId, question }` on the host, which also
     * renames the thread). That makes the text part of the conversation without
     * touching a composer: writing to the child's draft from another plugin's
     * context reported success while nothing ever appeared on screen.
     *
     * The first line doubles as the thread title, so it is a short readable
     * sentence rather than the raw quote. The preset rides along as user text —
     * the route has no system-prompt channel — so the first answer follows the
     * same instruction the explain card uses.
     */
    function quoteSeed(text, title, preset) {
      const quoted = text.split('\n').map(line => '> ' + line).join('\n')
      const head = title === undefined || title === '' ? [] : [title, '']
      const tail = preset === undefined || preset === '' ? [] : ['', preset]
      return head.concat([quoted], tail).join('\n')
    }

    /** Put the selection on the clipboard as the last resort. */
    async function writeClipboard(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch (_noClipboard) {
        return false
      }
    }

    /**
     * Carry one selection into a fresh side chat: create the child Session with the
     * selection as its first user message, then open its tab. The clipboard is the
     * only fallback — a carry either lands in the conversation or it does not.
     * @returns `{ outcome, reason }` where outcome is seeded / failed.
     */
    // The thread this page seeded last, plus its retention watcher. The host keeps
    // one side-chat tab, so a second carry replaces the tab's thread — and the
    // previous thread would otherwise linger as an invisible session.
    let lastThreadId = ''
    let lastThreadHandle = null
    let retentionTimer = null
    let retentionCtx = null
    let retentionService = null
    let retentionSession = ''
    /** Why the last archive attempt did nothing; surfaced nowhere but debugging. */
    let lastArchiveError = ''
    /** Title a retired thread gets, so it stops counting as a side chat. */
    let archivedThreadTitle = 'Ended side chat'
    /** How many stale side chats the last carry swept away. */
    let lastSwept = 0
    /** Outcome of the most recent rename attempt, for the debug breadcrumb. */
    let lastRename = null
    /** Whether the thread has ever been seen in the visible list. */
    let seenListed = false

    /** Keep the periodic retention check running for the current page. */
    function startRetention(ctx, service, sessionId) {
      retentionCtx = ctx
      retentionService = service
      retentionSession = sessionId
      publishDump(ctx)
      if (retentionTimer !== null) return
      if (typeof window === 'undefined' || typeof window.setInterval !== 'function') return
      retentionTimer = window.setInterval(() => {
        if (retentionCtx === null || lastThreadHandle === null) return
        enforceRetention(retentionCtx, retentionService, retentionSession)
      }, SIDECHAT_RETENTION_MS)
    }

    /**
     * Drop a thread out of the side-chat machinery. Upstream decides what is a side
     * chat by title (`displayTitle.startsWith('Side: ')`), and its "reattach the
     * newest thread" path only looks at those rows — archiving alone did not stop a
     * closed chat from coming back. Renaming first makes the thread ineligible;
     * archiving then takes it out of every list.
     */
    async function archiveThread(ctx, threadId) {
      if (threadId === '') return
      await retitleThread(ctx, threadId)
      try {
        // `workspaces` is not in this plugin's inject list, so read it optionally.
        const workspaces = typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined
        if (workspaces !== undefined && workspaces !== null && typeof workspaces.archiveSession === 'function') {
          await workspaces.archiveSession(threadId, { stopActivity: true })
          // Upstream 0.34+ can drop its own "last side chat" hint (PR #1320); on
          // older builds the hint only lives in localStorage, which the sweep
          // clears directly.
          try {
            const service = retentionService
            if (service !== null && typeof service.forgetSidechatThread === 'function') {
              service.forgetSidechatThread(retentionSession)
            }
          } catch (_noForget) {
            // Older plugin build: nothing to call.
          }
          lastArchiveError = ''
          publishDebug(ctx, threadId)
          return
        }
        lastArchiveError = 'no workspaces service'
      } catch (error) {
        lastArchiveError = messageOf(error)
      }
      publishDebug(ctx, threadId)
    }

    /**
     * Rename the thread so it stops counting as a side chat.
     *
     * Kept for the archive path, but it cannot succeed: a subagent-owned session
     * answers `RemoteError: … is owned by subagent routing`, so the `Side: ` prefix
     * is out of a client plugin's reach. See issues/06 for the upstream one-liner
     * that would let a closed chat stay closed.
     * @returns whether the rename landed.
     */
    async function retitleThread(ctx, threadId, nextTitle) {
      const title = typeof nextTitle === 'string' && nextTitle !== '' ? nextTitle : archivedThreadTitle
      try {
        const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : undefined
        if (sessions === undefined || sessions === null || typeof sessions.retain !== 'function') return false
        const reference = sessions.retain(threadId, { source: 'controllerOperation' })
        try {
          const binding = await reference.ready
          if (binding === undefined || binding === null || binding.session === undefined) return false
          const renamed = await binding.session.rename(title)
          const ok = renamed !== null && renamed !== undefined && renamed.ok === true
          lastRename = {
            id: String(threadId),
            title: String(title),
            ok,
            error: ok ? '' : (renamed === null || renamed === undefined
              ? 'no result' : String(renamed.error === undefined ? 'refused' : renamed.error)),
          }
          return ok
        } finally {
          try {
            if (typeof reference.release === 'function') reference.release()
          } catch (_releaseFailed) {
            // Nothing left to release.
          }
        }
      } catch (_noRename) {
        return false
      }
    }

    /**
     * Publish a live snapshot function, so a human can ask "what does the plugin
     * think the side chats of this session are" after reproducing a bug.
     */
    function publishDump(ctx) {
      try {
        if (typeof window === 'undefined') return
        window.__selectionExplainerDump = () => {
          const sessionId = retentionSession
          let rows = []
          try {
            const list = ctx.sessions === undefined ? undefined : ctx.sessions.list
            const snapshot = list === undefined ? undefined : list.getSnapshot()
            const byId = snapshot === undefined || snapshot === null ? {} : (snapshot.byId ?? {})
            rows = Object.values(byId)
              .filter(row => row !== null && row !== undefined && row.origin === 'subagent' && row.parentId === sessionId)
              .map(row => {
                const title = typeof row.displayTitle === 'string' ? row.displayTitle : ''
                return { id: row.id, title, side: title.startsWith('Side: ') }
              })
          } catch (_noList) {
            rows = []
          }
          let archived = []
          try {
            const workspaces = typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined
            const snapshot = workspaces === undefined || workspaces === null
              ? undefined : workspaces.list?.getSnapshot?.()
            archived = Array.from(snapshot?.archivedSessionIds ?? [])
          } catch (_noArchiveList) {
            archived = []
          }
          const archivedSet = new Set(archived)
          let remembered = null
          try {
            const raw = window.localStorage.getItem(REMEMBERED_THREAD_KEY)
            const map = raw === null ? null : JSON.parse(raw)
            remembered = map === null || typeof map !== 'object' ? null : (map[sessionId] ?? null)
          } catch (_noStore) {
            remembered = null
          }
          return {
            sessionId,
            remembered,
            rows: rows.map(row => ({ ...row, archived: archivedSet.has(row.id) })),
            lastThreadId,
            rename: lastRename,
            archiveError: lastArchiveError,
          }
        }
      } catch (_noWindow) {
        // Nothing to publish to.
      }
    }

    /** Leave a breadcrumb for a human with devtools open. */
    function publishDebug(ctx, threadId) {
      try {
        if (typeof window === 'undefined') return
        let archivedIds = []
        let listedAfter = 'unknown'
        try {
          const workspaces = typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined
          const snapshot = workspaces === undefined || workspaces === null
            ? undefined : workspaces.list?.getSnapshot?.()
          if (snapshot !== undefined && snapshot !== null) archivedIds = Array.from(snapshot.archivedSessionIds ?? [])
        } catch (_noArchiveList) {
          archivedIds = []
        }
        try {
          const list = ctx.sessions === undefined ? undefined : ctx.sessions.list
          const snapshot = list === undefined ? undefined : list.getSnapshot()
          listedAfter = snapshot === undefined || snapshot === null || snapshot.byId === undefined
            ? 'unknown' : String(threadId in snapshot.byId)
        } catch (_noList) {
          listedAfter = 'unknown'
        }
        window.__selectionExplainer = {
          lastArchiveError,
          lastThreadId,
          archived: archivedIds.includes(String(threadId)),
          archivedCount: archivedIds.length,
          listedAfter,
          swept: lastSwept,
          rename: lastRename,
        }
      } catch (_noWindow) {
        // Nothing to publish to.
      }
    }

    /**
     * Bookkeeping for one seeded thread: archive it when it is no longer held, no
     * longer listed, or older than the retention window.
     * @returns a handle with `arm()` (after the tab opened) and `settle()`.
     */
    function watchThread(ctx, threadId) {
      let mounted = false
      let closed = false
      let unsubscribe
      let timer
      let source
      const clear = () => {
        try {
          if (typeof unsubscribe === 'function') unsubscribe()
        } catch (_noUnsubscribe) {
          // The source is already gone.
        }
        try {
          if (timer !== undefined && typeof window.clearTimeout === 'function') window.clearTimeout(timer)
        } catch (_noTimer) {
          // Nothing to clear.
        }
      }
      const drop = () => {
        if (closed) return
        closed = true
        clear()
        void archiveThread(ctx, threadId)
      }
      const poll = () => {
        if (closed) return
        let snapshot
        try {
          snapshot = source.getSnapshot()
        } catch (_noSnapshot) {
          return
        }
        const count = snapshot === null || snapshot === undefined ? 0 : Number(snapshot.referenceCount)
        // Ignore the gap before the tab takes its own reference.
        if (count > 0) {
          mounted = true
          return
        }
        if (mounted) drop()
      }
      try {
        if (ctx.sessions !== undefined && ctx.sessions !== null && typeof ctx.sessions.retainInfo === 'function') {
          source = ctx.sessions.retainInfo(threadId)
        }
      } catch (_noInfo) {
        source = undefined
      }
      if (source !== undefined && source !== null && typeof source.getSnapshot === 'function') {
        try {
          if (typeof source.subscribe === 'function') unsubscribe = source.subscribe(poll)
        } catch (_noSubscribe) {
          unsubscribe = undefined
        }
      }
      try {
        if (typeof window.setTimeout === 'function') timer = window.setTimeout(drop, SIDECHAT_MAX_LIFETIME_MS)
      } catch (_noTimer) {
        timer = undefined
      }
      return {
        arm() {
          if (source !== undefined && source !== null) poll()
        },
        settle() {
          clear()
          closed = true
        },
        get threadId() { return threadId },
      }
    }

    /**
     * Belt-and-braces: drop the current thread once it is no longer in the visible
     * side-chat list. Upstream filters archived rows out of that list, so its
     * "reattach the newest thread" path cannot resurrect a dropped one. Only
     * consulted while one of our threads is armed for this page.
     */
    function enforceRetention(ctx, service, sessionId) {
      if (lastThreadHandle === null) return
      const handle = lastThreadHandle
      let listed = true
      try {
        const list = ctx.sessions === undefined ? undefined : ctx.sessions.list
        const snapshot = list === undefined ? undefined : list.getSnapshot()
        if (snapshot !== undefined && snapshot !== null && snapshot.byId !== undefined) {
          listed = Object.values(snapshot.byId).some(row => {
            if (row === null || row === undefined || row.id !== handle.threadId) return false
            const parent = row.parentSessionId ?? (row.parentSession === null ? undefined : row.parentSession)
            return parent === undefined || parent === sessionId
          })
        }
      } catch (_noList) {
        listed = true
      }
      if (listed) {
        seenListed = true
        return
      }
      // Absence only means something once the thread was actually listed: before
      // the list catches up, a missing row is just "not loaded yet".
      if (!seenListed) return
      handle.settle()
      if (lastThreadHandle === handle) lastThreadHandle = null
      lastThreadId = ''
      seenListed = false
      void archiveThread(ctx, handle.threadId)
    }

    /**
     * Drop the retired thread from upstream's "last side chat of this session"
     * memory. Archiving already removes it from the reattach candidate list, but a
     * remembered id is the one other way a closed chat could come back.
     */
    function forgetRememberedThread(sessionId, threadId) {
      try {
        if (typeof window === 'undefined' || window.localStorage === undefined) return
        const raw = window.localStorage.getItem(REMEMBERED_THREAD_KEY)
        if (raw === null || raw === undefined) return
        const map = JSON.parse(raw)
        if (map === null || typeof map !== 'object' || Array.isArray(map)) return
        if (map[sessionId] !== threadId) return
        delete map[sessionId]
        window.localStorage.setItem(REMEMBERED_THREAD_KEY, JSON.stringify(map))
      } catch (_noStore) {
        // Storage refused the write; the archive still went through.
      }
    }

    /**
     * Retire every other side chat of this parent session.
     *
     * Retiring only "the one we created last" was not enough: threads left over
     * from earlier pages survive, and upstream's reattach picks the newest row
     * whose title still starts with `Side: `. Sweeping them all is what makes a
     * reopened side chat actually start empty.
     * @returns how many threads were retired.
     */
    async function sweepSideChats(ctx, sessionId, keepId) {
      let rows
      try {
        const list = ctx.sessions === undefined ? undefined : ctx.sessions.list
        const snapshot = list === undefined ? undefined : list.getSnapshot()
        rows = snapshot === undefined || snapshot === null || snapshot.byId === undefined
          ? undefined : Object.values(snapshot.byId)
      } catch (_noList) {
        rows = undefined
      }
      if (rows === undefined) return 0
      let swept = 0
      for (const row of rows) {
        if (row === null || row === undefined) continue
        if (row.origin !== 'subagent') continue
        if (row.parentId !== sessionId) continue
        if (typeof row.displayTitle !== 'string' || !row.displayTitle.startsWith('Side: ')) continue
        if (row.id === keepId) continue
        await archiveThread(ctx, row.id)
        forgetRememberedThread(sessionId, String(row.id))
        swept += 1
      }
      return swept
    }

    async function carryToSidechat(ctx, service, sessionId, text, title, preset, retiredTitle) {
      if (typeof retiredTitle === 'string' && retiredTitle !== '') archivedThreadTitle = retiredTitle
      // A carry that never lands must still leave the selection recoverable.
      const giveUp = async reason => {
        await writeClipboard(text)
        return { outcome: 'failed', reason }
      }
      if (service === null) return giveUp('')
      try {
        if (typeof service.isTabEnabled === 'function' && service.isTabEnabled('sidechat') === false) {
          return giveUp('tab-disabled')
        }
      } catch (_noSettings) {
        // openTab reports the same refusal by doing nothing.
      }
      try {
        const layout = ctx.layout
        if (layout !== undefined && layout !== null && typeof layout.openRightbar === 'function') {
          layout.openRightbar(false, false)
        }
      } catch (_noLayout) {
        // The tab still opens; the bar just may stay collapsed.
      }
      const threadId = await startSidechatThread(service, sessionId, quoteSeed(text, title, preset))
      if (threadId === '') return giveUp('timeout')
      await archiveThread(ctx, lastThreadId)
      forgetRememberedThread(sessionId, lastThreadId)
      if (lastThreadHandle !== null) lastThreadHandle.settle()
      lastThreadHandle = null
      lastThreadId = threadId
      seenListed = false
      lastSwept = await sweepSideChats(ctx, sessionId, threadId)
      // Same id shape the upstream descriptor mints, so its tab bookkeeping
      // (dedupe, reattach, close) sees an ordinary side chat rather than a stranger.
      const tabId = 'sidechat:' + threadId
      try {
        service.openTab({ id: tabId, type: 'sidechat', meta: { threadId } }, { sessionId })
        if (typeof service.activateTab === 'function') service.activateTab(tabId, { sessionId })
      } catch (error) {
        return giveUp(messageOf(error))
      }
      lastThreadHandle = watchThread(ctx, threadId)
      lastThreadHandle.arm()
      // The host prefixes the seeded title with `Side: `, and that prefix is the
      // only thing that makes a thread reattachable by a later "open side chat".
      // Renaming it back to the plain seed title keeps the tab readable while
      // removing the thread from that candidate set for good.
      await retitleThread(ctx, threadId, title)
      startRetention(ctx, service, sessionId)
      return { outcome: 'seeded' }
    }

    /**
     * Render the action for the live selection and its explanation card.
     * @param props - Session selector, translator, model source, and locale reader.
     */
    function SelectionExplainer({ useSession, t, getModels, subscribeModels, currentLang, sidebar, carrySelection }) {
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
      const [copied, setCopied] = React.useState(false)
      const [toast, setToast] = React.useState(null)
      const nodeRef = React.useRef(null)
      const askRef = React.useRef(null)
      const cardRef = React.useRef(null)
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

      // The host appends its own action after ours; keep our actions last and in
      // order so the Quote action stays first in the surface.
      React.useEffect(() => {
        const explain = nodeRef.current
        if (explain === null) return undefined
        const parent = explain.parentElement
        if (parent === null || !parent.hasAttribute('data-text-interaction-surface')) return undefined
        const ensureTail = () => {
          const ask = askRef.current
          if (ask !== null && ask.parentElement === parent) {
            if (parent.lastElementChild === ask) return
            parent.appendChild(explain)
            parent.appendChild(ask)
            return
          }
          if (explain.parentElement === parent && parent.lastElementChild !== explain) {
            parent.appendChild(explain)
          }
        }
        ensureTail()
        const observer = new MutationObserver(ensureTail)
        observer.observe(parent, { childList: true })
        return () => { observer.disconnect() }
      }, [selection.text])

      // Retire a status toast on its own schedule.
      React.useEffect(() => {
        if (toast === null) return undefined
        const timer = window.setTimeout(() => { setToast(null) }, TOAST_DURATION)
        return () => {
          if (typeof window.clearTimeout === 'function') window.clearTimeout(timer)
        }
      }, [toast])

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
          if (picker) { setPicker(false); return }
          if (presetOpen) { setPresetOpen(false); return }
          closeCard()
        }
        const onDown = (event) => {
          const node = cardRef.current
          if (node !== null && event.target instanceof Node && node.contains(event.target)) return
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
      }, [card === null, picker, presetOpen])

      /** Drop the card and abandon any in-flight request. */
      function closeCard() {
        if (requestRef.current !== null) {
          requestRef.current.abort()
          requestRef.current = null
        }
        rangeRef.current = null
        dragRef.current = null
        setDragging(false)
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
        setCopied(false)
        setPicker(false)
        setCard({ text: entry.text, context: entry.context, status: 'loading', answer: '', error: '' })
        void ask(entry, override ?? models.current)
      }

      /** Carry the live selection into a side chat and report how it went. */
      async function askInSidechat() {
        if (typeof carrySelection !== 'function') {
          setToast({ text: t('ask.unavailable.error'), severity: 'error' })
          return
        }
        const live = readSelection()
        const entry = live.text === '' ? selection : live
        if (entry.text === '') {
          setToast({ text: t('ask.noSelection'), severity: 'warning' })
          return
        }
        const choice = document.getSelection()
        if (choice !== null && choice !== undefined) choice.removeAllRanges()
        let result
        try {
          result = await carrySelection(
            entry.text,
            t('ask.seedTitle'),
            t('preset.ask.default'),
            t('ask.archivedTitle'),
          )
        } catch (error) {
          result = { outcome: 'failed', reason: messageOf(error) }
        }
        if (result === null || result === undefined) {
          setToast({ text: t('ask.reason.unknown'), severity: 'error' })
          return
        }
        // Every ending reports itself: a carry that says nothing is a carry the
        // user cannot tell apart from a dead button.
        if (result.outcome === 'seeded') {
          setToast({ text: t('ask.done'), severity: 'info' })
          return
        }
        const reason = typeof result.reason === 'string' && result.reason !== ''
          ? result.reason === 'timeout'
            ? t('ask.reason.timeout')
            : result.reason === 'tab-disabled' ? t('ask.reason.tabDisabled') : result.reason
          : t('ask.reason.unknown')
        setToast({ text: fill(t('ask.notReady'), { reason }), severity: 'error' })
      }

      /** Copy the answer and flash the label. */
      function copyAnswer() {
        if (card === null || card.status !== 'ready') return
        void Promise.resolve(navigator.clipboard.writeText(card.answer)).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        }).catch(() => {})
      }

      /** Re-run the last question, optionally with a newly chosen model. */
      function retry(target) {
        if (card === null) return
        setCopied(false)
        void ask({ text: card.text, context: card.context }, target ?? (override ?? models.current))
      }

      /** Remember an explainer-only model choice for this browser. */
      function chooseModel(next) {
        setOverride(next)
        writeOverride(next)
        setPicker(false)
        if (card !== null) retry(next)
      }

      /** Open the prompt preset editor with the effective prompt. */
      function openPreset() {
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

      /** Start dragging the pinned card from anywhere on its header. */
      function startDrag(event) {
        if (!pinned || card === null || event.button !== 0) return
        const target = event.target
        if (target !== null && typeof target.closest === 'function' && target.closest('button') !== null) return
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
        const width = node === null ? 360 : node.offsetWidth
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

      const sidechat = typeof sidebar === 'function' ? sidebar() : EMPTY_SIDECHAT
      const usable = sidechat.available === true
      const askTitle = usable
        ? t('action.askTitle')
        : sidechat.reason === 'outdated'
          ? fill(t('ask.unavailable.outdated'), { version: sidechat.version === '' ? '?' : sidechat.version })
          : sidechat.reason === 'error' ? t('ask.unavailable.error') : t('ask.unavailable.missing')
      const active = writable && selection.text !== ''
      const explainButton = active ? h('button', {
        ref: nodeRef,
        type: 'button',
        className: 'dsh-se-action',
        title: t('action.explainTitle'),
        'aria-label': t('action.explainTitle'),
        onPointerDown: event => { event.preventDefault() },
        onClick: openCard,
      }, t('action.explain')) : null
      const askButton = active ? h('button', {
        ref: askRef,
        type: 'button',
        className: 'dsh-se-ask',
        disabled: !usable,
        'aria-disabled': usable ? undefined : 'true',
        title: askTitle,
        'aria-label': askTitle,
        onPointerDown: event => { event.preventDefault() },
        onClick: () => { void askInSidechat() },
      }, t('action.ask')) : null

      let cardNode = null
      if (card !== null) {
        const active = override ?? models.current
        const position = pinned && windowState.left !== null && windowState.top !== null
          ? {
            left: clamp(windowState.left, 8, Math.max(8, window.innerWidth - 360 - 8)) + 'px',
            top: clamp(windowState.top, 8, Math.max(8, window.innerHeight - 160 - 8)) + 'px',
          }
          : place(anchor)
        const header = h('div', {
          className: 'dsh-se-head',
          'data-pinned': pinned ? 'true' : 'false',
          'data-dragging': dragging ? 'true' : 'false',
          onPointerDown: startDrag,
          onPointerMove: moveDrag,
          onPointerUp: endDrag,
          onPointerCancel: endDrag,
        },
        h('span', { className: 'dsh-se-term', title: card.text }, truncate(card.text, 40)),
        h('button', {
          type: 'button',
          className: 'dsh-se-pin',
          'data-pinned': pinned ? 'true' : 'false',
          'aria-pressed': pinned,
          title: pinned ? t('panel.unpinTitle') : t('panel.pinTitle'),
          'aria-label': pinned ? t('panel.unpin') : t('panel.pin'),
          onClick: () => { togglePin() },
        }, pinIcon()),
        h('button', {
          type: 'button',
          className: 'dsh-se-preset',
          'data-open': presetOpen ? 'true' : 'false',
          'aria-expanded': presetOpen,
          title: t('preset.title'),
          onClick: () => { if (presetOpen) setPresetOpen(false); else openPreset() },
        }, t('panel.preset')),
        h('button', {
          type: 'button',
          className: 'dsh-se-model',
          title: t('panel.pickerTitle'),
          'aria-expanded': picker,
          onClick: () => { setPicker(value => !value) },
        }, modelName(models, active, t)),
        )
        const body = card.status === 'loading'
          ? h('div', { className: 'dsh-se-body dsh-se-loading' }, t('panel.loading'))
          : card.status === 'error'
            ? h('div', { className: 'dsh-se-body dsh-se-error' },
              h('div', null, t('panel.error')),
              h('div', { className: 'dsh-se-detail' }, card.error))
            : h('div', { className: 'dsh-se-body' }, card.answer)
        const footer = h('div', { className: 'dsh-se-foot' },
          card.status === 'ready'
            ? h('button', { type: 'button', onClick: copyAnswer }, copied ? t('panel.copied') : t('panel.copy'))
            : null,
          card.status === 'error'
            ? h('button', { type: 'button', onClick: () => { retry() } }, t('panel.retry'))
            : null,
          h('button', {
            type: 'button',
            className: 'dsh-se-grow',
            onClick: () => { closeCard() },
          }, t('panel.close')),
        )
        let pickerNode = null
        if (picker) {
          const rows = [h('button', {
            key: 'follow',
            type: 'button',
            className: 'dsh-se-option',
            'data-active': override === null,
            onClick: () => { chooseModel(null) },
          }, t('panel.follow'))]
          for (const group of models.groups) {
            rows.push(h('div', { key: 'g:' + group.id, className: 'dsh-se-group' }, group.name || group.id))
            for (const model of group.models) {
              const isActive = active !== null && active !== undefined
                && active.provider === group.id && active.model === model.id
              rows.push(h('button', {
                key: group.id + '/' + model.id,
                type: 'button',
                className: 'dsh-se-option',
                'data-active': isActive,
                onClick: () => { chooseModel({ provider: group.id, model: model.id }) },
              }, model.name || model.id))
            }
          }
          pickerNode = h('div', { className: 'dsh-se-picker' }, rows)
        }
        let panelNode = null
        if (presetOpen) {
          panelNode = h('div', { className: 'dsh-se-panel' },
            h('div', { className: 'dsh-se-panel-title' }, t('preset.title')),
            h('textarea', {
              className: 'dsh-se-textarea',
              value: presetDraft,
              rows: 6,
              maxLength: 4000,
              spellCheck: false,
              onChange: event => { setPresetDraft(event.target.value) },
            }),
            h('div', { className: 'dsh-se-panel-actions' },
              h('button', { type: 'button', onClick: savePreset }, t('preset.save')),
              h('button', { type: 'button', onClick: resetPreset }, t('preset.reset')),
              h('div', { className: 'dsh-se-hint' }, t('preset.hint')),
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
        }, header, body, pickerNode, panelNode, footer)
      }

      const toastNode = toast === null || toast === undefined
        ? null
        : h('div', {
          className: 'dsh-se-toast',
          role: 'status',
          'data-severity': toast.severity ?? 'info',
        }, toast.text)
      if (explainButton === null && cardNode === null && toastNode === null) return null
      const surface = explainButton === null || selection.source === null ? null : surfaceOf()
      let explainPortal = null
      let askPortal = null
      if (explainButton !== null) {
        if (surface !== null) {
          explainPortal = createPortal(explainButton, surface)
          askPortal = askButton === null ? null : createPortal(askButton, surface)
        } else {
          explainPortal = createPortal(h('div', {
            className: 'dsh-se-fallback',
            style: {
              left: clamp(selection.rect === null ? 8 : selection.rect.left, 8, Math.max(8, window.innerWidth - 110)) + 'px',
              top: (selection.rect === null ? 8 : selection.rect.bottom + 6) + 'px',
            },
          }, explainButton, askButton), document.body)
        }
      }
      return h(React.Fragment, null,
        explainPortal,
        askPortal,
        toastNode === null ? null : createPortal(toastNode, document.body),
        cardNode === null ? null : createPortal(cardNode, document.body))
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
            sidebar: () => sidebarState(ctx),
            carrySelection: (text, title, preset, retiredTitle) => carryToSidechat(
              ctx,
              sidebarState(ctx).service,
              sessionId,
              text,
              title,
              preset,
              retiredTitle,
            ),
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
