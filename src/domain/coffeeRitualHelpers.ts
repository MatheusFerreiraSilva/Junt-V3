/**
 * Helpers puros do Ritual do Café em 7 Atos (V2-24).
 *
 * Zero reimplementação de fórmulas financeiras:
 * - Janela oficial (dias 25–5) e idempotência (Lei #20): `monthlyClosingEngine.ts`
 * - Sobra real e teto 100%: `rolloverAndReconciliationEngine.ts` / `monthlyClosingEngine.ts`
 * - Acerto bilateral: `partnerEqualizationEngine.ts`
 * - Carta pro WhatsApp na voz Juntô (sem jargão técnico, sem termos médicos fora do perfil).
 */

import type {
  BudgetElasticityMode,
  CarryoverRoutingMode,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  MonthlyClosingRecord,
  ProfileMode,
  SplitRuleMode,
} from '../types/finance';
import { formatBRL, safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { normalizeDopamineProfile } from './dopamineDirector';
import { FAMILY_POOL_COPY } from './familyPoolHelpers';
import {
  buildMonthlyClosingCommitPlan,
  buildMonthlyClosingRitualPreview,
  evaluateClosingWindowEligibility,
  type MonthlyClosingRitualPreview,
} from './monthlyClosingEngine';
import { resolveHouseholdPartners } from './unifiedLedger';

export type CoffeeRitualAvailabilityMode =
  | 'official'
  | 'preview'
  | 'already_closed';

export interface CoffeeRitualAvailability {
  mode: CoffeeRitualAvailabilityMode;
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  dayOfMonth: number;
  windowLabel: string;
  isWindowOpen: boolean;
  isAlreadyClosed: boolean;
  existingRecord?: MonthlyClosingRecord;
}

export interface CoffeeRitualCategoryHighlight {
  categoryId: string;
  name: string;
  spentCents: Cents;
  budgetCents: Cents;
  status: 'within' | 'over';
}

export interface CoffeeRitualDraft {
  availability: CoffeeRitualAvailability;
  preview: MonthlyClosingRitualPreview;
  categoryHighlights: CoffeeRitualCategoryHighlight[];
  withinBudgetCount: number;
  overBudgetCount: number;
  fixedBillsInGoodStanding: number;
  fixedBillsTotal: number;
  anomaliesReviewedCount: number;
  pendingShiftsOutsideCashCount: number;
  pendingShiftsOutsideCashCents: Cents;
  savedFromImpulseTotalCents: Cents;
  couplePayerName: string;
  coupleReceiverName: string;
  isCoupleAlreadyEven: boolean;
  isCoupleMode: boolean;
  idempotencySealKey: string;
  rolloverCapPercent: number;
  currentElasticityMode: BudgetElasticityMode;
}

export type CoffeeRitualCoupleAction =
  | 'mark_settled'
  | 'carry_to_next_month'
  | 'skip_solo';

export interface CoffeeRitualSealChoices {
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  carryoverRouting: CarryoverRoutingMode;
  payYourselfFirstPercent: number;
  coupleAction: CoffeeRitualCoupleAction;
  elasticityMode: BudgetElasticityMode;
  intentionNote: string;
  executeInvestmentTransferNow: boolean;
  completedAtISO: string;
}

export interface CoffeeRitualWhatsAppSummaryInput {
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  householdName: string;
  profileMode: ProfileMode;
  isPreview: boolean;
  realInflowsCents: Cents;
  realOutflowsCents: Cents;
  netSavedCents: Cents;
  carryoverRouting: CarryoverRoutingMode;
  routedToWealthCents: Cents;
  cashKeptCents: Cents;
  savedFromImpulseTotalCents: Cents;
  coupleBalanceCents: Cents;
  couplePayerName?: string;
  coupleReceiverName?: string;
  coupleAction: CoffeeRitualCoupleAction;
  elasticityMode: BudgetElasticityMode;
  intentionNote?: string;
  splitRuleMode?: SplitRuleMode;
}

const MONTH_NAMES_PT: readonly string[] = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const COFFEE_INTENTION_MAX_CHARS = 140;

const ELASTICITY_HUMAN_LABEL: Record<BudgetElasticityMode, string> = {
  wealth_acceleration: 'Foco em guardar',
  balanced_50_50: 'Equilíbrio 50/50',
  defensive_compression: 'Modo fôlego',
};

const CARRYOVER_HUMAN_LABEL: Record<CarryoverRoutingMode, string> = {
  keep_in_cash: 'Ficou livre no caixa',
  route_to_wealth: 'Foi pro Escudo e metas',
  split_50_50: 'Dividimos metade caixa, metade reserva',
};

export function formatMonthKeyHuman(monthKey: MonthKey): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const monthIdx = Math.max(0, Math.min(11, Number.parseInt(match[2], 10) - 1));
  return `${MONTH_NAMES_PT[monthIdx]} ${match[1]}`;
}

