import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  parseDecimal,
  roundDiv,
  toMinor,
  minorToDecimalString,
  currencyFractionDigits,
  lineTotalMinor,
  percentOf,
  computeInvoice,
  formatMoney,
  formatUnitPrice,
  formatQuantity,
} from '../src/totals.js';

// Intl may use a no-break space between symbol and number; compare with plain spaces.
const plain = (text) => text.replace(/[  ]/g, ' ');

async function readJson(relativePath) {
  return JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8'));
}

describe('parseDecimal', () => {
  test('parses strings and numbers without floating point', () => {
    assert.deepEqual(parseDecimal('1499.50'), { digits: 149950n, scale: 2 });
    assert.deepEqual(parseDecimal(0.1), { digits: 1n, scale: 1 });
    assert.deepEqual(parseDecimal('-2.5'), { digits: -25n, scale: 1 });
    assert.deepEqual(parseDecimal('.5'), { digits: 5n, scale: 1 });
    assert.deepEqual(parseDecimal('1e3'), { digits: 1000n, scale: 0 });
    assert.deepEqual(parseDecimal('1.5e-2'), { digits: 15n, scale: 3 });
    assert.deepEqual(parseDecimal(' 007 '), { digits: 7n, scale: 0 });
  });

  test('rejects ambiguous or invalid input', () => {
    assert.throws(() => parseDecimal('1,500'), TypeError);
    assert.throws(() => parseDecimal('abc'), TypeError);
    assert.throws(() => parseDecimal(''), TypeError);
    assert.throws(() => parseDecimal('.'), TypeError);
    assert.throws(() => parseDecimal(Number.NaN), TypeError);
    assert.throws(() => parseDecimal(Infinity), TypeError);
    assert.throws(() => parseDecimal(null), TypeError);
  });

  test('rejects an exponent so large that computing it would freeze the page', () => {
    const started = Date.now();
    for (const text of ['1e999999999', '1e-999999999', '5E+1001', '1e99999999999999999999']) {
      assert.throws(() => parseDecimal(text), /^RangeError: Invalid decimal value: ".*" \(exponent must be between -1000 and 1000\)$/, text);
    }
    assert.throws(() => computeInvoice({ currency: 'USD', items: [{ unitPrice: '1e999999999' }] }), /^RangeError: items\[0\]\.unitPrice: Invalid decimal value/);
    assert.ok(Date.now() - started < 2000, 'fails straight away');
    assert.deepEqual(parseDecimal('1e1000'), { digits: 10n ** 1000n, scale: 0 });
  });
});

describe('rounding', () => {
  test('roundDiv rounds half away from zero', () => {
    assert.equal(roundDiv(5n, 2n), 3n);
    assert.equal(roundDiv(-5n, 2n), -3n);
    assert.equal(roundDiv(4n, 3n), 1n);
    assert.equal(roundDiv(-4n, 3n), -1n);
    assert.equal(roundDiv(10n, 5n), 2n);
    assert.throws(() => roundDiv(1n, 0n), RangeError);
  });

  test('toMinor avoids classic float traps', () => {
    // Math.round(1.005 * 100) === 100 because 1.005 * 100 === 100.49999999999999
    assert.equal(toMinor(1.005, 2), 101);
    assert.equal(toMinor('2.675', 2), 268);
    assert.equal(toMinor('0.005', 2), 1);
    assert.equal(toMinor('0.004', 2), 0);
    assert.equal(toMinor('-0.005', 2), -1);
    assert.equal(toMinor('1499.5', 0), 1500);
    assert.equal(toMinor('12.3456', 3), 12346);
  });

  test('minorToDecimalString is exact', () => {
    assert.equal(minorToDecimalString(5, 2), '0.05');
    assert.equal(minorToDecimalString(-5, 2), '-0.05');
    assert.equal(minorToDecimalString(123456, 2), '1234.56');
    assert.equal(minorToDecimalString(123, 0), '123');
    assert.equal(minorToDecimalString(1, 3), '0.001');
  });

  test('fraction digits must be sensible', () => {
    assert.throws(() => toMinor('1', -1), RangeError);
    assert.throws(() => toMinor('1', 2.5), RangeError);
    assert.throws(() => toMinor('1', 7), RangeError);
  });
});

describe('currencyFractionDigits', () => {
  test('follows Intl for common currencies', () => {
    assert.equal(currencyFractionDigits('USD'), 2);
    assert.equal(currencyFractionDigits('JPY'), 0);
    assert.equal(currencyFractionDigits('KWD'), 3);
  });

  test('throws for invalid codes', () => {
    assert.throws(() => currencyFractionDigits('US'), RangeError);
  });
});

