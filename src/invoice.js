/**
 * Fills the invoice markup from a JSON object.
 *
 * The HTML stays in your hands: this script only looks for data-* hooks.
 *   data-field="invoice.number"       text content from that path
 *   data-format="date"                format an ISO date (YYYY-MM-DD) for the locale
 *   data-lines="from.addressLines"    one <span> per array item
 *   data-optional="invoice.reference" hide this element when the path is empty
 *   data-items + <template data-item-template>   line item rows
 *   data-taxes + <template data-tax-template>    one row per tax
 *   data-total="subtotal|discount|taxTotal|total|paid|balanceDue"
 *   data-row="discount|paid|balanceDue"          hidden when not needed
 *
 * All text is written with textContent, never innerHTML.
 */

import { computeInvoice, formatMoney, formatUnitPrice, formatQuantity } from './totals.js';

const PAGE_RULES = {
  a4: '@page { size: A4; margin: 14mm 15mm 16mm; }',
  letter: '@page { size: letter; margin: 0.55in 0.6in 0.65in; }',
};

let printTitle = '';
let titleBeforePrint = null;

function get(object, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function isEmpty(value) {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Formats YYYY-MM-DD for the locale. Any other text, and a day that does not exist, is returned as typed. */
export function formatDate(value, locale) {
  if (isEmpty(value)) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) return String(value);
  // Treat YYYY-MM-DD as a calendar date, not a moment in the viewer's time zone.
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  // Date.UTC turns 2026-02-31 into 3 March; show the typo instead of a wrong date.
  if (date.toISOString().slice(0, 10) !== match[0]) return match[0];
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function formatRate(rate, locale) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(String(rate));
}

/**
 * Renders the invoice into `root` and returns the computed totals.
 * @param {HTMLElement} root element that contains the invoice markup
 * @param {object} data invoice data (see invoice.json)
 */
export function renderInvoice(root, data) {
  const result = computeInvoice(data);
  const locale = data.locale || 'en-US';
  const moneyOptions = {
    currency: result.currency,
    locale,
    fractionDigits: result.fractionDigits,
    currencyDisplay: data.currencyDisplay || 'symbol',
  };
  const money = (minor) => formatMoney(minor, moneyOptions);

  root.querySelectorAll('[data-field]').forEach((el) => {
    const value = get(data, el.dataset.field);
    el.textContent = el.dataset.format === 'date' ? formatDate(value, locale) : (value ?? '');
  });

  root.querySelectorAll('[data-lines]').forEach((el) => {
    const lines = get(data, el.dataset.lines);
    el.replaceChildren(
      ...(Array.isArray(lines) ? lines : []).map((line) => {
        const span = document.createElement('span');
        span.textContent = line;
        return span;
      }),
    );
  });

  root.querySelectorAll('[data-optional]').forEach((el) => {
    el.hidden = isEmpty(get(data, el.dataset.optional));
  });

  // Logo (optional): from.logo is an image URL, relative to the page.
  const logo = root.querySelector('[data-logo]');
  if (logo) {
    const src = get(data, 'from.logo');
    logo.hidden = isEmpty(src);
    if (src) {
      logo.src = src;
      logo.alt = get(data, 'from.name') || '';
    }
  }

  // Line items
  const tbody = root.querySelector('[data-items]');
  const itemTemplate = root.querySelector('template[data-item-template]');
  if (tbody && itemTemplate) {
    tbody.replaceChildren(
      ...result.items.map((item, index) => {
        const row = itemTemplate.content.firstElementChild.cloneNode(true);
        const set = (name, value) => {
          const el = row.querySelector(`[data-item="${name}"]`);
          if (el) el.textContent = value ?? '';
          return el;
        };
        set('index', String(index + 1));
        set('description', item.description);
        const details = set('details', item.details);
        if (details) details.hidden = isEmpty(item.details);
        set('quantity', formatQuantity(item.quantity ?? 1, locale));
        const unit = set('unit', item.unit);
        if (unit) unit.hidden = isEmpty(item.unit);
        set('unitPrice', formatUnitPrice(item.unitPrice, moneyOptions));
        set('lineTotal', money(item.lineTotalMinor));
        return row;
      }),
    );
    // Copy each column heading to its cells (data-label), so the phone layout,
    // which stacks the cells of a row, can label the numbers.
    const headings = tbody.closest('table')?.tHead?.rows[0]?.cells;
    if (headings) {
      for (const row of tbody.rows) {
        for (const cell of row.cells) {
          const heading = headings[cell.cellIndex];
          if (heading) cell.dataset.label = heading.textContent.trim();
        }
      }
    }
  }

  // Taxes
  const taxBody = root.querySelector('[data-taxes]');
  const taxTemplate = root.querySelector('template[data-tax-template]');
  if (taxBody && taxTemplate) {
    taxBody.replaceChildren(
      ...result.taxes.map((tax) => {
        const row = taxTemplate.content.firstElementChild.cloneNode(true);
        row.querySelector('[data-tax="label"]').textContent = `${tax.label} (${formatRate(tax.rate, locale)}%)`;
        row.querySelector('[data-tax="amount"]').textContent = money(tax.amountMinor);
        return row;
      }),
    );
  }

  // Totals
  const totals = {
    subtotal: result.subtotalMinor,
    discount: -result.discountMinor,
    taxTotal: result.taxTotalMinor,
    total: result.totalMinor,
    paid: -result.paidMinor,
    balanceDue: result.balanceDueMinor,
  };
  root.querySelectorAll('[data-total]').forEach((el) => {
    const key = el.dataset.total;
    if (key in totals) el.textContent = money(totals[key]);
  });

  const discountLabel = root.querySelector('[data-discount-label]');
  if (discountLabel && data.discount) {
    const label = data.discount.label || 'Discount';
    discountLabel.textContent =
      data.discount.type === 'percent' ? `${label} (${formatRate(data.discount.value, locale)}%)` : label;
  }

  const rows = {
    discount: result.discountMinor !== 0,
    paid: result.paidMinor !== 0,
    balanceDue: result.paidMinor !== 0,
  };
  root.querySelectorAll('[data-row]').forEach((el) => {
    const key = el.dataset.row;
    if (key in rows) el.hidden = !rows[key];
  });

  // Brand color (any valid CSS color)
  const accent = get(data, 'brand.accent');
  if (accent && CSS.supports('color', accent)) {
    document.documentElement.style.setProperty('--inv-accent', accent);
  }

  // Used as the document title only while printing (see usePrintTitle).
  printTitle = invoiceFileTitle(data);
  document.documentElement.lang = locale;

  return result;
}

/**
 * The title used while printing, e.g. "Invoice INV-2026-0042 - Saffron Pixel Studio".
 * Browsers suggest the document title as the file name when saving a PDF.
 * @param {object} data invoice JSON
 * @returns {string}
 */
export function invoiceFileTitle(data) {
  const number = get(data, 'invoice.number');
  const from = get(data, 'from.name');
  return [get(data, 'invoice.title') || 'Invoice', number, from && `- ${from}`].filter(Boolean).join(' ');
}

/**
 * Keeps the page's own <title> (used by search engines and link previews) on screen,
 * and swaps in the invoice title only between `beforeprint` and `afterprint`.
 */
function usePrintTitle() {
  window.addEventListener('beforeprint', () => {
    if (!printTitle || titleBeforePrint !== null) return;
    titleBeforePrint = document.title;
    document.title = printTitle;
  });
  window.addEventListener('afterprint', () => {
    if (titleBeforePrint === null) return;
    document.title = titleBeforePrint;
    titleBeforePrint = null;
  });
}

/**
 * Switches between A4 and US Letter, both on screen and for printing.
 * @param {'A4'|'Letter'|string} size
 */
export function setPaper(size) {
  const key = String(size || 'A4').toLowerCase() === 'letter' ? 'letter' : 'a4';
  document.documentElement.dataset.paper = key;
  let style = document.getElementById('invoice-page-rule');
  if (!style) {
    style = document.createElement('style');
    style.id = 'invoice-page-rule';
    document.head.append(style);
  }
  style.textContent = PAGE_RULES[key];
  const select = document.querySelector('[data-paper-select]');
  if (select) select.value = key === 'letter' ? 'Letter' : 'A4';
  return key;
}

/**
 * Loads JSON from `dataUrl`, renders it and wires up the toolbar.
 * @param {{ dataUrl: string, root?: HTMLElement }} options
 */
export async function mount({ dataUrl, root = document.querySelector('[data-invoice]') }) {
  const status = document.querySelector('[data-status]');
  try {
    const response = await fetch(dataUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error(`could not load ${dataUrl} (HTTP ${response.status})`);
    const data = await response.json();
    renderInvoice(root, data);
    setPaper(data.paper);
    root.hidden = false;
    if (status) status.hidden = true;
  } catch (error) {
    if (status) {
      status.hidden = false;
      status.classList.add('is-error');
      status.textContent = `The invoice could not be rendered: ${error.message}`;
    }
    throw error;
  }

  usePrintTitle();

  const select = document.querySelector('[data-paper-select]');
  if (select) select.addEventListener('change', () => setPaper(select.value));

  const printButton = document.querySelector('[data-print]');
  if (printButton) printButton.addEventListener('click', () => window.print());
}
