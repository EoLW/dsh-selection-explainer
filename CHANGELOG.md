# Changelog

## Unreleased

## 0.8.17 - 2026-12-03

- Call `betterSidebar.forgetSidechatThread(sessionId)` when retiring a thread if
  the installed upstream build has it (proposed upstream in
  omdsh-dev/DSH-better-sidebar#1320). Older builds keep the localStorage
  fallback; nothing changes until the API exists.

## 0.8.16 - 2026-12-03

- Add `scripts/purge-sidechats.mjs` (`npm run purge:sidechats`): lists and, with
  `--yes`, deletes the side-chat sessions an "ask in side chat" leaves on disk —
  archived ones by default, `--all` to include live ones. It also prunes the ids
  out of `~/.dsh/storages/workspace.json` (with a `.bak`) so the workspace
  registry does not outlive the logs. Dry run by default; close DSH first.
- `tests/purge-sidechats.js` covers the pure parts: header parsing, side-chat
  classification, target selection and the store rewrite.

## 0.8.15 - 2026-12-03

- Documentation only: record why a closed side chat comes back (upstream reattach
  returns the remembered id even when it is archived; subagent-owned sessions
  refuse `rename`). README lists it as a known limitation and
  `.scratch/side-chat-quote/upstream-issue.md` is the ready-to-file report.

## 0.8.14 - 2026-12-03

- Add `window.__selectionExplainerDump()`, a live snapshot of what the plugin
  knows about this session's side chats: every `origin: 'subagent'` child with its
  title, whether it still counts as a side chat (`Side: ` prefix), whether it is
  archived, plus the remembered thread id. It is the only way to tell "reattach
  picked it" apart from "the host restored the tab record".
- The rename verdict now carries the refusal reason (`rename.error`).

## 0.8.13 - 2026-12-03

- The seeded thread is renamed **right after creation**, back to the plain title
  without the `Side: ` prefix the host adds. That prefix is the only thing that
  makes a thread reattachable by a later "open side chat" — renaming it away at
  creation time means a closed chat can never come back, whether or not closing
  is observable (a collapsed rail does not release the tab either).
- `window.__selectionExplainer.rename` reports the last rename (`id`, `title`,
  `ok`), so a refused rename is visible instead of silent.

## 0.8.12 - 2026-12-03

- Retiring a thread now also forgets it in upstream's per-session memory
  (`dsh-sidebar:v1:sidechat-thread`), which its reattach path consults by id. With
  the sweep from 0.8.11 plus this, every route back to a retired transcript is
  closed.

## 0.8.11 - 2026-12-03

- Every ask now **sweeps the older side chats of the same parent**: any
  `origin: 'subagent'` row whose `parentId` matches and whose title still starts
  with `Side: ` is retitled and archived, except the one just created. Retiring
  only the thread this page made was not enough — leftover threads from earlier
  sessions survive, and upstream's reattach picks the newest `Side: ` row, so a
  reopened side chat kept landing on an old transcript.
- The debug global reports `swept` as well.

## 0.8.10 - 2026-12-03

- Fix: archiving alone did not stop a closed side chat from coming back with its
  old transcript. Upstream decides what counts as a side chat by title
  (`displayTitle.startsWith('Side: ')`) and its "reattach the newest thread" path
  only walks those rows, so a retired thread is now **retitled first**
  (`ask.archivedTitle`) and archived second. The rename is the step that actually
  removes it from the reattach candidate set.
- `window.__selectionExplainer` now reports `archived`, `archivedCount` and
  `listedAfter` alongside the error, so a failed retirement names its own cause.

## 0.8.9 - 2026-12-03

- Fix: archiving never ran. The code read `ctx.workspaces`, but `workspaces` is
  not in this plugin's `inject` list, so the property is undefined and every
  archive was a silent no-op. It now resolves through `ctx.get('workspaces')`.
- The retention check only retires a thread after it has been seen in the visible
  list at least once — before the list catches up, a missing row means "not
  loaded yet", not "gone".
- `window.__selectionExplainer` carries the last archive outcome for debugging.

## 0.8.8 - 2026-12-03

- Closing a side chat now really retires its thread. Upstream's close handler
  does not run when the host owns the right rail, so a closed chat came back with
  its old transcript. Two public signals cover it: `sessions.retainInfo` archives
  the thread when its last holder releases, and a 4-second check archives it once
  it leaves `sessions.list` — upstream filters archived rows out of that list, so
  its reattach path can no longer find it.

## 0.8.7 - 2026-12-03

- A second ask now **archives the thread the first one left behind**
  (`workspaces.archiveSession` with `stopActivity`). Because the host keeps a
  single side-chat tab, that previous thread was neither shown nor closed — it
  just accumulated invisibly. At most one ask thread is live now.
- Physically deleting it is still impossible: DSH exposes no session-delete API
  (`sessionPersistence` is create/open/stat/list). Archiving removes it from every
  list and from every context; the log file stays on disk.

## 0.8.6 - 2026-12-03

- The seeded message now carries a dedicated **side-chat preset**
  (`preset.ask.default`, zh/en/ja) instead of borrowing the explain preset.
  The explain preset is tuned for one shot — 200 words, no Markdown, no lists —
  which fights a conversation that is supposed to continue. The new one sets the
  first reply's shape and then the rules for the follow-ups.
- The opened tab now uses the upstream id shape (`sidechat:<threadId>`) instead
  of a private prefix, so the plugin's own tab bookkeeping sees an ordinary side
  chat. This may be what stopped "侧边对话(beta)" from minting another one while
  our tab was open — to be confirmed on the real app.

## 0.8.5 - 2026-12-03

- The seeded first message now opens with a short readable line ("关于这段选中的
  内容：") instead of the raw quote. The host derives the thread title from that
  message, so the tab is readable now.
- The prompt preset rides along in the same message. `sidechat.start` has no
  system-prompt channel, so the preset is user text — the first answer then
  follows the same instruction the explain card uses, and the custom preset is
  honoured rather than the upstream default.

## 0.8.4 - 2026-12-03

- Change: the selection now becomes the side chat's **first user message**,
  seeded through `sidechat.start { sessionId, question }`, instead of being
  written into the child composer. A quote chip inserted through the composer
  facade reported success while nothing appeared on screen — that draft is not
  the one the side-chat view renders, and no third-party plugin can observe it.
- Removed the composer plumbing (retain/chip/span/setDraft) and its fallbacks:
  one path that always lands beats five that might silently do nothing. The
  clipboard remains the only failure fallback.
- The seeded message is a `>` blockquote of the selection plus a one-line note
  asking the model to acknowledge it and wait for the real question.

## 0.8.3 - 2026-12-03

- Fix: the side-chat composer was never found because `sessions.scope()` only
  *borrows* an already-retained session. The carry now retains the child itself
  (`sessions.retain`), uses the binding's context, and releases the reference.
- New final fallback: when no composer channel lands, the selection is sent as
  the conversation's first user message, so it is still there to continue from.
  Clipboard stays as the very last resort.

## 0.8.2 - 2026-12-03

- Fix: the carry fell back to the clipboard every time because it treated a
  missing `draftRev` as "no composer". This host does not always publish a draft
  revision, so the readiness check now accepts the composer without one, and a
  fourth channel — a plain `setDraft` append — covers exactly that case.
- A missing composer is now reported as its own error ("the side-chat composer
  never appeared") instead of sharing the clipboard wording.

## 0.8.1 - 2026-12-03

- Fix: "Ask in side chat" produced a side chat with no quote, silently. The child
  Session is now created up front through the upstream host route, so its id is
  known instead of being read back from a tab record the host right-rail
  integration can intercept.
- Fix: clicking again while a side chat was already open reported "the child
  session did not start in time". The carry now waits for that child's composer
  (up to 2s) instead of writing into a draft no view was showing.
- Every ask now reports its outcome: success (info), degraded to plain text or
  clipboard (warning, yellow), or failed (error, red). Severity is text colour
  only, via `--dsw-alias-state-warn-primary` / `--dsw-alias-state-error-primary`.
- The action is refused up front when the side-chat tab is disabled in the
  side-bar settings, so no orphan child Session is created.

## 0.8.0 - 2026-12-03

- Add an "Ask in side chat" action next to "Explain" for selections: it opens a
  side chat (from `dsh-better-sidebar`) and drops the selection into its composer
  as a quote chip, unsent. The child conversation inherits the parent transcript,
  so follow-up questions keep the parent context. No message is sent here.
- The action is **optional**: with `dsh-better-sidebar` missing or older than
  0.32.1 it renders disabled and names the reason and the version it needs.
- Carrying the quote degrades in three steps — quote chip, then plain text in the
  same composer, then the clipboard — so a selection is never lost.
- Clarify the zero-write promise: explaining writes nothing anywhere; asking
  never writes to the parent Session, and the child side-chat conversation is
  created and persisted by `dsh-better-sidebar`, not by this plugin.

## 0.7.1 - 2026-11-17

- Fix: the pinned pin stayed grey instead of turning blue. The accent rule lost
  the cascade to the active-state rule with equal specificity; the rule order is
  now pinned by a test.

## 0.7.0

- Add a standalone "explain" pill for selections the host surface does not
  serve: collapsed reasoning summaries and tool/command blocks.

## 0.6.0

- Replace the "pin" text button with a thumbtack icon.

## 0.5.0

- Use DSH theme tokens for the card, both light and dark, with no literal colors.

## 0.4.0

- Add an editable system-prompt preset, saved locally and applied on retry.

## 0.3.0

- Follow the selection while it is visible, close when it scrolls away.
- Pin, drag, and remember the card position across reloads.

## 0.2.0

- Move the answer into a floating card: nothing is written to the conversation.

## 0.1.0

- First version: explain the selected text by sending a user message (superseded).