describe('line totals and percentages', () => {
  test('quantity x unit price is rounded once', () => {
    assert.equal(lineTotalMinor(3, '19.99', 2), 5997);
    assert.equal(lineTotalMinor('1.5', '2500', 2), 375000);
    assert.equal(lineTotalMinor('0.333', '100', 2), 3330);
    // Unit price with more decimals than the currency: 1000 x 0.125 = 125.00 exactly.
    assert.equal(lineTotalMinor(1000, '0.125', 2), 12500);
    assert.equal(lineTotalMinor(1, '0.125', 2), 13);
    assert.equal(lineTotalMinor(-1, '50', 2), -5000);
  });

  test('0.1 + 0.2 adds up to 0.30', () => {
    const result = computeInvoice({
      currency: 'USD',
      items: [{ unitPrice: 0.1 }, { unitPrice: 0.2 }],
    });
    assert.equal(result.subtotalMinor, 30);
    assert.equal(result.totalMinor, 30);
  });

  test('percentOf rounds half away from zero', () => {
    assert.equal(percentOf(99999, 10), 10000); // 9999.9 -> 10000
    assert.equal(percentOf(1000, '7.5'), 75);
    assert.equal(percentOf(333, '33.3333'), 111);
    assert.equal(percentOf(0, 16), 0);
  });
});

describe('computeInvoice', () => {
  const base = {
    currency: 'USD',
    items: [
      { description: 'Design', quantity: 10, unitPrice: '80.00' },
      { description: 'Development', quantity: 2, unitPrice: '100.00' },
    ],
  };

  test('subtotal without discount or tax', () => {
    const r = computeInvoice(base);
    assert.equal(r.fractionDigits, 2);
    assert.deepEqual(r.items.map((i) => i.lineTotalMinor), [80000, 20000]);
    assert.equal(r.subtotalMinor, 100000);
    assert.equal(r.discountMinor, 0);
    assert.equal(r.taxTotalMinor, 0);
    assert.equal(r.totalMinor, 100000);
    assert.equal(r.balanceDueMinor, 100000);
  });

  test('quantity defaults to 1', () => {
    const r = computeInvoice({ currency: 'USD', items: [{ unitPrice: '49.99' }] });
    assert.equal(r.subtotalMinor, 4999);
  });

  test('percentage discount is applied before tax', () => {
    const r = computeInvoice({
      ...base,
      discount: { type: 'percent', value: 10 },
      taxes: [{ label: 'Sales tax', rate: 16 }],
    });
    assert.equal(r.discountMinor, 10000);
    assert.equal(r.taxableMinor, 90000);
    assert.equal(r.taxes[0].amountMinor, 14400);
    assert.equal(r.totalMinor, 104400);
  });

  test('fixed discount is capped at the subtotal', () => {
    const r = computeInvoice({ ...base, discount: { type: 'amount', value: '5000' } });
    assert.equal(r.discountMinor, 100000);
    assert.equal(r.totalMinor, 0);
  });

  test('multiple taxes use the same base and are not compounded', () => {
    const r = computeInvoice({
      ...base,
      taxes: [
        { label: 'Tax A', rate: 5 },
        { label: 'Tax B', rate: '2.5' },
      ],
    });
    assert.deepEqual(r.taxes.map((t) => t.amountMinor), [5000, 2500]);
    assert.equal(r.taxTotalMinor, 7500);
    assert.equal(r.totalMinor, 107500);
  });

  test('amount paid reduces the balance due', () => {
    const r = computeInvoice({ ...base, paid: '250.50' });
    assert.equal(r.paidMinor, 25050);
    assert.equal(r.balanceDueMinor, 74950);
  });

  test('fractionDigits overrides the currency default', () => {
    const items = [{ quantity: 1, unitPrice: '1499.50' }];
    assert.equal(computeInvoice({ currency: 'PKR', fractionDigits: 0, items }).totalMinor, 1500);
    assert.equal(computeInvoice({ currency: 'PKR', fractionDigits: 2, items }).totalMinor, 149950);
  });

  test('currency code is normalised to upper case', () => {
    assert.equal(computeInvoice({ currency: 'usd', items: [] }).currency, 'USD');
  });

  test('rejects invalid input with clear errors', () => {
    assert.throws(() => computeInvoice(null), TypeError);
    assert.throws(() => computeInvoice({ currency: 'Rs', items: [] }), TypeError);
    assert.throws(() => computeInvoice({ currency: 'USD' }), TypeError);
    assert.throws(() => computeInvoice({ currency: 'USD', items: [{ quantity: 1 }] }), /items\[0\] needs a unitPrice/);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'percent', value: 120 } }), RangeError);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'percent', value: -5 } }), RangeError);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'amount', value: '-1' } }), RangeError);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'coupon', value: 5 } }), TypeError);
    assert.throws(() => computeInvoice({ ...base, taxes: [{ rate: -1 }] }), RangeError);
    assert.throws(() => computeInvoice({ ...base, taxes: [{ label: 'No rate' }] }), TypeError);
    assert.throws(() => computeInvoice({ ...base, paid: '-100' }), /Amount paid cannot be negative/);
    // A negative amount that rounds to zero is not an error.
    assert.equal(computeInvoice({ ...base, paid: '-0.001' }).paidMinor, 0);
  });

  test('errors name the value that is wrong', () => {
    const items = [{ unitPrice: '10' }, { unitPrice: '1,500' }];
    assert.throws(() => computeInvoice({ currency: 'USD', items }), /^TypeError: items\[1\]\.unitPrice: Invalid decimal value: "1,500"/);
    assert.throws(() => computeInvoice({ currency: 'USD', items: [{ quantity: '2 hours', unitPrice: 5 }] }), /^TypeError: items\[0\]\.quantity: Invalid decimal value: "2 hours"/);
    assert.throws(() => computeInvoice({ currency: 'USD', items: [{ unitPrice: '1e20' }] }), /^RangeError: items\[0\]: Amount is too large/);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'percent', value: '5%' } }), /^TypeError: discount\.value: Invalid decimal value: "5%"/);
    assert.throws(() => computeInvoice({ ...base, discount: { type: 'amount' } }), /^TypeError: discount\.value: Expected a number/);
    assert.throws(() => computeInvoice({ ...base, taxes: [{ rate: 5 }, { rate: '13%' }] }), /^TypeError: taxes\[1\]\.rate: Invalid decimal value: "13%"/);
    assert.throws(() => computeInvoice({ ...base, paid: 'Rs 500' }), /^TypeError: paid: Invalid decimal value: "Rs 500"/);
  });

  test('does not mutate the input', () => {
    const input = structuredClone(base);
    computeInvoice(input);
    assert.deepEqual(input, base);
  });
});

