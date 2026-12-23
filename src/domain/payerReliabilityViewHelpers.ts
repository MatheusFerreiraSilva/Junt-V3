import type {
  Cents,
  ISODate,
  PayerReliabilityTier,
} from '../types/finance';
import { formatBRL } from '../utils/currency';
import type {
  ComparisonBarTone,
  HorizontalComparisonBarItem,
} from './flowChartsViewHelpers';
import {
  buildRiskAdjustedReceivablesForecast,
  computePayerReliabilityProfiles,
  resolveShiftReceivableState,
  type CollectionDossierAndMessage,
  type PayerDelayStressResult,
  type PayerReliabilityProfile,
  type RiskAdjustedReceivablesForecast,
  type ShiftReceivableBucket,
  type ShiftReceivableState,
} from './payerReliabilityEngine';
import type { MedicalShift } from '../types/finance';

function normalizeCents(value: number): Cents {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export const PAYER_RELIABILITY_REFINO_COPY = {
  tabLabel: 'Pagadores e atrasos',
  boardTitle: 'Pagadores e atrasos',
  boardSubtitle:
    'Histórico real de repasses por hospital ou fonte pagadora, sem contar dinheiro que ainda não caiu.',
  sacredNote:
    'Plantões a receber ou em atraso não entram no livre para gastar até você confirmar o recebimento.',
  punctualityLabel: 'Pontualidade',
  averageDelayLabel: 'Atraso médio',
  medianDelayLabel: 'Atraso mediano',
  maxDelayLabel: 'Maior atraso',
  overdueLabel: 'Em atraso',
  onTimeReceivableLabel: 'A receber no prazo',
  paidLateLabel: 'Recebido com atraso',
  partialPaymentLabel: 'Pagamento parcial',
  forecastTitle: 'Previsão ajustada',
  forecastSubtitle:
    'Faixas prováveis pelo histórico real de cada pagador — não entra no livre para gastar.',
  insufficientHistoryLabel: 'Sem histórico suficiente',
  initialSampleLabel: 'Amostra inicial',
  consolidatedHistoryLabel: 'Histórico consolidado',
  reliabilityLabel: 'Confiabilidade',
  tierHigh: 'Alta',
  tierWatch: 'Atenção',
  tierRisk: 'Risco de atraso',
  stressTitle: 'Simular atraso',
  shieldImpactLabel: 'Impacto no escudo',
  copyCollectionButton: 'Copiar mensagem de cobrança',
  openCollectionButton: 'Resumo para cobrança',
  daysOverdueLabel: 'Dias em atraso',
  registerPartialButton: 'Registrar recebimento parcial',
  promisedDateLabel: 'Data prometida',
  invoiceOrGuideLabel: 'Guia ou nota',
  disputedLabel: 'Em contestação',
  partialOrCollectionButton: 'Recebimento parcial / cobrança',
  copiedFeedback: 'Mensagem copiada',
  emptyTitle: 'Nenhum pagador com plantão cadastrado',
  emptyDescription:
    'Registre seus plantões na aba de agenda para acompanhar pontualidade, atrasos e previsão de recebimento.',
  loadingTitle: 'Organizando histórico de pagadores',
  loadingDescription: 'Carregando repasses e prazos de cada hospital...',
  errorTitle: 'Não foi possível carregar os pagadores agora',
} as const;

export type PayerFilterTab = 'all' | 'overdue' | 'attention_risk' | 'insufficient';

export const PAYER_FILTER_OPTIONS: ReadonlyArray<{ id: PayerFilterTab; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'overdue', label: 'Em atraso' },
  { id: 'attention_risk', label: 'Atenção / Risco' },
  { id: 'insufficient', label: 'Sem histórico suficiente' },
];

export type PayerTone = 'emerald' | 'marigold' | 'coral' | 'neutral';

