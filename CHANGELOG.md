# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Security

- The local preview server (`npm start`, `scripts/serve.mjs`) served hidden files such as `/.git/config` and `/.git/HEAD`, also when the dot was hidden behind an encoded backslash (`/%5C.git%5Cconfig`). Any path with a segment that starts with a dot now gets 404. The server already listened on 127.0.0.1 only, so this was reachable from the same machine, not the network.

### Fixed

- A number with a huge exponent, such as `1e999999999` in an amount, quantity or rate, froze the page for over a minute before failing with "Maximum BigInt size exceeded". Exponents beyond ±1000 are now rejected at once with a message that names the field, for example `items[0].unitPrice: Invalid decimal value: "1e999999999" (exponent must be between -1000 and 1000)`.

## [1.0.3] - 2026-12-21

### Fixed

- A negative `paid` amount is now rejected with "Amount paid cannot be negative", like negative discounts and tax rates. Before, it was accepted and silently increased the balance due.
- A number that cannot be read is now reported with its place in the JSON, for example `items[1].unitPrice: Invalid decimal value: "1,500"`. Before, the page only showed `Invalid decimal value: "1,500"`, which was hard to find in a long invoice.
- A date that does not exist, such as `2026-02-31`, was printed as another day (3 March). It is now shown as typed, so the mistake is visible.

## [1.0.2] - 2026-12-17

### Fixed

- On phones (640px wide or less) the line items table no longer runs off the right edge of the sheet. Each item now shows its description on the full width with Qty, Unit price and Amount labelled below it. The labels come from the column headings, copied by `src/invoice.js` into a `data-label` attribute on each cell. Printing and saving as PDF are unchanged.

### Added

- `favicon.svg` (a document mark in the demo's accent colour), linked from both demo pages, so browsers no longer request a missing `/favicon.ico`.

## [1.0.1] - 2026-12-17

### Fixed

- The page keeps its own `<title>` on screen, so search engines and link previews see it. The invoice title (for example `Invoice INV-2026-0042 - Saffron Pixel Studio`), used as the suggested PDF file name, is now set only while printing (`beforeprint`) and the original title is restored on `afterprint`.

### Added

- `invoiceFileTitle(data)` export in `src/invoice.js` and `node:test` tests for it.

## [1.0.0] - 2026-12-16

### Added

- Printable invoice template in plain HTML and CSS (`index.html`, `src/invoice.css`) with A4 and US Letter support.
- Print styles: `@page` size and margins, repeating table header on every page, rows that never split, hidden toolbar.
- Brand colors and fonts through CSS custom properties, or `brand.accent` in the JSON.
- `src/totals.js`: exact money maths in integer minor units (BigInt), half-away-from-zero rounding, percentage or fixed discount, multiple non-compounded taxes, amount paid and balance due, `Intl.NumberFormat` formatting.
- `src/invoice.js`: fills the markup from JSON through `data-*` hooks using `textContent` only.
- Examples: `invoice.json` (PKR, `en-PK`, A4) and `examples/usd-agency.html` with `examples/usd-invoice.json` (USD, `en-US`, Letter, 26 line items across pages).
- `npm start`: zero-dependency local static server. `npm test`: `node:test` unit tests for the totals module.
