# Changelog

## Unreleased

- `npm test` now guards the self-hosted market index (`tests/audit-market-index.js`): format-1 shape, declared categories/labels, and an exact version match with `package.json`.
- `tests/audit-repo.js` also asserts that `README.md` carries the `dsh plugin --profile web add <name>` install command.
- Distribution knowledge moves into tracked files: `docs/DISTRIBUTION.md` (channel entries and submission ids) and `scripts/promo/check-listings.mjs` (status radar); `.local/` keeps only volatile notes.
- `docs/adr/0001` records why the self-hosted market index stays hand-maintained with a version guard, and `docs/adr/0002` why distribution artifacts split between the repo and `.local/`.

## 0.10.3 - 2026-12-08

- Plugin-card copy now names the capability up front: a floating card next to the selection, pin and drag, a per-card prompt preset and explaining model, and that nothing is sent or written to the session (`locale/en.json`, `locale/zh.json`).
- The npm page picks up the English quick-start and the custom-index-source section that landed after 0.10.2.
- No runtime behaviour changes: `index.js` and `client.js` are untouched.

## 0.10.2 - 2026-12-08

- Docs-only release: refreshes the README that npm renders, so `dsh plugin --profile web add dsh-selection-explainer` is documented on the package page instead of only the git-clone path.
- README adds the dsh-plugin.org listing permission, a "where it is listed" index (dsh-plugin.org, dsh.so, awesome-dsh-plugin, dsh.plus, dshfind, dshplugin.store), and two dsh.so badges (risk: low, install: L5).
- Adds `screenshots.json`, so marketplaces can show the four usage screenshots in order.
- No runtime behaviour changes: `index.js` and `client.js` are untouched.

## 0.10.1 - 2026-12-05

- Releases now run from a `v*` tag through `.github/workflows/release.yml`: npm trusted publishing over OIDC (no token, no OTP), with the tag checked against `package.json` before the publish step.
- The npm tarball narrows from the whole `tests` directory to `tests/*.js` plus `tests/package.json`, and `publishConfig` pins the public registry and turns on `provenance`. Keywords swap `translation` for `terminology` and add `dsh-bundle`.
- README gains the maintainer release section and refreshed screenshots; `docs/` images are re-captured.
- No runtime behaviour changes in this release: `index.js` and `client.js` are untouched.

## 0.10.0 - 2026-12-04

- Refined Micro-Lexicon card polish: widened card to 380px with 12/15/11 padding, 10px gap, and a solid `1px border-l4` frame so boundaries stay crisp on light and dark surfaces.
- Added an inset `1px border-l2` divider under the header, upgraded the title to 14px strong typography, enlarged header icon buttons to 24px with `1.75` strokes and ghost-active backgrounds, and upgraded the full-quote tooltip to `radius-md` + `border-l4`.
- Body text now uses 21.5px line-height with lightweight inline code chips (`markdown-inline-code`), and the loading state renders a three-bar skeleton (`bg-skeleton`).
- Preset editor now uses a recessed `markdown-code-block` textarea with an `l2` border and clear action hierarchy (`Restore default` / `Cancel` / primary `Save and retry`).
- Model selector in the footer is now a `999px` bordered pill with a chevron, opening a right-aligned concentric (`12px/8px`) `border-l4` menu with a single active checkmark. Added subtle 120ms entrance motion guarded by `prefers-reduced-motion`.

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