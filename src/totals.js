/**
 * Invoice totals with exact money maths.
 *
 * Every amount is converted to integer minor units (paisa, cents, fils) and
 * all arithmetic is done on BigInt, so results never suffer from floating
 * point drift such as 0.1 + 0.2 = 0.30000000000000004 or 2.675 * 100 = 267.49999.
 *
 * Rounding rule: half away from zero ("commercial rounding"), applied once per
 * line total, once for a percentage discount and once per tax.
 *
 * Zero dependencies. Works in browsers (as an ES module) and in Node.js.
 */

const TEN = 10n;
const MAX_EXPONENT = 1000;

/**
 * Parses a decimal number without going through floating point.
 * Accepts numbers (1499.5) and plain numeric strings ("1499.50", "-2", "1e3").
 * Thousands separators are rejected on purpose: "1,500" means different
 * things in different locales.
 *
 * @param {number|string|bigint} value
 * @returns {{ digits: bigint, scale: number }} value = digits / 10^scale
 */
export function parseDecimal(value) {
  if (typeof value === 'bigint') return { digits: value, scale: 0 };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`Expected a finite number, got ${value}`);
    value = String(value);
  }
  if (typeof value !== 'string') {
    throw new TypeError(`Expected a number or numeric string, got ${value === null ? 'null' : typeof value}`);
  }
  const text = value.trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match || (match[2] === '' && (match[3] ?? '') === '')) {
    throw new TypeError(`Invalid decimal value: "${value}" (use digits and an optional "." only)`);
  }
  const [, sign, intPart, fracPart = '', exponent] = match;
  // 10n ** 999999999n would block the page for over a minute. No real amount needs more than this.
  if (exponent && Math.abs(Number.parseInt(exponent, 10)) > MAX_EXPONENT) {
    throw new RangeError(`Invalid decimal value: "${value}" (exponent must be between -${MAX_EXPONENT} and ${MAX_EXPONENT})`);
  }
  let digits = BigInt((intPart + fracPart).replace(/^0+(?=\d)/, '') || '0');
  let scale = fracPart.length - (exponent ? Number.parseInt(exponent, 10) : 0);
  if (scale < 0) {
    digits *= TEN ** BigInt(-scale);
    scale = 0;
  }
  return { digits: sign === '-' ? -digits : digits, scale };
}

/**
 * Integer division rounded half away from zero. `divisor` must be positive.
 * @param {bigint} dividend
 * @param {bigint} divisor
 * @returns {bigint}
 */
export function roundDiv(dividend, divisor) {
  if (divisor <= 0n) throw new RangeError('divisor must be positive');
  const quotient = dividend / divisor; // BigInt division truncates toward zero
  const remainder = dividend % divisor;
  if (remainder === 0n) return quotient;
  const twice = (remainder < 0n ? -remainder : remainder) * 2n;
  if (twice < divisor) return quotient;
  return dividend < 0n ? quotient - 1n : quotient + 1n;
}

/** Changes the scale of a decimal, rounding when precision is dropped. */
function rescale(digits, fromScale, toScale) {
  if (toScale >= fromScale) return digits * TEN ** BigInt(toScale - fromScale);
  return roundDiv(digits, TEN ** BigInt(fromScale - toScale));
}

function toSafeNumber(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError('Amount is too large to handle safely');
  return number;
}

function assertFractionDigits(fractionDigits) {
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    throw new RangeError(`fractionDigits must be an integer from 0 to 6, got ${fractionDigits}`);
  }
}

/**
 * Converts a major-unit amount ("1499.50") to integer minor units.
 * @param {number|string} value
 * @param {number} fractionDigits e.g. 2 for USD, 0 for JPY, 3 for KWD
 * @returns {number}
 */
export function toMinor(value, fractionDigits) {
  assertFractionDigits(fractionDigits);
  const { digits, scale } = parseDecimal(value);
  return toSafeNumber(rescale(digits, scale, fractionDigits));
}

/**
 * Converts integer minor units back to an exact decimal string ("1499.50").
 * @param {number|bigint} minor
 * @param {number} fractionDigits
 * @returns {string}
 */
