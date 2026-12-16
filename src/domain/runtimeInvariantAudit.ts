import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  TransactionType,
} from '../types/finance';
import { safeAdd, safeSub } from '../utils/currency';
import { selectCockpitData } from './domainSelectors';
import { resolveHouseholdPartners } from './unifiedLedger';
import { auditShieldLiquidityGuard } from './wealthProjectionEngine';

export interface RuntimeLawAuditItem {
  lawNumber: number;
  title: string;
  passed: boolean;
  detail: string;
}

export type InvariantCheckResult = RuntimeLawAuditItem;

export interface RuntimeInvariantAuditReport {
  allPassed: boolean;
  passedCount: number;
  totalLaws: number;
  laws: RuntimeLawAuditItem[];
}

const ZERO_SUM_TX_TYPES: ReadonlySet<TransactionType> = new Set([
  'internal_transfer',
  'invoice_payment',
  'vault_reserve',
  'pot_movement',
]);

function isFiniteInt(value: number | undefined): boolean {
  if (value === undefined) return true;
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value)
  );
}

/**
 * Auditor em tempo real das 20 Leis Invioláveis do Juntô (.ai-docs/02_MATH_INVARIANTS.md)
 * sobre o estado ativo e seu snapshot derivado.
 */
export function auditSnapshotInvariants(
  state: DomainSnapshotInput,
  snapshot: FullAppDomainSnapshot,
): RuntimeInvariantAuditReport {
  const { safeToSpend } = snapshot.cockpit;
  const { tripartiteSummary } = snapshot.credit;
  const targetMonth = safeToSpend.monthKey;

  // Lei 1 & Precisão Inteira: Fonte única + todos os campos monetários são inteiros finitos em centavos
  const allAccountsInt = state.accounts.every(
    (a) =>
      isFiniteInt(a.initialBalanceCents) && isFiniteInt(a.currentBalanceCents),
  );
  const allTxInt = state.transactions.every((t) => isFiniteInt(t.amountCents));
  const allInstallmentsInt = state.installments.every(
    (i) =>
      isFiniteInt(i.totalAmountCents) &&
      isFiniteInt(i.installmentAmountCents) &&
      isFiniteInt(i.anticipationDiscountCents),
  );
  const allPotsInt = state.pots.every(
    (p) =>
      isFiniteInt(p.balanceCents) &&
      isFiniteInt(p.investedPrincipalCents) &&
      isFiniteInt(p.targetCents),
  );
  const allShiftsInt = state.medicalShifts.every(
    (s) =>
      isFiniteInt(s.grossAmountCents) &&
      isFiniteInt(s.taxReservedCents) &&
      isFiniteInt(s.deductionsOrGlosasCents) &&
      isFiniteInt(s.netReceivedCents),
  );
  const law1Passed =
    isFiniteInt(safeToSpend.safeToSpendCents) &&
    isFiniteInt(safeToSpend.availableIncomeCents) &&
    allAccountsInt &&
    allTxInt &&
    allInstallmentsInt &&
    allPotsInt &&
    allShiftsInt;

  // Lei 2: Caixa Verificável (Cofres carimbados deduzidos antes da liquidez livre >= 0)
  const expectedRawNet = safeSub(
    safeToSpend.availableIncomeCents,
    safeAdd(
      safeToSpend.protectedCommitmentsCents,
      safeToSpend.currentConsumptionCents,
    ),
  );
  const law2Passed =
    safeToSpend.billReserveVaultCents >= 0 &&
    safeToSpend.taxReserveVaultCents >= 0 &&
    safeToSpend.safeToSpendCents >= 0 &&
    safeToSpend.rawNetBalanceCents === expectedRawNet &&
    safeToSpend.safeToSpendCents === Math.max(0, expectedRawNet);

  // Lei 3: Tripartição Exata da Fatura
  const tripartiteSum = safeAdd(
    tripartiteSummary.oldInstallmentsCents,
    tripartiteSummary.newInstallmentsCents,
    tripartiteSummary.spotCreditCents,
  );
  const law3Passed = tripartiteSum === tripartiteSummary.totalInvoiceCents;

  // Lei 4: Conservação Orçamentária (Soma efetiva = Soma base + Reserva Livre injetada)
  const { invariantCheck, statuses } = snapshot.cockpit.budgetsReport;
  const expectedEffectiveTotal = safeAdd(
    invariantCheck.totalBaseCents,
    invariantCheck.freeReserveInjectedCents,
  );
  const law4Passed =
    invariantCheck.isBalanced &&
    invariantCheck.totalEffectiveCents === expectedEffectiveTotal &&
    statuses.every((s) => s.effectiveLimitCents >= 0);

  // Lei 5: Ocorrência Única de Parcelamento (zero duplicação física de parcelas)
  const physicalCountByInstallment = new Map<string, number>();
  for (const tx of state.transactions) {
    if (tx.installmentPurchaseId) {
      physicalCountByInstallment.set(
        tx.installmentPurchaseId,
        (physicalCountByInstallment.get(tx.installmentPurchaseId) ?? 0) + 1,
      );
    }
  }
  const hasDuplicatedInstallmentDocs = Array.from(
    physicalCountByInstallment.values(),
  ).some((count) => count > 1);
  const allInstallmentsValidShape = state.installments.every(
    (inst) =>
      inst.installmentCount >= 2 &&
      inst.anticipatedCount >= 0 &&
      inst.anticipatedCount <= inst.installmentCount,
  );
  const law5Passed = !hasDuplicatedInstallmentDocs && allInstallmentsValidShape;

  // Lei 6: Competência vs. Caixa Médico (plantões agendados/pendentes nunca entram no caixa pago)
  const activeMonthShifts = state.medicalShifts.filter(
    (s) => s.monthKey === targetMonth,
  );
  const paidMonthShifts = activeMonthShifts.filter(
    (s) => s.status === 'paid_reconciled',
  );
  const expectedTaxVaultTotal = paidMonthShifts.reduce(
    (acc, s) => safeAdd(acc, s.taxReservedCents),
    0,
  );
  const law6Passed =
    snapshot.medical.taxReserveVaultCents <= expectedTaxVaultTotal &&
    snapshot.medical.emTransitoCents >= 0 &&
    safeToSpend.pendingShiftsReceivableCents >= 0;

  // Lei 7: Integridade do Escudo Patrimonial (nenhum pote negativo e Meses Blindados fiéis)
  const { shieldStatus } = snapshot.wealth;
  const pot1 = state.pots.find((p) => p.pillar === 'shield_p1');
  const expectedShieldedMonths =
    shieldStatus.essentialMonthlyBaseCents > 0
      ? Math.round(
          ((pot1?.balanceCents ?? 0) / shieldStatus.essentialMonthlyBaseCents) *
            10,
        ) / 10
      : 0;
  const law7Passed =
    state.pots.every((p) => p.balanceCents >= 0) &&
    shieldStatus.shieldBalanceCents === Math.max(0, pot1?.balanceCents ?? 0) &&
    shieldStatus.shieldedMonths === expectedShieldedMonths;

  // Lei 8: Integridade dos Combinados & Soma dos Pesos de Rateio
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const { equalization } = snapshot.couple;
  let law8Passed = false;
  if (state.household.profileMode === 'individual_solo' || !partnerB) {
    law8Passed = !equalization.enabled && equalization.settlementAmountCents === 0;
  } else if (partnerA && partnerB) {
    const weightsSum = partnerA.incomeWeight + partnerB.incomeWeight;
    const dueTotal = safeAdd(
      equalization.partnerADueCents,
      equalization.partnerBDueCents,
    );
    law8Passed =
      Math.abs(weightsSum - 1) <= 0.001 &&
      dueTotal === equalization.totalSharedCents;
  }

  // Lei 9: Soma Zero em Transferências Internas
  const zeroSumTxIds = new Set(
    state.transactions
      .filter((t) => ZERO_SUM_TX_TYPES.has(t.type))
      .map((t) => t.id),
  );
  const ledgerZeroSumConsistent = snapshot.flowHub.ledgerEntries
    .filter((entry) => zeroSumTxIds.has(entry.id))
    .every((entry) => entry.flowDirection === 'neutral_transfer');
  const law9Passed = ledgerZeroSumConsistent;

  // Lei 10: Coerência Temporal & Multi-Escopo
  const calendarValid = snapshot.flowHub.calendarCashflow.days.every((day) =>
    isFiniteInt(day.projectedBalanceCents),
  );
  let multiScopeConsistent = true;
  if (state.household.profileMode !== 'individual_solo' && partnerB) {
    const scopeCheckA = selectCockpitData(state, {
      targetMonth,
      referenceDate: targetMonth + '-14',
      viewScope: 'partnerA',
    });
    const scopeCheckB = selectCockpitData(state, {
      targetMonth,
      referenceDate: targetMonth + '-14',
      viewScope: 'partnerB',
    });
    multiScopeConsistent =
      isFiniteInt(scopeCheckA.safeToSpend.safeToSpendCents) &&
      isFiniteInt(scopeCheckB.safeToSpend.safeToSpendCents);
  }
  const law10Passed = calendarValid && multiScopeConsistent;

  // Lei 11: Idempotência Estrita de Recorrência (`[rec:...]` sem duplicação)
  const seenRecTags = new Set<string>();
  let hasDuplicateRecTag = false;
  const extractRecTag = (notes?: string) => {
    if (!notes) return null;
    const m = /\[rec:([^\]]+)\]/.exec(notes);
    return m ? m[1] : null;
  };
  for (const tx of state.transactions) {
    const tag = extractRecTag(tx.notes);
    if (tag) {
      if (seenRecTags.has(`tx:${tag}`)) hasDuplicateRecTag = true;
      seenRecTags.add(`tx:${tag}`);
    }
  }
  for (const shift of state.medicalShifts) {
    const tag = extractRecTag(shift.notes);
    if (tag) {
      if (seenRecTags.has(`sh:${tag}`)) hasDuplicateRecTag = true;
      seenRecTags.add(`sh:${tag}`);
    }
  }
  const rulesValid = (state.recurringRules ?? []).every(
    (r) =>
      isFiniteInt(r.amountCents) &&
      r.amountCents >= 0 &&
      r.dayOfMonth >= 1 &&
      r.dayOfMonth <= 31,
  );
  const law11Passed = !hasDuplicateRecTag && rulesValid;

  // Lei 12: Precisão de Ciclo de Cartão (`closingDay`, `dueDay`, `limitCents`)
  const law12Passed = state.creditCards.every(
    (c) =>
      Number.isInteger(c.closingDay) &&
      c.closingDay >= 1 &&
      c.closingDay <= 31 &&
      Number.isInteger(c.dueDay) &&
      c.dueDay >= 1 &&
      c.dueDay <= 31 &&
      isFiniteInt(c.limitCents) &&
      c.limitCents >= 0,
  );

  // Lei 13: Conservação de Rendimento Real (`Cents` + `BasisPoints`)
  const law13Passed =
    isFiniteInt(state.household.settings.defaultAnnualInflationBps) &&
    state.pots.every(
      (p) =>
        p.balanceCents >= 0 &&
        p.investedPrincipalCents >= 0 &&
        (!p.projectionConfig ||
          (isFiniteInt(p.projectionConfig.annualNominalRateBps) &&
            isFiniteInt(p.projectionConfig.annualInflationBps) &&
            isFiniteInt(p.projectionConfig.incomeTaxRateBps) &&
            isFiniteInt(p.projectionConfig.monthlyContributionCents))),
    );

  // Lei 14: Barreira de Liquidez do Escudo (`D0_IMMEDIATE` / `D1_SHORT`)
  const shieldAudit = auditShieldLiquidityGuard(
    state.pots,
    state.household.settings.essentialMonthlyCostCents,
  );
  const law14Passed =
    shieldAudit.immediateLiquidCents + shieldAudit.lockedOrDelayedCents ===
      shieldAudit.totalPot1Cents &&
    (shieldAudit.isCompliantWithLaw14
      ? shieldAudit.immediateLiquidCents === shieldAudit.totalPot1Cents
      : shieldAudit.immediateLiquidCents === 0);

  // Lei 15: Consistência Tributária Híbrida PF/PJ
  const shiftsTaxValid = state.medicalShifts.every(
    (s) =>
      isFiniteInt(s.grossAmountCents) &&
      s.grossAmountCents >= 0 &&
      isFiniteInt(s.taxReservedCents) &&
      s.taxReservedCents >= 0 &&
      isFiniteInt(s.deductionsOrGlosasCents) &&
      s.deductionsOrGlosasCents >= 0 &&
      safeAdd(s.taxReservedCents, s.deductionsOrGlosasCents) <=
        s.grossAmountCents &&
      (s.netReceivedCents === undefined ||
        (s.netReceivedCents >= 0 && s.netReceivedCents <= s.grossAmountCents)),
  );
  const profilesValid = (state.medicalTaxProfiles ?? []).every(
    (p) =>
      isFiniteInt(p.pfMonthlyDeductionsCents) &&
      isFiniteInt(p.rolling12MonthsPjRevenueCents) &&
      isFiniteInt(p.customRateBps),
  );
  const law15Passed = shiftsTaxValid && profilesValid;

  // Lei 16: Isolamento Estrito de Sandbox "E Se?" (zero mutação sintética no snapshot principal)
  const hasSyntheticWhatIf =
    state.transactions.some((t) => t.id.startsWith('__whatif_')) ||
    state.installments.some((i) => i.id.startsWith('__whatif_')) ||
    state.fixedBills.some((b) => b.id.startsWith('__whatif_')) ||
    state.medicalShifts.some((s) => s.id.startsWith('__whatif_')) ||
    state.potMovements.some((m) => m.id.startsWith('__whatif_')) ||
    (state.recurringRules ?? []).some((r) => r.id.startsWith('__whatif_'));
  const law16Passed = !hasSyntheticWhatIf;

  // Lei 17: Conservação de Reconciliação Bancária Auditada
  const adjustments = state.reconciliationAdjustments ?? [];
  const law17Passed = adjustments.every(
    (adj) =>
      isFiniteInt(adj.previousComputedBalanceCents) &&
      isFiniteInt(adj.realReportedBalanceCents) &&
      isFiniteInt(adj.deltaCents) &&
      safeAdd(adj.previousComputedBalanceCents, adj.deltaCents) ===
        adj.realReportedBalanceCents &&
      Boolean(adj.reason),
  );

  // Lei 18: Elasticidade Orçamentária 60/30/10 & Teto de Carregamento
  const elasticityCfg = state.household.settings.elasticityConfig;
  const law18Passed =
    !elasticityCfg ||
    (elasticityCfg.investmentFloorPercent >= 10 &&
      elasticityCfg.maxRolloverCarryoverPercent >= 0 &&
      elasticityCfg.essentialCeilingPercent > 0);

  // Lei 19: Conservação de Custeio Carimbado na Mesada
  const allowanceCommitments = state.allowanceCommitments ?? [];
  const law19Passed = allowanceCommitments.every(
    (c) =>
      isFiniteInt(c.monthlyInstallmentCents) &&
      c.monthlyInstallmentCents > 0 &&
      c.totalInstallments >= 1 &&
      c.remainingInstallments >= 0 &&
      c.remainingInstallments <= c.totalInstallments &&
      c.startMonthKey <= c.endMonthKey,
  );

  // Lei 20: Idempotência do Ritual de Fechamento (`targetMonthKey` único por registro)
  const closings = state.monthlyClosings ?? [];
  const uniqueClosingTargets = new Set(closings.map((c) => c.targetMonthKey));
  const law20Passed =
    uniqueClosingTargets.size === closings.length &&
    closings.every(
      (c) =>
        isFiniteInt(c.carryoverCents) &&
        isFiniteInt(c.investedAmountCents) &&
        c.recalibrationCount >= 0,
    );

  const laws: RuntimeLawAuditItem[] = [
    {
      lawNumber: 1,
      title: 'Lei #1 — Fonte Única & Centavos Inteiros',
      passed: law1Passed,
      detail: law1Passed
        ? 'Todas as contas, transações, parcelas, potes e plantões estão em centavos inteiros finitos.'
        : 'Detectado valor não inteiro ou inválido no snapshot.',
    },
    {
      lawNumber: 2,
      title: 'Lei #2 — Caixa Verificável (Cofres Segregados)',
      passed: law2Passed,
      detail: `Livre=${safeToSpend.safeToSpendCents}c | Cofre Contas=${safeToSpend.billReserveVaultCents}c | Cofre Impostos=${safeToSpend.taxReserveVaultCents}c`,
    },
    {
      lawNumber: 3,
      title: 'Lei #3 — Tripartição Exata da Fatura',
      passed: law3Passed,
      detail: `${tripartiteSummary.oldInstallmentsCents} + ${tripartiteSummary.newInstallmentsCents} + ${tripartiteSummary.spotCreditCents} = ${tripartiteSummary.totalInvoiceCents}c`,
    },
    {
      lawNumber: 4,
      title: 'Lei #4 — Conservação Orçamentária',
      passed: law4Passed,
      detail: `Base=${invariantCheck.totalBaseCents}c + Reserva=${invariantCheck.freeReserveInjectedCents}c = Efetivo=${invariantCheck.totalEffectiveCents}c`,
    },
    {
      lawNumber: 5,
      title: 'Lei #5 — Ocorrência Única de Parcelamento',
      passed: law5Passed,
      detail: `${state.installments.length} carnê(s) mestre(s) sem duplicação física na coleção de transações.`,
    },
    {
      lawNumber: 6,
      title: 'Lei #6 — Competência vs. Caixa Médico',
      passed: law6Passed,
      detail: `Cofre Fiscal=${snapshot.medical.taxReserveVaultCents}c | Em Trânsito=${snapshot.medical.emTransitoCents}c`,
    },
    {
      lawNumber: 7,
      title: 'Lei #7 — Escudo Patrimonial (Protocolo X)',
      passed: law7Passed,
      detail: `Pote 1=${shieldStatus.shieldBalanceCents}c (${shieldStatus.shieldedMonths.toFixed(1)} meses blindados).`,
    },
    {
      lawNumber: 8,
      title: 'Lei #8 — Combinados & Pesos de Rateio',
      passed: law8Passed,
      detail: equalization.enabled
        ? `Pesos=${((partnerA?.incomeWeight ?? 0) * 100).toFixed(0)}%/${((partnerB?.incomeWeight ?? 0) * 100).toFixed(0)}% | Compartilhado=${equalization.totalSharedCents}c`
        : 'Modo solo ou membro único: equalização neutra.',
    },
    {
      lawNumber: 9,
      title: 'Lei #9 — Soma Zero em Transferências',
      passed: law9Passed,
      detail: `${zeroSumTxIds.size} transferência(s)/movimentação(ões) classificadas como neutras no razão.`,
    },
    {
      lawNumber: 10,
      title: 'Lei #10 — Coerência Temporal & Multi-Escopo',
      passed: law10Passed,
      detail: `${snapshot.flowHub.calendarCashflow.days.length} dias projetados com integridade de escopo.`,
    },
    {
      lawNumber: 11,
      title: 'Lei #11 — Idempotência Estrita de Recorrência',
      passed: law11Passed,
      detail: `${(state.recurringRules ?? []).length} regra(s) recorrente(s) sem duplicidade [rec:...].`,
    },
    {
      lawNumber: 12,
      title: 'Lei #12 — Precisão de Ciclo de Cartão',
      passed: law12Passed,
      detail: `${state.creditCards.length} cartão(ões) com fechamento, vencimento e limite válidos.`,
    },
    {
      lawNumber: 13,
      title: 'Lei #13 — Conservação de Rendimento Real (bps)',
      passed: law13Passed,
      detail: `IPCA padrão=${state.household.settings.defaultAnnualInflationBps ?? 450} bps; ${state.pots.length} potes em centavos e bps inteiros.`,
    },
    {
      lawNumber: 14,
      title: 'Lei #14 — Barreira de Liquidez do Escudo',
      passed: law14Passed,
      detail: `Tier Pote 1=${shieldAudit.liquidityTier} | Líquido imediato=${shieldAudit.immediateLiquidCents}c.`,
    },
    {
      lawNumber: 15,
      title: 'Lei #15 — Consistência Tributária Híbrida PF/PJ',
      passed: law15Passed,
      detail: `${state.medicalShifts.length} plantão(ões) e ${(state.medicalTaxProfiles ?? []).length} perfil(is) fiscal(is) sem retenção excedente.`,
    },
    {
      lawNumber: 16,
      title: 'Lei #16 — Isolamento Estrito do Sandbox "E Se?"',
      passed: law16Passed,
      detail: law16Passed
        ? 'Zero registros sintéticos (__whatif_) vazados no snapshot principal.'
        : 'Registro sintético de sandbox detectado no snapshot principal.',
    },
    {
      lawNumber: 17,
      title: 'Lei #17 — Reconciliação Bancária Auditada',
      passed: law17Passed,
      detail: `${adjustments.length} ajuste(s) auditado(s) com deltaCents exato.`,
    },
    {
      lawNumber: 18,
      title: 'Lei #18 — Elasticidade 60/30/10 & Teto Rollover',
      passed: law18Passed,
      detail: `Chão Invest=${elasticityCfg?.investmentFloorPercent ?? 10}% | Teto Carryover=${elasticityCfg?.maxRolloverCarryoverPercent ?? 100}%.`,
    },
    {
      lawNumber: 19,
      title: 'Lei #19 — Custeio Carimbado na Mesada',
      passed: law19Passed,
      detail: `${allowanceCommitments.length} compromisso(s) carimbado(s) com parcelas e vigência válidas.`,
    },
    {
      lawNumber: 20,
      title: 'Lei #20 — Idempotência do Ritual de Fechamento',
      passed: law20Passed,
      detail: `${closings.length} selo(s) de fechamento único(s) por mês-alvo.`,
    },
  ];

  const passedCount = laws.filter((item) => item.passed).length;

  return {
    allPassed: passedCount === laws.length,
    passedCount,
    totalLaws: laws.length,
    laws,
  };
}

export const runRuntimeInvariantAudit = auditSnapshotInvariants;
