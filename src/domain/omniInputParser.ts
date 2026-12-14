import type {
  Cents,
  DomainSnapshotInput,
  PaymentMethod,
  ShiftType,
  ViewScope,
} from '../types/finance';
import { parseBRLInput, toCents } from '../utils/currency';
import { resolveHouseholdPartners } from '../domain/unifiedLedger';

export type OmniEntryKind =
  | 'expense'
  | 'income'
  | 'installment_purchase'
  | 'internal_transfer'
  | 'medical_shift'
  | 'pot_movement';

export interface ParsedOmniDraft {
  entryKind: OmniEntryKind;
  description: string;
  amountCents: Cents;
  installmentCount: number;
  paymentMethod: PaymentMethod;
  suggestedCategoryId: string;
  suggestedCreditCardId?: string;
  suggestedAccountId?: string;
  scope: ViewScope;
  shiftHours?: number;
  shiftType?: ShiftType;
  hospitalName?: string;
  confidenceTags: string[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractInstallments(rawText: string): {
  count: number;
  strippedText: string;
} {
  let stripped = rawText;
  let count = 1;

  const patterns = [
    /\bem\s+(\d{1,2})\s*(?:x|parcelas?)\b/i,
    /\b(\d{1,2})\s*x\b/i,
    /\b(\d{1,2})\s+parcelas?\b/i,
  ];

  for (const regex of patterns) {
    const match = regex.exec(stripped);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 60) {
        count = parsed;
      }
      stripped = stripped.replace(match[0], ' ');
      break;
    }
  }

  return { count, strippedText: stripped };
}

function extractShiftHours(rawText: string): {
  hours?: number;
  shiftType?: ShiftType;
  strippedText: string;
} {
  let stripped = rawText;
  const norm = normalizeText(rawText);
  let hours: number | undefined;
  let shiftType: ShiftType | undefined;

  const hourMatch = /\b(6|12|24)\s*h(?:oras?)?\b/i.exec(stripped);
  if (hourMatch) {
    hours = Number.parseInt(hourMatch[1], 10);
    stripped = stripped.replace(hourMatch[0], ' ');
  }

  if (/\b24\s*h\b|\b24horas\b/.test(norm) || hours === 24) {
    hours = 24;
    shiftType = 'full_24h';
  } else if (/\bnoturn[oa]\b|\bnoite\b/.test(norm)) {
    hours = hours ?? 12;
    shiftType = 'night_12h';
  } else if (/\bdiurn[oa]\b|\bdia\b/.test(norm)) {
    hours = hours ?? 12;
    shiftType = 'day_12h';
  } else if (/\bambulatorio\b|\bprocedimento\b/.test(norm)) {
    hours = hours ?? 6;
    shiftType = 'outpatient_procedure';
  }

  return { hours, shiftType, strippedText: stripped };
}

function extractAmountCents(rawText: string): {
  amountCents: Cents;
  strippedText: string;
} {
  // Neutraliza frações de rateio (ex: 50/50) e datas (ex: 14/12) apenas para detecção numérica
  const scanText = rawText.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, (m) =>
    ' '.repeat(m.length),
  );

  // 1. Padrão abreviado com "k" (ex: "6.5k", "6,5k", "2k")
  const kPattern = /(?:r\$\s*)?(\d+(?:[.,]\d+)?)\s*k\b/i;
  const kMatch = kPattern.exec(scanText);
  if (kMatch) {
    const numeric = Number.parseFloat(kMatch[1].replace(',', '.'));
    if (Number.isFinite(numeric) && numeric > 0) {
      return {
        amountCents: toCents(numeric * 1000),
        strippedText: rawText.replace(kMatch[0], ' '),
      };
    }
  }

  // 2. Padrão monetário padrão BRL ou decimal ("R$ 2.500,00", "185,40", "45.90", "1200")
  const moneyPattern =
    /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+,\d{1,2}|\d+\.\d{1,2}|\d{2,})(?!\s*(?:%|x|h|anos?))/gi;

  const matches: RegExpExecArray[] = [];
  let match: RegExpExecArray | null;
  while ((match = moneyPattern.exec(scanText)) !== null) {
    matches.push(match);
  }

  const decimalOrCurrency = matches.filter((m) =>
    /r\$|[.,]\d{1,2}$/i.test(m[0]),
  );
  const chosen =
    decimalOrCurrency[decimalOrCurrency.length - 1] ??
    matches[matches.length - 1];

  if (chosen) {
    const cents = parseBRLInput(chosen[1]);
    if (cents > 0) {
      return {
        amountCents: cents,
        strippedText: rawText.replace(chosen[0], ' '),
      };
    }
  }

  return { amountCents: 0, strippedText: rawText };
}

