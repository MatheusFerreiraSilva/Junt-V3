import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateByWeights,
  clampCents,
  formatBRL,
  formatCompactBRL,
  formatPercent,
  fromCents,
  parseBRLInput,
  safeAdd,
  safeDivCents,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
  toCents,
} from './currency';

test('sanitizeNumber protects against NaN, Infinity and -0', () => {
  assert.equal(sanitizeNumber(NaN), 0);
  assert.equal(sanitizeNumber(Infinity, 100), 100);
  assert.equal(sanitizeNumber(-Infinity, 50), 50);
  assert.equal(Object.is(sanitizeNumber(-0), 0), true);
  assert.equal(Object.is(sanitizeNumber('-0'), 0), true);
  assert.equal(sanitizeNumber('42.5'), 42.5);
});

test('toCents and fromCents prevent floating-point drift', () => {
  const sumCents = safeAdd(toCents(0.1), toCents(0.2));
  assert.equal(sumCents, 30);
  assert.equal(fromCents(sumCents), 0.3);
  assert.equal(toCents(1.005), 101);
  assert.equal(toCents(1234.56), 123456);
  assert.equal(Object.is(toCents(-0), 0), true);
  assert.equal(Object.is(fromCents(-0), 0), true);
});

test('parseBRLInput handles pt-BR and numeric formats safely', () => {
  assert.equal(parseBRLInput('R$ 1.234,56'), 123456);
  assert.equal(parseBRLInput('185,40'), 18540);
  assert.equal(parseBRLInput('1200'), 120000);
  assert.equal(parseBRLInput('1.200'), 120000);
  assert.equal(parseBRLInput('1200.50'), 120050);
  assert.equal(parseBRLInput('-50,00'), -5000);
  assert.equal(parseBRLInput('- R$ 0,00'), 0);
  assert.equal(parseBRLInput(''), 0);
});

test('formatBRL and formatCompactBRL format pt-BR and never output -R$ 0,00', () => {
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(formatBRL(-5000), '-R$ 50,00');
  assert.equal(formatBRL(5000, { showSign: true }), '+R$ 50,00');
  assert.equal(formatBRL(5000, { showSymbol: false }), '50,00');
  assert.equal(formatBRL(-0), 'R$ 0,00');
  assert.equal(formatBRL(-0.4), 'R$ 0,00');
  assert.equal(formatBRL(0.49), 'R$ 0,00');
  assert.equal(formatBRL(NaN), 'R$ 0,00');

  assert.equal(formatCompactBRL(1_240_000), 'R$ 12,4 mil');
  assert.equal(formatCompactBRL(120_000_000), 'R$ 1,2 mi');
  assert.equal(formatCompactBRL(-500_000), '-R$ 5 mil');
});

test('formatPercent formats pt-BR with decimal comma', () => {
  assert.equal(formatPercent(24.5), '24,5%');
  assert.equal(formatPercent(-0), '0,0%');
  assert.equal(formatPercent(NaN, 2), '0,00%');
});

test('safe arithmetic operations protect invariants', () => {
  assert.equal(safeAdd(100, 250, NaN, -50), 300);
  assert.equal(safeSub(500, 200), 300);
  assert.equal(safeMulPercent(100000, 0.06), 6000);
  assert.equal(safeDivCents(10000, 0), 0);
  assert.equal(safeDivCents(10000, 3), 3333);
  assert.equal(clampCents(500, 100, 300), 300);
  assert.equal(clampCents(50, 100, 300), 100);
});

test('splitInstallmentCents and allocateByWeights conserve every cent', () => {
  const parts = splitInstallmentCents(10000, 3);
  assert.deepEqual(parts, [3334, 3333, 3333]);
  assert.equal(
    parts.reduce((a, b) => a + b, 0),
    10000,
  );

  const alloc = allocateByWeights(10000, [1, 1, 1]);
  assert.deepEqual(alloc, [3334, 3333, 3333]);
  assert.equal(
    alloc.reduce((a, b) => a + b, 0),
    10000,
  );

  const weighted = allocateByWeights(10001, [0.55, 0.45]);
  assert.equal(
    weighted.reduce((a, b) => a + b, 0),
    10001,
  );
  assert.deepEqual(weighted, [5501, 4500]);
});
