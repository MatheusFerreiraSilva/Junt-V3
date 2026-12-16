import type {
  Cents,
  DomainSnapshotInput,
  ISODate,
  LearnedMerchantRule,
  PaymentMethod,
  ProfileMode,
  ViewScope,
} from '../types/finance';
import { toCents } from '../utils/currency';
import { parseOmniInputText } from './omniInputParser';

export interface ImportedInstallmentInfo {
  current: number;
  total: number;
}

export interface ImportedStatementCandidate {
  id: string;
  fitId?: string;
  date: ISODate;
  description: string;
  rawLine: string;
  amountCents: Cents;
  type: 'income' | 'expense' | 'internal_transfer';
  suggestedCategoryId: string;
  paymentMethod: PaymentMethod;
  scope: ViewScope;
  installmentInfo?: ImportedInstallmentInfo;
  matchedLearnedRule?: LearnedMerchantRule;
  isDuplicate: boolean;
  duplicateOfId?: string;
  duplicateReason?: string;
  selected: boolean;
}

export interface StatementImportPreview {
  format: 'ofx' | 'csv' | 'text' | 'json';
  fileName?: string;
  totalLines: number;
  parsedCount: number;
  duplicateCount: number;
  selectedCount: number;
  candidates: ImportedStatementCandidate[];
  warnings: string[];
}

export interface ParseBankStatementParams {
  fileName?: string;
  content: string;
  state: DomainSnapshotInput;
  targetAccountId?: string;
  targetCreditCardId?: string;
  defaultScope: ViewScope;
  fallbackDate?: ISODate;
}

