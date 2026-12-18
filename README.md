# HTML Invoice Template: free printable invoice in HTML and CSS (A4, Letter, PDF)

HTML Invoice Template is a free, open-source printable invoice in **plain HTML and CSS** for freelancers and agencies that fills itself from a JSON file and calculates line totals, discount, tax, amount paid and balance due **exactly**, using integer minor units. Print it or save it as a PDF from any modern browser. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Live demo:** [PKR invoice (A4)](https://asimcreative.github.io/html-invoice-template/) · [USD agency invoice (Letter, 3 pages)](https://asimcreative.github.io/html-invoice-template/examples/usd-agency.html) · **Run locally:** `git clone https://github.com/asimcreative/html-invoice-template.git && cd html-invoice-template && npm start`

[![CI](https://github.com/asimcreative/html-invoice-template/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/html-invoice-template/actions/workflows/ci.yml)

![HTML invoice template demo: a PKR invoice on an A4 sheet with line items, sales tax and balance due, next to the About this template panel](docs/screenshot.png)

## Features

- **A4 and US Letter**, switchable from the toolbar or the JSON.
- **Print-ready:** proper page margins, the item table header repeats on every page, rows never split across pages, and the toolbar is hidden when printing.
- **Readable on phones:** on narrow screens each line item stacks, with Qty, Unit price and Amount labelled from the column headings. The printed invoice keeps the full table.
- **Exact money maths:** every amount is converted to integer minor units (paisa, cents) and calculated with `BigInt`, so `0.1 + 0.2` is `0.30` and `1.005` rounds to `1.01`.
- **Any currency and locale** through `Intl.NumberFormat`: `Rs 461,067.71` (PKR, `en-PK`), `$16,618.70` (USD, `en-US`).
- **Easy to brand:** CSS custom properties for colors, font and spacing.
- **No frameworks, no build step, no runtime dependencies.**

## Quick start

```bash
npm start
```

Then open <http://127.0.0.1:8080/> for the PKR demo and <http://127.0.0.1:8080/examples/usd-agency.html> for the USD example.

`npm start` runs a tiny static server (`scripts/serve.mjs`, Node 18+, no dependencies). Any static server works, for example `python -m http.server 8080` or the VS Code Live Server extension. Opening `index.html` directly from disk will **not** work, because browsers block ES modules and `fetch()` on `file://` URLs. The page shows a short message if that happens.

## Files

```
index.html               Demo invoice (PKR, en-PK, A4) - your starting point
invoice.json             Data for the demo
favicon.svg              Tab icon for the demo pages
examples/
  usd-agency.html        Variant: colored header band, Letter paper
  usd-invoice.json       USD, en-US, 26 line items that span three pages
src/
  invoice.css            All styles, including print styles
  invoice.js             Fills the HTML from JSON (data-* hooks)
  totals.js              Money maths and formatting (pure ES module)
test/
  totals.test.js         node:test unit tests for totals.js
  invoice.test.js        node:test unit tests for the print title
scripts/
  serve.mjs              Local preview server
```

## Make it yours

1. Copy `invoice.json` and edit your details, the client and the line items.
2. Point the page at your file: `mount({ dataUrl: 'my-invoice.json' })` at the bottom of `index.html`.
3. Optionally edit the HTML. The script only fills elements that have `data-*` hooks, so you can move, remove or restyle anything else.
4. Delete the demo-only `<aside class="inv-about">` panel (the "About this template" text and FAQ next to the sheet). The sheet then centres itself on screen.

### JSON reference

```jsonc
{
  "locale": "en-PK",              // any BCP 47 locale, used for numbers and dates
  "currency": "PKR",              // ISO 4217 code
  "fractionDigits": 2,            // optional, see "Currency decimals" below
  "currencyDisplay": "symbol",    // optional: "symbol" (Rs, $), "code" (PKR, USD), "name"
  "paper": "A4",                  // "A4" or "Letter"
  "brand": { "accent": "#0f766e" },
  "invoice": {
    "title": "Invoice",           // e.g. "Tax Invoice", "Quotation", "Proforma Invoice"
    "number": "INV-2026-0042",
    "issueDate": "2026-12-16",    // YYYY-MM-DD, formatted for the locale
    "dueDate": "2026-12-30",      // optional
    "reference": "PO-7781"        // optional
  },
  "from": {
    "name": "Your Studio",
    "logo": "logo.svg",           // optional image URL, relative to the page
    "addressLines": ["Street", "City, Country"],
    "taxId": "NTN 0000000-0",     // optional
    "website": "www.example.com"  // optional
  },
  "billTo": {
    "name": "Client Ltd",
    "attention": "Accounts",      // optional
    "addressLines": ["Street", "City"],
    "taxId": "NTN 1111111-1"      // optional
  },
  "items": [
    {
      "description": "Custom Laravel dashboard",
      "details": "Optional second line",
      "quantity": 40,             // optional, default 1; decimals allowed (1.5 hours)
      "unit": "hours",            // optional
      "unitPrice": "4500"         // major units; a string keeps it exact
    }
  ],
  "discount": { "label": "Returning client discount", "type": "percent", "value": 5 },
  // or: { "type": "amount", "value": "500.00" }
  "taxes": [{ "label": "Sales tax on services", "rate": 13 }],
  "paid": "200000",               // optional amount already received (0 or more)
  "payment": { "title": "Payment details", "lines": ["Bank: ...", "IBAN: ..."] },
  "notes": "Thank you for your business.",
  "terms": "Payment due within 14 days.",
  "amountInWords": ""             // optional; see below
}
```

The tax rates in the examples are placeholders. Use the rates and labels that apply to you.

### How totals are calculated

| Step | Rule |
| --- | --- |
| Line total | `quantity x unitPrice`, rounded once to minor units |
| Subtotal | sum of line totals |
| Discount | percentage of the subtotal (rounded) or a fixed amount; never more than the subtotal |
| Taxable amount | subtotal - discount |
| Each tax | `rate%` of the taxable amount, rounded; several taxes use the same base (not compounded) |
| Total | taxable amount + taxes |
| Balance due | total - paid (shown only when `paid` is set) |

Rounding is half away from zero (`0.005 -> 0.01`, `-0.005 -> -0.01`). Amounts can be numbers or strings. Strings such as `"7499.50"` are recommended because they are read exactly. Thousands separators (`"1,500"`) are rejected on purpose, because a comma means different things in different locales.

### Currency decimals

By default the number of decimals comes from `Intl` for the currency (USD 2, JPY 0, KWD 3). Some currencies are commonly invoiced differently from that default. For example, `Intl` formats PKR without decimals, while many Pakistani invoices show paisa. Set `"fractionDigits"` to choose: the demo uses `2` (`Rs 461,067.71`); `0` would round every amount to whole rupees.

### Amount in words

The "Amount in words" line is left blank on purpose, so you can write it by hand or type it into `amountInWords`. Number-to-words rules differ by language and currency (lakh and crore in South Asia, million and billion elsewhere), so the template does not try to guess.

## Branding

Override the custom properties after `invoice.css`:

```html
<style>
  :root {
    --inv-accent: #b45309;            /* table header, rules, balance due */
    --inv-accent-contrast: #ffffff;   /* text on the accent color */
    --inv-text: #1f2937;
    --inv-muted: #5b6472;
    --inv-border: #e3e6ea;
    --inv-surface: #f6f7f9;           /* zebra rows */
    --inv-font: "Inter", system-ui, sans-serif;
    --inv-font-size: 10pt;
  }
</style>
```

Or set `"brand": { "accent": "#b45309" }` in the JSON. Pick an accent dark enough for white text (4.5:1 contrast or more). `examples/usd-agency.html` shows a bigger change, a colored header band, in about 40 lines of CSS.

## Printing and saving as PDF

1. Open the invoice and pick **A4** or **Letter** in the toolbar.
2. Click **Print / Save as PDF** (or press <kbd>Ctrl</kbd>+<kbd>P</kbd> / <kbd>Cmd</kbd>+<kbd>P</kbd>).
3. As the destination or printer, choose **Save as PDF** (Chrome, Edge, Brave) or **PDF > Save as PDF** (Safari on macOS). In Firefox, choose **Save to PDF**.
4. Recommended settings:
   - **Margins:** Default. The template sets its own page margins with `@page`.
   - **Headers and footers:** off, so the browser does not add the URL and date.
   - **Background graphics:** on. The template asks for exact colors with `print-color-adjust: exact`, but some browsers still respect this checkbox.
   - **Scale:** 100%.
5. Save. The suggested file name comes from the invoice, for example `Invoice INV-2026-0042 - Saffron Pixel Studio.pdf`: while the print dialog is open, the script sets the document title to the invoice title, number and business name (on `beforeprint`) and puts the page's own `<title>` back afterwards (on `afterprint`), so search engines and link previews always see the page's real title.

Long invoices flow onto more pages automatically. The table header repeats on each page, and the totals block moves to the next page instead of being split.

## Using the totals module on its own

`src/totals.js` is a plain ES module with no DOM code, so you can use it in Node or any bundler:

```js
import { computeInvoice, formatMoney } from './src/totals.js';

const result = computeInvoice({
  currency: 'USD',
  items: [{ quantity: 3, unitPrice: '19.99' }],
  taxes: [{ label: 'Sales tax', rate: 8.25 }],
});

result.subtotalMinor; // 5997
result.taxes[0].amountMinor; // 495 (8.25% of 59.97 = 4.947525 -> 4.95)
formatMoney(result.totalMinor, { currency: 'USD', locale: 'en-US' }); // "$64.92"
```

Other exports: `toMinor`, `minorToDecimalString`, `lineTotalMinor`, `percentOf`, `parseDecimal`, `roundDiv`, `currencyFractionDigits`, `formatUnitPrice`, `formatQuantity`.

## Tests

```bash
npm test
```

The tests use Node's built-in `node:test` runner (Node 18+). They cover decimal parsing, rounding edge cases (`1.005`, `2.675`, `0.1 + 0.2`), line totals with decimal quantities, discounts, multiple taxes, amount paid, validation errors, PKR and USD formatting, and the totals of both bundled examples.

## FAQ

### Is this HTML invoice template free?

Yes. It is open source under the [MIT licence](LICENSE), so you can use it for your own invoices and for client projects at no cost.

### How do I save the invoice as a PDF?

Click **Print / Save as PDF**, or press <kbd>Ctrl</kbd>+<kbd>P</kbd> (<kbd>Cmd</kbd>+<kbd>P</kbd> on a Mac), and choose **Save as PDF** as the printer. Turn off headers and footers and keep the scale at 100%; see [Printing and saving as PDF](#printing-and-saving-as-pdf).

### Can I use it for A4 and US Letter paper?

Yes. Pick A4 or Letter in the toolbar or set `"paper"` in the JSON. The sheet on screen and the printed page size both change.

### Which currencies does it support?

Any ISO 4217 currency through `Intl.NumberFormat`, for example PKR with `en-PK` or USD with `en-US`. Amounts are calculated in integer minor units, so totals have no floating point errors.

### Why does opening index.html from my disk show an error?

Browsers block ES modules and `fetch()` on `file://` URLs. Serve the folder over HTTP instead, for example with `npm start` or `python -m http.server 8080`.

### Does it write the amount in words?

No. The "Amount in words" line is left blank on purpose because the rules differ by language and currency (lakh and crore, or million and billion). Write it by hand or set `amountInWords` in the JSON.

## Browser support

Current Chrome, Edge, Firefox and Safari. Uses ES modules, `BigInt`, `<template>`, CSS custom properties and `Intl.NumberFormat`.

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem.

Built by [Asim Saleem](https://www.asimsaleem.dev).
