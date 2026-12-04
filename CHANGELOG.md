# Changelog

## 0.9.0 - 2026-12-04

- The model menu is now a floating panel anchored above its seat: opening it no
  longer pushes the card taller or moves the footer.
- The prompt editor takes the card over: body and footer step aside while the
  header stays, the card grows to fit the editor, and a Cancel button discards
  the draft. Focus moves into the textarea and returns to the preset button.
- The body keeps a three-line floor (72px), so the loading and error states no
  longer collapse the card.

## 0.8.0 - 2026-12-04

- Card chrome refresh: the title keeps one line and shows the full quote on
  hover or keyboard focus; the header now carries pin, preset and close as
  22px icon buttons (close is an X, preset is a sliders glyph).
- The pin shows its state by glyph (outline vs filled) instead of colour, so
  the 0.7.1 accent rule and its cascade ordering are retired.
- The copy button is gone; select the answer text instead. The model seat
  moved to the bottom-right of the card and its menu opens upwards.

## Unreleased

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