export interface PayerReliabilityCardModel {
  payerKey: string;
  displayName: string;
  tier: PayerReliabilityTier;
  tierLabel: string;
  tone: PayerTone;
  confidenceLabel: string;
  hasSufficientHistory: boolean;
  scoreNumber: number | null;
  scoreText: string;
  onTimeRatePercent: number | null;
  onTimeRateLabel: string;
  averageDelayDays: number;
  averageDelayLabel: string;
  medianDelayDays: number;
  medianDelayLabel: string;
  maxDelayDays: number;
  maxDelayLabel: string;
  totalShiftsCount: number;
  settledOrDueCount: number;
  overdueCount: number;
  partialCount: number;
  disputedCount: number;
  pendingFutureCount: number;
  overdueOpenCents: Cents;
  overdueOpenFormatted: string;
  pendingOpenCents: Cents;
  pendingOpenFormatted: string;
  partialOpenCents: Cents;
  partialOpenFormatted: string;
  disputedOpenCents: Cents;
  disputedOpenFormatted: string;
  totalOpenCents: Cents;
  totalOpenFormatted: string;
  hasOverdue: boolean;
  hasOpenReceivables: boolean;
  hasAttentionOrRisk: boolean;
  canOpenCollectionDossier: boolean;
  statusSummaryText: string;
}

function cleanInt(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Object.is(value, -0) ? 0 : Math.round(value);
}

function cleanRatePercent(rateBps: number | null | undefined): number | null {
  if (typeof rateBps !== 'number' || !Number.isFinite(rateBps)) return null;
  const pct = Math.round(rateBps / 100);
  return Math.max(0, Math.min(100, Object.is(pct, -0) ? 0 : pct));
}

export function formatDelayDaysPtBr(days: number): string {
  const safe = Math.max(0, cleanInt(days));
  if (safe === 0) return 'No prazo';
  return safe === 1 ? '1 dia' : `${safe} dias`;
}

export function mapTierToPtBr(tier: PayerReliabilityTier): {
  label: string;
  tone: PayerTone;
} {
  if (tier === 'high') {
    return { label: PAYER_RELIABILITY_REFINO_COPY.tierHigh, tone: 'emerald' };
  }
  if (tier === 'watch') {
    return { label: PAYER_RELIABILITY_REFINO_COPY.tierWatch, tone: 'marigold' };
  }
  if (tier === 'risk') {
    return { label: PAYER_RELIABILITY_REFINO_COPY.tierRisk, tone: 'coral' };
  }
  return {
    label: PAYER_RELIABILITY_REFINO_COPY.insufficientHistoryLabel,
    tone: 'neutral',
  };
}

export function mapConfidenceToPtBr(
  band: PayerReliabilityProfile['confidenceBand'],
): string {
  if (band === 'high') return 'Histórico consolidado';
  if (band === 'medium' || band === 'low') {
    return PAYER_RELIABILITY_REFINO_COPY.initialSampleLabel;
  }
  return PAYER_RELIABILITY_REFINO_COPY.insufficientHistoryLabel;
}

export function mapShiftBucketLabelPtBr(bucket: ShiftReceivableBucket): string {
  switch (bucket) {
    case 'paid_on_time':
      return 'Pago no prazo';
    case 'paid_late':
      return PAYER_RELIABILITY_REFINO_COPY.paidLateLabel;
    case 'overdue':
      return PAYER_RELIABILITY_REFINO_COPY.overdueLabel;
    case 'partial':
      return PAYER_RELIABILITY_REFINO_COPY.partialPaymentLabel;
    case 'disputed':
      return PAYER_RELIABILITY_REFINO_COPY.disputedLabel;
    case 'pending_future':
      return PAYER_RELIABILITY_REFINO_COPY.onTimeReceivableLabel;
    case 'cancelled':
      return 'Cancelado';
  }
}

