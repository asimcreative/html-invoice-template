import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { invoiceFileTitle } from '../src/invoice.js';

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
