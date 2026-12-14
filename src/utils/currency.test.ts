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

export interface CurrencySelfTestReport {
  passed: boolean;
  results: string[];
}

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Currency SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

export function runCurrencySelfTests(): CurrencySelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (condition: boolean, label: string): void => {
    if (!assertCondition(condition, label, results)) {
      allPassed = false;
    }
  };

  // 1. sanitizeNumber protects against NaN, Infinity and -0
  check(
    sanitizeNumber(Number.NaN) === 0 &&
      sanitizeNumber(Number.POSITIVE_INFINITY, 100) === 100 &&
      sanitizeNumber(Number.NEGATIVE_INFINITY, 50) === 50 &&
      Object.is(sanitizeNumber(-0), 0) &&
      Object.is(sanitizeNumber('-0'), 0) &&
      sanitizeNumber('42.5') === 42.5,
    'sanitizeNumber protege contra NaN, Infinity e -0',
  );

  // 2. toCents and fromCents prevent floating-point drift
  const sumCents = safeAdd(toCents(0.1), toCents(0.2));
  check(
    sumCents === 30 &&
      fromCents(sumCents) === 0.3 &&
      toCents(1.005) === 101 &&
      toCents(1234.56) === 123456 &&
      Object.is(toCents(-0), 0) &&
      Object.is(fromCents(-0), 0),
    'toCents e fromCents evitam deriva de ponto flutuante (0.1 + 0.2 === 30 centavos)',
  );

  // 3. parseBRLInput handles pt-BR and numeric formats safely
  check(
    parseBRLInput('R$ 1.234,56') === 123456 &&
      parseBRLInput('185,40') === 18540 &&
      parseBRLInput('1200') === 120000 &&
      parseBRLInput('1.200') === 120000 &&
      parseBRLInput('1200.50') === 120050 &&
      parseBRLInput('-50,00') === -5000 &&
      parseBRLInput('- R$ 0,00') === 0 &&
      parseBRLInput('') === 0,
    'parseBRLInput interpreta formatos pt-BR e numéricos com segurança',
  );

  // 4. formatBRL and formatCompactBRL format pt-BR and never output -R$ 0,00
  check(
    formatBRL(123456) === 'R$ 1.234,56' &&
      formatBRL(-5000) === '-R$ 50,00' &&
      formatBRL(5000, { showSign: true }) === '+R$ 50,00' &&
      formatBRL(5000, { showSymbol: false }) === '50,00' &&
      formatBRL(-0) === 'R$ 0,00' &&
      formatBRL(-0.4) === 'R$ 0,00' &&
      formatBRL(0.49) === 'R$ 0,00' &&
      formatBRL(Number.NaN) === 'R$ 0,00' &&
      formatCompactBRL(1_240_000) === 'R$ 12,4 mil' &&
      formatCompactBRL(120_000_000) === 'R$ 1,2 mi' &&
      formatCompactBRL(-500_000) === '-R$ 5 mil',
    'formatBRL e formatCompactBRL formatam em pt-BR sem jamais exibir -R$ 0,00',
  );

  // 5. formatPercent formats pt-BR with decimal comma
  check(
    formatPercent(24.5) === '24,5%' &&
      formatPercent(-0) === '0,0%' &&
      formatPercent(Number.NaN, 2) === '0,00%',
    'formatPercent formata percentuais pt-BR com vírgula decimal',
  );

  // 6. safe arithmetic operations protect invariants
  check(
    safeAdd(100, 250, Number.NaN, -50) === 300 &&
      safeSub(500, 200) === 300 &&
      safeMulPercent(100000, 0.06) === 6000 &&
      safeDivCents(10000, 0) === 0 &&
      safeDivCents(10000, 3) === 3333 &&
      clampCents(500, 100, 300) === 300 &&
      clampCents(50, 100, 300) === 100,
    'safeAdd, safeSub, safeMulPercent, safeDivCents e clampCents preservam invariantes inteiros',
  );

  // 7. splitInstallmentCents and allocateByWeights conserve every cent
  const parts = splitInstallmentCents(10000, 3);
  const alloc = allocateByWeights(10000, [1, 1, 1]);
  const weighted = allocateByWeights(10001, [0.55, 0.45]);

  check(
    arraysEqual(parts, [3334, 3333, 3333]) &&
      parts.reduce((a, b) => a + b, 0) === 10000 &&
      arraysEqual(alloc, [3334, 3333, 3333]) &&
      alloc.reduce((a, b) => a + b, 0) === 10000 &&
      arraysEqual(weighted, [5501, 4500]) &&
      weighted.reduce((a, b) => a + b, 0) === 10001,
    'splitInstallmentCents e allocateByWeights conservam 100% dos centavos sem perda',
  );

  return {
    passed: allPassed,
    results,
  };
}