export function buildPayerReliabilityCards(
  profiles: readonly PayerReliabilityProfile[],
  states: readonly ShiftReceivableState[] = [],
): PayerReliabilityCardModel[] {
  const openCountByPayer = new Map<string, number>();
  for (const st of states) {
    if (st.remainingCents > 0 && st.bucket !== 'cancelled') {
      openCountByPayer.set(st.payerKey, (openCountByPayer.get(st.payerKey) ?? 0) + 1);
    }
  }

  const cards = profiles.map((p): PayerReliabilityCardModel => {
    const tierMeta = mapTierToPtBr(p.tier);
    const overdueOpenCents = Math.max(0, normalizeCents(p.overdueOpenCents));
    const pendingOpenCents = Math.max(0, normalizeCents(p.pendingOpenCents));
    const partialOpenCents = Math.max(0, normalizeCents(p.partialOpenCents));
    const disputedOpenCents = Math.max(0, normalizeCents(p.disputedOpenCents));
    const totalOpenCents = normalizeCents(p.totalRemainingCents);

    const onTimeRatePercent = cleanRatePercent(p.onTimeRateBps);
    const hasOverdue = p.overdueCount > 0 || overdueOpenCents > 0;
    const hasOpenReceivables =
      totalOpenCents > 0 || (openCountByPayer.get(p.payerKey) ?? 0) > 0;
    const hasAttentionOrRisk =
      p.tier === 'watch' || p.tier === 'risk' || hasOverdue || p.disputedCount > 0;

    const avgDays = Math.max(0, Math.round(p.averageDelayDays || 0));
    const medDays = Math.max(0, Math.round(p.medianDelayDays || 0));
    const maxDays = Math.max(0, cleanInt(p.maxDelayDays));

    let statusSummaryText = 'Sem pendências em aberto.';
    if (hasOverdue) {
      statusSummaryText = `${formatBRL(overdueOpenCents)} em atraso (${p.overdueCount} ${
        p.overdueCount === 1 ? 'plantão' : 'plantões'
      }).`;
    } else if (disputedOpenCents > 0) {
      statusSummaryText = `${formatBRL(disputedOpenCents)} em contestação.`;
    } else if (pendingOpenCents > 0 || partialOpenCents > 0) {
      statusSummaryText = `${formatBRL(totalOpenCents)} a receber dentro do prazo.`;
    } else if (!p.hasSufficientHistory) {
      statusSummaryText = `Amostra com ${p.settledOrDueCount} de 3 repasses fechados para leitura completa.`;
    }

    return {
      payerKey: p.payerKey,
      displayName: p.displayName,
      tier: p.tier,
      tierLabel: tierMeta.label,
      tone: tierMeta.tone,
      confidenceLabel: mapConfidenceToPtBr(p.confidenceBand),
      hasSufficientHistory: p.hasSufficientHistory,
      scoreNumber: p.hasSufficientHistory && p.reliabilityScore !== null ? cleanInt(p.reliabilityScore) : null,
      scoreText:
        p.hasSufficientHistory && p.reliabilityScore !== null
          ? `${cleanInt(p.reliabilityScore)}/100`
          : PAYER_RELIABILITY_REFINO_COPY.insufficientHistoryLabel,
      onTimeRatePercent,
      onTimeRateLabel:
        p.hasSufficientHistory && onTimeRatePercent !== null
          ? `${onTimeRatePercent}%`
          : PAYER_RELIABILITY_REFINO_COPY.insufficientHistoryLabel,
      averageDelayDays: avgDays,
      averageDelayLabel: p.hasSufficientHistory ? formatDelayDaysPtBr(avgDays) : 'Amostra inicial',
      medianDelayDays: medDays,
      medianDelayLabel: p.hasSufficientHistory ? formatDelayDaysPtBr(medDays) : 'Amostra inicial',
      maxDelayDays: maxDays,
      maxDelayLabel: p.settledOrDueCount > 0 ? formatDelayDaysPtBr(maxDays) : 'Sem registro',
      totalShiftsCount: cleanInt(p.totalShiftsCount),
      settledOrDueCount: cleanInt(p.settledOrDueCount),
      overdueCount: cleanInt(p.overdueCount),
      partialCount: cleanInt(p.partialCount),
      disputedCount: cleanInt(p.disputedCount),
      pendingFutureCount: cleanInt(p.pendingFutureCount),
      overdueOpenCents,
      overdueOpenFormatted: formatBRL(overdueOpenCents),
      pendingOpenCents,
      pendingOpenFormatted: formatBRL(pendingOpenCents),
      partialOpenCents,
      partialOpenFormatted: formatBRL(partialOpenCents),
      disputedOpenCents,
      disputedOpenFormatted: formatBRL(disputedOpenCents),
      totalOpenCents,
      totalOpenFormatted: formatBRL(totalOpenCents),
      hasOverdue,
      hasOpenReceivables,
      hasAttentionOrRisk,
      canOpenCollectionDossier: hasOverdue || hasOpenReceivables,
      statusSummaryText,
    };
  });

  const tierPriority: Record<PayerReliabilityTier, number> = {
    risk: 0,
    watch: 1,
    high: 2,
    insufficient_history: 3,
  };

  cards.sort((a, b) => {
    if (b.overdueOpenCents !== a.overdueOpenCents) {
      return b.overdueOpenCents - a.overdueOpenCents;
    }
    if (b.totalOpenCents !== a.totalOpenCents) {
      return b.totalOpenCents - a.totalOpenCents;
    }
    if (tierPriority[a.tier] !== tierPriority[b.tier]) {
      return tierPriority[a.tier] - tierPriority[b.tier];
    }
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  return cards;
}

export function filterPayerReliabilityCards(
  cards: readonly PayerReliabilityCardModel[],
  filter: PayerFilterTab,
): PayerReliabilityCardModel[] {
  if (filter === 'all') return [...cards];
  if (filter === 'overdue') return cards.filter((c) => c.hasOverdue);
  if (filter === 'attention_risk') {
    return cards.filter((c) => c.tier === 'watch' || c.tier === 'risk' || c.hasOverdue);
  }
  return cards.filter((c) => !c.hasSufficientHistory);
}

export interface ForecastBandsChartModel {
  isEmpty: boolean;
  items: HorizontalComparisonBarItem[];
  totalOpenCents: Cents;
  totalOpenFormatted: string;
  withinWindowCents: Cents;
  withinWindowFormatted: string;
  uncertainCents: Cents;
  uncertainFormatted: string;
  itemsCount: number;
}

export function buildForecastBandsChartModel(
  forecast: RiskAdjustedReceivablesForecast,
): ForecastBandsChartModel {
  const totalOpenCents = Math.max(0, normalizeCents(forecast.totalOpenReceivablesCents));
  const withinWindowCents = Math.max(0, normalizeCents(forecast.withinWindowCents));
  const uncertainCents = Math.max(0, normalizeCents(forecast.uncertainOrDisputedCents));

  if (totalOpenCents === 0 || forecast.items.length === 0) {
    return {
      isEmpty: true,
      items: [],
      totalOpenCents: 0,
      totalOpenFormatted: formatBRL(0),
      withinWindowCents: 0,
      withinWindowFormatted: formatBRL(0),
      uncertainCents: 0,
      uncertainFormatted: formatBRL(0),
      itemsCount: 0,
    };
  }

  const items: HorizontalComparisonBarItem[] = forecast.buckets.map((bucket) => {
    const amount = Math.max(0, normalizeCents(bucket.amountCents));
    const sharePct =
      totalOpenCents > 0 ? Math.round((amount / totalOpenCents) * 100) : 0;

    let tone: ComparisonBarTone = 'calm';
    let statusLabel = 'Prazo curto';
    if (bucket.bucketId === 'uncertain') {
      tone = amount > 0 ? 'over' : 'calm';
      statusLabel = amount > 0 ? 'Sem data firme' : 'Zero incerto';
    } else if (bucket.bucketId === 'over_60') {
      tone = amount > 0 ? 'watch' : 'calm';
      statusLabel = amount > 0 ? 'Prazo longo' : 'Zero longo';
    } else if (bucket.bucketId === '31_60') {
      tone = amount > 0 ? 'watch' : 'calm';
      statusLabel = 'Segundo mês';
    } else if (bucket.bucketId === '16_30') {
      tone = 'calm';
      statusLabel = 'Mês corrente';
    }

    const shiftsWord = bucket.count === 1 ? 'plantão' : 'plantões';
    return {
      id: `forecast-band-${bucket.bucketId}`,
      label: bucket.labelPtBr,
      actualCents: amount,
      targetCents: Math.max(1, totalOpenCents),
      actualFormatted: formatBRL(amount),
      targetFormatted: `${sharePct}% do aberto`,
      usagePercent: sharePct,
      statusLabel,
      tone,
      detailText: `${bucket.count} ${shiftsWord} nesta faixa. Previsão ajustada não entra no livre para gastar.`,
    };
  });

  return {
    isEmpty: false,
    items,
    totalOpenCents,
    totalOpenFormatted: formatBRL(totalOpenCents),
    withinWindowCents,
    withinWindowFormatted: formatBRL(withinWindowCents),
    uncertainCents,
    uncertainFormatted: formatBRL(uncertainCents),
    itemsCount: forecast.items.length,
  };
}

export interface DelayStressSummaryModel {
  extraDelayDays: number;
  extraDelayLabel: string;
  delayedReceivablesCount: number;
  delayedOpenCents: Cents;
  delayedOpenFormatted: string;
  liquidCashCents: Cents;
  liquidCashFormatted: string;
  projectedCommitmentsCents: Cents;
  projectedCommitmentsFormatted: string;
  stressedCashGapCents: Cents;
  stressedCashGapFormatted: string;
  needsShieldDrawCents: Cents;
  needsShieldDrawFormatted: string;
  unfundedAfterShieldCents: Cents;
  unfundedAfterShieldFormatted: string;
  baselineRunwayMonths: number;
  stressedRunwayMonths: number;
  baselineRunwayLabel: string;
  stressedRunwayLabel: string;
  severityLabel: 'Tranquilo' | 'Atenção' | 'Risco de caixa';
  tone: Exclude<PayerTone, 'neutral'>;
  shieldImpactText: string;
  headlineText: string;
  recommendationText: string;
}

function formatRunwayMonthsPtBr(months: number): string {
  if (!Number.isFinite(months) || months <= 0) return '0 meses';
  const rounded = Math.round(months * 10) / 10;
  return `${String(rounded).replace('.', ',')} meses`;
}

export function buildDelayStressSummaryModel(
  stress: PayerDelayStressResult,
  shieldBalanceCents: Cents,
  isSolo: boolean,
): DelayStressSummaryModel {
  const shieldName = isSolo ? 'seu escudo' : 'escudo da casa';
  const delayedOpenCents = Math.max(0, normalizeCents(stress.delayedOpenAmountCents));
  const liquidCashCents = normalizeCents(stress.liquidCashCents);
  const projectedCommitmentsCents = Math.max(
    0,
    normalizeCents(stress.projectedCommitmentsDuringDelayCents),
  );
  const stressedCashGapCents = Math.max(0, normalizeCents(stress.stressedCashGapCents));
  const needsShieldDrawCents = Math.max(0, normalizeCents(stress.needsShieldDrawCents));
  const unfundedAfterShieldCents = Math.max(
    0,
    normalizeCents(stress.unfundedAfterShieldCents),
  );
  const safeShieldCents = Math.max(0, normalizeCents(shieldBalanceCents));

  const tone: Exclude<PayerTone, 'neutral'> =
    stress.severityPtBr === 'Risco de caixa'
      ? 'coral'
      : stress.severityPtBr === 'Atenção'
        ? 'marigold'
        : 'emerald';

  let shieldImpactText = `Sem necessidade de acionar o ${shieldName} (saldo atual de ${formatBRL(safeShieldCents)}).`;
  let headlineText = `Caixa atual suporta +${stress.extraDelayDays} dias sem faltar fôlego.`;
  let recommendationText =
    'Acompanhe as datas combinadas e mantenha o livre para gastar baseado só no que já caiu na conta.';

  if (unfundedAfterShieldCents > 0) {
    shieldImpactText = `Exige ${formatBRL(needsShieldDrawCents)} do ${shieldName} e ainda faltam ${formatBRL(unfundedAfterShieldCents)}.`;
    headlineText = `Atraso de +${stress.extraDelayDays} dias pressiona o caixa além do ${shieldName}.`;
    recommendationText =
      'Antecipe o resumo para cobrança dos repasses em aberto e segure gastos flexíveis até confirmar o pagamento.';
  } else if (needsShieldDrawCents > 0) {
    shieldImpactText = `Pode pedir até ${formatBRL(needsShieldDrawCents)} do ${shieldName} (cobre todo o intervalo).`;
    headlineText = `O ${shieldName} absorve o descompasso de +${stress.extraDelayDays} dias.`;
    recommendationText =
      'O fôlego atual aguenta com o apoio temporário da reserva; vale cobrar os atrasados antes do vencimento das contas.';
  } else if (delayedOpenCents === 0) {
    headlineText = 'Nenhum recebível selecionado entra nessa faixa de simulação.';
  }

  return {
    extraDelayDays: Math.max(1, cleanInt(stress.extraDelayDays)),
    extraDelayLabel: `+${Math.max(1, cleanInt(stress.extraDelayDays))} dias`,
    delayedReceivablesCount: Math.max(0, cleanInt(stress.delayedReceivablesCount)),
    delayedOpenCents,
    delayedOpenFormatted: formatBRL(delayedOpenCents),
    liquidCashCents,
    liquidCashFormatted: formatBRL(liquidCashCents),
    projectedCommitmentsCents,
    projectedCommitmentsFormatted: formatBRL(projectedCommitmentsCents),
    stressedCashGapCents,
    stressedCashGapFormatted: formatBRL(stressedCashGapCents),
    needsShieldDrawCents,
    needsShieldDrawFormatted: formatBRL(needsShieldDrawCents),
    unfundedAfterShieldCents,
    unfundedAfterShieldFormatted: formatBRL(unfundedAfterShieldCents),
    baselineRunwayMonths: stress.baselineRunwayMonths,
    stressedRunwayMonths: stress.stressedRunwayMonths,
    baselineRunwayLabel: formatRunwayMonthsPtBr(stress.baselineRunwayMonths),
    stressedRunwayLabel: formatRunwayMonthsPtBr(stress.stressedRunwayMonths),
    severityLabel: stress.severityPtBr,
    tone,
    shieldImpactText,
    headlineText,
    recommendationText,
  };
}

export function isStrictLocalIsoDate(raw: string): raw is ISODate {
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [yStr, mStr, dStr] = trimmed.split('-');
  const y = Number.parseInt(yStr ?? '', 10);
  const m = Number.parseInt(mStr ?? '', 10);
  const d = Number.parseInt(dStr ?? '', 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseBrlToCentsInput(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(/^R\$/i, '');
  if (!cleaned) return null;
  // Suporta "1.250,50", "1250,50", "1250.50" ou "1250"
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const cents = Math.round(parsed * 100);
  return cents > 0 ? cents : null;
}

export function formatCentsForInputPtBr(cents: Cents): string {
  const safe = Math.max(0, normalizeCents(cents));
  const reais = Math.floor(safe / 100);
  const rem = String(safe % 100).padStart(2, '0');
  return `${reais},${rem}`;
}

export interface PartialPaymentDraftParseResult {
  ok: boolean;
  error?: string;
  amountCents?: Cents;
  receivedDateLocal?: ISODate;
  targetAccountId?: string;
  note?: string;
}

export function parsePartialPaymentDraft(input: {
  amountText: string;
  receivedDateLocal: string;
  remainingCents: Cents;
  targetAccountId?: string;
  note?: string;
}): PartialPaymentDraftParseResult {
  const safeRemaining = Math.max(0, normalizeCents(input.remainingCents));
  if (safeRemaining <= 0) {
    return {
      ok: false,
      error: 'Este plantão já atingiu o líquido previsto para recebimento.',
    };
  }

  const amountCents = parseBrlToCentsInput(input.amountText);
  if (amountCents === null) {
    return {
      ok: false,
      error: 'Informe um valor recebido maior que zero (ex.: 900,00).',
    };
  }

  if (amountCents > safeRemaining) {
    return {
      ok: false,
      error: `O valor informado passa do saldo restante (${formatBRL(safeRemaining)}).`,
    };
  }

  const dateClean = input.receivedDateLocal.trim();
  if (!isStrictLocalIsoDate(dateClean)) {
    return {
      ok: false,
      error: 'Informe uma data válida no formato AAAA-MM-DD.',
    };
  }

  const cleanNote = input.note?.trim();
  const cleanAccountId = input.targetAccountId?.trim();

  return {
    ok: true,
    amountCents,
    receivedDateLocal: dateClean,
    targetAccountId: cleanAccountId || undefined,
    note: cleanNote || undefined,
  };
}

export interface CollectionMetaDraftParseResult {
  ok: boolean;
  error?: string;
  patch?: {
    invoiceOrGuideRef: string | null;
    disputeNote: string | null;
    promisedPaymentDateLocal: ISODate | null;
  };
}

export function parseCollectionMetaDraft(input: {
  invoiceOrGuideRef: string;
  disputeNote: string;
  promisedPaymentDateLocal: string;
}): CollectionMetaDraftParseResult {
  const dateTrimmed = input.promisedPaymentDateLocal.trim();
  if (dateTrimmed.length > 0 && !isStrictLocalIsoDate(dateTrimmed)) {
    return {
      ok: false,
      error: 'A data prometida precisa estar no formato AAAA-MM-DD.',
    };
  }

  const refTrimmed = input.invoiceOrGuideRef.trim();
  const noteTrimmed = input.disputeNote.trim();

  return {
    ok: true,
    patch: {
      invoiceOrGuideRef: refTrimmed.length > 0 ? refTrimmed : null,
      disputeNote: noteTrimmed.length > 0 ? noteTrimmed : null,
      promisedPaymentDateLocal:
        dateTrimmed.length > 0 ? (dateTrimmed as ISODate) : null,
    },
  };
}

export function formatCollectionDossierMetaSummary(
  dossier: CollectionDossierAndMessage,
): string {
  const countLabel =
    dossier.totalShiftsCount === 1 ? '1 plantão' : `${dossier.totalShiftsCount} plantões`;
  const daysLabel =
    dossier.maxDaysOverdue > 0
      ? ` · até ${dossier.maxDaysOverdue} ${dossier.maxDaysOverdue === 1 ? 'dia' : 'dias'} em atraso`
      : '';
  return `${countLabel} · Total a cobrar: ${formatBRL(dossier.totalRemainingDueCents)}${daysLabel}`;
}

export interface MedicalPayersStressBase {
  shifts: readonly MedicalShift[];
  todayLocal: ISODate;
  targetMonth: string;
  liquidCashCents: Cents;
  currentMonthCommitmentsCents: Cents;
  essentialMonthlyCostCents: Cents;
  shieldBalanceCents: Cents;
  pots: readonly import('../types/finance').Pot[];
  settings: import('../types/finance').HouseholdSettings;
  potMovements: readonly import('../types/finance').PotMovement[];
  isSolo: boolean;
}

export function buildMedicalPayersBundle(
  state: Pick<
    import('../types/finance').DomainSnapshotInput,
    'medicalShifts' | 'pots' | 'household' | 'potMovements'
  >,
  snapshot: Pick<import('../types/finance').FullAppDomainSnapshot, 'cockpit' | 'wealth'>,
  todayLocal: ISODate,
  targetMonth: string,
): {
  profiles: readonly PayerReliabilityProfile[];
  cards: PayerReliabilityCardModel[];
  forecast: RiskAdjustedReceivablesForecast;
  stressBase: MedicalPayersStressBase;
} {
  const profiles = computePayerReliabilityProfiles(state.medicalShifts, todayLocal);
  const states = state.medicalShifts.map((s) => resolveShiftReceivableState(s, todayLocal));
  return {
    profiles,
    cards: buildPayerReliabilityCards(profiles, states),
    forecast: buildRiskAdjustedReceivablesForecast(state.medicalShifts, profiles, todayLocal, 60),
    stressBase: {
      shifts: state.medicalShifts,
      todayLocal,
      targetMonth,
      liquidCashCents: Math.max(0, snapshot.cockpit.safeToSpend.availableIncomeCents),
      currentMonthCommitmentsCents: snapshot.cockpit.safeToSpend.protectedCommitmentsCents,
      essentialMonthlyCostCents: snapshot.wealth.shieldStatus.essentialMonthlyBaseCents,
      shieldBalanceCents: snapshot.wealth.shieldStatus.shieldBalanceCents,
      pots: state.pots,
      settings: state.household.settings,
      potMovements: state.potMovements,
      isSolo: state.household.profileMode === 'individual_solo',
    },
  };
}

export interface ShiftPartialDrawerDraft {
  amt: string;
  dt: string;
  accId: string;
  note: string;
  guide: string;
  promDt: string;
  disp: boolean;
  dispNote: string;
}

export function buildInitialPartialDrawerDraft(
  shift: Pick<MedicalShift, 'targetAccountId' | 'invoiceOrGuideRef' | 'promisedPaymentDateLocal' | 'disputeNote'>,
  todayLocal: ISODate,
  fallbackAccountId = '',
): ShiftPartialDrawerDraft {
  return {
    amt: '',
    dt: todayLocal,
    accId: shift.targetAccountId ?? fallbackAccountId,
    note: '',
    guide: shift.invoiceOrGuideRef ?? '',
    promDt: shift.promisedPaymentDateLocal ?? '',
    disp: Boolean(shift.disputeNote?.trim()),
    dispNote: shift.disputeNote ?? '',
  };
}