export function minorToDecimalString(minor, fractionDigits) {
  assertFractionDigits(fractionDigits);
  const big = BigInt(minor);
  const negative = big < 0n;
  const digits = (negative ? -big : big).toString();
  if (fractionDigits === 0) return (negative ? '-' : '') + digits;
  const padded = digits.padStart(fractionDigits + 1, '0');
  return `${negative ? '-' : ''}${padded.slice(0, -fractionDigits)}.${padded.slice(-fractionDigits)}`;
}

/**
 * Default number of decimals for a currency, as reported by Intl
 * (USD 2, JPY 0, KWD 3). Override it with `fractionDigits` in the invoice
 * data when your invoices use a different convention.
 * @param {string} currency ISO 4217 code
 * @returns {number}
 */
export function currencyFractionDigits(currency) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
}

/**
 * quantity x unit price, rounded once to minor units.
 * The unit price may have more decimals than the currency (e.g. 0.125).
 * @param {number|string} quantity
 * @param {number|string} unitPrice major units
 * @param {number} fractionDigits
 * @returns {number} minor units
 */
export function lineTotalMinor(quantity, unitPrice, fractionDigits) {
  assertFractionDigits(fractionDigits);
  const q = parseDecimal(quantity);
  const u = parseDecimal(unitPrice);
  return toSafeNumber(rescale(q.digits * u.digits, q.scale + u.scale, fractionDigits));
}

/**
 * rate% of an amount in minor units, rounded half away from zero.
 * @param {number} baseMinor
 * @param {number|string} rate e.g. 16 or "7.5"
 * @returns {number}
 */
export function percentOf(baseMinor, rate) {
  const r = parseDecimal(rate);
  return toSafeNumber(roundDiv(BigInt(baseMinor) * r.digits, 100n * TEN ** BigInt(r.scale)));
}

function assertPercent(rate, what, { max = Infinity } = {}) {
  const { digits, scale } = parseDecimal(rate);
  if (digits < 0n) throw new RangeError(`${what} cannot be negative`);
  if (max !== Infinity && digits > BigInt(max) * TEN ** BigInt(scale)) {
    throw new RangeError(`${what} cannot be more than ${max}%`);
  }
}

/** Runs a calculation and puts the JSON path of the bad value in front of any error. */
function at(path, calculate) {
  try {
    return calculate();
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) error.message = `${path}: ${error.message}`;
    throw error;
  }
}

/**
 * Computes every amount on an invoice.
 *
 * @param {object} data
 * @param {string} data.currency ISO 4217 code, e.g. "PKR" or "USD"
 * @param {number} [data.fractionDigits] defaults to currencyFractionDigits(currency)
 * @param {Array<{quantity?: number|string, unitPrice: number|string}>} data.items
 * @param {{type: 'percent'|'amount', value: number|string, label?: string}} [data.discount]
 *        Applied to the subtotal, before tax. Capped at the subtotal.
 * @param {Array<{label?: string, rate: number|string}>} [data.taxes]
 *        Each tax is a percentage of (subtotal - discount). Taxes are not compounded.
 * @param {number|string} [data.paid] amount already received, zero or more
 * @returns {{
 *   currency: string, fractionDigits: number,
 *   items: Array<object & {lineTotalMinor: number}>,
 *   subtotalMinor: number, discountMinor: number, taxableMinor: number,
 *   taxes: Array<{label: string, rate: number|string, amountMinor: number}>,
 *   taxTotalMinor: number, totalMinor: number, paidMinor: number, balanceDueMinor: number
 * }}
 */
