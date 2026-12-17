# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