function extractDayOfMonth(isoDate: ISODate): number {
  const match = /^\d{4}-\d{2}-(\d{2})/.exec(isoDate.trim());
  if (!match) return 15;
  return Math.min(31, Math.max(1, Number.parseInt(match[1], 10)));
}

/**
 * Sanitiza a intenção opcional do novo mês:
 * remove tags HTML/scripts, colapsa quebras de linha e trunca em `<= 140` chars.
 */
export function sanitizeIntentionNote(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/javascript:/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, COFFEE_INTENTION_MAX_CHARS);
}

/**
 * Determina a disponibilidade real do Ritual do Café:
 * - Janela oficial: dias 25 a 5
 * - Fora da janela (ex.: dia 20/12): `preview` (ensaio sem fechar mês real!)
 * - Mês-alvo já fechado: `already_closed`
 */
export function getCoffeeRitualAvailability(
  state: DomainSnapshotInput,
  nowISO: string,
  simulatedWindowOpen = false,
): CoffeeRitualAvailability {
  const referenceDate: ISODate = /^\d{4}-\d{2}-\d{2}/.test(nowISO)
    ? nowISO.slice(0, 10)
    : '2026-12-20';
  const dayOfMonth = extractDayOfMonth(referenceDate);

  const eligibility = evaluateClosingWindowEligibility(state, referenceDate);

  if (eligibility.alreadySealed && eligibility.existingRecord) {
    return {
      mode: 'already_closed',
      closedMonthKey: eligibility.suggestedClosedMonthKey,
      targetMonthKey: eligibility.suggestedTargetMonthKey,
      dayOfMonth,
      windowLabel: `Temporada ${formatMonthKeyHuman(eligibility.suggestedTargetMonthKey)} já fechada ✓`,
      isWindowOpen: eligibility.isWindowOpen || simulatedWindowOpen,
      isAlreadyClosed: true,
      existingRecord: eligibility.existingRecord,
    };
  }

  if (eligibility.isWindowOpen || simulatedWindowOpen) {
    return {
      mode: 'official',
      closedMonthKey: eligibility.suggestedClosedMonthKey,
      targetMonthKey: eligibility.suggestedTargetMonthKey,
      dayOfMonth,
      windowLabel: simulatedWindowOpen && !eligibility.isWindowOpen
        ? 'Janela simulada (Diagnóstico) · fechamento ativo'
        : 'Janela oficial aberta · dias 25–5',
      isWindowOpen: true,
      isAlreadyClosed: false,
    };
  }

  return {
    mode: 'preview',
    closedMonthKey: eligibility.suggestedClosedMonthKey,
    targetMonthKey: eligibility.suggestedTargetMonthKey,
    dayOfMonth,
    windowLabel: 'Prévia — o fechamento oficial abre do dia 25 ao dia 5',
    isWindowOpen: false,
    isAlreadyClosed: false,
  };
}

/**
 * Monta os dados reais prontos para os 7 Atos do Ritual do Café
 * reutilizando integralmente `monthlyClosingEngine.ts`.
 */