function normalizeStr(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza descrições brutas de extratos/faturas em um padrão estável de estabelecimento
 * (remove prefixos de adquirentes, datas, parcelas e sequências numéricas longas).
 */
export function normalizeMerchantPattern(rawDescription: string): string {
  let cleaned = rawDescription
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  // Remove datas completas ou parciais (DD/MM/YYYY, DD/MM, YYYY-MM-DD)
  cleaned = cleaned
    .replace(/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}(?:[-/]\d{2,4})?\b/g, ' ');

  // Remove indicadores de parcela (PARC 1/4, 02/10, X3)
  cleaned = cleaned
    .replace(/\b(?:PARC(?:ELA)?\.?\s*)?\d{1,2}\s*\/\s*\d{1,2}\b/g, ' ')
    .replace(/\bX\d{1,2}\b/g, ' ');

  // Remove prefixos comuns de adquirentes e meios de pagamento brasileiros
  let prev = '';
  while (cleaned !== prev) {
    prev = cleaned;
    cleaned = cleaned
      .replace(
        /^(?:IFD\s*\*|PAG\s*\*|PG\s*\*|MP\s*\*|MERCADOPAGO\s*\*|SUMUP\s*\*|STONE\s*\*|PIX\s+(?:ENV(?:IADO)?|REC(?:EBIDO)?|TRANSF)?\s*|TED\s+|DOC\s+|COMPRA\s+(?:NO\s+)?CARTAO\s+)/,
        '',
      )
      .trim();
  }

  // Limpa pontuações residuais e sequências numéricas >= 3 dígitos (NSU, filial, código)
  cleaned = cleaned
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

/**
 * Busca a regra aprendida mais relevante no histórico do household, priorizando maior `hitCount`.
 */
export function matchLearnedMerchantRule(
  description: string,
  rules?: LearnedMerchantRule[],
): LearnedMerchantRule | undefined {
  if (!rules || rules.length === 0) return undefined;

  const normalizedDesc = normalizeMerchantPattern(description);
  if (!normalizedDesc) return undefined;

  const sortedRules = [...rules].sort((a, b) => {
    if (b.hitCount !== a.hitCount) {
      return b.hitCount - a.hitCount;
    }
    return b.normalizedPattern.length - a.normalizedPattern.length;
  });

  // 1. Correspondência exata tem prioridade máxima
  for (const rule of sortedRules) {
    const rulePattern = normalizeMerchantPattern(rule.normalizedPattern);
    if (rulePattern && normalizedDesc === rulePattern) {
      return rule;
    }
  }

  // 2. Correspondência por inclusão relevante (>= 4 caracteres)
  for (const rule of sortedRules) {
    const rulePattern = normalizeMerchantPattern(rule.normalizedPattern);
    if (
      rulePattern.length >= 4 &&
      (normalizedDesc.includes(rulePattern) ||
        rulePattern.includes(normalizedDesc))
    ) {
      return rule;
    }
  }

  return undefined;
}

/**
 * Atualiza de forma pura e imutável o dicionário `learnedMerchantCategories`
 * após validação/reclassificação pelo usuário na importação ou triagem.
 */
export function upsertLearnedMerchantRules(
  existingRules: LearnedMerchantRule[],
  entries: Array<{ description: string; categoryId: string; scope?: ViewScope }>,
  updatedAt: ISODate,
): LearnedMerchantRule[] {
  const nextRules = existingRules.map((rule) => ({ ...rule }));

  for (const entry of entries) {
    const pattern = normalizeMerchantPattern(entry.description);
    if (pattern.length < 3 || !entry.categoryId) continue;

    const existingIdx = nextRules.findIndex(
      (r) => normalizeMerchantPattern(r.normalizedPattern) === pattern,
    );

    if (existingIdx >= 0) {
      const current = nextRules[existingIdx];
      nextRules[existingIdx] = {
        ...current,
        normalizedPattern: pattern,
        categoryId: entry.categoryId,
        defaultScope: entry.scope ?? current.defaultScope,
        hitCount: Math.max(1, current.hitCount + 1),
        updatedAt,
      };
    } else {
      nextRules.push({
        normalizedPattern: pattern,
        categoryId: entry.categoryId,
        defaultScope: entry.scope,
        hitCount: 1,
        updatedAt,
      });
    }
  }

  return nextRules;
}

function tokenizeNormalized(value: string): string[] {
  const stopWords = new Set([
    'de',
    'da',
    'do',
    'dos',
    'das',
    'para',
    'pix',
    'ted',
    'doc',
    'compra',
    'cartao',
    'credito',
    'debito',
    'pagamento',
    'parc',
    'parcela',
    'ofx',
    'csv',
  ]);
  return normalizeStr(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !stopWords.has(token));
}

function daysBetweenIso(a: ISODate, b: ISODate): number {
  const pa = Date.parse(`${a}T12:00:00Z`);
  const pb = Date.parse(`${b}T12:00:00Z`);
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return 999;
  return Math.round(Math.abs(pa - pb) / (1000 * 60 * 60 * 24));
}

function computeDescriptionSimilarity(a: string, b: string): number {
  const normA = normalizeStr(a);
  const normB = normalizeStr(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (
    (normA.length >= 6 && normB.includes(normA)) ||
    (normB.length >= 6 && normA.includes(normB))
  ) {
    return 0.85;
  }

  const tokensA = new Set(tokenizeNormalized(a));
  const tokensB = new Set(tokenizeNormalized(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? intersection / union : 0;
}

function parseDateToken(raw: string): ISODate | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD ou YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY ou DD-MM-YYYY ou DD/MM/YY
  const brMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(trimmed);
  if (brMatch) {
    const day = Number.parseInt(brMatch[1], 10);
    const month = Number.parseInt(brMatch[2], 10);
    let year = Number.parseInt(brMatch[3], 10);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // OFX YYYYMMDD...
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(trimmed);
  if (ofxMatch) {
    const year = Number.parseInt(ofxMatch[1], 10);
    const month = Number.parseInt(ofxMatch[2], 10);
    const day = Number.parseInt(ofxMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Converte string monetária CSV/OFX (ex.: "-1.250,40", "+4500.00", "(185,40)") para centavos com sinal.
 */
function parseSignedAmountCents(raw: string): {
  signedCents: number;
  hasExplicitSign: boolean;
} | null {
  let cleaned = raw.trim();
  if (!cleaned) return null;

  let isNegative = false;
  let hasExplicitSign = false;

  if (/^\(.*\)$/.test(cleaned)) {
    isNegative = true;
    hasExplicitSign = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  cleaned = cleaned.replace(/R\$/gi, '').replace(/\s+/g, '');
  if (cleaned.startsWith('-')) {
    isNegative = true;
    hasExplicitSign = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('+')) {
    hasExplicitSign = true;
    cleaned = cleaned.slice(1);
  }

  if (cleaned.endsWith('-') || /D$/i.test(cleaned)) {
    isNegative = true;
    hasExplicitSign = true;
    cleaned = cleaned.slice(0, -1);
  } else if (/C$/i.test(cleaned)) {
    hasExplicitSign = true;
    cleaned = cleaned.slice(0, -1);
  }

  if (!/\d/.test(cleaned)) return null;

  // Normaliza formato brasileiro vs americano
  let normalizedNumeric = cleaned;
  const hasComma = normalizedNumeric.includes(',');
  const hasDot = normalizedNumeric.includes('.');

  if (hasComma && hasDot) {
    const lastComma = normalizedNumeric.lastIndexOf(',');
    const lastDot = normalizedNumeric.lastIndexOf('.');
    if (lastComma > lastDot) {
      // 1.250,40
      normalizedNumeric = normalizedNumeric
        .replace(/\./g, '')
        .replace(',', '.');
    } else {
      // 1,250.40
      normalizedNumeric = normalizedNumeric.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = normalizedNumeric.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalizedNumeric = normalizedNumeric.replace(',', '.');
    } else {
      normalizedNumeric = normalizedNumeric.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = normalizedNumeric.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      // Ex.: 1.250 (milhar)
      normalizedNumeric = normalizedNumeric.replace(/\./g, '');
    }
  }

  const numeric = Number.parseFloat(normalizedNumeric);
  if (!Number.isFinite(numeric)) return null;

  const absCents = toCents(Math.abs(numeric));
  if (absCents === 0) return null;

  return {
    signedCents: isNegative ? -absCents : absCents,
    hasExplicitSign,
  };
}

function extractStatementInstallmentInfo(
  description: string,
): ImportedInstallmentInfo | undefined {
  // Evita confundir com datas DD/MM/YYYY
  const scrubbed = description.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');

  const explicitParc =
    /\b(?:parc(?:ela)?\.?\s*)(\d{1,2})\s*\/\s*(\d{1,2})\b/i.exec(scrubbed);
  if (explicitParc) {
    const current = Number.parseInt(explicitParc[1], 10);
    const total = Number.parseInt(explicitParc[2], 10);
    if (current >= 1 && total >= 2 && total <= 48 && current <= total) {
      return { current, total };
    }
  }

  const slashMatch = /\b(\d{1,2})\s*\/\s*(\d{1,2})\b/.exec(scrubbed);
  if (slashMatch) {
    const current = Number.parseInt(slashMatch[1], 10);
    const total = Number.parseInt(slashMatch[2], 10);
    // Heurística segura: 01/04, 02/10, 3/12 etc.
    if (current >= 1 && total >= 2 && total <= 36 && current <= total) {
      return { current, total };
    }
  }

  return undefined;
}

function splitDelimitedRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

interface RawParsedRow {
  fitId?: string;
  date: ISODate;
  description: string;
  signedCents: number;
  hasExplicitSign: boolean;
  rawLine: string;
}

function extractOfxTag(block: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}>([^<\\r\\n]+)`, 'i');
  const match = regex.exec(block);
  return match ? match[1].trim() : undefined;
}

function parseOfxContent(
  content: string,
  fallbackDate: ISODate,
): { rows: RawParsedRow[]; totalLines: number } {
  const blocks = content.split(/<STMTTRN>/i).slice(1);
  const rows: RawParsedRow[] = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.split(/<\/STMTTRN>/i)[0] ?? rawBlock;
    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmt = extractOfxTag(block, 'TRNAMT');
    const memo = extractOfxTag(block, 'MEMO');
    const name = extractOfxTag(block, 'NAME');
    const fitId = extractOfxTag(block, 'FITID');

    const date = (dtPosted ? parseDateToken(dtPosted) : null) ?? fallbackDate;
    const parsedAmount = trnAmt ? parseSignedAmountCents(trnAmt) : null;
    const description =
      memo && name && normalizeStr(memo) !== normalizeStr(name)
        ? `${name} — ${memo}`
        : memo || name || 'Lançamento OFX';

    if (!parsedAmount) continue;

    rows.push({
      fitId,
      date,
      description: description.trim(),
      signedCents: parsedAmount.signedCents,
      hasExplicitSign: true,
      rawLine: `${date} | ${description} | ${trnAmt ?? ''}`,
    });
  }

  return {
    rows,
    totalLines: blocks.length,
  };
}

function detectDelimiter(lines: string[]): ';' | ',' | '\t' {
  const sample = lines.slice(0, 5).join('\n');
  const semiCount = (sample.match(/;/g) ?? []).length;
  const tabCount = (sample.match(/\t/g) ?? []).length;
  const commaCount = (sample.match(/,/g) ?? []).length;

  if (tabCount > semiCount && tabCount > commaCount) return '\t';
  if (semiCount >= commaCount && semiCount > 0) return ';';
  return ',';
}

function parseCsvOrTextContent(
  content: string,
  fallbackDate: ISODate,
): {
  format: 'csv' | 'text';
  rows: RawParsedRow[];
  totalLines: number;
  warnings: string[];
} {
  const clean = content.replace(/^\uFEFF/, '');
  const nonEmptyLines = clean
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (nonEmptyLines.length === 0) {
    return { format: 'csv', rows: [], totalLines: 0, warnings: [] };
  }

  const firstFew = nonEmptyLines.slice(0, 3).join('\n');
  const looksDelimited =
    firstFew.includes(';') || firstFew.includes(',') || firstFew.includes('\t');

  if (!looksDelimited) {
    // Fallback linha a linha para texto livre colado
    const rows: RawParsedRow[] = [];
    for (const line of nonEmptyLines) {
      const dateMatch = /(\d{2}\/\d{2}\/\d{2,4}|\d{4}-\d{2}-\d{2})/.exec(line);
      const date = (dateMatch ? parseDateToken(dateMatch[1]) : null) ?? fallbackDate;
      const lineWithoutDate = dateMatch
        ? line.replace(dateMatch[0], ' ').trim()
        : line;
      const amtMatch =
        /([-+(]?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}\)?|[-+(]?\s*(?:R\$\s*)?\d+[.,]\d{2}\)?)/.exec(
          lineWithoutDate,
        );
      if (!amtMatch) continue;
      const parsedAmount = parseSignedAmountCents(amtMatch[1]);
      if (!parsedAmount) continue;
      const description = lineWithoutDate
        .replace(amtMatch[0], ' ')
        .replace(/\s+/g, ' ')
        .trim();
      rows.push({
        date,
        description: description || 'Lançamento importado',
        signedCents: parsedAmount.signedCents,
        hasExplicitSign: parsedAmount.hasExplicitSign,
        rawLine: line,
      });
    }
    return {
      format: 'text',
      rows,
      totalLines: nonEmptyLines.length,
      warnings: [],
    };
  }

  const delimiter = detectDelimiter(nonEmptyLines);
  const firstCells = splitDelimitedRow(nonEmptyLines[0], delimiter).map((c) =>
    normalizeStr(c),
  );

  const hasHeader = firstCells.some((cell) =>
    [
      'data',
      'date',
      'dt',
      'valor',
      'amount',
      'lancamento',
      'descricao',
      'historico',
      'title',
      'memo',
      'estabelecimento',
    ].some((h) => cell.includes(h)),
  );

  let dateIdx = -1;
  let descIdx = -1;
  let amountIdx = -1;
  let creditIdx = -1;
  let debitIdx = -1;
  let idIdx = -1;

  if (hasHeader) {
    firstCells.forEach((cell, idx) => {
      if (
        dateIdx === -1 &&
        (cell === 'data' || cell === 'date' || cell.includes('data'))
      ) {
        dateIdx = idx;
      } else if (
        idIdx === -1 &&
        (cell === 'id' ||
          cell === 'identificador' ||
          cell === 'fitid' ||
          cell === 'documento')
      ) {
        idIdx = idx;
      } else if (
        descIdx === -1 &&
        (cell.includes('descri') ||
          cell.includes('historic') ||
          cell.includes('lancamento') ||
          cell === 'title' ||
          cell === 'memo' ||
          cell.includes('estabelecimento'))
      ) {
        descIdx = idx;
      } else if (cell === 'credito' || cell === 'entrada') {
        creditIdx = idx;
      } else if (cell === 'debito' || cell === 'saida') {
        debitIdx = idx;
      } else if (
        amountIdx === -1 &&
        (cell.includes('valor') || cell.includes('amount') || cell.includes('quantia'))
      ) {
        amountIdx = idx;
      }
    });
  }

  const dataLines = hasHeader ? nonEmptyLines.slice(1) : nonEmptyLines;
  const rows: RawParsedRow[] = [];
  const warnings: string[] = [];

  for (const line of dataLines) {
    const cells = splitDelimitedRow(line, delimiter);
    if (cells.length < 2) continue;

    // Pula eventuais linhas de saldo anterior/total do banco
    const joinedNorm = normalizeStr(cells.join(' '));
    if (/^(saldo anterior|saldo atual|saldo bloqueado|total)\b/.test(joinedNorm)) {
      continue;
    }

    let date: ISODate | null =
      dateIdx >= 0 && cells[dateIdx] ? parseDateToken(cells[dateIdx]) : null;
    if (!date) {
      for (const cell of cells) {
        const maybe = parseDateToken(cell);
        if (maybe) {
          date = maybe;
          break;
        }
      }
    }

    let parsedAmount: {
      signedCents: number;
      hasExplicitSign: boolean;
    } | null = null;

    if (amountIdx >= 0 && cells[amountIdx]) {
      parsedAmount = parseSignedAmountCents(cells[amountIdx]);
    } else if (creditIdx >= 0 || debitIdx >= 0) {
      const creditParsed =
        creditIdx >= 0 && cells[creditIdx]
          ? parseSignedAmountCents(cells[creditIdx])
          : null;
      const debitParsed =
        debitIdx >= 0 && cells[debitIdx]
          ? parseSignedAmountCents(cells[debitIdx])
          : null;
      if (creditParsed && creditParsed.signedCents !== 0) {
        parsedAmount = {
          signedCents: Math.abs(creditParsed.signedCents),
          hasExplicitSign: true,
        };
      } else if (debitParsed && debitParsed.signedCents !== 0) {
        parsedAmount = {
          signedCents: -Math.abs(debitParsed.signedCents),
          hasExplicitSign: true,
        };
      }
    } else {
      for (let i = cells.length - 1; i >= 0; i -= 1) {
        if (parseDateToken(cells[i])) continue;
        const candidateAmt = parseSignedAmountCents(cells[i]);
        if (candidateAmt) {
          parsedAmount = candidateAmt;
          break;
        }
      }
    }

    if (!parsedAmount) continue;

    let description =
      descIdx >= 0 && cells[descIdx] ? cells[descIdx].trim() : '';
    if (!description) {
      const textCandidates = cells.filter(
        (c) =>
          c.length > 0 &&
          !parseDateToken(c) &&
          !parseSignedAmountCents(c),
      );
      description = textCandidates.sort((a, b) => b.length - a.length)[0] ?? '';
    }

    if (!description) description = 'Lançamento bancário';

    rows.push({
      fitId: idIdx >= 0 && cells[idIdx] ? cells[idIdx] : undefined,
      date: date ?? fallbackDate,
      description,
      signedCents: parsedAmount.signedCents,
      hasExplicitSign: parsedAmount.hasExplicitSign,
      rawLine: line,
    });
  }

  if (dataLines.length > 0 && rows.length === 0) {
    warnings.push(
      'Nenhuma linha com data/descrição e valor pôde ser interpretada neste arquivo.',
    );
  }

  return {
    format: 'csv',
    rows,
    totalLines: dataLines.length,
    warnings,
  };
}

function classifyCandidate(
  row: RawParsedRow,
  index: number,
  params: {
    state: DomainSnapshotInput;
    hasAnyNegativeAmount: boolean;
    targetCreditCardId?: string;
    defaultScope: ViewScope;
  },
): Omit<ImportedStatementCandidate, 'isDuplicate' | 'duplicateOfId' | 'duplicateReason' | 'selected'> {
  const { state, hasAnyNegativeAmount, targetCreditCardId, defaultScope } = params;
  const normDesc = normalizeStr(row.description);
  const installmentInfo = extractStatementInstallmentInfo(row.description);

  // Reutiliza o classificador semântico do OmniInput para categoria & transferências
  const cleanTextForNlp = row.description
    .replace(/\b\d{1,2}\s*\/\s*\d{1,2}\b/g, ' ')
    .trim();
  const omniDraft = parseOmniInputText(
    `${cleanTextForNlp} 100,00`,
    state,
    defaultScope,
  );

  let type: 'income' | 'expense' | 'internal_transfer' = 'expense';

  const looksLikeInternalTransfer =
    /\b(transferencia entre contas|transf entre contas|entre contas|pix propria|mesma titularidade|resgate|aplicacao|aplicar|transferencia pj)\b/.test(
      normDesc,
    ) ||
    omniDraft.entryKind === 'internal_transfer' ||
    /\bpagamento de fatura|pagto fatura|fatura cartao\b/.test(normDesc);

  const looksLikeExplicitIncome =
    /\b(salario|prolabore|pro labore|repasse|recebido|reembolso|dividendo|rendimento|bolsa|mesada|estorno)\b/.test(
      normDesc,
    );

  if (looksLikeInternalTransfer) {
    type = 'internal_transfer';
  } else if (row.signedCents < 0) {
    type = 'expense';
  } else if (targetCreditCardId && !hasAnyNegativeAmount && !looksLikeExplicitIncome) {
    // Faturas de cartão (ex.: Nubank CSV) costumam vir positivas para compras
    type = 'expense';
  } else if (row.signedCents > 0) {
    type = 'income';
  }

  let paymentMethod: PaymentMethod = targetCreditCardId ? 'credit' : 'debit';
  if (targetCreditCardId) {
    paymentMethod = 'credit';
  } else if (/\bpix\b/.test(normDesc)) {
    paymentMethod = 'pix';
  } else if (/\bboleto|fatura|concessionaria\b/.test(normDesc)) {
    paymentMethod = 'boleto';
  } else if (/\bted\b|\bdoc\b|\bsalario\b|\btransfer\b/.test(normDesc)) {
    paymentMethod = 'transfer';
  } else if (/\bcredito\b/.test(normDesc)) {
    paymentMethod = 'credit';
  }

  const isSolo = state.household.profileMode === 'individual_solo';
  const matchedLearnedRule = matchLearnedMerchantRule(
    row.description,
    state.household.settings.learnedMerchantCategories,
  );

  const scope: ViewScope = isSolo
    ? 'partnerA'
    : (matchedLearnedRule?.defaultScope ?? defaultScope);

  let suggestedCategoryId =
    matchedLearnedRule?.categoryId ?? omniDraft.suggestedCategoryId;
  if (
    !matchedLearnedRule &&
    type === 'expense' &&
    /\bpao de acucar|zona sul|carrefour|assai|padaria|hortifruti|acougue|ifood|rappi|restaurante\b/.test(
      normDesc,
    )
  ) {
    const foodCat = state.categories.find(
      (c) => c.id === 'cat_food' || c.isFoodOrVariableHighFreq,
    );
    if (foodCat) suggestedCategoryId = foodCat.id;
  }

  return {
    id: `imp_${index}_${row.date}_${Math.abs(row.signedCents)}`,
    fitId: row.fitId,
    date: row.date,
    description: row.description,
    rawLine: row.rawLine,
    amountCents: Math.abs(row.signedCents),
    type,
    suggestedCategoryId,
    paymentMethod,
    scope,
    installmentInfo,
    matchedLearnedRule,
  };
}

/**
 * Parser puro (zero React/DOM) de extratos CSV, OFX e texto bancário com detecção automática de duplicidades e parcelas.
 */
export function parseBankStatementFile(
  params: ParseBankStatementParams,
): StatementImportPreview {
  const {
    fileName,
    content,
    state,
    targetCreditCardId,
    defaultScope,
    fallbackDate = '2026-12-14',
  } = params;

  const trimmed = content.trim();
  if (!trimmed) {
    return {
      format: 'csv',
      fileName,
      totalLines: 0,
      parsedCount: 0,
      duplicateCount: 0,
      selectedCount: 0,
      candidates: [],
      warnings: ['O conteúdo do extrato está vazio.'],
    };
  }

  const isOfx =
    /<OFX>|<STMTTRN>/i.test(trimmed) ||
    Boolean(fileName && /\.ofx$/i.test(fileName));

  let format: StatementImportPreview['format'] = 'csv';
  let rawRows: RawParsedRow[] = [];
  let totalLines = 0;
  const warnings: string[] = [];

  if (isOfx) {
    format = 'ofx';
    const ofxRes = parseOfxContent(trimmed, fallbackDate);
    rawRows = ofxRes.rows;
    totalLines = ofxRes.totalLines;
    if (rawRows.length === 0) {
      warnings.push('Nenhuma tag <STMTTRN> válida encontrada no arquivo OFX.');
    }
  } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    format = 'json';
    try {
      const parsedJson = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsedJson)
        ? parsedJson
        : typeof parsedJson === 'object' &&
            parsedJson !== null &&
            'transactions' in parsedJson &&
            Array.isArray((parsedJson as { transactions: unknown }).transactions)
          ? (parsedJson as { transactions: unknown[] }).transactions
          : [];
      totalLines = list.length;
      for (const item of list) {
        if (typeof item !== 'object' || item === null) continue;
        const rec = item as Record<string, unknown>;
        const desc =
          typeof rec.description === 'string'
            ? rec.description
            : typeof rec.memo === 'string'
              ? rec.memo
              : '';
        const dateStr =
          typeof rec.date === 'string'
            ? parseDateToken(rec.date) ?? fallbackDate
            : fallbackDate;
        const amountRaw =
          typeof rec.amountCents === 'number'
            ? Math.round(rec.amountCents)
            : typeof rec.amount === 'number'
              ? toCents(rec.amount)
              : typeof rec.amount === 'string'
                ? parseSignedAmountCents(rec.amount)?.signedCents ?? 0
                : 0;
        if (!desc || amountRaw === 0) continue;
        const signed =
          rec.type === 'expense' && amountRaw > 0 ? -amountRaw : amountRaw;
        rawRows.push({
          date: dateStr,
          description: desc,
          signedCents: signed,
          hasExplicitSign: true,
          rawLine: `${dateStr} | ${desc} | ${signed}`,
        });
      }
    } catch {
      warnings.push('JSON malformado ao tentar importar transações.');
    }
  } else {
    const csvRes = parseCsvOrTextContent(trimmed, fallbackDate);
    format = csvRes.format;
    rawRows = csvRes.rows;
    totalLines = csvRes.totalLines;
    warnings.push(...csvRes.warnings);
  }

  const hasAnyNegativeAmount = rawRows.some((r) => r.signedCents < 0);
  const seenFitIds = new Set<string>();
  const seenLocalKeys = new Set<string>();

  const candidates: ImportedStatementCandidate[] = rawRows.map((row, idx) => {
    const base = classifyCandidate(row, idx, {
      state,
      hasAnyNegativeAmount,
      targetCreditCardId,
      defaultScope,
    });

    // 1. Checagem contra transações já existentes (±1 dia, mesmo amountCents, descrição compatível)
    let isDuplicate = false;
    let duplicateOfId: string | undefined;
    let duplicateReason: string | undefined;

    for (const existing of state.transactions) {
      if (existing.amountCents !== base.amountCents) continue;
      const dayDiff = daysBetweenIso(existing.date, base.date);
      if (dayDiff > 1) continue;

      const sim = computeDescriptionSimilarity(
        existing.description,
        base.description,
      );
      if (sim >= 0.45) {
        isDuplicate = true;
        duplicateOfId = existing.id;
        duplicateReason =
          dayDiff === 0
            ? `Já existe "${existing.description}" no mesmo dia e valor`
            : `Já existe "${existing.description}" em ${existing.date} no mesmo valor`;
        break;
      }
    }

    // 2. Checagem intra-lote (FITID repetido ou linha gêmea)
    if (!isDuplicate && base.fitId) {
      if (seenFitIds.has(base.fitId)) {
        isDuplicate = true;
        duplicateReason = `FITID repetido (${base.fitId}) no mesmo extrato`;
      } else {
        seenFitIds.add(base.fitId);
      }
    }

    const batchKey = `${base.date}|${base.amountCents}|${normalizeStr(base.description)}`;
    if (!isDuplicate) {
      if (seenLocalKeys.has(batchKey)) {
        isDuplicate = true;
        duplicateReason = 'Linha idêntica repetida no mesmo extrato';
      } else {
        seenLocalKeys.add(batchKey);
      }
    }

    return {
      ...base,
      isDuplicate,
      duplicateOfId,
      duplicateReason,
      selected: !isDuplicate,
    };
  });

  const duplicateCount = candidates.filter((c) => c.isDuplicate).length;
  const selectedCount = candidates.filter((c) => c.selected).length;

  return {
    format,
    fileName,
    totalLines: totalLines || candidates.length,
    parsedCount: candidates.length,
    duplicateCount,
    selectedCount,
    candidates,
    warnings,
  };
}

/**
 * Gera um CSV de extrato realista adaptado ao ProfileMode com 1 duplicidade intencional
 * para demonstrar o bloqueio automático antes de importar.
 */
export function generateSampleStatementCSV(profileMode: ProfileMode): string {
  if (profileMode === 'medical_shift') {
    return [
      'Data;Descricao;Valor',
      '08/12/2026;JANTAR POS-PLANTAO IFOOD;-185,00',
      '12/12/2026;PADARIA PAO DO BAIRRO;-48,50',
      '13/12/2026;POSTO IPIRANGA COMBUSTIVEL;-210,00',
      '13/12/2026;DROGARIA RAIA;-94,20',
      '14/12/2026;LOJA EQUIP MEDICO PARC 1/4;-480,00',
      '14/12/2026;REEMBOLSO CONSULTORIA CLINICA;+1200,00',
    ].join('\n');
  }

  if (profileMode === 'college_mode') {
    return [
      'Data;Descricao;Valor',
      '10/12/2026;SUPERMERCADO + BANDEJAO;-460,00',
      '12/12/2026;CAFE BIBLIOTECA CENTRAL;-18,50',
      '13/12/2026;PAPELARIA CAMPUS XEROX;-34,90',
      '13/12/2026;UBER VOLTA ESTAGIO;-29,40',
      '14/12/2026;LIVRARIA TECNICA PARC 1/3;-150,00',
      '14/12/2026;FREELA MONITORIA CALCULO;+350,00',
    ].join('\n');
  }

  // couple_standard ou individual_solo
  return [
    'Data;Descricao;Valor',
    '08/12/2026;SUPERMERCADO ZONA SUL;-980,00',
    '12/12/2026;PADARIA ESTACAO;-42,90',
    '13/12/2026;UBER VIAGEM CENTRO;-36,50',
    '13/12/2026;FARMACIA VENANCIO;-118,00',
    '14/12/2026;LOJA ELETRONICA PARC 1/4;-400,00',
    '14/12/2026;PIX FREELA DESIGN;+850,00',
  ].join('\n');
}
