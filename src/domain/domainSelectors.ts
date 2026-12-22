import type {
  ActiveInstallmentCarnet,
  Cents,
  CockpitDomainData,
  CoupleHubDomainData,
  CreditScreenDomainData,
  DomainSnapshotInput,
  FixedBillsMonthSummary,
  FixedBillStatus,
  FixedBillStatusItem,
  FullAppDomainSnapshot,
  MedicalCareerDomainData,
  NotificationItem,
  ResolvedScopeAndVisibility,
  SelectorQueryParams,
  ViewScope,
  VisibilityFlags,
  WealthProtocolXDomainData,
} from '../types/finance';
import {
  formatBRL,
  safeAdd,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import { buildMonthlyCalendarCashflow } from './calendarEngine';
import { analyzeCardBillingCycles } from './cardCycleEngine';
import { calculateMedicalCareerBreakEven } from './careerCostEngine';
import { buildMacroCashflowForecast } from './cashflowForecastEngine';
import {
  buildInvoiceTripartiteSummary,
  calculateInstallmentCapHorizon,
  evaluateCreditHealthScore,
} from './creditDebitEngine';
import { computeActiveAllowanceCommitmentsForMonth } from './decisionEngine';
import { calculateFoodPacing } from './foodPacingEngine';
import { buildMicroenvironmentsMap } from './microenvironmentConfig';
import { evaluateClosingWindowEligibility } from './monthlyClosingEngine';
import { diffMonths } from './occurrenceProjection';
import {
  buildCopilotWhatsAppSummary,
  calculatePartnerEqualization,
} from './partnerEqualizationEngine';
import {
  computeCategoryBudgetsStatus,
  suggestBudgetRebalance,
} from './rebalanceBudgetEngine';
import { projectRecurringOccurrencesForMonth } from './recurringEngine';
import { analyzeRolloverAndReconciliation } from './rolloverAndReconciliationEngine';
import { calculateSafeToSpend } from './safeToSpendEngine';
import {
  calculateWindfallAllocation,
  evaluateProtocolXStatus,
} from './shieldEngine';
import {
  buildHospitalScoreboard,
  summarizeMedicalShiftsForMonth,
} from './shiftsEngine';
import {
  buildUnifiedLedger,
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

/**
 * Resolve o escopo efetivo e as flags de visibilidade determinísticas por ProfileMode & ExperienceTier.
 */
export function resolveEffectiveScopeAndVisibility(
  household: DomainSnapshotInput['household'],
  requestedScope: ViewScope,
): ResolvedScopeAndVisibility {
  const isSolo = household.profileMode === 'individual_solo';
  const effectiveScope: ViewScope = isSolo ? 'partnerA' : requestedScope;
  const isAdvancedTier = household.experienceTier === 'advanced';

  const visibilityFlags: VisibilityFlags = {
    showCoupleFeatures: !isSolo,
    showMedicalModule: household.profileMode === 'medical_shift',
    showCollegeBanner: household.profileMode === 'college_mode',
    isAdvancedTier,
    showVplSimulator: isAdvancedTier,
    showProtocolXDetails: isAdvancedTier,
  };

  return { effectiveScope, visibilityFlags };
}

function buildFixedBillsMonthSummary(
  state: DomainSnapshotInput,
  targetMonth: SelectorQueryParams['targetMonth'],
  effectiveScope: ViewScope,
): FixedBillsMonthSummary {
  const items: FixedBillStatusItem[] = [];
  let paidCount = 0;
  let reservedCount = 0;
  let pendingCount = 0;
  let totalAmountCents: Cents = 0;
  let paidAmountCents: Cents = 0;
  let reservedAmountCents: Cents = 0;
  let pendingAmountCents: Cents = 0;

  for (const bill of state.fixedBills) {
    const status: FixedBillStatus =
      bill.statusByMonth[targetMonth] ?? 'pending';
    const effectiveAmountCents = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      effectiveScope,
      state.household,
    );
    if (effectiveAmountCents <= 0) continue;

    items.push({ bill, status, effectiveAmountCents });
    totalAmountCents = safeAdd(totalAmountCents, effectiveAmountCents);

    if (status === 'paid') {
      paidCount += 1;
      paidAmountCents = safeAdd(paidAmountCents, effectiveAmountCents);
    } else if (status === 'reserved') {
      reservedCount += 1;
      reservedAmountCents = safeAdd(reservedAmountCents, effectiveAmountCents);
    } else {
      pendingCount += 1;
      pendingAmountCents = safeAdd(pendingAmountCents, effectiveAmountCents);
    }
  }

  return {
    monthKey: targetMonth,
    totalCount: items.length,
    paidCount,
    reservedCount,
    pendingCount,
    totalAmountCents,
    paidAmountCents,
    reservedAmountCents,
    pendingAmountCents,
    items,
  };
}

function resolveMonthlyNetIncomeBaseCents(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
  effectiveScope: ViewScope,
): Cents {
  let confirmedTxIncome: Cents = 0;
  for (const tx of state.transactions) {
    if (
      tx.monthKey !== params.targetMonth ||
      tx.type !== 'income' ||
      !tx.isSettled
    ) {
      continue;
    }
    confirmedTxIncome = safeAdd(
      confirmedTxIncome,
      resolveTransactionEffectiveAmountForScope(
        tx,
        effectiveScope,
        state.household,
      ),
    );
  }

  const shiftsSummary = summarizeMedicalShiftsForMonth({
    shifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
  });

  const realizedIncome = safeAdd(
    confirmedTxIncome,
    shiftsSummary.receivedNetCents,
  );
  if (realizedIncome > 0) {
    return realizedIncome;
  }

  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  if (
    state.household.profileMode === 'individual_solo' ||
    effectiveScope === 'couple'
  ) {
    return Object.values(state.household.members).reduce(
      (acc, m) =>
        safeAdd(
          acc,
          Math.max(0, Math.round(sanitizeNumber(m.monthlyIncomeCents, 0))),
        ),
      0,
    );
  }

  if (effectiveScope === 'partnerA' && partnerA) {
    return Math.max(
      0,
      Math.round(sanitizeNumber(partnerA.monthlyIncomeCents, 0)),
    );
  }
  if (effectiveScope === 'partnerB' && partnerB) {
    return Math.max(
      0,
      Math.round(sanitizeNumber(partnerB.monthlyIncomeCents, 0)),
    );
  }

  return 0;
}

/**
 * Seletor do Cockpit Executivo (HomeScreen — Regra dos 3 Blocos).
 */
export function selectCockpitData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): CockpitDomainData {
  const { effectiveScope, visibilityFlags } =
    resolveEffectiveScopeAndVisibility(state.household, params.viewScope);

  const safeToSpend = calculateSafeToSpend({
    household: state.household,
    accounts: state.accounts,
    transactions: state.transactions,
    installments: state.installments,
    fixedBills: state.fixedBills,
    medicalShifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    referenceDate: params.referenceDate,
    scope: effectiveScope,
  });

  const budgetsReport = computeCategoryBudgetsStatus({
    categories: state.categories,
    budgets: state.budgets,
    reinforcements: state.reinforcements,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
  });

  const foodPacing = calculateFoodPacing({
    targetMonth: params.targetMonth,
    referenceDate: params.referenceDate,
    statuses: budgetsReport.statuses,
    categories: state.categories,
  });

  const fixedBillsSummary = buildFixedBillsMonthSummary(
    state,
    params.targetMonth,
    effectiveScope,
  );

  const programmedExpenses = state.transactions.filter(
    (tx) =>
      tx.monthKey === params.targetMonth &&
      tx.type === 'expense' &&
      Boolean(tx.isProgrammed) &&
      !tx.isSettled &&
      resolveTransactionEffectiveAmountForScope(
        tx,
        effectiveScope,
        state.household,
      ) > 0,
  );

  return {
    effectiveScope,
    visibilityFlags,
    safeToSpend,
    budgetsReport,
    foodPacing,
    fixedBillsSummary,
    programmedExpenses,
  };
}