export function computeInvoice(data) {
  if (!data || typeof data !== 'object') throw new TypeError('Invoice data must be an object');

  const currency = String(data.currency ?? '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError('currency must be a 3-letter ISO 4217 code, e.g. "PKR" or "USD"');
  }
  const fractionDigits = data.fractionDigits ?? currencyFractionDigits(currency);
  assertFractionDigits(fractionDigits);

  if (!Array.isArray(data.items)) throw new TypeError('items must be an array');
  const items = data.items.map((item, index) => {
    if (!item || item.unitPrice === undefined) {
      throw new TypeError(`items[${index}] needs a unitPrice`);
    }
    const quantity = item.quantity ?? 1;
    at(`items[${index}].quantity`, () => parseDecimal(quantity));
    at(`items[${index}].unitPrice`, () => parseDecimal(item.unitPrice));
    return { ...item, lineTotalMinor: at(`items[${index}]`, () => lineTotalMinor(quantity, item.unitPrice, fractionDigits)) };
  });

  const subtotalMinor = items.reduce((sum, item) => sum + item.lineTotalMinor, 0);

  let discountMinor = 0;
  if (data.discount) {
    const { type, value } = data.discount;
    if (type === 'percent' || type === 'amount') at('discount.value', () => parseDecimal(value));
    if (type === 'percent') {
      assertPercent(value, 'Discount percentage', { max: 100 });
      discountMinor = percentOf(subtotalMinor, value);
    } else if (type === 'amount') {
      discountMinor = toMinor(value, fractionDigits);
      if (discountMinor < 0) throw new RangeError('Discount amount cannot be negative');
    } else {
      throw new TypeError('discount.type must be "percent" or "amount"');
    }
    discountMinor = Math.min(discountMinor, Math.max(subtotalMinor, 0));
  }

  const taxableMinor = subtotalMinor - discountMinor;

  const taxes = (data.taxes ?? []).map((tax, index) => {
    if (!tax || tax.rate === undefined) throw new TypeError(`taxes[${index}] needs a rate`);
    at(`taxes[${index}].rate`, () => parseDecimal(tax.rate));
    assertPercent(tax.rate, `taxes[${index}].rate`);
    return { label: tax.label ?? 'Tax', rate: tax.rate, amountMinor: percentOf(taxableMinor, tax.rate) };
  });
  const taxTotalMinor = taxes.reduce((sum, tax) => sum + tax.amountMinor, 0);

  const totalMinor = taxableMinor + taxTotalMinor;
  const paidMinor = data.paid === undefined || data.paid === null ? 0 : at('paid', () => toMinor(data.paid, fractionDigits));
  if (paidMinor < 0) throw new RangeError('Amount paid cannot be negative');
  const balanceDueMinor = totalMinor - paidMinor;

  for (const amount of [subtotalMinor, totalMinor, balanceDueMinor]) toSafeNumber(amount);

  return {
    currency,
    fractionDigits,
    items,
    subtotalMinor,
    discountMinor,
    taxableMinor,
    taxes,
    taxTotalMinor,
    totalMinor,
    paidMinor,
    balanceDueMinor,
  };
}

/**
 * Formats minor units as money with Intl.NumberFormat.
 * The exact decimal string is passed to Intl, so no float conversion happens.
 *
 * @param {number} minor
 * @param {{ currency: string, locale?: string, fractionDigits?: number, currencyDisplay?: string }} options
 * @returns {string} e.g. "$1,234.56" (en-US, USD) or "Rs 1,234.56" (en-PK, PKR)
 */
export function formatMoney(minor, { currency, locale = 'en-US', fractionDigits, currencyDisplay = 'symbol' }) {
  const digits = fractionDigits ?? currencyFractionDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(minorToDecimalString(minor, digits));
}

/**
 * Formats a unit price as given (it may carry more decimals than the currency).
 * @param {number|string} value major units
 * @param {{ currency: string, locale?: string, fractionDigits?: number, currencyDisplay?: string }} options
 * @returns {string}
 */
export function formatUnitPrice(value, { currency, locale = 'en-US', fractionDigits, currencyDisplay = 'symbol' }) {
  const digits = fractionDigits ?? currencyFractionDigits(currency);
  const { scale } = parseDecimal(value);
  const extra = Math.min(Math.max(scale, digits), 6);
  const minor = toMinor(value, extra);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay,
    minimumFractionDigits: digits,
    maximumFractionDigits: extra,
  }).format(minorToDecimalString(minor, extra));
}

/**
 * Formats a quantity (up to 3 decimals) for the locale.
 * @param {number|string} value
 * @param {string} [locale]
 * @returns {string}
 */
export function formatQuantity(value, locale = 'en-US') {
  const { digits, scale } = parseDecimal(value);
  const shown = Math.min(scale, 3);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(
    minorToDecimalString(rescale(digits, scale, shown), shown),
  );
}
