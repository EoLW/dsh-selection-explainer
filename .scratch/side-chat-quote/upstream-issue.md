# Side chat reopens with its old transcript after being closed

**Package:** `dsh-better-sidebar@0.32.1` · **Platform:** DSH Desktop (Windows)

## Summary

Closing a side chat (`×` on its tab) and then opening the side chat column again
restores the closed conversation instead of starting a new one. Archiving the
thread before reopening makes it *more* likely, not less, because of a
short-circuit in the reattach target.

## Steps to reproduce

1. Parent session has at least one side chat with a real first prompt.
2. Archive that thread (`workspaces.archiveSession(id)` — e.g. from a plugin, or
   close the tab and have the host archive it).
3. Reload the page (the in-memory "last thread" map re-reads localStorage).
4. Open the side chat column (the `侧边对话` / side-chat tab).

**Expected:** a fresh, empty side chat.
**Actual:** the archived thread is reattached with its whole transcript.

## Root cause

`SideChatView` picks its thread like this (`lib/client.js:30074-30077`):

```js
const remembered = lastSidechatThread(scope.sessionId)
if (remembered !== undefined && (threads.length === 0 || threads.some((row) => row.id === remembered)))
  return remembered
return newestThreadId(threads)
```

`threads` is built by `sideThreadRows` (`lib/client.js:20000-20011`), which keeps
`origin === 'subagent' && parentId === sessionId && displayTitle.startsWith('Side: ')`,
minus `archivedSessionIds`. So:

- When the remembered thread **is archived**, `threads` is empty → `threads.length === 0`
  is true → the archived id is returned anyway.
- When the remembered thread is **not** archived**, `threads.some(...)` is true → same result.

Either way the remembered id wins. Nobody who consumes the library can correct it:

- `lastSidechatThread` reads a module-private `Map` (`lib/client.js:29283`) that is
  only hydrated from `dsh-sidebar:v1:sidechat-thread` once per page
  (`lib/client.js:29312-29322`), so deleting the localStorage key from outside has
  no effect until a reload.
- The thread cannot be renamed to stop matching `displayTitle.startsWith('Side: ')`
  either: `session.rename()` on it fails with
  `RemoteError: session "…" is owned by subagent routing`.

## Suggested fix (one line)

```js
const remembered = lastSidechatThread(scope.sessionId)
if (remembered !== undefined && threads.some((row) => row.id === remembered)) return remembered
return newestThreadId(threads)
```

A remembered thread that is no longer a *visible* side chat should not be
reattachable — otherwise archiving a side chat and closing it are both useless.

Optional but useful for consumers: expose `forgetSidechatThread(sessionId)` so a
plugin that retires a thread can drop the memory too.

## Related, same area

`openTab({ kind: 'sidechat', params })` gives the host no per-thread address, so
the right rail dedupes every side chat into one tab (`revealIfOpened` is
`(kind, address)`-keyed). Opening a second side chat while one is open focuses the
first one and hands it the new `params`; a per-thread resource address (like the
one `dsh-resource://subagentchat/session/<child>` uses) would let several coexist.

## Accumulation note

Each side chat is created with `seed: copyEvents(parentLog)`, i.e. a full copy of
the parent transcript. With the reattach bug there is no way for a consumer to
keep them bounded, so they pile up on disk (measured here: 55 child sessions,
39.3 MB, ≈1.3 MB each in a workspace whose parent log is ~2.8 MB).
