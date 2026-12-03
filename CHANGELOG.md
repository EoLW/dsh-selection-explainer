# Changelog

## Unreleased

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