/**
 * Seletor do Hub de Fluxo (Extrato, Triagem, Calendário e Projeções 3–24m).
 */
export function selectFlowHubData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
) {
  const { effectiveScope } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );

  const ledgerEntries = buildUnifiedLedger({
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
  });

  let pendingTriageCount = 0;
  let possibleDuplicateCount = 0;

  for (const entry of ledgerEntries) {
    if (entry.triageStatus === 'pending_triage') {
      pendingTriageCount += 1;
    } else if (entry.triageStatus === 'possible_duplicate') {
      possibleDuplicateCount += 1;
    }
  }

  const calendarCashflow = buildMonthlyCalendarCashflow({
    household: state.household,
    accounts: state.accounts,
    creditCards: state.creditCards,
    transactions: state.transactions,
    installments: state.installments,
    fixedBills: state.fixedBills,
    medicalShifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
  });

  const macroForecast = buildMacroCashflowForecast({
    household: state.household,
    accounts: state.accounts,
    transactions: state.transactions,
    installments: state.installments,
    fixedBills: state.fixedBills,
    medicalShifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    horizonMonths: params.forecastHorizonMonths ?? 12,
    scope: effectiveScope,
  });

  return {
    effectiveScope,
    ledgerEntries,
    pendingTriageCount,
    possibleDuplicateCount,
    calendarCashflow,
    macroForecast,
  };
}