export function buildCoffeeRitualDraft(params: {
  state: DomainSnapshotInput;
  nowISO: string;
  targetMonthKey?: MonthKey;
  simulatedWindowOpen?: boolean;
  overrideCarryoverRouting?: CarryoverRoutingMode;
  overrideInvestmentRatePercent?: number;
}): CoffeeRitualDraft {
  const { state, nowISO, simulatedWindowOpen = false } = params;
  const referenceDate: ISODate = /^\d{4}-\d{2}-\d{2}/.test(nowISO)
    ? nowISO.slice(0, 10)
    : '2026-12-20';
  const availability = getCoffeeRitualAvailability(
    state,
    nowISO,
    simulatedWindowOpen,
  );
  const closedMonthKey = availability.closedMonthKey;
  const targetMonthKey = params.targetMonthKey ?? availability.targetMonthKey;

  const preview = buildMonthlyClosingRitualPreview({
    state,
    closedMonthKey,
    targetMonthKey,
    referenceDate,
    overrideCarryoverRouting: params.overrideCarryoverRouting,
    overrideInvestmentRatePercent: params.overrideInvestmentRatePercent,
  });

  // Categorias dentro vs. acima da meta (tom acolhedor, sem culpa)
  const spentByCategory = new Map<string, Cents>();
  for (const tx of state.transactions) {
    if (tx.monthKey !== closedMonthKey || tx.type !== 'expense') continue;
    if (tx.installmentPurchaseId || (tx.isProgrammed && !tx.isSettled)) continue;
    if (tx.amountCents <= 0) continue;
    spentByCategory.set(
      tx.categoryId,
      safeAdd(spentByCategory.get(tx.categoryId) ?? 0, tx.amountCents),
    );
  }

  const categoryHighlights: CoffeeRitualCategoryHighlight[] = [];
  for (const budget of state.budgets) {
    if (budget.monthKey !== closedMonthKey || budget.baseLimitCents <= 0) continue;
    const catName =
      state.categories.find((c) => c.id === budget.categoryId)?.name ?? 'Categoria';
    const spent = spentByCategory.get(budget.categoryId) ?? 0;
    categoryHighlights.push({
      categoryId: budget.categoryId,
      name: catName,
      spentCents: spent,
      budgetCents: budget.baseLimitCents,
      status: spent <= budget.baseLimitCents ? 'within' : 'over',
    });
  }

  const withinBudgetCount = categoryHighlights.filter((c) => c.status === 'within').length;
  const overBudgetCount = categoryHighlights.filter((c) => c.status === 'over').length;

  const billsInClosed = state.fixedBills.filter(
    (b) => b.statusByMonth[closedMonthKey] !== undefined || b.isRecurring,
  );
  const fixedBillsInGoodStanding = billsInClosed.filter(
    (b) =>
      b.statusByMonth[closedMonthKey] === 'paid' ||
      b.statusByMonth[closedMonthKey] === 'reserved',
  ).length;

  // Plantões fora do caixa (scheduled ou completed_pending) — só medical_shift!
  const isMedical = state.household.profileMode === 'medical_shift';
  const outsideCashShifts = isMedical
    ? state.medicalShifts.filter(
        (s) =>
          s.monthKey <= closedMonthKey &&
          (s.status === 'scheduled' || s.status === 'completed_pending'),
      )
    : [];
  const pendingShiftsOutsideCashCents = outsideCashShifts.reduce((acc, s) => {
    const net =
      s.netReceivedCents ??
      Math.max(
        0,
        safeSub(
          safeSub(s.grossAmountCents, s.taxReservedCents),
          s.deductionsOrGlosasCents,
        ),
      );
    return safeAdd(acc, net);
  }, 0);

  const dopamine = normalizeDopamineProfile(state.dopamineProfile);

  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const eq = preview.act2_CoupleAndCarryover.equalization;
  const couplePayerName =
    eq.debtorRole === 'partnerA'
      ? partnerA?.name ?? 'Parceiro A'
      : eq.debtorRole === 'partnerB'
        ? partnerB?.name ?? 'Parceiro B'
        : '';
  const coupleReceiverName =
    eq.creditorRole === 'partnerA'
      ? partnerA?.name ?? 'Parceiro A'
      : eq.creditorRole === 'partnerB'
        ? partnerB?.name ?? 'Parceiro B'
        : '';

  return {
    availability,
    preview,
    categoryHighlights,
    withinBudgetCount,
    overBudgetCount,
    fixedBillsInGoodStanding,
    fixedBillsTotal: billsInClosed.length,
    anomaliesReviewedCount: preview.act1_Wrapped.topAnomalies.length,
    pendingShiftsOutsideCashCount: outsideCashShifts.length,
    pendingShiftsOutsideCashCents,
    savedFromImpulseTotalCents: dopamine.savedFromImpulseTotalCents,
    couplePayerName,
    coupleReceiverName,
    isCoupleAlreadyEven: !eq.enabled || eq.settlementAmountCents === 0,
    isCoupleMode: preview.act0_CheckIn.isCoupleMode,
    idempotencySealKey: `season_closed_${targetMonthKey}`,
    rolloverCapPercent: Math.round(
      sanitizeNumber(
        state.household.settings.elasticityConfig?.maxRolloverCarryoverPercent,
        100,
      ),
    ),
    currentElasticityMode:
      state.household.settings.elasticityConfig?.structuralSlackMode ??
      'balanced_50_50',
  };
}