describe('formatting', () => {
  test('USD with en-US', () => {
    assert.equal(formatMoney(123456, { currency: 'USD', locale: 'en-US' }), '$1,234.56');
    assert.equal(formatMoney(-500, { currency: 'USD', locale: 'en-US' }), '-$5.00');
    assert.equal(formatMoney(0, { currency: 'USD', locale: 'en-US' }), '$0.00');
  });

  test('PKR with en-PK', () => {
    assert.equal(plain(formatMoney(46106771, { currency: 'PKR', locale: 'en-PK', fractionDigits: 2 })), 'Rs 461,067.71');
    assert.equal(plain(formatMoney(150000, { currency: 'PKR', locale: 'en-PK', fractionDigits: 0 })), 'Rs 150,000');
  });

  test('currency code display', () => {
    assert.equal(plain(formatMoney(123456, { currency: 'USD', locale: 'en-US', currencyDisplay: 'code' })), 'USD 1,234.56');
  });

  test('unit prices keep extra precision, quantities are localised', () => {
    assert.equal(formatUnitPrice('0.125', { currency: 'USD', locale: 'en-US' }), '$0.125');
    assert.equal(formatUnitPrice('19.9', { currency: 'USD', locale: 'en-US' }), '$19.90');
    assert.equal(formatQuantity('1.5', 'en-US'), '1.5');
    assert.equal(formatQuantity(1000, 'en-US'), '1,000');
  });
});

describe('bundled examples', () => {
  test('invoice.json (PKR, en-PK)', async () => {
    const r = computeInvoice(await readJson('../invoice.json'));
    assert.equal(r.currency, 'PKR');
    assert.equal(r.subtotalMinor, 42949950); // Rs 429,499.50
    assert.equal(r.discountMinor, 2147498); // 5% = 21,474.975 -> 21,474.98
    assert.equal(r.taxableMinor, 40802452);
    assert.equal(r.taxes[0].amountMinor, 5304319); // 13% = 53,043.1876 -> 53,043.19
    assert.equal(r.totalMinor, 46106771); // Rs 461,067.71
    assert.equal(r.balanceDueMinor, 26106771); // after Rs 200,000 advance
  });

  test('examples/usd-invoice.json (USD, en-US, long table)', async () => {
    const data = await readJson('../examples/usd-invoice.json');
    const r = computeInvoice(data);
    assert.ok(data.items.length >= 25, 'the long example should span more than one page');
    assert.equal(r.subtotalMinor, 1711870); // $17,118.70
    assert.equal(r.discountMinor, 50000);
    assert.equal(r.taxTotalMinor, 0);
    assert.equal(r.totalMinor, 1661870);
    assert.equal(r.balanceDueMinor, 1361870);
    assert.equal(formatMoney(r.totalMinor, { currency: 'USD', locale: data.locale }), '$16,618.70');
  });
});
