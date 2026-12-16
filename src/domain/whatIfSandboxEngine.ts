import type {
  BankAccount,
  Cents,
  DomainSnapshotInput,
  FixedBill,
  FullAppDomainSnapshot,
  InstallmentPurchase,
  ISODate,
  MedicalShift,
  MonthKey,
  Pot,
  WhatIfComparisonResult,
  WhatIfScenarioDraft,
} from '../types/finance';
import {
  formatBRL,
  safeAdd,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import { selectFullAppSnapshot } from './domainSelectors';
import { diffMonths } from './occurrenceProjection';
import { resolveHouseholdPartners } from './unifiedLedger';

export interface SimulateWhatIfScenarioParams {
  state: DomainSnapshotInput;
  baselineSnapshot: FullAppDomainSnapshot;
  draft: WhatIfScenarioDraft;
  targetMonth?: MonthKey;
  referenceDate?: ISODate;
}

function cloneDomainSnapshot(state: DomainSnapshotInput): DomainSnapshotInput {
  const clonedMembers: DomainSnapshotInput['household']['members'] = {};
  for (const [uid, member] of Object.entries(state.household.members)) {
    clonedMembers[uid] = { ...member };
  }

  return {
    ...state,
    household: {
      ...state.household,
      members: clonedMembers,
      settings: {
        ...state.household.settings,
        customCategorySplits: state.household.settings.customCategorySplits
          ? { ...state.household.settings.customCategorySplits }
          : undefined,
        learnedMerchantCategories:
          state.household.settings.learnedMerchantCategories?.map((r) => ({
            ...r,
          })),
        elasticityConfig: state.household.settings.elasticityConfig
          ? {
              ...state.household.settings.elasticityConfig,
              categoryPolicies: {
                ...state.household.settings.elasticityConfig.categoryPolicies,
              },
            }
          : undefined,
      },
    },
    accounts: state.accounts.map((a): BankAccount => ({ ...a })),
    creditCards: state.creditCards.map((c) => ({ ...c })),
    categories: state.categories.map((c) => ({ ...c })),
    transactions: state.transactions.map((t) => ({
      ...t,
      splits: t.splits ? t.splits.map((s) => ({ ...s })) : undefined,
    })),
    installments: state.installments.map(
      (i): InstallmentPurchase => ({ ...i }),
    ),
    fixedBills: state.fixedBills.map(
      (b): FixedBill => ({
        ...b,
        statusByMonth: { ...b.statusByMonth },
      }),
    ),
    budgets: state.budgets.map((b) => ({ ...b })),
    reinforcements: state.reinforcements.map((r) => ({ ...r })),
    medicalShifts: state.medicalShifts.map((s): MedicalShift => ({ ...s })),
    careerCosts: state.careerCosts.map((c) => ({ ...c })),
    pots: state.pots.map(
      (p): Pot => ({
        ...p,
        dreams: p.dreams ? p.dreams.map((d) => ({ ...d })) : undefined,
        projectionConfig: p.projectionConfig
          ? { ...p.projectionConfig }
          : undefined,
      }),
    ),
    potMovements: state.potMovements.map((pm) => ({ ...pm })),
    agreements: state.agreements.map((ag) => ({
      ...ag,
      history: ag.history.map((h) => ({ ...h })),
    })),
    recurringRules: state.recurringRules?.map((r) => ({
      ...r,
      historicalAmountsCents: [...r.historicalAmountsCents],
      splitOverride: r.splitOverride ? { ...r.splitOverride } : undefined,
    })),
    medicalTaxProfiles: state.medicalTaxProfiles?.map((p) => ({
      ...p,
      hospitalRegimeOverrides: p.hospitalRegimeOverrides
        ? { ...p.hospitalRegimeOverrides }
        : undefined,
    })),
    reconciliationAdjustments: state.reconciliationAdjustments?.map((a) => ({
      ...a,
    })),
    allowanceCommitments: state.allowanceCommitments?.map((c) => ({ ...c })),
    wishQuarantine: state.wishQuarantine?.map((w) => ({ ...w })),
    monthlyClosings: state.monthlyClosings?.map((m) => ({ ...m })),
  };
}

function adjustPrimaryAccountCashInClone(
  accounts: BankAccount[],
  deltaCents: Cents,
): void {
  if (deltaCents === 0) return;
  const targetAccount =
    accounts.find((a) => !a.isVaultAccount && a.ownerUid === 'joint') ??
    accounts.find((a) => !a.isVaultAccount) ??
    accounts[0];
  if (!targetAccount) return;

  targetAccount.initialBalanceCents = safeAdd(
    targetAccount.initialBalanceCents,
    deltaCents,
  );
  targetAccount.currentBalanceCents = safeAdd(
    targetAccount.currentBalanceCents,
    deltaCents,
  );
}

/**
 * Laboratório Sandbox "E Se?" (`DELTA × ORÁCULO` — Lei Inviolável #16):
 * Simula combinações hipotéticas em uma cópia isolada em memória de `DomainSnapshotInput`
 * executando `selectFullAppSnapshot` sem jamais mutar estado reativo, `localStorage` ou Firestore.
 */
export function simulateWhatIfScenario({
  state,
  baselineSnapshot,
  draft,
  targetMonth: explicitMonth,
  referenceDate: explicitRefDate,
}: SimulateWhatIfScenarioParams): WhatIfComparisonResult {
  const targetMonth: MonthKey =
    explicitMonth ?? baselineSnapshot.cockpit.safeToSpend.monthKey;
  const referenceDate: ISODate = explicitRefDate ?? `${targetMonth}-14`;
  const effectiveScope = baselineSnapshot.effectiveScope;

  const clonedState = cloneDomainSnapshot(state);
  const { partnerA, partnerB } = resolveHouseholdPartners(clonedState.household);

  // 1. +N Plantões Extras Líquidos no Mês
  const extraShiftsCount = Math.max(
    0,
    Math.trunc(sanitizeNumber(draft.extraShiftsCount, 0)),
  );
  const extraShiftNetCents = Math.max(
    0,
    Math.round(sanitizeNumber(draft.extraShiftNetCents, 0)),
  );
  if (extraShiftsCount > 0 && extraShiftNetCents > 0) {
    const doctorUid =
      Object.values(clonedState.household.members).find(
        (m) => m.isMedicalProfessional,
      )?.uid ??
      partnerA?.uid ??
      'u_owner';

    for (let i = 0; i < extraShiftsCount; i += 1) {
      clonedState.medicalShifts.push({
        id: `__whatif_shift_${i + 1}`,
        householdId: clonedState.household.id,
        hospitalName: 'Simulação Plantão Extra',
        date: referenceDate,
        monthKey: targetMonth,
        shiftType: 'night_12h',
        durationHours: 12,
        grossAmountCents: extraShiftNetCents,
        expectedPaymentDate: referenceDate,
        actualPaymentDate: referenceDate,
        status: 'paid_reconciled',
        doctorUid,
        taxRateSnapshot: 0,
        taxReservedCents: 0,
        deductionsOrGlosasCents: 0,
        netReceivedCents: extraShiftNetCents,
        notes: 'Simulação efêmera Sandbox E Se?',
      });
    }
  }

  // 2. Quitação Antecipada de Carnê com Desconto
  if (draft.prepayInstallmentId) {
    const purchase = clonedState.installments.find(
      (p) => p.id === draft.prepayInstallmentId && p.isActive,
    );
    if (purchase) {
      const totalCount = Math.max(
        1,
        Math.trunc(sanitizeNumber(purchase.installmentCount, 1)),
      );
      const anticipated = Math.max(
        0,
        Math.trunc(sanitizeNumber(purchase.anticipatedCount, 0)),
      );
      const effectiveMax = totalCount - anticipated;
      const currentIdx =
        diffMonths(purchase.firstInstallmentMonth, targetMonth) + 1;
      const startOpenIdx = Math.max(1, currentIdx);

      if (startOpenIdx <= effectiveMax) {
        const slices = splitInstallmentCents(
          purchase.totalAmountCents,
          totalCount,
        );
        let grossRemainingCents = 0;
        for (let idx = startOpenIdx; idx <= effectiveMax; idx += 1) {
          grossRemainingCents = safeAdd(
            grossRemainingCents,
            slices[idx - 1] ?? 0,
          );
        }

        const safeDiscountBps = Math.min(
          9000,
          Math.max(0, Math.round(sanitizeNumber(draft.prepayDiscountBps, 0))),
        );
        const discountCents = Math.round(
          (grossRemainingCents * safeDiscountBps) / 10_000,
        );
        const netToPayTodayCents = Math.max(
          0,
          safeSub(grossRemainingCents, discountCents),
        );

        purchase.anticipatedCount = purchase.installmentCount;
        purchase.anticipationDiscountCents = safeAdd(
          purchase.anticipationDiscountCents,
          discountCents,
        );
        purchase.isActive = false;

        adjustPrimaryAccountCashInClone(
          clonedState.accounts,
          -netToPayTodayCents,
        );
      }
    }
  }

  // 3. Nova Despesa Fixa Mensal
  const newMonthlyFixedExpenseCents = Math.max(
    0,
    Math.round(sanitizeNumber(draft.newMonthlyFixedExpenseCents, 0)),
  );
  if (newMonthlyFixedExpenseCents > 0) {
    clonedState.fixedBills.push({
      id: '__whatif_fixed_bill',
      householdId: clonedState.household.id,
      title: 'Simulação Nova Despesa Fixa',
      amountCents: newMonthlyFixedExpenseCents,
      dueDay: 15,
      categoryId: 'cat_moradia',
      statusByMonth: {
        [targetMonth]: 'pending',
      },
      scope:
        clonedState.household.profileMode === 'individual_solo'
          ? 'partnerA'
          : effectiveScope,
      isRecurring: true,
    });
  }

  // 4. Sobrescrita Temporária de Peso de Rateio do Casal
  if (
    typeof draft.customSplitWeightA === 'number' &&
    Number.isFinite(draft.customSplitWeightA) &&
    partnerA &&
    partnerB &&
    clonedState.household.profileMode !== 'individual_solo'
  ) {
    const boundedWeightA = Number(
      Math.min(0.95, Math.max(0.05, draft.customSplitWeightA)).toFixed(4),
    );
    clonedState.household.members[partnerA.uid].incomeWeight = boundedWeightA;
    clonedState.household.members[partnerB.uid].incomeWeight = Number(
      (1 - boundedWeightA).toFixed(4),
    );
    clonedState.household.settings.splitRuleMode = 'proportional';
  }

  // 5. Aporte Extra no Bloco 1 (Escudo Patrimonial)
  const extraShieldCents = Math.max(
    0,
    Math.round(sanitizeNumber(draft.extraMonthlyShieldContributionCents, 0)),
  );
  if (extraShieldCents > 0) {
    const pot1 = clonedState.pots.find((p) => p.pillar === 'shield_p1');
    if (pot1) {
      pot1.balanceCents = safeAdd(pot1.balanceCents, extraShieldCents);
      pot1.investedPrincipalCents = safeAdd(
        pot1.investedPrincipalCents,
        extraShieldCents,
      );
      adjustPrimaryAccountCashInClone(clonedState.accounts, -extraShieldCents);
    }
  }

  // Recalcula snapshot completo isolado via Fachada Única
  const sandboxSnapshot = selectFullAppSnapshot(clonedState, {
    targetMonth,
    referenceDate,
    viewScope: effectiveScope,
    selectedCreditCardId: 'all',
    forecastHorizonMonths: 12,
  });

  const baseline = {
    safeToSpendCents: baselineSnapshot.cockpit.safeToSpend.safeToSpendCents,
    dailySafeQuotaCents:
      baselineSnapshot.cockpit.safeToSpend.dailySafeQuotaCents,
    shieldedMonths: baselineSnapshot.wealth.shieldStatus.shieldedMonths,
    maxInstallmentCommitmentPercent:
      baselineSnapshot.credit.capHorizon.maxCommitmentPercent,
    settlementAmountCents:
      baselineSnapshot.couple.equalization.settlementAmountCents,
  };

  const simulated = {
    safeToSpendCents: sandboxSnapshot.cockpit.safeToSpend.safeToSpendCents,
    dailySafeQuotaCents:
      sandboxSnapshot.cockpit.safeToSpend.dailySafeQuotaCents,
    shieldedMonths: sandboxSnapshot.wealth.shieldStatus.shieldedMonths,
    maxInstallmentCommitmentPercent:
      sandboxSnapshot.credit.capHorizon.maxCommitmentPercent,
    settlementAmountCents:
      sandboxSnapshot.couple.equalization.settlementAmountCents,
  };

  const deltas = {
    safeToSpendDeltaCents: safeSub(
      simulated.safeToSpendCents,
      baseline.safeToSpendCents,
    ),
    dailyQuotaDeltaCents: safeSub(
      simulated.dailySafeQuotaCents,
      baseline.dailySafeQuotaCents,
    ),
    shieldMonthsDelta: Number(
      (simulated.shieldedMonths - baseline.shieldedMonths).toFixed(1),
    ),
    maxCommitmentPercentDelta: Number(
      (
        simulated.maxInstallmentCommitmentPercent -
        baseline.maxInstallmentCommitmentPercent
      ).toFixed(1),
    ),
    coupleTransferDeltaCents: safeSub(
      simulated.settlementAmountCents,
      baseline.settlementAmountCents,
    ),
  };

  const capPercent = sanitizeNumber(
    state.household.settings.installmentCapPercent,
    25,
  );
  const newCashValleyIntroduced =
    sandboxSnapshot.flowHub.calendarCashflow.hasCashValley &&
    !baselineSnapshot.flowHub.calendarCashflow.hasCashValley;

  let verdictTone: WhatIfComparisonResult['verdictTone'] = 'positive';
  let verdictSummary: string;

  if (
    sandboxSnapshot.cockpit.safeToSpend.rawNetBalanceCents < 0 ||
    (simulated.safeToSpendCents === 0 && deltas.safeToSpendDeltaCents < 0) ||
    simulated.maxInstallmentCommitmentPercent > capPercent ||
    newCashValleyIntroduced
  ) {
    verdictTone = 'danger';
    verdictSummary =
      sandboxSnapshot.cockpit.safeToSpend.rawNetBalanceCents < 0
        ? `Risco de caixa negativo: o cenário simulado deixa déficit de ${formatBRL(sandboxSnapshot.cockpit.safeToSpend.deficitCents)} no Livre para Gastar.`
        : simulated.maxInstallmentCommitmentPercent > capPercent
          ? `Teto de parcelas ultrapassado (${simulated.maxInstallmentCommitmentPercent.toFixed(1).replace('.', ',')}% vs. ${capPercent}%).`
          : 'O cenário cria vale negativo no calendário diário do mês.';
  } else if (
    deltas.safeToSpendDeltaCents < 0 ||
    deltas.maxCommitmentPercentDelta > 0
  ) {
    verdictTone = 'caution';
    const impactSign = deltas.safeToSpendDeltaCents < 0 ? '-' : '+';
    verdictSummary = `Impacto controlado com atenção: Livre para Gastar varia ${impactSign}${formatBRL(Math.abs(deltas.safeToSpendDeltaCents))}${deltas.shieldMonthsDelta > 0 ? ` e o Escudo sobe +${deltas.shieldMonthsDelta.toFixed(1).replace('.', ',')} meses` : ''}.`;
  } else {
    verdictTone = 'positive';
    verdictSummary = `Cenário favorável: Livre para Gastar varia +${formatBRL(Math.max(0, deltas.safeToSpendDeltaCents))}${deltas.maxCommitmentPercentDelta < 0 ? ` com alívio de ${Math.abs(deltas.maxCommitmentPercentDelta).toFixed(1).replace('.', ',')}% no teto de parcelas` : ''}.`;
  }

  return {
    baseline,
    simulated,
    deltas,
    sandboxSnapshot,
    verdictTone,
    verdictSummary,
  };
}