/**
 * Seletor do Módulo de Crédito (Tripartite, Teto 12m, Score Unificado e Carnês).
 */
export function selectCreditScreenData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): CreditScreenDomainData {
  const { effectiveScope } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );
  const selectedCardId = params.selectedCreditCardId ?? 'all';
  const monthlyNetIncomeBaseCents = resolveMonthlyNetIncomeBaseCents(
    state,
    params,
    effectiveScope,
  );

  const tripartiteSummary = buildInvoiceTripartiteSummary({
    creditCards: state.creditCards,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
    creditCardId: selectedCardId,
  });

  const capHorizon = calculateInstallmentCapHorizon({
    installments: state.installments,
    targetMonth: params.targetMonth,
    monthlyNetIncomeBaseCents,
    installmentCapPercent: state.household.settings.installmentCapPercent,
    scope: effectiveScope,
    household: state.household,
  });

  const creditScore = evaluateCreditHealthScore({
    tripartiteSummary,
    capHorizon,
    installments: state.installments,
    scope: effectiveScope,
    household: state.household,
  });

  const activeCarnets: ActiveInstallmentCarnet[] = [];
  for (const purchase of state.installments) {
    if (!purchase.isActive) continue;
    if (
      selectedCardId !== 'all' &&
      purchase.creditCardId !== selectedCardId
    ) {
      continue;
    }

    const effectiveTotal = resolveAmountForScope(
      purchase.totalAmountCents,
      purchase.scope,
      purchase.categoryId,
      effectiveScope,
      state.household,
    );
    if (effectiveTotal <= 0) continue;

    const totalCount = Math.max(1, purchase.installmentCount);
    const effectiveMax = totalCount - Math.max(0, purchase.anticipatedCount);
    const rawIdx =
      diffMonths(purchase.firstInstallmentMonth, params.targetMonth) + 1;
    const currentInstallmentNumber =
      rawIdx >= 1 && rawIdx <= effectiveMax ? rawIdx : null;

    const startRemainingIdx = Math.max(1, rawIdx);
    const remainingInstallments =
      startRemainingIdx <= effectiveMax
        ? effectiveMax - startRemainingIdx + 1
        : 0;
    if (remainingInstallments <= 0) continue;

    const slices = splitInstallmentCents(purchase.totalAmountCents, totalCount);
    let remainingBalanceCents: Cents = 0;
    for (let idx = startRemainingIdx; idx <= effectiveMax; idx += 1) {
      remainingBalanceCents = safeAdd(
        remainingBalanceCents,
        resolveAmountForScope(
          slices[idx - 1] ?? 0,
          purchase.scope,
          purchase.categoryId,
          effectiveScope,
          state.household,
        ),
      );
    }

    const nextSliceRaw = slices[startRemainingIdx - 1] ?? 0;
    const nextSliceCents = resolveAmountForScope(
      nextSliceRaw,
      purchase.scope,
      purchase.categoryId,
      effectiveScope,
      state.household,
    );

    activeCarnets.push({
      purchase,
      currentInstallmentNumber,
      remainingInstallments,
      remainingBalanceCents,
      nextSliceCents,
    });
  }

  return {
    effectiveScope,
    monthlyNetIncomeBaseCents,
    tripartiteSummary,
    capHorizon,
    creditScore,
    activeCarnets,
  };
}

