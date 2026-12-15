import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  TransactionType,
} from '../types/finance';
import { safeAdd, safeSub } from '../utils/currency';
import { selectCockpitData } from './domainSelectors';
import { resolveHouseholdPartners } from './unifiedLedger';

export interface RuntimeLawAuditItem {
  lawNumber: number;
  title: string;
  passed: boolean;
  detail: string;
}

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
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value);
}

/**
 * Auditor em tempo real das 10 Leis Invioláveis do Juntô (.ai-docs/02_MATH_INVARIANTS.md)
 * sobre o estado ativo e seu snapshot derivado.
 */
export function auditSnapshotInvariants(
  state: DomainSnapshotInput,
  snapshot: FullAppDomainSnapshot,
): RuntimeInvariantAuditReport {
  const { safeToSpend } = snapshot.cockpit;
  const { tripartiteSummary } = snapshot.credit;

  // Lei 1 & Precisão Inteira: Fonte única + todos os campos monetários são inteiros finitos em centavos
  const allAccountsInt = state.accounts.every(
    (a) => isFiniteInt(a.initialBalanceCents) && isFiniteInt(a.currentBalanceCents),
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
  const targetMonth = safeToSpend.monthKey;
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
  ];

  const passedCount = laws.filter((item) => item.passed).length;

  return {
    allPassed: passedCount === laws.length,
    passedCount,
    totalLaws: laws.length,
    laws,
  };
}