const CATEGORY_DICTIONARY: Array<{
  categoryIds: string[];
  keywords: string[];
}> = [
  {
    categoryIds: ['cat_food'],
    keywords: [
      'mercado',
      'supermercado',
      'ifood',
      'restaurante',
      'padaria',
      'cafe',
      'almoco',
      'jantar',
      'lanche',
      'feira',
      'hortifruti',
      'acougue',
      'bandejao',
      'pizza',
    ],
  },
  {
    categoryIds: ['cat_transporte'],
    keywords: [
      'uber',
      '99',
      'taxi',
      'gasolina',
      'combustivel',
      'etanol',
      'posto',
      'estacionamento',
      'pedagio',
      'metro',
      'onibus',
      'passagem',
    ],
  },
  {
    categoryIds: ['cat_saude'],
    keywords: [
      'farmacia',
      'drogaria',
      'remedio',
      'medicamento',
      'consulta',
      'exame',
      'dentista',
      'terapia',
      'academia',
      'hospital',
    ],
  },
  {
    categoryIds: ['cat_moradia'],
    keywords: [
      'aluguel',
      'condominio',
      'luz',
      'energia',
      'agua',
      'internet',
      'fibra',
      'gas',
      'iptu',
      'reforma',
      'limpeza',
    ],
  },
  {
    categoryIds: ['cat_faculdade'],
    keywords: [
      'faculdade',
      'universidade',
      'livro',
      'apostila',
      'impressao',
      'xerox',
      'curso',
      'mensalidade',
      'bolsa',
      'estagio',
    ],
  },
  {
    categoryIds: ['cat_lazer'],
    keywords: [
      'cinema',
      'teatro',
      'show',
      'viagem',
      'hotel',
      'airbnb',
      'netflix',
      'spotify',
      'bar',
      'ingresso',
      'passeio',
    ],
  },
  {
    categoryIds: ['cat_pessoal'],
    keywords: [
      'roupa',
      'tenis',
      'sapato',
      'cabeleireiro',
      'salao',
      'barbearia',
      'presente',
      'perfume',
      'cosmetico',
    ],
  },
];

function inferCategoryId(
  normalizedText: string,
  state: DomainSnapshotInput,
): string {
  const availableIds = new Set(state.categories.map((c) => c.id));

  for (const entry of CATEGORY_DICTIONARY) {
    for (const kw of entry.keywords) {
      if (new RegExp(`\\b${escapeRegExp(kw)}`, 'i').test(normalizedText)) {
        const matchedCat = entry.categoryIds.find((id) => availableIds.has(id));
        if (matchedCat) return matchedCat;
      }
    }
  }

  for (const cat of state.categories) {
    const catNorm = normalizeText(cat.name);
    const words = catNorm.split(/\s+/).filter((w) => w.length >= 4);
    if (words.some((w) => normalizedText.includes(w))) {
      return cat.id;
    }
  }

  return state.categories[0]?.id ?? 'cat_food';
}