/**
 * Seletor da Carreira Médica (Plantões, Cofre Tributário, Scoreboard e Break-Even).
 */
export function selectMedicalCareerData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): MedicalCareerDomainData {
  const { effectiveScope } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );

  const shiftsSummary = summarizeMedicalShiftsForMonth({
    shifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
  });

  const hospitalScoreboard = buildHospitalScoreboard(
    state.medicalShifts,
    params.referenceDate,
  );

  const careerBreakEven = calculateMedicalCareerBreakEven({
    careerCosts: state.careerCosts,
    shifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    scope: effectiveScope,
    household: state.household,
  });

  return {
    effectiveScope,
    shiftsSummary,
    emTransitoCents: shiftsSummary.pendingNetCents,
    taxReserveVaultCents: shiftsSummary.taxVaultLockedCents,
    hospitalScoreboard,
    careerBreakEven,
  };
}

/**
 * Seletor do Protocolo X (3 Potes, Escudo Patrimonial, Sonhos e WindfallRouter).
 */
export function selectWealthProtocolXData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
  overrideFirePortfolioTotalCents?: Cents,
): WealthProtocolXDomainData {
  const { effectiveScope } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );

  const potsForEvaluation =
    typeof overrideFirePortfolioTotalCents === 'number' &&
    Number.isFinite(overrideFirePortfolioTotalCents)
      ? state.pots.map((pot) =>
          pot.pillar === 'freedom_p3'
            ? {
                ...pot,
                balanceCents: Math.max(0, Math.round(overrideFirePortfolioTotalCents)),
              }
            : pot,
        )
      : state.pots;

  const shieldStatus = evaluateProtocolXStatus({
    pots: potsForEvaluation,
    settings: state.household.settings,
    potMovements: state.potMovements,
    targetMonth: params.targetMonth,
  });

  const defaultWindfallSuggestion = calculateWindfallAllocation({
    windfallAmountCents: 500000, // referência R$ 5.000,00
    shieldStatus,
  });

  return {
    effectiveScope,
    shieldStatus,
    pots: state.pots,
    potMovements: state.potMovements,
    defaultWindfallSuggestion,
  };
}

/**
 * Seletor do Hub do Casal (Equalização, Combinados e Resumo WhatsApp Copiloto).
 */
export function selectCoupleHubData(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): CoupleHubDomainData {
  const { effectiveScope } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );

  const equalization = calculatePartnerEqualization({
    household: state.household,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: params.targetMonth,
  });

  const safeToSpend = calculateSafeToSpend({
    household: state.household,
    accounts: state.accounts,
    transactions: state.transactions,
    installments: state.installments,
    fixedBills: state.fixedBills,
    medicalShifts: state.medicalShifts,
    targetMonth: params.targetMonth,
    referenceDate: params.referenceDate,
    scope: effectiveScope,
  });

  const shieldStatus = evaluateProtocolXStatus({
    pots: state.pots,
    settings: state.household.settings,
    potMovements: state.potMovements,
    targetMonth: params.targetMonth,
  });

  const copilotWhatsAppText = buildCopilotWhatsAppSummary({
    household: state.household,
    targetMonth: params.targetMonth,
    equalization,
    safeToSpend,
    shieldStatus,
    agreements: state.agreements,
  });

  return {
    effectiveScope,
    equalization,
    agreements: state.agreements,
    copilotWhatsAppText,
  };
}

