/**
 * Helpers puros de apresentação & view-models do Protocolo 19
 * (Etapa V3-09 · Gasto Real, Gasto Programado e Guardado para Fatura).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero localStorage.
 * - Inteiros estritos em centavos (zero `-0`, `NaN`, `Infinity`).
 * - Textos visíveis estritamente no Protocolo Refino V3 em português natural.
 */

import type { Cents, InvoiceReserveMode, PlannedExpenseStatus } from '../types/finance';
import { formatBRL, safeSub, sanitizeNumber } from '../utils/currency';
import type { HorizontalComparisonBarItem } from './flowChartsViewHelpers';
import {
  SPENDING_TRUTH_COPY,
  type InvoiceReserveSummary,
  type PlannedExpenseMonthSummary,
  type RealSpendingAndSixMonthAverageReport,
} from './spendingTruthEngine';

function normalizeZero(value: number): number {
  return value === 0 || Object.is(value, -0) ? 0 : value;
}

function toSafeInt(value: unknown): number {
  const n = Math.round(sanitizeNumber(value, 0));
  return normalizeZero(n);
}

function toNonNegInt(value: unknown): number {
  const n = toSafeInt(value);
  return n > 0 ? n : 0;
}

function formatDatePtBrShort(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export type PanelRenderState = 'ready' | 'loading' | 'empty' | 'error';

// ============================================================================
// PILAR 1 · GASTO REAL, "FORA DA ROTINA" & MÉDIA DE 6 MESES
// ============================================================================

export interface CategoryAverageBadgeModel {
  categoryId: string;
  categoryName: string;
  averageCents: Cents;
  formattedAverage: string;
  hasHistory: boolean;
  labelText: string;
}

export interface RoutineAverageDisplayModel {
  state: PanelRenderState;
  errorMessage?: string;
  monthsUsed: number;
  isPartialHistory: boolean;
  hasAnyHistory: boolean;
  historyBadgeText: string;
  historyNoteText: string;
  currentMonthRealCents: Cents;
  currentMonthRealFormatted: string;
  currentMonthRoutineCents: Cents;
  currentMonthRoutineFormatted: string;
  currentMonthOutliersCents: Cents;
  currentMonthOutliersFormatted: string;
  routineAverageCents: Cents;
  routineAverageFormatted: string;
  deltaVsAverageCents: Cents;
  deltaFormatted: string;
  deltaDirection: 'above' | 'below' | 'equal' | 'none';
  deltaBadgeText: string;
  excludedOutliersCount: number;
  excludedOutliersCents: Cents;
  outliersInclusionNote: string | null;
  comparisonBarItems: readonly HorizontalComparisonBarItem[];
  categoryAverageMap: Readonly<Record<string, CategoryAverageBadgeModel>>;
}

export interface BuildRoutineAverageDisplayInput {
  report: RealSpendingAndSixMonthAverageReport;
  isSolo?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  maxCategories?: number;
}

function buildDeltaPercentText(deltaCents: Cents, baseCents: Cents): string {
  if (baseCents <= 0) return '';
  const pct = Math.round((Math.abs(deltaCents) * 100) / baseCents);
  return pct > 0 ? ` (${pct}%)` : '';
}

export function buildRoutineAverageDisplayModel(
  input: BuildRoutineAverageDisplayInput,
): RoutineAverageDisplayModel {
  const {
    report,
    isSolo = false,
    isLoading = false,
    errorMessage = null,
    maxCategories = 6,
  } = input;

  const { consolidated, monthsUsed: rawMonths, categoriesList } = report;
  const monthsUsed = Math.max(0, Math.min(6, Math.trunc(sanitizeNumber(rawMonths, 0))));
  const hasAnyHistory = monthsUsed > 0;
  const isPartialHistory = monthsUsed < 6;

  const currentMonthRealCents = toNonNegInt(consolidated.currentMonthRealCents);
  const currentMonthRoutineCents = toNonNegInt(consolidated.currentMonthRoutineCents);
  const currentMonthOutliersCents = toNonNegInt(consolidated.currentMonthOutliersCents);
  const routineAverageCents = toNonNegInt(consolidated.routineAverageCents);
  const excludedOutliersCount = Math.max(
    0,
    Math.trunc(sanitizeNumber(consolidated.excludedOutliersCount, 0)),
  );
  const excludedOutliersCents = toNonNegInt(consolidated.excludedOutliersCents);
  const deltaVsAverageCents =
    hasAnyHistory && routineAverageCents > 0
      ? normalizeZero(toSafeInt(safeSub(currentMonthRoutineCents, routineAverageCents)))
      : 0;

  let historyBadgeText: string = SPENDING_TRUTH_COPY.noHistoryYet;
  if (monthsUsed === 1) {
    historyBadgeText = '1 mês de histórico';
  } else if (monthsUsed > 1 && monthsUsed < 6) {
    historyBadgeText = `${monthsUsed} meses de histórico`;
  } else if (monthsUsed >= 6) {
    historyBadgeText = 'Últimos 6 meses fechados';
  }

  const historyNoteText =
    monthsUsed <= 0
      ? isSolo
        ? 'Sem histórico completo ainda — seus gastos dos últimos meses fechados vão aparecer aqui conforme você usar o app.'
        : 'Sem histórico completo ainda — os gastos da família nos últimos meses fechados vão formar a média automaticamente.'
      : monthsUsed < 6
        ? consolidated.helperNotePtBr
        : 'Baseada nos últimos 6 meses fechados. Itens marcados fora da rotina continuam somando no gasto real do mês.';

  let deltaDirection: RoutineAverageDisplayModel['deltaDirection'] = 'none';
  let deltaFormatted = '—';
  let deltaBadgeText: string = SPENDING_TRUTH_COPY.noHistoryYet;

  if (hasAnyHistory && routineAverageCents > 0) {
    if (deltaVsAverageCents === 0) {
      deltaDirection = 'equal';
      deltaFormatted = 'R$ 0,00';
      deltaBadgeText = 'Na média dos últimos meses';
    } else if (deltaVsAverageCents > 0) {
      deltaDirection = 'above';
      deltaFormatted = `+${formatBRL(deltaVsAverageCents)}`;
      deltaBadgeText = `${deltaFormatted} acima da média${buildDeltaPercentText(deltaVsAverageCents, routineAverageCents)}`;
    } else {
      deltaDirection = 'below';
      deltaFormatted = `-${formatBRL(Math.abs(deltaVsAverageCents))}`;
      deltaBadgeText = `${formatBRL(Math.abs(deltaVsAverageCents))} abaixo da média${buildDeltaPercentText(deltaVsAverageCents, routineAverageCents)}`;
    }
  } else if (hasAnyHistory) {
    deltaDirection = 'equal';
    deltaFormatted = '—';
    deltaBadgeText = 'Sem gastos médios nesse período';
  }

  const outliersInclusionNote =
    currentMonthOutliersCents > 0
      ? `Inclui ${formatBRL(currentMonthOutliersCents)} marcados fora da rotina no mês atual.`
      : excludedOutliersCount > 0
        ? `${excludedOutliersCount} item(ns) fora da rotina (${formatBRL(excludedOutliersCents)}) ficam de fora apenas da média histórica.`
        : null;

  const categoryAverageMap: Record<string, CategoryAverageBadgeModel> = {};
  for (const cat of categoriesList) {
    const avg = toNonNegInt(cat.routineAverageCents);
    const hasCatHistory = monthsUsed > 0 && avg > 0;
    const formattedAverage = hasCatHistory ? formatBRL(avg) : '—';
    categoryAverageMap[cat.categoryId] = Object.freeze({
      categoryId: cat.categoryId,
      categoryName: cat.categoryName,
      averageCents: avg,
      formattedAverage,
      hasHistory: hasCatHistory,
      labelText: `${SPENDING_TRUTH_COPY.sixMonthAverage}: ${formattedAverage}`,
    });
  }

  const eligibleCats = categoriesList.filter(
    (c) =>
      toNonNegInt(c.currentMonthRealCents) > 0 ||
      toNonNegInt(c.routineAverageCents) > 0,
  );
  const visibleCats = eligibleCats.slice(0, Math.max(1, maxCategories));

  const comparisonBarItems: HorizontalComparisonBarItem[] = visibleCats.map((cat) => {
    const realMonth = toNonNegInt(cat.currentMonthRealCents);
    const avg = toNonNegInt(cat.routineAverageCents);
    const ratioPct = avg > 0 ? Math.round((realMonth * 100) / avg) : realMonth > 0 ? 100 : 0;
    const tone: HorizontalComparisonBarItem['tone'] =
      avg <= 0
        ? 'calm'
        : realMonth > avg * 1.15
          ? 'over'
          : realMonth > avg * 0.9
            ? 'watch'
            : 'calm';

    const statusLabel =
      avg <= 0
        ? 'Sem média ainda'
        : realMonth > avg
          ? `+${formatBRL(realMonth - avg)} vs média`
          : realMonth === avg
            ? 'Na média'
            : `-${formatBRL(avg - realMonth)} vs média`;

    const detailText =
      avg > 0
        ? `${SPENDING_TRUTH_COPY.realSpending} no mês: ${formatBRL(realMonth)} · ${SPENDING_TRUTH_COPY.sixMonthAverage}: ${formatBRL(avg)}.`
        : `${SPENDING_TRUTH_COPY.realSpending} no mês: ${formatBRL(realMonth)} · Ainda sem média fechada nessa área.`;

    return {
      id: cat.categoryId,
      label: cat.categoryName,
      actualCents: realMonth,
      targetCents: avg,
      actualFormatted: formatBRL(realMonth),
      targetFormatted: avg > 0 ? formatBRL(avg) : '—',
      usagePercent: ratioPct,
      statusLabel,
      tone,
      detailText,
    };
  });

  const hasData =
    currentMonthRealCents > 0 ||
    routineAverageCents > 0 ||
    excludedOutliersCount > 0 ||
    hasAnyHistory;

  const state: PanelRenderState = errorMessage?.trim()
    ? 'error'
    : isLoading
      ? 'loading'
      : !hasData
        ? 'empty'
        : 'ready';

  return Object.freeze({
    state,
    errorMessage: errorMessage?.trim() || undefined,
    monthsUsed,
    isPartialHistory,
    hasAnyHistory,
    historyBadgeText,
    historyNoteText,
    currentMonthRealCents,
    currentMonthRealFormatted: formatBRL(currentMonthRealCents),
    currentMonthRoutineCents,
    currentMonthRoutineFormatted: formatBRL(currentMonthRoutineCents),
    currentMonthOutliersCents,
    currentMonthOutliersFormatted: formatBRL(currentMonthOutliersCents),
    routineAverageCents,
    routineAverageFormatted:
      hasAnyHistory && (routineAverageCents > 0 || currentMonthRealCents === 0)
        ? formatBRL(routineAverageCents)
        : '—',
    deltaVsAverageCents,
    deltaFormatted,
    deltaDirection,
    deltaBadgeText,
    excludedOutliersCount,
    excludedOutliersCents,
    outliersInclusionNote,
    comparisonBarItems: Object.freeze(comparisonBarItems),
    categoryAverageMap: Object.freeze(categoryAverageMap),
  });
}

// ============================================================================
// PILAR 2 · GASTO PROGRAMADO (VALOR PREVISTO VS. CONFIRMADO VS. PULOU ESTE MÊS)
// ============================================================================

export interface PlannedExpenseRowModel {
  key: string;
  ruleId: string;
  source: 'recurring_rule' | 'fixed_bill';
  title: string;
  categoryId: string;
  categoryName: string;
  status: PlannedExpenseStatus;
  statusLabel: string;
  estimatedAmountCents: Cents;
  estimatedFormatted: string;
  confirmedAmountCents: Cents | null;
  confirmedFormatted: string;
  effectiveAmountCents: Cents;
  effectiveFormatted: string;
  deltaCents: Cents;
  deltaFormatted: string;
  deltaDirection: 'higher' | 'lower' | 'equal' | 'pending' | 'skipped';
  deltaHelperText: string;
  linkedTransactionId: string | null;
  hasLinkedTransaction: boolean;
  confirmedAtLabel: string;
  confirmButtonLabel: string;
  skipButtonLabel: string;
}

export interface PlannedExpenseDisplaySummary {
  state: PanelRenderState;
  errorMessage?: string;
  targetMonth: string;
  totalCount: number;
  estimatedCount: number;
  confirmedCount: number;
  skippedCount: number;
  progressSummaryText: string;
  totalEstimatedCents: Cents;
  totalConfirmedCents: Cents;
  totalEffectivePlannedCents: Cents;
  totalDeltaCents: Cents;
  helperNote: string;
  emptyTitle: string;
  emptyDescription: string;
  rows: readonly PlannedExpenseRowModel[];
}

export interface BuildPlannedExpenseRowModelsInput {
  summary: PlannedExpenseMonthSummary;
  categoryNamesById?: Record<string, string>;
  isSolo?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
}

export function buildPlannedExpenseRowModels(
  input: BuildPlannedExpenseRowModelsInput,
): PlannedExpenseDisplaySummary {
  const {
    summary,
    categoryNamesById = {},
    isSolo = false,
    isLoading = false,
    errorMessage = null,
  } = input;

  const rows: PlannedExpenseRowModel[] = summary.items.map((item) => {
    const est = toNonNegInt(item.estimatedAmountCents);
    const conf =
      item.confirmedAmountCents === null ? null : toNonNegInt(item.confirmedAmountCents);
    const eff = toNonNegInt(item.effectiveAmountCents);
    const delta = item.status === 'confirmed' ? toSafeInt(item.deltaFromEstimatedCents) : 0;

    let deltaDirection: PlannedExpenseRowModel['deltaDirection'] = 'pending';
    let deltaFormatted = '—';
    let deltaHelperText = 'Aguardando confirmação do valor real';

    if (item.status === 'skipped') {
      deltaDirection = 'skipped';
      deltaFormatted = 'R$ 0,00';
      deltaHelperText = 'Desconsiderado neste mês (não soma no previsto)';
    } else if (item.status === 'confirmed') {
      if (delta === 0) {
        deltaDirection = 'equal';
        deltaFormatted = 'R$ 0,00';
        deltaHelperText = 'Igual ao previsto';
      } else if (delta > 0) {
        deltaDirection = 'higher';
        deltaFormatted = `+${formatBRL(delta)}`;
        deltaHelperText = `${deltaFormatted} acima do previsto`;
      } else {
        deltaDirection = 'lower';
        deltaFormatted = `-${formatBRL(Math.abs(delta))}`;
        deltaHelperText = `${formatBRL(Math.abs(delta))} abaixo do previsto`;
      }
    }

    const linkedId = item.linkedTransactionId ?? null;

    return Object.freeze({
      key: item.key,
      ruleId: item.ruleId,
      source: item.source,
      title: item.title,
      categoryId: item.categoryId,
      categoryName: categoryNamesById[item.categoryId] ?? 'Geral',
      status: item.status,
      statusLabel: item.statusLabelPtBr,
      estimatedAmountCents: est,
      estimatedFormatted: formatBRL(est),
      confirmedAmountCents: conf,
      confirmedFormatted: conf === null ? '—' : formatBRL(conf),
      effectiveAmountCents: eff,
      effectiveFormatted: formatBRL(eff),
      deltaCents: delta,
      deltaFormatted,
      deltaDirection,
      deltaHelperText,
      linkedTransactionId: linkedId,
      hasLinkedTransaction: Boolean(linkedId),
      confirmedAtLabel: formatDatePtBrShort(item.confirmedAtDateLocal),
      confirmButtonLabel:
        item.status === 'confirmed' ? 'Editar valor real' : 'Confirmar valor real',
      skipButtonLabel:
        item.status === 'skipped' ? 'Desfazer pulo' : 'Pular este mês',
    });
  });

  const totalCount = rows.length;
  const activeCount = Math.max(0, totalCount - summary.skippedCount);
  const progressSummaryText =
    totalCount === 0
      ? 'Nenhum gasto programado'
      : summary.skippedCount > 0
        ? `${summary.confirmedCount} de ${activeCount} confirmados · ${summary.skippedCount} pulado(s)`
        : `${summary.confirmedCount} de ${totalCount} confirmados`;

  const state: PanelRenderState = errorMessage?.trim()
    ? 'error'
    : isLoading
      ? 'loading'
      : totalCount === 0
        ? 'empty'
        : 'ready';

  return Object.freeze({
    state,
    errorMessage: errorMessage?.trim() || undefined,
    targetMonth: summary.targetMonth,
    totalCount,
    estimatedCount: summary.estimatedCount,
    confirmedCount: summary.confirmedCount,
    skippedCount: summary.skippedCount,
    progressSummaryText,
    totalEstimatedCents: toNonNegInt(summary.totalEstimatedCents),
    totalConfirmedCents: toNonNegInt(summary.totalConfirmedCents),
    totalEffectivePlannedCents: toNonNegInt(summary.totalEffectivePlannedCents),
    totalDeltaCents: toSafeInt(summary.totalDeltaFromEstimatedCents),
    helperNote: summary.helperNotePtBr,
    emptyTitle: 'Nenhum gasto programado neste mês',
    emptyDescription: isSolo
      ? 'Cadastre suas despesas fixas acima para confirmar o valor real de cada mês.'
      : 'Cadastrem as despesas fixas da família acima para confirmar o valor real de cada mês.',
    rows: Object.freeze(rows),
  });
}

// ============================================================================
// PILAR 3 · GUARDADO PARA FATURA (COBERTURA SEM DUPLA CONTAGEM)
// ============================================================================

export type InvoiceReserveOptionId = 'off' | 'spot_only' | 'full_invoice';

export interface InvoiceReserveChoiceOption {
  id: InvoiceReserveOptionId;
  label: string;
  engineMode: InvoiceReserveMode;
  targetAmountCents: Cents;
  targetFormatted: string;
  description: string;
}

export interface InvoiceReserveCardRowModel {
  creditCardId: string;
  cardName: string;
  mode: InvoiceReserveMode;
  totalOpenInvoiceCents: Cents;
  effectiveSavedCents: Cents;
  configuredSavedCents: Cents;
  remainingToCoverCents: Cents;
  excessToReleaseCents: Cents;
  coveragePercent: number;
  statusLabel: string;
}

export interface InvoiceReserveDisplayModel {
  state: PanelRenderState;
  errorMessage?: string;
  selectedCardId: string | 'all';
  activeOption: InvoiceReserveOptionId;
  totalOpenInvoiceCents: Cents;
  totalOpenInvoiceFormatted: string;
  spotCreditCents: Cents;
  spotCreditFormatted: string;
  configuredSavedCents: Cents;
  configuredSavedFormatted: string;
  effectiveSavedCents: Cents;
  effectiveSavedFormatted: string;
  remainingToCoverCents: Cents;
  remainingToCoverFormatted: string;
  excessToReleaseCents: Cents;
  excessToReleaseFormatted: string;
  cashShortfallCents: Cents;
  cashShortfallFormatted: string;
  coveragePercent: number;
  hasUncoveredAmount: boolean;
  hasExcessToRelease: boolean;
  hasCashShortfall: boolean;
  statusTone: 'empty' | 'off' | 'partial' | 'covered' | 'excess' | 'shortfall';
  statusHeadline: string;
  antiDoubleCountingNote: string;
  shortfallWarningText: string | null;
  excessWarningText: string | null;
  options: readonly InvoiceReserveChoiceOption[];
  cardRows: readonly InvoiceReserveCardRowModel[];
}

export interface BuildInvoiceReserveDisplayInput {
  summary: InvoiceReserveSummary;
  selectedCardId?: string | 'all';
  spotCreditCents?: Cents;
  availableCashCents?: Cents;
  isSolo?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
}

function resolveOptionFromMode(mode: InvoiceReserveMode): InvoiceReserveOptionId {
  if (mode === 'off') return 'off';
  if (mode === 'full') return 'full_invoice';
  return 'spot_only';
}

export function buildInvoiceReserveDisplayModel(
  input: BuildInvoiceReserveDisplayInput,
): InvoiceReserveDisplayModel {
  const {
    summary,
    selectedCardId = 'all',
    spotCreditCents: rawSpotCents = 0,
    availableCashCents: rawCashCents,
    isSolo = false,
    isLoading = false,
    errorMessage = null,
  } = input;

  const targetCard =
    selectedCardId !== 'all'
      ? summary.cards.find((c) => c.creditCardId === selectedCardId)
      : undefined;

  const totalOpenInvoiceCents = toNonNegInt(
    targetCard ? targetCard.totalInvoiceCents : summary.totalInvoiceCents,
  );
  const configuredSavedCents = toNonNegInt(
    targetCard ? targetCard.configuredReserveCents : summary.configuredReserveCents,
  );
  const effectiveSavedCents = toNonNegInt(
    targetCard ? targetCard.effectiveReservedCents : summary.effectiveReservedCents,
  );
  const remainingToCoverCents = toNonNegInt(
    targetCard ? targetCard.remainingToCoverCents : summary.remainingToCoverCents,
  );
  const excessToReleaseCents = toNonNegInt(
    targetCard ? targetCard.excessReservedCents : summary.excessReservedCents,
  );
  const coverageBps = targetCard ? targetCard.coverageBps : summary.coverageBps;
  const coveragePercent =
    totalOpenInvoiceCents > 0
      ? Math.min(100, Math.max(0, Math.round(sanitizeNumber(coverageBps, 0) / 100)))
      : 100;

  const spotCreditCents = Math.min(totalOpenInvoiceCents, toNonNegInt(rawSpotCents));

  let activeMode: InvoiceReserveMode = 'off';
  if (targetCard) {
    activeMode = targetCard.mode;
  } else if (configuredSavedCents > 0) {
    activeMode =
      effectiveSavedCents >= totalOpenInvoiceCents && totalOpenInvoiceCents > 0
        ? 'full'
        : 'partial';
  }
  const activeOption = resolveOptionFromMode(activeMode);

  const hasExcessToRelease = excessToReleaseCents > 0;
  const hasUncoveredAmount = remainingToCoverCents > 0;
  const cashAvailable =
    rawCashCents === undefined ? null : toNonNegInt(rawCashCents);
  const cashShortfallCents =
    cashAvailable !== null && configuredSavedCents > cashAvailable
      ? toNonNegInt(safeSub(configuredSavedCents, cashAvailable))
      : 0;
  const hasCashShortfall = cashShortfallCents > 0;

  let statusTone: InvoiceReserveDisplayModel['statusTone'] = 'off';
  let statusHeadline = 'Separação desligada neste mês';

  if (totalOpenInvoiceCents <= 0 && configuredSavedCents <= 0) {
    statusTone = 'empty';
    statusHeadline = 'Nenhuma fatura aberta para guardar';
  } else if (hasExcessToRelease) {
    statusTone = 'excess';
    statusHeadline = 'Excesso para liberar';
  } else if (hasCashShortfall) {
    statusTone = 'shortfall';
    statusHeadline = 'Falta saldo em conta para cobrir tudo';
  } else if (activeOption === 'off' || effectiveSavedCents <= 0) {
    statusTone = 'off';
    statusHeadline = 'Sem valor separado para fatura';
  } else if (remainingToCoverCents === 0) {
    statusTone = 'covered';
    statusHeadline = 'Fatura aberta protegida';
  } else {
    statusTone = 'partial';
    statusHeadline = 'Cobertura parcial ativa';
  }

  const shortfallWarningText = hasCashShortfall
    ? isSolo
      ? `Faltam ${formatBRL(cashShortfallCents)} em conta para fechar o valor escolhido.`
      : `Faltam ${formatBRL(cashShortfallCents)} nas contas da família para fechar o valor escolhido.`
    : null;

  const excessWarningText = hasExcessToRelease
    ? `Excesso para liberar: ${formatBRL(excessToReleaseCents)} acima da fatura aberta (ex.: após estorno ou pagamento parcial).`
    : null;

  const options: InvoiceReserveChoiceOption[] = [
    {
      id: 'off',
      label: 'Desligado',
      engineMode: 'off',
      targetAmountCents: 0,
      targetFormatted: formatBRL(0),
      description: 'Não separa reserva dedicada de fatura neste ciclo.',
    },
    {
      id: 'spot_only',
      label: 'Só compras à vista',
      engineMode: 'partial',
      targetAmountCents: spotCreditCents,
      targetFormatted: formatBRL(spotCreditCents),
      description: 'Separa exatamente o consumo à vista (1/1) no cartão.',
    },
    {
      id: 'full_invoice',
      label: 'Fatura aberta inteira',
      engineMode: 'full',
      targetAmountCents: totalOpenInvoiceCents,
      targetFormatted: formatBRL(totalOpenInvoiceCents),
      description: 'Separa o valor completo da fatura aberta do mês.',
    },
  ];

  const cardRows: InvoiceReserveCardRowModel[] = summary.cards.map((c) => ({
    creditCardId: c.creditCardId,
    cardName: c.cardName,
    mode: c.mode,
    totalOpenInvoiceCents: toNonNegInt(c.totalInvoiceCents),
    effectiveSavedCents: toNonNegInt(c.effectiveReservedCents),
    configuredSavedCents: toNonNegInt(c.configuredReserveCents),
    remainingToCoverCents: toNonNegInt(c.remainingToCoverCents),
    excessToReleaseCents: toNonNegInt(c.excessReservedCents),
    coveragePercent:
      c.totalInvoiceCents > 0
        ? Math.min(100, Math.max(0, Math.round(sanitizeNumber(c.coverageBps, 0) / 100)))
        : 100,
    statusLabel: c.statusLabelPtBr,
  }));

  const state: PanelRenderState = errorMessage?.trim()
    ? 'error'
    : isLoading
      ? 'loading'
      : summary.cards.length === 0 && totalOpenInvoiceCents <= 0
        ? 'empty'
        : 'ready';

  return Object.freeze({
    state,
    errorMessage: errorMessage?.trim() || undefined,
    selectedCardId,
    activeOption,
    totalOpenInvoiceCents,
    totalOpenInvoiceFormatted: formatBRL(totalOpenInvoiceCents),
    spotCreditCents,
    spotCreditFormatted: formatBRL(spotCreditCents),
    configuredSavedCents,
    configuredSavedFormatted: formatBRL(configuredSavedCents),
    effectiveSavedCents,
    effectiveSavedFormatted: formatBRL(effectiveSavedCents),
    remainingToCoverCents,
    remainingToCoverFormatted: formatBRL(remainingToCoverCents),
    excessToReleaseCents,
    excessToReleaseFormatted: formatBRL(excessToReleaseCents),
    cashShortfallCents,
    cashShortfallFormatted: formatBRL(cashShortfallCents),
    coveragePercent,
    hasUncoveredAmount,
    hasExcessToRelease,
    hasCashShortfall,
    statusTone,
    statusHeadline,
    antiDoubleCountingNote:
      'A fatura aberta já entra uma vez no cálculo do mês. Este valor acompanha sua cobertura sem descontar duas vezes do Livre Hoje.',
    shortfallWarningText,
    excessWarningText,
    options: Object.freeze(options),
    cardRows: Object.freeze(cardRows),
  });
}
