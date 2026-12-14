import type { Cents } from '../types/finance';

/**
 * Normaliza `-0` para `0` mantendo demais inteiros/números intactos.
 */
function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

/**
 * Garante um número finito válido e normaliza `-0` para `0`.
 */
export function sanitizeNumber(value: unknown, fallback = 0): number {
  const safeFallback =
    typeof fallback === 'number' && Number.isFinite(fallback)
      ? normalizeZero(fallback)
      : 0;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? normalizeZero(value) : safeFallback;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? normalizeZero(parsed) : safeFallback;
  }

  return safeFallback;
}

/**
 * Garante um valor inteiro válido em centavos sem `-0`, `NaN` ou `Infinity`.
 */
function sanitizeCents(value: unknown): Cents {
  const n = sanitizeNumber(value, 0);
  return normalizeZero(Math.round(n));
}

/**
 * Converte reais decimais para centavos inteiros com arredondamento seguro.
 * Usa `Number.EPSILON` para mitigar erros clássicos binários (ex.: `1.005 * 100`).
 */
export function toCents(reais: number): Cents {
  const safe = sanitizeNumber(reais, 0);
  if (safe === 0) return 0;
  const sign = safe < 0 ? -1 : 1;
  const rounded = Math.round(Math.abs(safe) * 100 + Number.EPSILON * 100);
  return normalizeZero(sign * rounded);
}

/**
 * Converte centavos inteiros para decimal exato com 2 casas.
 */
export function fromCents(cents: Cents): number {
  const safeCents = sanitizeCents(cents);
  if (safeCents === 0) return 0;
  return normalizeZero(safeCents / 100);
}

/**
 * Interpreta entradas monetárias digitadas pelo usuário em pt-BR ou formato numérico padrão.
 * Exemplos: `"R$ 1.234,56"` -> `123456`, `"185,40"` -> `18540`, `"1200"` -> `120000`, `"-50,00"` -> `-5000`.
 */
export function parseBRLInput(raw: string): Cents {
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  const isNegative =
    trimmed.includes('-') || (trimmed.startsWith('(') && trimmed.endsWith(')'));

  // Mantém apenas dígitos, pontos e vírgulas
  const cleaned = trimmed.replace(/[^0-9.,]/g, '');
  if (!cleaned) return 0;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalizedDecimalString = cleaned;

  if (lastComma !== -1 && lastDot !== -1) {
    // Ambos existem: o último separador é o decimal
    if (lastComma > lastDot) {
      // Padrão BR: 1.234,56
      normalizedDecimalString = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // Padrão US: 1,234.56
      normalizedDecimalString = cleaned.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    // Apenas vírgula: última vírgula é decimal (ou milhares se 3 dígitos? Em BRL digitação com vírgula é decimal: "185,40", "1,5")
    const before = cleaned.slice(0, lastComma).replace(/,/g, '');
    const after = cleaned.slice(lastComma + 1);
    normalizedDecimalString = `${before}.${after}`;
  } else if (lastDot !== -1) {
    // Apenas ponto: se houver múltiplos pontos ou exatamente 3 dígitos após o último ponto e sem indicação decimal,
    // trata como separador de milhar BR (ex: "1.200" -> 1200). Caso contrário trata como decimal (ex: "1200.50" ou "12.5").
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    const after = cleaned.slice(lastDot + 1);
    if (dotCount > 1 || after.length === 3) {
      normalizedDecimalString = cleaned.replace(/\./g, '');
    } else {
      normalizedDecimalString = cleaned;
    }
  }

  const parsed = Number.parseFloat(normalizedDecimalString);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return 0;

  const cents = toCents(parsed);
  if (cents === 0) return 0;
  return normalizeZero(isNegative ? -Math.abs(cents) : Math.abs(cents));
}

export interface FormatBRLOptions {
  showSymbol?: boolean;
  showSign?: boolean;
}

const ptBrDecimalFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formata centavos inteiros em Real Brasileiro (`R$ 1.234,56`).
 * Valores entre `-0.49` e `0.49` centavos sempre resultam em `R$ 0,00` (nunca `-R$ 0,00`).
 */
export function formatBRL(cents: Cents, options: FormatBRLOptions = {}): string {
  const { showSymbol = true, showSign = false } = options;
  const safeCents = sanitizeCents(cents);

  if (safeCents === 0) {
    return showSymbol ? 'R$ 0,00' : '0,00';
  }

  const absReais = Math.abs(safeCents) / 100;
  const formattedNumber = ptBrDecimalFormatter.format(absReais);

  let prefix = '';
  if (safeCents < 0) {
    prefix = '-';
  } else if (showSign && safeCents > 0) {
    prefix = '+';
  }

  return showSymbol
    ? `${prefix}R$ ${formattedNumber}`
    : `${prefix}${formattedNumber}`;
}

/**
 * Formata valores monetários em escala compacta para gráficos e cards densos (`R$ 12,4 mil`, `R$ 1,2 mi`).
 */
export function formatCompactBRL(cents: Cents): string {
  const safeCents = sanitizeCents(cents);
  if (safeCents === 0) return 'R$ 0,00';

  const sign = safeCents < 0 ? '-' : '';
  const absReais = Math.abs(safeCents) / 100;

  if (absReais >= 1_000_000) {
    const mi = (absReais / 1_000_000).toFixed(1).replace('.', ',');
    return `${sign}R$ ${mi} mi`;
  }

  if (absReais >= 1_000) {
    const mil = (absReais / 1_000).toFixed(1).replace('.', ',');
    const cleanMil = mil.endsWith(',0') ? mil.slice(0, -2) : mil;
    return `${sign}R$ ${cleanMil} mil`;
  }

  return formatBRL(safeCents);
}

/**
 * Formata percentuais no padrão pt-BR com vírgula decimal (`24,5%`).
 */
export function formatPercent(value: number, decimals = 1): string {
  const safe = sanitizeNumber(value, 0);
  const safeDecimals = Math.max(0, Math.min(4, Math.trunc(sanitizeNumber(decimals, 1))));
  const rounded = Number(safe.toFixed(safeDecimals));
  const normalized = rounded === 0 ? 0 : rounded;

  const formatted = normalized.toLocaleString('pt-BR', {
    minimumFractionDigits: safeDecimals,
    maximumFractionDigits: safeDecimals,
  });

  return `${formatted}%`;
}

/**
 * Soma segura de múltiplos valores em centavos inteiros.
 */
export function safeAdd(...values: Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    total += sanitizeCents(v);
  }
  return normalizeZero(total);
}