function deriveNotificationsFromDomains(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
  domains: {
    visibilityFlags: VisibilityFlags;
    cockpit: CockpitDomainData;
    flowHub: ReturnType<typeof selectFlowHubData>;
    credit: CreditScreenDomainData;
    wealth: WealthProtocolXDomainData;
  },
): NotificationItem[] {
  const items: NotificationItem[] = [];
  const createdAt = `${params.referenceDate}T09:00:00.000Z`;

  if (domains.flowHub.calendarCashflow.hasCashValley) {
    items.push({
      id: `notif_valley_${params.targetMonth}`,
      severity: 'critical',
      title: 'Alerta de Caixa Negativo no mês',
      message: `Dia ${domains.flowHub.calendarCashflow.firstValleyDate} projetado em ${formatBRL(domains.flowHub.calendarCashflow.lowestProjectedBalanceCents)}. Antecipe reservas ou ajuste vencimentos.`,
      actionRoute: 'flow',
      createdAt,
      isRead: false,
    });
  }

  if (domains.cockpit.foodPacing.status === 'critical') {
    items.push({
      id: `notif_pacing_${params.targetMonth}`,
      severity: 'critical',
      title: 'Ritmo acelerado em Alimentação',
      message: domains.cockpit.foodPacing.humanMessage,
      actionRoute: 'cockpit',
      createdAt,
      isRead: false,
    });
  }

  for (const status of domains.cockpit.budgetsReport.statuses) {
    if (status.overrunCents <= 0) continue;
    const suggestion = suggestBudgetRebalance({
      deficitCategoryId: status.categoryId,
      statuses: domains.cockpit.budgetsReport.statuses,
    });
    const suggestionHint = suggestion
      ? ` Sugestão: remanejar de ${suggestion.donorCategoryName}.`
      : '';
    items.push({
      id: `notif_overrun_${status.categoryId}_${params.targetMonth}`,
      severity: 'warning',
      title: `${status.categoryName} ultrapassou o limite`,
      message: `Excedente de ${formatBRL(status.overrunCents)}.${suggestionHint}`,
      actionRoute: 'cockpit',
      createdAt,
      isRead: false,
    });
  }

  const refDayMatch = /^\d{4}-\d{2}-(\d{2})$/.exec(params.referenceDate);
  const refDay = refDayMatch ? Number.parseInt(refDayMatch[1], 10) : 1;

  for (const card of state.creditCards) {
    const daysToDue = card.dueDay - refDay;
    if (daysToDue >= 0 && daysToDue <= 5) {
      const cardInvoice = buildInvoiceTripartiteSummary({
        creditCards: state.creditCards,
        transactions: state.transactions,
        installments: state.installments,
        targetMonth: params.targetMonth,
        scope: domains.cockpit.effectiveScope,
        household: state.household,
        creditCardId: card.id,
      });
      if (cardInvoice.totalInvoiceCents > 0) {
        items.push({
          id: `notif_card_due_${card.id}_${params.targetMonth}`,
          severity: 'warning',
          title: `Fatura ${card.name} vence em breve`,
          message: `Vencimento dia ${card.dueDay} no total de ${formatBRL(cardInvoice.totalInvoiceCents)}.`,
          actionRoute: 'credit',
          createdAt,
          isRead: false,
        });
      }
    }
  }

  if (domains.visibilityFlags.showMedicalModule) {
    const overduePendingShifts = state.medicalShifts.filter(
      (s) =>
        s.status === 'completed_pending' &&
        s.expectedPaymentDate < params.referenceDate,
    );
    if (overduePendingShifts.length > 0) {
      items.push({
        id: `notif_overdue_shifts_${params.targetMonth}`,
        severity: 'warning',
        title: 'Plantões com repasse em atraso',
        message: `${overduePendingShifts.length} plantão(ões) aguardando conciliação além do prazo previsto.`,
        actionRoute: 'medical',
        createdAt,
        isRead: false,
      });
    }
  }

  if (
    domains.wealth.shieldStatus.isShieldFloorBreached &&
    domains.wealth.shieldStatus.essentialMonthlyBaseCents > 0
  ) {
    items.push({
      id: `notif_shield_floor_${params.targetMonth}`,
      severity: 'warning',
      title: 'Escudo Patrimonial abaixo de 3 meses',
      message: `Cobertura atual de ${domains.wealth.shieldStatus.shieldedMonths.toFixed(1).replace('.', ',')} meses. Priorize o Pote 1 antes de novos aportes.`,
      actionRoute: 'wealth',
      createdAt,
      isRead: false,
    });
  }

  if (
    domains.flowHub.possibleDuplicateCount > 0 ||
    domains.flowHub.pendingTriageCount > 0
  ) {
    items.push({
      id: `notif_triage_${params.targetMonth}`,
      severity:
        domains.flowHub.possibleDuplicateCount > 0 ? 'warning' : 'info',
      title: 'Lançamentos aguardando conferência',
      message: `${domains.flowHub.possibleDuplicateCount} possível(is) duplicidade(s) e ${domains.flowHub.pendingTriageCount} item(ns) para triagem.`,
      actionRoute: 'flow',
      createdAt,
      isRead: false,
    });
  }

  const severityRank: Record<NotificationItem['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  items.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return items;
}

/**
 * Seletor determinístico de notificações priorizadas.
 */
export function selectNotifications(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): NotificationItem[] {
  const { visibilityFlags } = resolveEffectiveScopeAndVisibility(
    state.household,
    params.viewScope,
  );
  const cockpit = selectCockpitData(state, params);
  const flowHub = selectFlowHubData(state, params);
  const credit = selectCreditScreenData(state, params);
  const wealth = selectWealthProtocolXData(state, params);

  return deriveNotificationsFromDomains(state, params, {
    visibilityFlags,
    cockpit,
    flowHub,
    credit,
    wealth,
  });
}

/**
 * Fachada agregadora completa para o FinanceContext e assistente contextual Gemini.
 */
export function selectFullAppSnapshot(
  state: DomainSnapshotInput,
  params: SelectorQueryParams,
): FullAppDomainSnapshot {
  const { effectiveScope, visibilityFlags } =
    resolveEffectiveScopeAndVisibility(state.household, params.viewScope);

  const cockpit = selectCockpitData(state, params);
  const flowHub = selectFlowHubData(state, params);
  const credit = selectCreditScreenData(state, params);
  const medical = selectMedicalCareerData(state, params);
  const wealth = selectWealthProtocolXData(state, params);

  // Reaproveita cálculos já feitos para montar CoupleHub sem redundância
  const equalization = calculatePartnerEqualization({
    household: state.household,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: params.targetMonth,
  });

  const copilotWhatsAppText = buildCopilotWhatsAppSummary({
    household: state.household,
    targetMonth: params.targetMonth,
    equalization,
    safeToSpend: cockpit.safeToSpend,
    shieldStatus: wealth.shieldStatus,
    agreements: state.agreements,
  });

  const couple: CoupleHubDomainData = {
    effectiveScope,
    equalization,
    agreements: state.agreements,
    copilotWhatsAppText,
  };

  const notifications = deriveNotificationsFromDomains(state, params, {
    visibilityFlags,
    cockpit,
    flowHub,
    credit,
    wealth,
  });

  const recurrences = projectRecurringOccurrencesForMonth(
    state,
    params.targetMonth,
    params.referenceDate,
  );
  const cardCycles = analyzeCardBillingCycles(state, params.referenceDate);
  const wealthProjections = buildWealthStudioProjections(
    state,
    params.targetMonth,
    60,
  );
  const rolloverSummary = analyzeRolloverAndReconciliation(
    state,
    params.targetMonth,
    params.referenceDate,
    effectiveScope,
  );
  const rawAllowanceSummary = computeActiveAllowanceCommitmentsForMonth(
    state.allowanceCommitments,
    params.targetMonth,
  );
  const allowanceCommitmentsSummary = {
    ...rawAllowanceSummary,
    totalCommittedCents: rawAllowanceSummary.totalMonthlyCents,
    activeItems: rawAllowanceSummary.activeCommitments,
  };
  const closingEligibility = evaluateClosingWindowEligibility(
    state,
    params.referenceDate,
  );

  const baseSnapshot = {
    effectiveScope,
    visibilityFlags,
    cockpit,
    flowHub,
    credit,
    medical,
    wealth,
    couple,
    notifications,
    recurrences,
    cardCycles,
    wealthProjections,
    rolloverSummary,
    allowanceCommitmentsSummary,
    closingEligibility,
  };

  const microenvironments = buildMicroenvironmentsMap(
    baseSnapshot as FullAppDomainSnapshot,
    state,
  );

  return {
    ...baseSnapshot,
    microenvironments,
  };
}