function cleanResidualDescription(
  rawText: string,
  extraNoiseWords: string[],
): string {
  const noiseTokens = new Set([
    'de',
    'da',
    'do',
    'dos',
    'das',
    'no',
    'na',
    'em',
    'para',
    'por',
    'com',
    'via',
    'ao',
    'a',
    'o',
    'credito',
    'debito',
    'pix',
    'dinheiro',
    'boleto',
    'transferencia',
    'transferir',
    'casal',
    'nosso',
    'nossa',
    'junto',
    'juntos',
    'meu',
    'minha',
    'individual',
    'so',
    'noturno',
    'noturna',
    'diurno',
    'diurna',
    '50/50',
    'meio',
    'plantao',
    'sobreaviso',
    ...extraNoiseWords.map((w) => normalizeText(w)),
  ]);

  const tokens = rawText
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((token) => {
      const clean = normalizeText(token.replace(/[^a-zA-ZÀ-ÿ0-9/]/g, ''));
      if (!clean) return false;
      if (clean === 'r$' || clean === 'r') return false;
      if (noiseTokens.has(clean)) return false;
      return true;
    });

  if (tokens.length === 0) return '';
  const joined = tokens.join(' ').trim();
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

/**
 * Parser determinístico e ultrarrápido (<5ms) de linguagem natural para o Omni-Input `+`.
 */
export function parseOmniInputText(
  rawText: string,
  state: DomainSnapshotInput,
  defaultScope: ViewScope,
): ParsedOmniDraft {
  const trimmed = rawText.trim();
  const isSolo = state.household.profileMode === 'individual_solo';
  const fallbackScope: ViewScope = isSolo ? 'partnerA' : defaultScope;

  if (!trimmed) {
    return {
      entryKind: 'expense',
      description: '',
      amountCents: 0,
      installmentCount: 1,
      paymentMethod: state.creditCards.length > 0 ? 'pix' : 'debit',
      suggestedCategoryId: state.categories[0]?.id ?? 'cat_food',
      suggestedAccountId:
        state.accounts.find((a) => !a.isVaultAccount)?.id ??
        state.accounts[0]?.id,
      suggestedCreditCardId: state.creditCards[0]?.id,
      scope: fallbackScope,
      confidenceTags: [],
    };
  }

  // 1. Extrações estruturadas preliminares (parcelas, horas de plantão, valor)
  const { count: installmentCount, strippedText: afterInstallments } =
    extractInstallments(trimmed);
  const {
    hours: shiftHours,
    shiftType,
    strippedText: afterShiftHours,
  } = extractShiftHours(afterInstallments);
  const { amountCents, strippedText: afterAmount } =
    extractAmountCents(afterShiftHours);

  const norm = normalizeText(trimmed);
  const confidenceTags: string[] = [];
  const noiseWordsForDescription: string[] = [];

  // 2. Detecção de tipo de lançamento
  const isMedicalKeyword =
    /\b(plantao|sobreaviso|ambulatorio|procedimento|hospital|upa)\b/.test(
      norm,
    ) || typeof shiftHours === 'number';
  const isTransferKeyword =
    /\b(transferencia|transferir|pix entre contas|ted|doc entre contas)\b/.test(
      norm,
    );
  const isPotKeyword =
    /\b(escudo|reserva de emergencia|pote|protocolo x|investir|aporte)\b/.test(
      norm,
    );
  const isIncomeKeyword =
    /\b(salario|recebi|reembolso|freela|freelance|bolsa|mesada|rendimento|dividendo|pro-labore|prolabore)\b/.test(
      norm,
    );

  let entryKind: OmniEntryKind = 'expense';
  if (isMedicalKeyword) {
    entryKind = 'medical_shift';
  } else if (isTransferKeyword) {
    entryKind = 'internal_transfer';
  } else if (isPotKeyword) {
    entryKind = 'pot_movement';
  } else if (isIncomeKeyword) {
    entryKind = 'income';
  } else if (installmentCount >= 2) {
    entryKind = 'installment_purchase';
  }

  // 3. Detecção de cartão cadastrado ou meio de pagamento
  let matchedCardId: string | undefined;
  let matchedCardName: string | undefined;

  for (const card of state.creditCards) {
    const cardNorm = normalizeText(card.name);
    const words = cardNorm.split(/\s+/).filter((w) => w.length >= 2);
    if (words.some((w) => new RegExp(`\\b${escapeRegExp(w)}`, 'i').test(norm))) {
      matchedCardId = card.id;
      matchedCardName = card.name;
      noiseWordsForDescription.push(...words);
      break;
    }
  }

  let matchedAccountId: string | undefined;
  for (const acc of state.accounts) {
    if (acc.isVaultAccount) continue;
    const accNorm = normalizeText(`${acc.name} ${acc.institution}`);
    const words = accNorm
      .split(/\s+/)
      .filter((w) => w.length >= 3 && w !== 'conta' && w !== 'banco');
    if (words.some((w) => new RegExp(`\\b${escapeRegExp(w)}`, 'i').test(norm))) {
      matchedAccountId = acc.id;
      break;
    }
  }

  let paymentMethod: PaymentMethod = 'pix';
  if (
    entryKind === 'installment_purchase' ||
    /\bcredito\b/.test(norm) ||
    Boolean(matchedCardId)
  ) {
    paymentMethod = 'credit';
  } else if (/\bdebito\b/.test(norm)) {
    paymentMethod = 'debit';
  } else if (/\bpix\b/.test(norm)) {
    paymentMethod = 'pix';
  } else if (/\bdinheiro|especie\b/.test(norm)) {
    paymentMethod = 'cash';
  } else if (/\bboleto\b/.test(norm)) {
    paymentMethod = 'boleto';
  } else if (entryKind === 'internal_transfer' || entryKind === 'income') {
    paymentMethod = /\bpix\b/.test(norm) ? 'pix' : 'transfer';
  }

  if (paymentMethod === 'credit' && !matchedCardId && state.creditCards[0]) {
    matchedCardId = state.creditCards[0].id;
    matchedCardName = state.creditCards[0].name;
  }

  if (!matchedAccountId) {
    matchedAccountId =
      state.accounts.find((a) => !a.isVaultAccount)?.id ??
      state.accounts[0]?.id;
  }

  // 4. Detecção de escopo
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  let scope: ViewScope = fallbackScope;

  if (isSolo) {
    scope = 'partnerA';
  } else if (
    /\b(50\/50|meio a meio|casal|nosso|nossa|junto|juntos|casa|compartilhado)\b/.test(
      norm,
    )
  ) {
    scope = 'couple';
  } else if (/\b(meu|minha|individual|so meu|so minha|pessoal)\b/.test(norm)) {
    scope = 'partnerA';
  } else if (
    partnerB &&
    new RegExp(`\\b${escapeRegExp(normalizeText(partnerB.name.split(' ')[0] ?? ''))}\\b`).test(
      norm,
    )
  ) {
    scope = 'partnerB';
  } else if (
    partnerA &&
    new RegExp(`\\b${escapeRegExp(normalizeText(partnerA.name.split(' ')[0] ?? ''))}\\b`).test(
      norm,
    )
  ) {
    scope = 'partnerA';
  }

  // 5. Categoria semântica & descrição limpa
  const suggestedCategoryId = inferCategoryId(norm, state);
  const categoryObj = state.categories.find(
    (c) => c.id === suggestedCategoryId,
  );

  let description = cleanResidualDescription(
    afterAmount,
    noiseWordsForDescription,
  );

  let hospitalName: string | undefined;
  if (entryKind === 'medical_shift') {
    hospitalName = description || 'Plantão Avulso';
    description = `Plantão ${hospitalName}`;
  } else if (!description && entryKind === 'income') {
    description = /\bsalario\b/.test(norm) ? 'Salário' : 'Receita';
  } else if (!description && entryKind === 'internal_transfer') {
    description = 'Transferência entre contas';
  } else if (!description && entryKind === 'pot_movement') {
    description = 'Aporte no Escudo';
  }

  // 6. Chips de confiança legíveis para UI
  if (entryKind === 'medical_shift') {
    confidenceTags.push('Plantão Médico');
    if (shiftHours) confidenceTags.push(`${shiftHours}h`);
    if (hospitalName) confidenceTags.push(hospitalName);
  } else if (entryKind === 'installment_purchase') {
    confidenceTags.push(`Parcelado ${installmentCount}x`);
  } else if (entryKind === 'income') {
    confidenceTags.push('Receita');
  } else if (entryKind === 'internal_transfer') {
    confidenceTags.push('Transferência (Soma Zero)');
  } else if (entryKind === 'pot_movement') {
    confidenceTags.push('Aporte Protocolo X');
  } else {
    confidenceTags.push('Despesa');
  }

  if (entryKind !== 'medical_shift' && entryKind !== 'internal_transfer') {
    if (paymentMethod === 'credit') {
      confidenceTags.push(
        matchedCardName ? `Cartão ${matchedCardName}` : 'Crédito',
      );
    } else if (paymentMethod === 'pix') {
      confidenceTags.push('Pix');
    } else if (paymentMethod === 'debit') {
      confidenceTags.push('Débito');
    }
  }

  if (categoryObj && entryKind !== 'medical_shift') {
    confidenceTags.push(categoryObj.name);
  }

  if (!isSolo) {
    confidenceTags.push(
      scope === 'couple'
        ? 'Casal'
        : scope === 'partnerA'
          ? partnerA?.name ?? 'Parceiro A'
          : partnerB?.name ?? 'Parceiro B',
    );
  }

  return {
    entryKind,
    description,
    amountCents,
    installmentCount,
    paymentMethod,
    suggestedCategoryId,
    suggestedCreditCardId: matchedCardId,
    suggestedAccountId: matchedAccountId,
    scope,
    shiftHours:
      entryKind === 'medical_shift' ? (shiftHours ?? 12) : undefined,
    shiftType:
      entryKind === 'medical_shift' ? (shiftType ?? 'day_12h') : undefined,
    hospitalName,
    confidenceTags,
  };
}