/**
 * Aplica de forma pura e idempotente a avaliação de fechamento (Lei #20):
 * - Em `'preview'`: jamais fecha mês real nem duplica dados.
 * - Em `'official'`, se o `targetMonthKey` já tiver selo: retorna `{ applied: false, reason: 'already_closed' }`.
 */
export function evaluateCoffeeRitualCommitGuard(params: {
  state: DomainSnapshotInput;
  availabilityMode: CoffeeRitualAvailabilityMode;
  draft: CoffeeRitualDraft;
  choices: CoffeeRitualSealChoices;
}):
  | {
      applied: false;
      reason: 'preview_mode' | 'already_closed';
      sanitizedIntention: string;
    }
  | {
      applied: true;
      reason: 'sealed';
      sanitizedIntention: string;
      shouldEmitCoupleEqualized: boolean;
      commitPlan: ReturnType<typeof buildMonthlyClosingCommitPlan>;
    } {
  const sanitizedIntention = sanitizeIntentionNote(params.choices.intentionNote);

  if (params.availabilityMode === 'preview') {
    return {
      applied: false,
      reason: 'preview_mode',
      sanitizedIntention,
    };
  }

  const alreadySealed = (params.state.monthlyClosings ?? []).some(
    (c) => c.targetMonthKey === params.choices.targetMonthKey,
  );
  if (alreadySealed || params.availabilityMode === 'already_closed') {
    return {
      applied: false,
      reason: 'already_closed',
      sanitizedIntention,
    };
  }

  const shouldSettleCouple =
    params.choices.coupleAction === 'mark_settled' &&
    params.draft.isCoupleMode &&
    !params.draft.isCoupleAlreadyEven &&
    params.draft.preview.act2_CoupleAndCarryover.equalization.settlementAmountCents > 0;

  const commitPlan = buildMonthlyClosingCommitPlan(
    params.state,
    params.draft.preview,
    {
      closedMonthKey: params.choices.closedMonthKey,
      targetMonthKey: params.choices.targetMonthKey,
      carryoverRouting: params.choices.carryoverRouting,
      payYourselfFirstPercent: params.choices.payYourselfFirstPercent,
      executeInvestmentTransferNow: params.choices.executeInvestmentTransferNow,
      markCoupleSettlementAsPaid: shouldSettleCouple,
      completedAtISO: params.choices.completedAtISO,
    },
  );

  commitPlan.record.intentionNote = sanitizedIntention || undefined;
  commitPlan.record.elasticityMode = params.choices.elasticityMode;

  return {
    applied: true,
    reason: 'sealed',
    sanitizedIntention,
    shouldEmitCoupleEqualized: shouldSettleCouple,
    commitPlan,
  };
}

