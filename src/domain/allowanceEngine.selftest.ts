/**
 * Suíte #57 — Etapa V3-11:
 * Engine "Mesada" Opcional (`allowanceEngine.ts`) & Fechamento das Regras V3-06 / V3-07.
 *
 * Valida os 10 grupos obrigatórios (zero jsdom, 100% puro e determinístico):
 * 1. Padrão `mode: 'off'` -> impacto zero e compatibilidade retroativa com `allowanceReadiness`.
 * 2. Shortfall guard + plantões `scheduled` / `completed_pending` fora da sobra.
 * 3. Conservação exata Maiores Restos (`10001c` em 2 -> `[5001, 5000]`).
 * 4. `proportional_income` cai para `equal` quando ambas as rendas são 0.
 * 5. `custom_fixed` escala proporcionalmente quando soma > bolo efetivo.
 * 6. 3 políticas de rollover (`reset`, `accumulate_capped`, `return_to_surplus`).
 * 7. Estouro (`overageCents > 0`) gera `remainingCents = 0` e `carryoverOut = 0` (nunca negativo).
 * 8. Ponte anti-dupla contagem (`credit_1x_only` e `full_open_invoice`) + tipos excluídos.
 * 9. `runtimeInvariantAudit`: Regra V3-07 (válido + violações sintéticas).
 * 10. Hidratação legada JSON, imutabilidade (`Object.freeze`), zero `NaN`/`-0` e 4 destinos da sobra.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import type { Transaction } from '../types/finance';
import {
  allocateAllowancePool,
  buildAllowancePeriodClosePatch,
  computeAllowanceMonthlySummary,
  computeAvailableSurplusForAllowance,
  DEFAULT_ALLOWANCE_CONFIG,
  isEligibleAllowanceExpense,
  normalizeAllowanceConfig,
  resolveAllowancePartners,
} from './allowanceEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import { auditAllowanceRule } from './runtimeInvariantAudit';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

function makeExpenseTx(
  id: string,
  householdId: string,
  amountCents: number,
  partnerId: string,
  overrides?: Partial<Transaction>,
): Transaction {
  return {
    id,
    householdId,
    type: 'expense',
    description: `Despesa ${id}`,
    amountCents,
    date: '2026-12-10',
    monthKey: '2026-12',
    categoryId: 'cat_leisure',
    paymentMethod: 'pix',
    paidByUid: partnerId,
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    allowancePartnerId: partnerId,
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

export function runAllowanceEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  const base = createSeedSnapshot('couple_standard', '2026-12-14');
  const partners = resolveAllowancePartners(base.household);
  const partnerA = partners[0];
  const partnerB = partners[1];

  // 1. Default mode: 'off' -> zero pool, zero deduction, snapshot backwards-compatible
  {
    const offSummary = computeAllowanceMonthlySummary({
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: base.transactions,
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const coreSnap = selectFullAppSnapshot(base, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
      viewScope: 'couple',
    });
    const familySnap = buildFamilyFinancialSnapshot({
      state: base,
      coreSnapshot: coreSnap,
      fireState: createDefaultFirePortfolioState(),
      asOfDateLocal: '2026-12-14',
    });
    check(
      '1. Padrão mode="off" gera impacto zero e preserva allowanceReadiness legado',
      DEFAULT_ALLOWANCE_CONFIG.mode === 'off' &&
        offSummary.mode === 'off' &&
        offSummary.effectivePoolCents === 0 &&
        offSummary.safeToSpendImpact.netSafeToSpendDeductionCents === 0 &&
        offSummary.safeToSpendImpact.safeToSpendAfterAllowanceCents ===
          offSummary.safeToSpendImpact.safeToSpendBeforeAllowanceCents &&
        familySnap.allowanceSummary.mode === 'off' &&
        familySnap.allowanceReadiness.status === 'inactive_until_v3_11',
    );
  }

  // 2. Shortfall guard + medical shifts scheduled / completed_pending excluded
  {
    const medBase = createSeedSnapshot('medical_shift', '2026-12-14');
    const medWithHugePending = {
      ...medBase,
      medicalShifts: [
        ...medBase.medicalShifts,
        {
          id: 'shift_synth_pending',
          householdId: medBase.household.id,
          hospitalName: 'Hosp Futuro',
          date: '2026-12-20',
          monthKey: '2026-12',
          shiftType: 'day_12h' as const,
          durationHours: 12,
          grossAmountCents: 900_000,
          expectedPaymentDate: '2026-12-28',
          status: 'completed_pending' as const,
          doctorUid: Object.keys(medBase.household.members)[0],
          taxRateSnapshot: 0.1,
          taxReservedCents: 90_000,
          deductionsOrGlosasCents: 0,
        },
        {
          id: 'shift_synth_sched',
          householdId: medBase.household.id,
          hospitalName: 'Hosp Escala',
          date: '2026-12-25',
          monthKey: '2026-12',
          shiftType: 'night_12h' as const,
          durationHours: 12,
          grossAmountCents: 700_000,
          expectedPaymentDate: '2026-12-30',
          status: 'scheduled' as const,
          doctorUid: Object.keys(medBase.household.members)[0],
          taxRateSnapshot: 0.1,
          taxReservedCents: 70_000,
          deductionsOrGlosasCents: 0,
        },
      ],
    };
    const surplusWithout = computeAvailableSurplusForAllowance({
      household: medBase.household,
      accounts: medBase.accounts,
      transactions: medBase.transactions,
      installments: medBase.installments,
      fixedBills: medBase.fixedBills,
      medicalShifts: medBase.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const surplusWith = computeAvailableSurplusForAllowance({
      household: medWithHugePending.household,
      accounts: medWithHugePending.accounts,
      transactions: medWithHugePending.transactions,
      installments: medWithHugePending.installments,
      fixedBills: medWithHugePending.fixedBills,
      medicalShifts: medWithHugePending.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const shortfallSummary = computeAllowanceMonthlySummary({
      household: medWithHugePending.household,
      accounts: medWithHugePending.accounts,
      creditCards: medWithHugePending.creditCards,
      transactions: medWithHugePending.transactions,
      installments: medWithHugePending.installments,
      fixedBills: medWithHugePending.fixedBills,
      medicalShifts: medWithHugePending.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: surplusWith.availableSurplusCents + 500_000,
        splitMode: 'equal',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    check(
      '2. Plantões pendentes/agendados ficam fora da sobra e shortfall limita bolo efetivo',
      surplusWith.availableSurplusCents === surplusWithout.availableSurplusCents &&
        surplusWith.excludedPendingShiftsCents >
          surplusWithout.excludedPendingShiftsCents &&
        shortfallSummary.hasShortfall &&
        shortfallSummary.effectivePoolCents === surplusWith.availableSurplusCents &&
        shortfallSummary.shortfallCents === 500_000,
    );
  }

  // 3. Largest-remainder exact conservation (10001c across 2 -> [5001, 5000])
  {
    const eqAlloc = allocateAllowancePool({
      effectivePoolCents: 10_001,
      partners,
      splitMode: 'equal',
    });
    check(
      '3. Conservação exata por Maiores Restos (10001c -> [5001, 5000])',
      partners.length === 2 &&
        eqAlloc.allocations[0].allocatedCents === 5_001 &&
        eqAlloc.allocations[1].allocatedCents === 5_000 &&
        eqAlloc.allocatedTotalCents === 10_001,
    );
  }

  // 4. proportional_income fallback to equal when both incomes are 0
  {
    const zeroIncomePartners = partners.map((p) => ({
      ...p,
      monthlyIncomeCents: 0,
    }));
    const propFallback = allocateAllowancePool({
      effectivePoolCents: 10_001,
      partners: zeroIncomePartners,
      splitMode: 'proportional_income',
    });
    check(
      '4. proportional_income cai para equal quando ambas as rendas são zero',
      propFallback.fallbackApplied === 'proportional_to_equal' &&
        propFallback.splitModeUsed === 'equal' &&
        propFallback.allocations[0].allocatedCents === 5_001 &&
        propFallback.allocations[1].allocatedCents === 5_000,
    );
  }

  // 5. custom_fixed proportional scaling when sum > effectivePoolCents
  {
    const customScaled = allocateAllowancePool({
      effectivePoolCents: 10_000,
      partners,
      splitMode: 'custom_fixed',
      customFixedByPartnerId: {
        [partnerA.uid]: 12_000,
        [partnerB.uid]: 8_000,
      },
    });
    const customExact = allocateAllowancePool({
      effectivePoolCents: 10_000,
      partners,
      splitMode: 'custom_fixed',
      customFixedByPartnerId: {
        [partnerA.uid]: 3_000,
        [partnerB.uid]: 4_000,
      },
    });
    check(
      '5. custom_fixed escala proporcionalmente acima do bolo e mantém exato abaixo',
      customScaled.scaledDownCustomFixed &&
        customScaled.allocations[0].allocatedCents === 6_000 &&
        customScaled.allocations[1].allocatedCents === 4_000 &&
        customScaled.allocatedTotalCents === 10_000 &&
        !customExact.scaledDownCustomFixed &&
        customExact.allocatedTotalCents === 7_000,
    );
  }

  // 6. All 3 rollover policies: reset, accumulate_capped, return_to_surplus
  {
    const commonBase = {
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: base.transactions,
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    };
    const resetSum = computeAllowanceMonthlySummary({
      ...commonBase,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'reset',
      },
    });
    const capSum = computeAllowanceMonthlySummary({
      ...commonBase,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 4_000,
      },
    });
    const returnSum = computeAllowanceMonthlySummary({
      ...commonBase,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'return_to_surplus',
      },
    });
    const resetPatch = buildAllowancePeriodClosePatch(resetSum, '2027-01', '2026-12-31');
    const capPatch = buildAllowancePeriodClosePatch(capSum, '2027-01', '2026-12-31');
    const returnPatch = buildAllowancePeriodClosePatch(returnSum, '2027-01', '2026-12-31');

    check(
      '6. Três políticas de rollover respeitam teto e devolução à sobra',
      resetPatch.byPartnerId[partnerA.uid] === 0 &&
        resetPatch.returnedToSurplusCents === 0 &&
        capPatch.byPartnerId[partnerA.uid] === 4_000 &&
        capPatch.byPartnerId[partnerB.uid] === 4_000 &&
        capPatch.returnedToSurplusCents === 12_000 &&
        returnPatch.byPartnerId[partnerA.uid] === 0 &&
        returnPatch.returnedToSurplusCents === 20_000,
    );
  }

  // 7. Overage handling: remaining=0, overage>0, carryoverOut=0 (never negative)
  {
    const overageTx = makeExpenseTx(
      'tx_allow_over',
      base.household.id,
      15_000,
      partnerA.uid,
    );
    const overSummary = computeAllowanceMonthlySummary({
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: [...base.transactions, overageTx],
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 10_000,
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const pA = overSummary.partners.find((p) => p.partnerId === partnerA.uid)!;
    const overPatch = buildAllowancePeriodClosePatch(overSummary, '2027-01', '2026-12-31');
    check(
      '7. Estouro zera sobra e carryover do parceiro sem dívida negativa',
      pA.remainingCents === 0 &&
        pA.overageCents === 5_000 &&
        pA.projectedCarryoverOutCents === 0 &&
        overPatch.byPartnerId[partnerA.uid] === 0,
    );
  }

  // 8. Anti-double-counting bridge (credit_1x_only & full_open_invoice) + excluded tx types
  {
    const creditCardId = base.creditCards[0]?.id ?? 'all';
    const credit1x = makeExpenseTx(
      'tx_allow_c1x',
      base.household.id,
      4_000,
      partnerA.uid,
      { paymentMethod: 'credit', creditCardId },
    );
    const creditInst = makeExpenseTx(
      'tx_allow_cinst',
      base.household.id,
      3_000,
      partnerA.uid,
      {
        paymentMethod: 'credit',
        creditCardId,
        installmentPurchaseId: 'inst_dummy_1',
        installmentNumber: 1,
      },
    );
    const excludedTxs: Transaction[] = [
      makeExpenseTx('tx_ex_inc', base.household.id, 9_999, partnerA.uid, { type: 'income' }),
      makeExpenseTx('tx_ex_trf', base.household.id, 8_888, partnerA.uid, { type: 'internal_transfer' }),
      makeExpenseTx('tx_ex_pot', base.household.id, 7_777, partnerA.uid, { type: 'pot_movement' }),
      makeExpenseTx('tx_ex_inv', base.household.id, 6_666, partnerA.uid, { type: 'invoice_payment' }),
      makeExpenseTx('tx_ex_vlt', base.household.id, 5_555, partnerA.uid, { type: 'vault_reserve' }),
    ];
    const invoiceReserves = {
      [`${creditCardId}:2026-12`]: {
        key: `${creditCardId}:2026-12`,
        creditCardId,
        monthKey: '2026-12',
        mode: 'partial' as const,
        reservedAmountCents: 10_000,
        updatedAtDateLocal: '2026-12-14',
      },
    };
    const sum1x = computeAllowanceMonthlySummary({
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: [...base.transactions, credit1x, creditInst, ...excludedTxs],
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      invoiceReserves,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        invoiceReserveCoverageMode: 'credit_1x_only',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const sumFull = computeAllowanceMonthlySummary({
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: [...base.transactions, credit1x, creditInst, ...excludedTxs],
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      invoiceReserves,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        invoiceReserveCoverageMode: 'full_open_invoice',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    check(
      '8. Ponte anti-dupla contagem diferencia credit_1x_only vs full_open_invoice e exclui não-despesas',
      excludedTxs.every((tx) => !isEligibleAllowanceExpense(tx)) &&
        sum1x.totals.spentCents === 7_000 &&
        sum1x.safeToSpendImpact.eligibleCreditAllowanceSpentCents === 4_000 &&
        sumFull.safeToSpendImpact.eligibleCreditAllowanceSpentCents === 7_000 &&
        sum1x.safeToSpendImpact.isDoubleCountingBlocked &&
        sumFull.safeToSpendImpact.isDoubleCountingBlocked,
    );
  }

  // 9. Regra V3-07 audit (valid + synthetic violations)
  {
    const validSummary = computeAllowanceMonthlySummary({
      household: base.household,
      accounts: base.accounts,
      creditCards: base.creditCards,
      transactions: base.transactions,
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 5_000,
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const auditOk = auditAllowanceRule(validSummary, { state: base });
    const synthBadPool = auditAllowanceRule({
      ...validSummary,
      effectivePoolCents: validSummary.effectivePoolCents + 1,
    });
    const synthBadOff = auditAllowanceRule({
      ...validSummary,
      mode: 'off',
      effectivePoolCents: 100,
    });
    const synthBadCap = auditAllowanceRule({
      ...validSummary,
      partners: validSummary.partners.map((p, idx) =>
        idx === 0 ? { ...p, projectedCarryoverOutCents: 99_999 } : p,
      ),
    });
    check(
      '9. Regra V3-07 aprova estado íntegro e rejeita violações sintéticas',
      auditOk.passed &&
        !synthBadPool.passed &&
        !synthBadOff.passed &&
        !synthBadCap.passed,
    );
  }

  // 10. Legacy JSON hydration, Object.freeze immutability, zero NaN/-0, 4 surplus destinations
  {
    const frozenState = deepFreeze(createSeedSnapshot('couple_standard', '2026-12-14'));
    const normalized = normalizeAllowanceConfig({
      mode: 'optional_enabled',
      monthlyPoolTargetCents: -500,
      rolloverCapPerPartnerCents: Number.NaN,
    });
    const legacyExport = exportSnapshotAsJSON(base);
    const reimported = parseImportedSnapshotJSON(legacyExport);
    const migrated = migrateSnapshotToV2(reimported);

    const summaryFrozen = computeAllowanceMonthlySummary({
      household: frozenState.household,
      accounts: frozenState.accounts,
      creditCards: frozenState.creditCards,
      transactions: frozenState.transactions,
      installments: frozenState.installments,
      fixedBills: frozenState.fixedBills,
      medicalShifts: frozenState.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 10_000,
        splitMode: 'equal',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });

    const numericFields = [
      normalized.monthlyPoolTargetCents,
      normalized.rolloverCapPerPartnerCents,
      summaryFrozen.effectivePoolCents,
      summaryFrozen.unallocatedSurplusCents,
      summaryFrozen.safeToSpendImpact.netSafeToSpendDeductionCents,
    ];
    const cleanInts = numericFields.every(
      (v) => Number.isInteger(v) && Number.isFinite(v) && !Object.is(v, -0) && v >= 0,
    );

    check(
      '10. Hidratação legada, imutabilidade (Object.freeze), zero NaN/-0 e 4 destinos da sobra',
      cleanInts &&
        migrated.accounts.length === base.accounts.length &&
        summaryFrozen.availableSurplusDestinations.length === 4 &&
        summaryFrozen.availableSurplusDestinations.includes('shield_p1') &&
        summaryFrozen.availableSurplusDestinations.includes('dreams_p2') &&
        summaryFrozen.availableSurplusDestinations.includes('fire_queue') &&
        summaryFrozen.availableSurplusDestinations.includes('keep_in_cash'),
    );
  }

  return { passed, results };
}
