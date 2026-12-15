import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countBudgetOverruns,
  detectInstallmentDropMonths,
  filterLedgerEntries,
  groupLedgerEntriesByDate,
} from './flowLedgerHelpers';
import type { CategoryBudgetStatus, ForecastMonthPoint } from '../types/finance';
import type { UnifiedLedgerEntry } from './unifiedLedger';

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

test('groupLedgerEntriesByDate keeps Zero-Sum on neutral_transfer', () => {
  const groups = groupLedgerEntriesByDate(sampleEntries);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].date, '2026-12-10');
  assert.equal(groups[0].inflowCents, 500000);
  assert.equal(groups[0].outflowCents, 0);
  assert.equal(groups[0].netCents, 500000);

  assert.equal(groups[1].date, '2026-12-09');
  assert.equal(groups[1].outflowCents, 48500);
  assert.equal(groups[1].netCents, -48500);
});

test('filterLedgerEntries filters by pending triage, installments and search', () => {
  const triageOnly = filterLedgerEntries(sampleEntries, {
    searchQuery: '',
    categoryId: 'all',
    typeFilter: 'all',
    onlyPendingTriage: true,
  });
  assert.equal(triageOnly.length, 1);
  assert.equal(triageOnly[0].id, 'tx_dup');

  const installmentsOnly = filterLedgerEntries(sampleEntries, {
    searchQuery: 'notebook',
    categoryId: 'all',
    typeFilter: 'installments',
    onlyPendingTriage: false,
  });
  assert.equal(installmentsOnly.length, 1);
  assert.equal(installmentsOnly[0].id, 'virt_1');
});

test('countBudgetOverruns & detectInstallmentDropMonths compute accurate summaries', () => {
  const statuses = [
    { overrunCents: 0 },
    { overrunCents: 1500 },
    { overrunCents: 200 },
  ] as CategoryBudgetStatus[];
  assert.equal(countBudgetOverruns(statuses), 2);

  const points = [
    { monthKey: '2026-12', committedInstallmentsCents: 120000 },
    { monthKey: '2027-01', committedInstallmentsCents: 120000 },
    { monthKey: '2027-02', committedInstallmentsCents: 70000 },
  ] as ForecastMonthPoint[];
  const drops = detectInstallmentDropMonths(points);
  assert.equal(drops.has('2027-01'), false);
  assert.equal(drops.has('2027-02'), true);
});
