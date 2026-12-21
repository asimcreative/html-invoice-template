import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { formatDate, invoiceFileTitle } from '../src/invoice.js';

async function readJson(relativePath) {
  return JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8'));
}

describe('invoiceFileTitle (used as the PDF file name while printing)', () => {
  test('builds the title from the bundled examples', async () => {
    assert.equal(invoiceFileTitle(await readJson('../invoice.json')), 'Invoice INV-2026-0042 - Saffron Pixel Studio');
    assert.equal(invoiceFileTitle(await readJson('../examples/usd-invoice.json')), 'Invoice NW-1087 - Lantern Lane Digital');
  });

  test('falls back to "Invoice" and skips missing parts', () => {
    assert.equal(invoiceFileTitle({}), 'Invoice');
    assert.equal(invoiceFileTitle({ invoice: { title: 'Quotation', number: 'Q-7' } }), 'Quotation Q-7');
    assert.equal(invoiceFileTitle({ from: { name: 'Studio' } }), 'Invoice - Studio');
  });
});

describe('formatDate', () => {
  test('formats a calendar date for the locale', () => {
    assert.equal(formatDate('2026-12-16', 'en-US'), 'Dec 16, 2026');
    assert.equal(formatDate('2028-02-29', 'en-US'), 'Feb 29, 2028');
  });

  test('shows a day that does not exist as typed instead of another date', () => {
    for (const value of ['2026-02-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-04-00']) {
      assert.equal(formatDate(value, 'en-US'), value);
    }
  });

  test('keeps other text and treats missing values as empty', () => {
    assert.equal(formatDate('On receipt', 'en-US'), 'On receipt');
    assert.equal(formatDate(undefined, 'en-US'), '');
    assert.equal(formatDate('', 'en-US'), '');
  });
});