/**
 * Gera a Carta do Café para WhatsApp em 1 toque:
 * - Voz Juntô (calma, leve, humana)
 * - Zero código/jargão técnico (`__whatif_`, `[rec:`, `clean_slate`, `D30_MEDIUM`, `NaN`, `-R$ 0,00`)
 * - Zero palavra médica em `couple_standard` ou outros perfis não médicos
 */
export function generateCoffeeRitualWhatsAppText(
  input: CoffeeRitualWhatsAppSummaryInput,
): string {
  const closedLabel = formatMonthKeyHuman(input.closedMonthKey);
  const targetLabel = formatMonthKeyHuman(input.targetMonthKey);
  const cleanBalance = Object.is(input.netSavedCents, -0)
    ? 0
    : Math.round(sanitizeNumber(input.netSavedCents, 0));
  const cleanInflows = Math.max(0, Math.round(sanitizeNumber(input.realInflowsCents, 0)));
  const cleanOutflows = Math.max(0, Math.round(sanitizeNumber(input.realOutflowsCents, 0)));
  const cleanSavedImpulse = Math.max(
    0,
    Math.round(sanitizeNumber(input.savedFromImpulseTotalCents, 0)),
  );
  const cleanCouple = Math.max(0, Math.round(sanitizeNumber(input.coupleBalanceCents, 0)));
  const cleanIntention = sanitizeIntentionNote(input.intentionNote ?? '');

  const lines: string[] = [
    input.isPreview
      ? `Prévia do Ritual do Café · ${closedLabel} → ${targetLabel} (${input.householdName})`
      : `Ritual do Café · ${closedLabel} → ${targetLabel} (${input.householdName})`,
    '',
    `Entrou: ${formatBRL(cleanInflows)}`,
    `Saiu: ${formatBRL(cleanOutflows)}`,
    `Saldo do mês: ${formatBRL(cleanBalance)}`,
    `Sobra: ${CARRYOVER_HUMAN_LABEL[input.carryoverRouting]}`,
  ];

  if (input.carryoverRouting !== 'keep_in_cash' && input.routedToWealthCents > 0) {
    lines.push(`Guardado no Escudo e metas: ${formatBRL(Math.round(input.routedToWealthCents))}`);
  }

  if (cleanSavedImpulse > 0) {
    lines.push(`Protegido de impulsos (48h): ${formatBRL(cleanSavedImpulse)}`);
  }

  if (input.splitRuleMode === 'family_pool' && input.profileMode !== 'individual_solo') {
    lines.push(FAMILY_POOL_COPY.whatsappLine);
  } else if (cleanCouple > 0 && input.couplePayerName && input.coupleReceiverName) {
    if (input.coupleAction === 'mark_settled') {
      lines.push(
        `Acerto: ${input.couplePayerName} → ${input.coupleReceiverName} (${formatBRL(cleanCouple)}) marcado como acertado.`,
      );
    } else if (input.coupleAction === 'carry_to_next_month') {
      lines.push(
        `Acerto: ${formatBRL(cleanCouple)} ficou combinado pro próximo mês.`,
      );
    }
  } else if (input.profileMode !== 'individual_solo') {
    lines.push(FAMILY_POOL_COPY.noSettlementLabel + '.');
  }

  lines.push('');
  lines.push(`Clima de ${targetLabel}: ${ELASTICITY_HUMAN_LABEL[input.elasticityMode]}`);
  if (cleanIntention) {
    lines.push(`Intenção: "${cleanIntention}"`);
  }

  return lines.join('\n').replace(/-R\$\s*0,00/g, 'R$ 0,00');
}
