/**
 * Helpers puros do Simulador "E Se?" do Mês & Casal (V2-23).
 *
 * Isolamento estrito (Lei Inviolável #16):
 * - Toda entidade sintética recebe prefixo `__whatif_`.
 * - Zero mutação do estado real (`DomainSnapshotInput`).
 * - Zero `float` monetário: tudo em centavos inteiros (`Cents`).
 * - Rascunhos salvos vivem em chave isolada `junto_whatif_drafts_v1` (fora de `transactions`/`accounts`).
 */

import type {
  BudgetElasticityMode,
  Cents,
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ISODate,
  MonthKey,
  ProfileMode,
  Transaction,
  WhatIfScenarioDraft,
} from '../types/finance';
import {
  formatBRL,
  safeAdd,
  safeDivCents,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from './taxShiftEngine';
import { simulateWhatIfScenario } from './whatIfSandboxEngine';

export const WHATIF_ID_PREFIX = '__whatif_';
export const WHATIF_DRAFTS_STORAGE_KEY = 'junto_whatif_drafts_v1';
export const MAX_SAVED_WHATIF_SCENARIOS = 3;

export interface WhatIfWorkbenchInputs {
  extraShiftsCount: number; // 0..10 (ativo apenas em medical_shift)
  extraShiftGrossCents: Cents;
  genericExtraIncomeCents: Cents;
  variableCutPercent: number; // 0..50
  payoffInstallmentGroupId: string | null;
  extraShieldDepositCents: Cents;
  extraLeisureCents: Cents;
}

export interface WhatIfMetricsBlock {
  safeToSpendCents: Cents;
  dailyPaceCents: Cents;
  installmentCapRatioBps: number; // 2000 = 20,0%
  shieldMonthsCovered: number; // 1 casa decimal
  projectedMonthSavingsCents: Cents;
}

export interface WhatIfDeltasBlock {
  safeToSpendCents: Cents;
  dailyPaceCents: Cents;
  installmentCapRatioBps: number;
  shieldMonthsCovered: number;
  projectedMonthSavingsCents: Cents;
}

export interface WhatIfTaxBreakdown {
  taxRatePercent: number;
  grossExtraCents: Cents;
  taxReservedCents: Cents;
  netExtraCents: Cents;
}

export interface WhatIfComparisonOutput {
  baseline: WhatIfMetricsBlock;
  scenario: WhatIfMetricsBlock;
  deltas: WhatIfDeltasBlock;
  taxBreakdown: WhatIfTaxBreakdown | null;
  variableCutSavedCents: Cents;
  verdictTone: 'positive' | 'caution' | 'tight';
  verdictTitle: string;
  verdictSubtitle: string;
  impactTags: string[];
  mascotMood: 'mint_spark' | 'violet_zen' | 'coral_care';
  syntheticIdsUsed: string[];
  isEmptyScenario: boolean;
  crossedCap20Down: boolean;
  crossedCap20Up: boolean;
}

export interface WhatIfPresetItem {
  id: string;
  label: string;
  hint: string;
  patch: Partial<WhatIfWorkbenchInputs>;
  disabled?: boolean;
}

export interface SavedWhatIfScenario {
  id: string;
  name: string;
  savedAtISO: string;
  inputs: WhatIfWorkbenchInputs;
  safeToSpendDeltaCents: Cents;
  shieldMonthsDelta: number;
}

function normalizeZero(n: number): number {
  return Object.is(n, -0) ? 0 : n;
}

function clampInt(raw: number, min: number, max: number): number {
  const safe = Math.round(sanitizeNumber(raw, min));
  return normalizeZero(Math.min(max, Math.max(min, safe)));
}

export function createEmptyWhatIfInputs(
  defaultShiftGrossCents: Cents = 0,
): WhatIfWorkbenchInputs {
  return {
    extraShiftsCount: 0,
    extraShiftGrossCents: Math.max(0, Math.round(sanitizeNumber(defaultShiftGrossCents, 0))),
    genericExtraIncomeCents: 0,
    variableCutPercent: 0,
    payoffInstallmentGroupId: null,
    extraShieldDepositCents: 0,
    extraLeisureCents: 0,
  };
}

export function resolveDefaultShiftGrossCents(state: DomainSnapshotInput): Cents {
  const withGross = state.medicalShifts.filter((s) => s.grossAmountCents > 0);
  if (withGross.length === 0) return 0;
  const total = withGross.reduce((acc, s) => safeAdd(acc, s.grossAmountCents), 0);
  return safeDivCents(total, withGross.length);
}

export function computeVariableExpensesInMonth(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
): Cents {
  let sum = 0;
  for (const tx of state.transactions) {
    if (tx.monthKey !== targetMonth) continue;
    if (tx.type !== 'expense') continue;
    if (tx.installmentPurchaseId) continue;
    if (tx.isProgrammed && !tx.isSettled) continue;
    if (tx.notes?.startsWith('fixed_bill:')) continue;
    if (tx.amountCents > 0) {
      sum = safeAdd(sum, tx.amountCents);
    }
  }
  return sum;
}

function cloneStateWithSyntheticInputs(
  state: DomainSnapshotInput,
  inputs: WhatIfWorkbenchInputs,
  targetMonth: MonthKey,
  referenceDate: ISODate,
  isMedical: boolean,
): {
  workingState: DomainSnapshotInput;
  variableCutSavedCents: Cents;
  syntheticIds: string[];
} {
  const syntheticIds: string[] = [];
  const cutPct = clampInt(inputs.variableCutPercent, 0, 50);
  let variableCutSavedCents = 0;

  const clonedTransactions: Transaction[] = state.transactions.map((tx) => {
    const isVariableInMonth =
      tx.monthKey === targetMonth &&
      tx.type === 'expense' &&
      !tx.installmentPurchaseId &&
      !(tx.isProgrammed && !tx.isSettled) &&
      !tx.notes?.startsWith('fixed_bill:') &&
      tx.amountCents > 0;

    if (cutPct > 0 && isVariableInMonth) {
      const saved = safeMulPercent(tx.amountCents, cutPct / 100);
      variableCutSavedCents = safeAdd(variableCutSavedCents, saved);
      const nextAmount = Math.max(0, safeSub(tx.amountCents, saved));
      return {
        ...tx,
        amountCents: nextAmount,
        splits: tx.splits
          ? tx.splits.map((s) => ({
              ...s,
              amountCents: Math.max(
                0,
                safeSub(s.amountCents, safeMulPercent(s.amountCents, cutPct / 100)),
              ),
            }))
          : undefined,
      };
    }
    return {
      ...tx,
      splits: tx.splits ? tx.splits.map((s) => ({ ...s })) : undefined,
    };
  });

  const extraIncome = clampInt(inputs.genericExtraIncomeCents, 0, 500_000_000);
  const primaryAccountId =
    state.accounts.find((a) => !a.isVaultAccount && a.ownerUid === 'joint')?.id ??
    state.accounts.find((a) => !a.isVaultAccount)?.id ??
    state.accounts[0]?.id;

  const ownerUid = Object.keys(state.household.members)[0] ?? 'u_owner';
  const txScope =
    state.household.profileMode === 'individual_solo' ? 'partnerA' : 'couple';

  if (extraIncome > 0) {
    const id = `${WHATIF_ID_PREFIX}extra_income`;
    syntheticIds.push(id);
    clonedTransactions.push({
      id,
      householdId: state.household.id,
      type: 'income',
      description: 'Simulação Renda Extra',
      amountCents: extraIncome,
      date: referenceDate,
      monthKey: targetMonth,
      categoryId: 'cat_salario',
      paymentMethod: 'pix',
      accountId: primaryAccountId,
      paidByUid: ownerUid,
      scope: txScope,
      isSettled: true,
      triageStatus: 'verified',
      importedFrom: 'manual',
      notes: `${WHATIF_ID_PREFIX}draft`,
      createdAt: `${referenceDate}T12:00:00Z`,
    });
  }

  const extraLeisure = clampInt(inputs.extraLeisureCents, 0, 500_000_000);
  if (extraLeisure > 0) {
    const id = `${WHATIF_ID_PREFIX}extra_leisure`;
    syntheticIds.push(id);
    clonedTransactions.push({
      id,
      householdId: state.household.id,
      type: 'expense',
      description: 'Simulação Plano Extra',
      amountCents: extraLeisure,
      date: referenceDate,
      monthKey: targetMonth,
      categoryId: 'cat_lazer',
      paymentMethod: 'pix',
      accountId: primaryAccountId,
      paidByUid: ownerUid,
      scope: txScope,
      isProgrammed: true,
      isSettled: false,
      triageStatus: 'verified',
      importedFrom: 'manual',
      notes: `${WHATIF_ID_PREFIX}draft`,
      createdAt: `${referenceDate}T12:00:00Z`,
    });
  }

  if (isMedical && inputs.extraShiftsCount > 0 && inputs.extraShiftGrossCents > 0) {
    const count = clampInt(inputs.extraShiftsCount, 0, 10);
    for (let i = 1; i <= count; i += 1) {
      syntheticIds.push(`${WHATIF_ID_PREFIX}shift_${i}`);
    }
  }

  if (inputs.payoffInstallmentGroupId) {
    const exists = state.installments.some(
      (i) => i.id === inputs.payoffInstallmentGroupId && i.isActive,
    );
    if (exists) {
      syntheticIds.push(`${WHATIF_ID_PREFIX}payoff_${inputs.payoffInstallmentGroupId}`);
    }
  }

  return {
    workingState: {
      ...state,
      transactions: clonedTransactions,
    },
    variableCutSavedCents: normalizeZero(variableCutSavedCents),
    syntheticIds,
  };
}

/**
 * Calcula a comparação completa "Hoje vs. Cenário" reutilizando `whatIfSandboxEngine.ts`
 * e `taxShiftEngine.ts` sobre clones isolados com prefixo `__whatif_`.
 */
export function buildWhatIfComparison(params: {
  state: DomainSnapshotInput;
  baselineSnapshot: FullAppDomainSnapshot;
  inputs: WhatIfWorkbenchInputs;
  targetMonth?: MonthKey;
  referenceDate?: ISODate;
}): WhatIfComparisonOutput {
  const { state, baselineSnapshot, inputs } = params;
  const targetMonth =
    params.targetMonth ?? baselineSnapshot.cockpit.safeToSpend.monthKey;
  const referenceDate = params.referenceDate ?? `${targetMonth}-14`;
  const isMedical = state.household.profileMode === 'medical_shift';

  const sanitizedShiftsCount = isMedical
    ? clampInt(inputs.extraShiftsCount, 0, 10)
    : 0;
  const sanitizedShiftGross = isMedical
    ? clampInt(inputs.extraShiftGrossCents, 0, 50_000_000)
    : 0;
  const sanitizedCutPct = clampInt(inputs.variableCutPercent, 0, 50);
  const sanitizedShieldDeposit = clampInt(
    inputs.extraShieldDepositCents,
    0,
    500_000_000,
  );
  const sanitizedExtraIncome = clampInt(
    inputs.genericExtraIncomeCents,
    0,
    500_000_000,
  );
  const sanitizedLeisure = clampInt(inputs.extraLeisureCents, 0, 500_000_000);
  const validInstallmentId =
    inputs.payoffInstallmentGroupId &&
    state.installments.some(
      (p) => p.id === inputs.payoffInstallmentGroupId && p.isActive,
    )
      ? inputs.payoffInstallmentGroupId
      : null;

  const isEmptyScenario =
    sanitizedShiftsCount === 0 &&
    sanitizedCutPct === 0 &&
    sanitizedShieldDeposit === 0 &&
    sanitizedExtraIncome === 0 &&
    sanitizedLeisure === 0 &&
    !validInstallmentId;

  let taxBreakdown: WhatIfTaxBreakdown | null = null;
  let perShiftNetCents = 0;

  if (isMedical && sanitizedShiftsCount > 0 && sanitizedShiftGross > 0) {
    const rate = resolveEffectiveTaxRate(state.household.settings);
    const single = calculateShiftNetBreakdown({
      grossAmountCents: sanitizedShiftGross,
      durationHours: 12,
      taxRate: rate,
    });
    perShiftNetCents = single.netAmountCents;
    taxBreakdown = {
      taxRatePercent: Number((rate * 100).toFixed(1)),
      grossExtraCents: safeMulPercent(sanitizedShiftGross, sanitizedShiftsCount),
      taxReservedCents: safeMulPercent(single.taxReservedCents, sanitizedShiftsCount),
      netExtraCents: safeMulPercent(single.netAmountCents, sanitizedShiftsCount),
    };
  }

  const { workingState, variableCutSavedCents, syntheticIds } =
    cloneStateWithSyntheticInputs(
      state,
      {
        ...inputs,
        extraShiftsCount: sanitizedShiftsCount,
        extraShiftGrossCents: sanitizedShiftGross,
        variableCutPercent: sanitizedCutPct,
        extraShieldDepositCents: sanitizedShieldDeposit,
        genericExtraIncomeCents: sanitizedExtraIncome,
        extraLeisureCents: sanitizedLeisure,
        payoffInstallmentGroupId: validInstallmentId,
      },
      targetMonth,
      referenceDate,
      isMedical,
    );

  const draft: WhatIfScenarioDraft = {
    extraShiftsCount: sanitizedShiftsCount,
    extraShiftNetCents: perShiftNetCents,
    prepayInstallmentId: validInstallmentId ?? undefined,
    prepayDiscountBps: validInstallmentId ? 0 : undefined,
    extraMonthlyShieldContributionCents: sanitizedShieldDeposit,
    newMonthlyFixedExpenseCents: 0,
  };

  const sandboxResult = simulateWhatIfScenario({
    state: workingState,
    baselineSnapshot,
    draft,
    targetMonth,
    referenceDate,
  });

  const baseCapBps = Math.round(
    sanitizeNumber(sandboxResult.baseline.maxInstallmentCommitmentPercent, 0) * 100,
  );
  const scenCapBps = Math.round(
    sanitizeNumber(sandboxResult.simulated.maxInstallmentCommitmentPercent, 0) * 100,
  );

  const baseRawNet = baselineSnapshot.cockpit.safeToSpend.rawNetBalanceCents;
  const scenRawNet =
    sandboxResult.sandboxSnapshot.cockpit.safeToSpend.rawNetBalanceCents;

  const baseline: WhatIfMetricsBlock = {
    safeToSpendCents: normalizeZero(sandboxResult.baseline.safeToSpendCents),
    dailyPaceCents: normalizeZero(sandboxResult.baseline.dailySafeQuotaCents),
    installmentCapRatioBps: normalizeZero(baseCapBps),
    shieldMonthsCovered: normalizeZero(
      Number(sanitizeNumber(sandboxResult.baseline.shieldedMonths, 0).toFixed(1)),
    ),
    projectedMonthSavingsCents: normalizeZero(baseRawNet),
  };

  const scenario: WhatIfMetricsBlock = {
    safeToSpendCents: normalizeZero(sandboxResult.simulated.safeToSpendCents),
    dailyPaceCents: normalizeZero(sandboxResult.simulated.dailySafeQuotaCents),
    installmentCapRatioBps: normalizeZero(scenCapBps),
    shieldMonthsCovered: normalizeZero(
      Number(sanitizeNumber(sandboxResult.simulated.shieldedMonths, 0).toFixed(1)),
    ),
    projectedMonthSavingsCents: normalizeZero(scenRawNet),
  };

  const deltas: WhatIfDeltasBlock = {
    safeToSpendCents: normalizeZero(
      safeSub(scenario.safeToSpendCents, baseline.safeToSpendCents),
    ),
    dailyPaceCents: normalizeZero(
      safeSub(scenario.dailyPaceCents, baseline.dailyPaceCents),
    ),
    installmentCapRatioBps: normalizeZero(
      scenario.installmentCapRatioBps - baseline.installmentCapRatioBps,
    ),
    shieldMonthsCovered: normalizeZero(
      Number((scenario.shieldMonthsCovered - baseline.shieldMonthsCovered).toFixed(1)),
    ),
    projectedMonthSavingsCents: normalizeZero(
      safeSub(
        scenario.projectedMonthSavingsCents,
        baseline.projectedMonthSavingsCents,
      ),
    ),
  };

  const crossedCap20Down =
    baseline.installmentCapRatioBps > 2000 && scenario.installmentCapRatioBps <= 2000;
  const crossedCap20Up =
    baseline.installmentCapRatioBps <= 2000 && scenario.installmentCapRatioBps > 2000;

  const impactTags: string[] = [];
  if (sanitizedShiftsCount > 0 && isMedical) {
    impactTags.push(
      `+${sanitizedShiftsCount} ${sanitizedShiftsCount === 1 ? 'plantão' : 'plantões'}`
    );
  }
  if (sanitizedExtraIncome > 0) impactTags.push('Renda extra');
  if (sanitizedCutPct > 0) impactTags.push(`-${sanitizedCutPct}% gastos`);
  if (validInstallmentId) impactTags.push('Parcela quitada');
  if (sanitizedShieldDeposit > 0) impactTags.push('Escudo maior');
  if (sanitizedLeisure > 0) impactTags.push('Plano extra');
  if (crossedCap20Down) impactTags.push('Dentro dos 20%');

  let verdictTone: WhatIfComparisonOutput['verdictTone'] = 'positive';
  let verdictTitle = 'Pronto para testar ideias';
  let verdictSubtitle =
    'Ajuste os controles ou escolha um atalho para ver o impacto sem mexer no saldo real.';
  let mascotMood: WhatIfComparisonOutput['mascotMood'] = 'violet_zen';

  if (!isEmptyScenario) {
    if (scenario.projectedMonthSavingsCents < 0) {
      verdictTone = 'tight';
      verdictTitle = 'Aperta o Livre Hoje. Vale ajustar antes.';
      verdictSubtitle = `O cenário deixaria o mês em ${formatBRL(scenario.projectedMonthSavingsCents)}. Teste um corte leve ou valor menor.`;
      mascotMood = 'coral_care';
    } else if (crossedCap20Down) {
      verdictTone = 'positive';
      verdictTitle = 'Teto de parcelas volta pra dentro da faixa (20%).';
      verdictSubtitle = 'Mais leveza nas faturas dos próximos meses sem comprometer a reserva.';
      mascotMood = 'mint_spark';
    } else if (
      deltas.safeToSpendCents > 0 &&
      deltas.shieldMonthsCovered > 0
    ) {
      verdictTone = 'positive';
      verdictTitle = 'Mais folga no mês e Escudo subindo.';
      verdictSubtitle = `Livre Hoje varia ${formatBRL(deltas.safeToSpendCents, { showSign: true })} e o Escudo ganha +${deltas.shieldMonthsCovered.toFixed(1).replace('.', ',')} mês.`;
      mascotMood = 'mint_spark';
    } else if (deltas.safeToSpendCents >= 0 || deltas.shieldMonthsCovered > 0) {
      verdictTone = 'positive';
      verdictTitle =
        deltas.shieldMonthsCovered > 0
          ? 'Troca consciente: menos caixa agora, mais paz.'
          : 'Mais respiro no seu mês.';
      verdictSubtitle =
        deltas.shieldMonthsCovered > 0
          ? `Você reforça o Escudo em +${deltas.shieldMonthsCovered.toFixed(1).replace('.', ',')} mês sem entrar no negativo.`
          : `Livre Hoje sobe ${formatBRL(deltas.safeToSpendCents, { showSign: true })} (${formatBRL(deltas.dailyPaceCents, { showSign: true })}/dia).`;
      mascotMood = 'mint_spark';
    } else {
      verdictTone = 'caution';
      verdictTitle = 'Impacto controlado no seu mês.';
      verdictSubtitle = `Livre Hoje recua ${formatBRL(Math.abs(deltas.safeToSpendCents))}, mas ainda fica dentro do positivo.`;
      mascotMood = 'violet_zen';
    }
  }

  return {
    baseline,
    scenario,
    deltas,
    taxBreakdown,
    variableCutSavedCents,
    verdictTone,
    verdictTitle,
    verdictSubtitle,
    impactTags: impactTags.slice(0, 4),
    mascotMood,
    syntheticIdsUsed: syntheticIds,
    isEmptyScenario,
    crossedCap20Down,
    crossedCap20Up,
  };
}

/**
 * Presets em 1 toque blindados por `ProfileMode`:
 * zero menção a plantão/hospital/imposto médico fora de `medical_shift`.
 */
export function getWhatIfPresets(
  profileMode: ProfileMode,
  defaults: {
    defaultShiftGrossCents: Cents;
    firstActiveInstallmentId: string | null;
  },
): WhatIfPresetItem[] {
  const isMedical = profileMode === 'medical_shift';
  const shiftGross =
    defaults.defaultShiftGrossCents > 0
      ? defaults.defaultShiftGrossCents
      : 180_000;

  return [
    isMedical
      ? {
          id: 'extra_shifts',
          label: '+2 plantões',
          hint: 'Com imposto já separado',
          patch: {
            extraShiftsCount: 2,
            extraShiftGrossCents: shiftGross,
            genericExtraIncomeCents: 0,
          },
        }
      : {
          id: 'extra_income',
          label: 'Renda extra',
          hint: '+R$ 1.500 líquidos',
          patch: {
            extraShiftsCount: 0,
            genericExtraIncomeCents: 150_000,
          },
        },
    {
      id: 'trim_15',
      label: 'Enxugar 15%',
      hint: 'Corte leve no dia a dia',
      patch: { variableCutPercent: 15 },
    },
    {
      id: 'payoff_installment',
      label: 'Quitar parcela',
      hint: defaults.firstActiveInstallmentId
        ? 'Libera teto dos próximos meses'
        : 'Nenhuma parcela ativa agora',
      patch: { payoffInstallmentGroupId: defaults.firstActiveInstallmentId },
      disabled: !defaults.firstActiveInstallmentId,
    },
    {
      id: 'boost_shield',
      label: 'Reforçar Escudo',
      hint: '+R$ 1.000 no Pote 1',
      patch: { extraShieldDepositCents: 100_000 },
    },
  ];
}

export function upsertSavedWhatIfScenario(
  existing: SavedWhatIfScenario[],
  candidate: SavedWhatIfScenario,
): SavedWhatIfScenario[] {
  const cleanName =
    candidate.name.replace(/[<>]/g, '').trim().slice(0, 32) || 'Rascunho';
  const normalized: SavedWhatIfScenario = { ...candidate, name: cleanName };
  const withoutSameId = existing.filter((item) => item.id !== normalized.id);
  return [normalized, ...withoutSameId].slice(0, MAX_SAVED_WHATIF_SCENARIOS);
}

export function removeSavedWhatIfScenario(
  existing: SavedWhatIfScenario[],
  id: string,
): SavedWhatIfScenario[] {
  return existing.filter((item) => item.id !== id);
}

export function loadSavedWhatIfDrafts(): SavedWhatIfScenario[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(WHATIF_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedWhatIfScenario =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as SavedWhatIfScenario).id === 'string' &&
          typeof (item as SavedWhatIfScenario).name === 'string' &&
          typeof (item as SavedWhatIfScenario).inputs === 'object' &&
          (item as SavedWhatIfScenario).inputs !== null,
      )
      .slice(0, MAX_SAVED_WHATIF_SCENARIOS);
  } catch {
    return [];
  }
}

export function persistSavedWhatIfDrafts(drafts: SavedWhatIfScenario[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      WHATIF_DRAFTS_STORAGE_KEY,
      JSON.stringify(drafts.slice(0, MAX_SAVED_WHATIF_SCENARIOS)),
    );
  } catch {
    // Silent fallback em modo privado/quota excedida
  }
}

export function computeStateDigest(state: DomainSnapshotInput): string {
  return JSON.stringify({
    accounts: state.accounts.map((a) => [a.id, a.initialBalanceCents, a.currentBalanceCents]),
    txCount: state.transactions.length,
    txSum: state.transactions.reduce((acc, t) => acc + t.amountCents, 0),
    instCount: state.installments.length,
    shiftsCount: state.medicalShifts.length,
    pots: state.pots.map((p) => [p.id, p.balanceCents]),
  });
}

export function assertNoWhatIfMutation(
  beforeDigest: string,
  afterDigest: string,
): boolean {
  return beforeDigest === afterDigest;
}

export const ELASTICITY_MODE_LABELS: Record<BudgetElasticityMode, string> = {
  wealth_acceleration: 'Foco em guardar',
  balanced_50_50: 'Equilíbrio 50/50',
  defensive_compression: 'Modo fôlego',
};
