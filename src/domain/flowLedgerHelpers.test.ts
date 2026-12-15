import type { CategoryBudgetStatus, ForecastMonthPoint } from '../types/finance';
import {
  countBudgetOverruns,
  detectInstallmentDropMonths,
  filterLedgerEntries,
  groupLedgerEntriesByDate,
} from './flowLedgerHelpers';
import type { UnifiedLedgerEntry } from './unifiedLedger';

export interface FlowLedgerSelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[FlowLedger SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

const sampleEntries: UnifiedLedgerEntry[] = [
  {
    id: 'tx_in',
    date: '2026-12-10',
    monthKey: '2026-12',
    description: 'Salário',
    categoryId: 'cat_moradia',
    effectiveAmountCents: 500000,
    originalAmountCents: 500000,
    flowDirection: 'inflow',
    sourceKind: 'transaction',
    paymentMethod: 'transfer',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
  },
  {
    id: 'tx_xfer',
    date: '2026-12-10',
    monthKey: '2026-12',
    description: 'Transferência Cofre',
    categoryId: 'cat_moradia',
    effectiveAmountCents: 100000,
    originalAmountCents: 100000,
    flowDirection: 'neutral_transfer',
    sourceKind: 'transaction',
    paymentMethod: 'pix',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    badgeLabel: 'Transferência Interna',
  },
  {
    id: 'tx_dup',
    date: '2026-12-09',
    monthKey: '2026-12',
    description: 'Uber duplicado',
    categoryId: 'cat_transporte',
    effectiveAmountCents: 3500,
    originalAmountCents: 3500,
    flowDirection: 'outflow',
    sourceKind: 'transaction',
    paymentMethod: 'pix',
    paidByUid: 'u_a',
    scope: 'partnerA',
    isSettled: true,
    triageStatus: 'possible_duplicate',
    badgeLabel: 'Possível Duplicidade',
  },
  {
    id: 'virt_1',
    date: '2026-12-09',
    monthKey: '2026-12',
    description: 'Notebook 2/10',
    categoryId: 'cat_pessoal',
    effectiveAmountCents: 45000,
    originalAmountCents: 45000,
    flowDirection: 'outflow',
    sourceKind: 'virtual_installment',
    paymentMethod: 'credit',
    creditCardId: 'card_1',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: false,
    triageStatus: 'verified',
    badgeLabel: 'Parcela 2/10',
  },
];

export function runFlowLedgerSelfTests(): FlowLedgerSelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (condition: boolean, label: string): void => {
    if (!assertCondition(condition, label, results)) {
      allPassed = false;
    }
  };

  const groups = groupLedgerEntriesByDate(sampleEntries);
  check(
    groups.length === 2 &&
      groups[0].date === '2026-12-10' &&
      groups[0].inflowCents === 500000 &&
      groups[0].outflowCents === 0 &&
      groups[0].netCents === 500000 &&
      groups[1].date === '2026-12-09' &&
      groups[1].outflowCents === 48500 &&
      groups[1].netCents === -48500,
    'groupLedgerEntriesByDate preserva Soma Zero em neutral_transfer e calcula subtotais diários',
  );

  const triageOnly = filterLedgerEntries(sampleEntries, {
    searchQuery: '',
    categoryId: 'all',
    typeFilter: 'all',
    onlyPendingTriage: true,
  });
  const installmentsOnly = filterLedgerEntries(sampleEntries, {
    searchQuery: 'notebook',
    categoryId: 'all',
    typeFilter: 'installments',
    onlyPendingTriage: false,
  });
  check(
    triageOnly.length === 1 &&
      triageOnly[0].id === 'tx_dup' &&
      installmentsOnly.length === 1 &&
      installmentsOnly[0].id === 'virt_1',
    'filterLedgerEntries filtra triagem pendente, parcelas virtuais e busca textual',
  );

  const statuses = [
    { overrunCents: 0 },
    { overrunCents: 1500 },
    { overrunCents: 200 },
  ] as CategoryBudgetStatus[];
  const points = [
    { monthKey: '2026-12', committedInstallmentsCents: 120000 },
    { monthKey: '2027-01', committedInstallmentsCents: 120000 },
    { monthKey: '2027-02', committedInstallmentsCents: 70000 },
  ] as ForecastMonthPoint[];
  const drops = detectInstallmentDropMonths(points);

  check(
    countBudgetOverruns(statuses) === 2 &&
      !drops.has('2027-01') &&
      drops.has('2027-02'),
    'countBudgetOverruns e detectInstallmentDropMonths detectam estouros e alívio de parcelas',
  );

  return {
    passed: allPassed,
    results,
  };
}
