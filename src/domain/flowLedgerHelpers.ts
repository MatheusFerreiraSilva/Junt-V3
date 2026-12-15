import type {
  CategoryBudgetStatus,
  Cents,
  ForecastMonthPoint,
  ISODate,
} from '../types/finance';
import { safeAdd, safeSub } from '../utils/currency';
import type { UnifiedLedgerEntry } from './unifiedLedger';

export type LedgerTypeFilter =
  | 'all'
  | 'inflow'
  | 'outflow'
  | 'installments'
  | 'neutral';

export interface LedgerFilterOptions {
  searchQuery: string;
  categoryId: string | 'all';
  typeFilter: LedgerTypeFilter;
  onlyPendingTriage: boolean;
}

export interface DailyLedgerGroup {
  date: ISODate;
  entries: UnifiedLedgerEntry[];
  inflowCents: Cents;
  outflowCents: Cents;
  netCents: Cents;
}

/**
 * Filtra lançamentos do Livro-Razão Unificado sem mutar a entrada original.
 */
export function filterLedgerEntries(
  entries: UnifiedLedgerEntry[],
  filters: LedgerFilterOptions,
): UnifiedLedgerEntry[] {
  const normalizedQuery = filters.searchQuery.trim().toLowerCase();

  return entries.filter((entry) => {
    if (
      filters.onlyPendingTriage &&
      (entry.sourceKind !== 'transaction' || entry.triageStatus === 'verified')
    ) {
      return false;
    }

    if (
      filters.categoryId !== 'all' &&
      entry.categoryId !== filters.categoryId
    ) {
      return false;
    }

    if (filters.typeFilter === 'inflow' && entry.flowDirection !== 'inflow') {
      return false;
    }
    if (filters.typeFilter === 'outflow' && entry.flowDirection !== 'outflow') {
      return false;
    }
    if (
      filters.typeFilter === 'installments' &&
      entry.sourceKind !== 'virtual_installment'
    ) {
      return false;
    }
    if (
      filters.typeFilter === 'neutral' &&
      entry.flowDirection !== 'neutral_transfer'
    ) {
      return false;
    }

    if (normalizedQuery) {
      const descMatch = entry.description
        .toLowerCase()
        .includes(normalizedQuery);
      const badgeMatch = (entry.badgeLabel ?? '')
        .toLowerCase()
        .includes(normalizedQuery);
      if (!descMatch && !badgeMatch) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Agrupa lançamentos por data calculando subtotal diário líquido em centavos.
 * Lançamentos `neutral_transfer` possuem impacto zero no subtotal (Lei Inviolável #9).
 */
export function groupLedgerEntriesByDate(
  entries: UnifiedLedgerEntry[],
): DailyLedgerGroup[] {
  const groupMap = new Map<ISODate, DailyLedgerGroup>();

  for (const entry of entries) {
    let group = groupMap.get(entry.date);
    if (!group) {
      group = {
        date: entry.date,
        entries: [],
        inflowCents: 0,
        outflowCents: 0,
        netCents: 0,
      };
      groupMap.set(entry.date, group);
    }

    group.entries.push(entry);

    if (entry.flowDirection === 'inflow') {
      group.inflowCents = safeAdd(group.inflowCents, entry.effectiveAmountCents);
      group.netCents = safeAdd(group.netCents, entry.effectiveAmountCents);
    } else if (entry.flowDirection === 'outflow') {
      group.outflowCents = safeAdd(
        group.outflowCents,
        entry.effectiveAmountCents,
      );
      group.netCents = safeSub(group.netCents, entry.effectiveAmountCents);
    }
  }

  return Array.from(groupMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}

/**
 * Conta quantas categorias excederam o teto efetivo no mês.
 */
export function countBudgetOverruns(statuses: CategoryBudgetStatus[]): number {
  let count = 0;
  for (const st of statuses) {
    if (st.overrunCents > 0) count += 1;
  }
  return count;
}

/**
 * Identifica meses na projeção macro em que há alívio real de parcelas contratadas
 * (`committedInstallmentsCents` menor que no mês imediatamente anterior).
 */
export function detectInstallmentDropMonths(
  points: ForecastMonthPoint[],
): Set<string> {
  const reliefMonths = new Set<string>();
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (curr.committedInstallmentsCents < prev.committedInstallmentsCents) {
      reliefMonths.add(curr.monthKey);
    }
  }
  return reliefMonths;
}