/**
 * Subtração segura em centavos inteiros (`a - b`).
 */
export function safeSub(a: Cents, b: Cents): Cents {
  return normalizeZero(sanitizeCents(a) - sanitizeCents(b));
}

/**
 * Aplica uma taxa decimal sobre centavos inteiros retornando centavos inteiros.
 * Ex.: `safeMulPercent(100000, 0.06) === 6000`.
 */
export function safeMulPercent(amountCents: Cents, rate: number): Cents {
  const safeAmount = sanitizeCents(amountCents);
  const safeRate = sanitizeNumber(rate, 0);
  if (safeAmount === 0 || safeRate === 0) return 0;
  return normalizeZero(Math.round(safeAmount * safeRate));
}

/**
 * Divide centavos inteiros por um divisor com proteção contra divisão por zero.
 */
export function safeDivCents(amountCents: Cents, divisor: number): Cents {
  const safeAmount = sanitizeCents(amountCents);
  const safeDivisor = sanitizeNumber(divisor, 0);
  if (safeAmount === 0 || safeDivisor === 0) return 0;
  return normalizeZero(Math.round(safeAmount / safeDivisor));
}

/**
 * Limita um valor em centavos ao intervalo `[min, max]`.
 */
export function clampCents(value: Cents, min: Cents, max: Cents): Cents {
  const safeVal = sanitizeCents(value);
  const safeMin = sanitizeCents(min);
  const safeMax = sanitizeCents(max);
  const lower = Math.min(safeMin, safeMax);
  const upper = Math.max(safeMin, safeMax);
  if (safeVal < lower) return lower;
  if (safeVal > upper) return upper;
  return safeVal;
}

/**
 * Divide `totalCents` em `installmentCount` parcelas inteiras cuja soma é EXATAMENTE `totalCents`.
 * Os centavos restantes são distribuídos nas primeiras parcelas (Método dos Maiores Restos).
 * Ex.: `splitInstallmentCents(10000, 3)` -> `[3334, 3333, 3333]`.
 */
export function splitInstallmentCents(
  totalCents: Cents,
  installmentCount: number,
): Cents[] {
  const safeTotal = sanitizeCents(totalCents);
  const count = Math.trunc(sanitizeNumber(installmentCount, 0));
  if (count <= 0) return [];
  if (count === 1) return [safeTotal];

  const sign = safeTotal < 0 ? -1 : 1;
  const absTotal = Math.abs(safeTotal);
  const base = Math.floor(absTotal / count);
  const remainder = absTotal % count;

  const result: Cents[] = [];
  for (let i = 0; i < count; i += 1) {
    const unit = base + (i < remainder ? 1 : 0);
    result.push(normalizeZero(sign * unit));
  }
  return result;
}

/**
 * Distribui `totalCents` proporcionalmente aos pesos fornecidos usando o Método dos Maiores Restos,
 * garantindo que `sum(resultado) === totalCents` sem perda de centavos.
 */
export function allocateByWeights(totalCents: Cents, weights: number[]): Cents[] {
  if (!Array.isArray(weights) || weights.length === 0) return [];

  const safeTotal = sanitizeCents(totalCents);
  const cleanWeights = weights.map((w) => Math.max(0, sanitizeNumber(w, 0)));
  const totalWeight = cleanWeights.reduce((acc, w) => acc + w, 0);

  if (safeTotal === 0) {
    return cleanWeights.map(() => 0);
  }

  if (totalWeight <= 0) {
    return splitInstallmentCents(safeTotal, cleanWeights.length);
  }

  const sign = safeTotal < 0 ? -1 : 1;
  const absTotal = Math.abs(safeTotal);

  const allocations = cleanWeights.map((weight, index) => {
    const exactQuota = (absTotal * weight) / totalWeight;
    const base = Math.floor(exactQuota);
    const remainder = exactQuota - base;
    return { index, base, remainder };
  });

  const allocatedSum = allocations.reduce((acc, item) => acc + item.base, 0);
  let remainingCents = absTotal - allocatedSum;

  const sortedByRemainder = [...allocations].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return a.index - b.index;
  });

  let cursor = 0;
  while (remainingCents > 0 && sortedByRemainder.length > 0) {
    const target = sortedByRemainder[cursor % sortedByRemainder.length];
    allocations[target.index].base += 1;
    remainingCents -= 1;
    cursor += 1;
  }

  return allocations.map((item) => normalizeZero(sign * item.base));
}
