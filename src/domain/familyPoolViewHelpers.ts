/**
 * Helpers puros de apresentação do "Dinheiro da Família" (Etapa V3-05 · Protocolo 17).
 *
 * - Zero React, zero DOM, zero efeitos colaterais.
 * - Consome exclusivamente os contratos de `familyPoolHelpers.ts`, `currency.ts` e `types/finance.ts`.
 * - Toda cópia visível respeita o Protocolo Refino V3 em português natural do Brasil.
 */

import type {
  Cents,
  FullAppDomainSnapshot,
  MonthKey,
  PotMovement,
  ProfileMode,
  SplitPaymentLeg,
  SplitRuleMode,
} from '../types/finance';
import { formatBRL, safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import {
  FAMILY_POOL_COPY,
  normalizeAndValidateSplitPayments,
  resolveSplitRuleLabel,
  type FamilyCashPoolSummary,
} from './familyPoolHelpers';

export type SplitEditorStatus = 'empty' | 'missing' | 'excess' | 'balanced';

export interface SplitEditorSummary {
  totalAmountCents: Cents;
  allocatedCents: Cents;
  diffCents: Cents;
  remainingCents: Cents;
  excessCents: Cents;
  status: SplitEditorStatus;
  isBalanced: boolean;
  validationReason?: string;
  normalizedLegs: SplitPaymentLeg[];
  statusLabel: string;
}

export interface BankLiquidityBarItem {
  accountId: string;
  name: string;
  institution: string;
  ownerLabel: string;
  balanceCents: Cents;
  sharePercent: number;
  sharePercentLabel: string;
  barWidthPct: number;
}

export interface HouseholdModeUiCopy {
  isFamilyPool: boolean;
  isSolo: boolean;
  title: string;
  subtitle: string;
  statusBadge: string;
  benefits: string[];
}

export interface FamilyPoolMonthFlowSummary {
  inflowsCents: Cents;
  outflowsCents: Cents;
  contributedToPotsCents: Cents;
}

function cleanIntCents(value: unknown): Cents {
  const rounded = Math.round(sanitizeNumber(value, 0));
  return rounded === 0 ? 0 : rounded;
}

/**
 * Resume e valida em tempo real a "Divisão entre bancos" usada no editor rápido.
 */
export function buildSplitEditorSummary(
  totalAmountCents: Cents,
  draftLegs: Array<{ accountId: string; amountCents: Cents; ownerId?: string }>,
  validAccountIds?: ReadonlySet<string>,
): SplitEditorSummary {
  const safeTotal = Math.max(0, cleanIntCents(totalAmountCents));
  const sanitizedLegs: SplitPaymentLeg[] = (draftLegs ?? []).map((leg) => ({
    accountId: typeof leg?.accountId === 'string' ? leg.accountId.trim() : '',
    amountCents: cleanIntCents(leg?.amountCents),
    ...(typeof leg?.ownerId === 'string' && leg.ownerId.trim().length > 0
      ? { ownerId: leg.ownerId.trim() }
      : {}),
  }));

  let allocatedCents: Cents = 0;
  let hasAnyPositive = false;
  for (const leg of sanitizedLegs) {
    if (leg.amountCents > 0) {
      hasAnyPositive = true;
      allocatedCents = safeAdd(allocatedCents, leg.amountCents);
    }
  }

  if (sanitizedLegs.length === 0 || (!hasAnyPositive && safeTotal === 0)) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents: 0,
      diffCents: safeTotal,
      remainingCents: safeTotal,
      excessCents: 0,
      status: 'empty',
      isBalanced: false,
      normalizedLegs: [],
      statusLabel: 'Informe o valor total e divida entre os bancos.',
    };
  }

  if (!hasAnyPositive && safeTotal > 0) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents: 0,
      diffCents: safeTotal,
      remainingCents: safeTotal,
      excessCents: 0,
      status: 'missing',
      isBalanced: false,
      normalizedLegs: [],
      statusLabel: `Faltam ${formatBRL(safeTotal)} para fechar a divisão.`,
    };
  }

  const diffCents = safeSub(safeTotal, allocatedCents);
  const remainingCents = diffCents > 0 ? diffCents : 0;
  const excessCents = diffCents < 0 ? Math.abs(diffCents) : 0;

  const validation = normalizeAndValidateSplitPayments(
    safeTotal,
    sanitizedLegs,
    validAccountIds,
  );

  if (safeTotal === 0 && hasAnyPositive) {
    return {
      totalAmountCents: 0,
      allocatedCents,
      diffCents,
      remainingCents: 0,
      excessCents,
      status: 'excess',
      isBalanced: false,
      validationReason: validation.reason,
      normalizedLegs: [],
      statusLabel: `Passou ${formatBRL(allocatedCents)} acima do total atual.`,
    };
  }

  if (diffCents === 0 && validation.valid && validation.legs.length >= 2) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents,
      diffCents: 0,
      remainingCents: 0,
      excessCents: 0,
      status: 'balanced',
      isBalanced: true,
      normalizedLegs: validation.legs,
      statusLabel: `Fechou certinho (${formatBRL(safeTotal)}).`,
    };
  }

  if (diffCents === 0 && validation.valid && validation.legs.length < 2) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents,
      diffCents: 0,
      remainingCents: 0,
      excessCents: 0,
      status: 'missing',
      isBalanced: false,
      validationReason:
        'Escolha pelo menos 2 bancos diferentes para usar a divisão entre bancos.',
      normalizedLegs: validation.legs,
      statusLabel: 'Escolha ao menos 2 bancos diferentes para dividir.',
    };
  }

  if (diffCents > 0) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents,
      diffCents,
      remainingCents,
      excessCents: 0,
      status: 'missing',
      isBalanced: false,
      validationReason: validation.reason,
      normalizedLegs: [],
      statusLabel: `Faltam ${formatBRL(remainingCents)} para bater o total.`,
    };
  }

  if (diffCents < 0) {
    return {
      totalAmountCents: safeTotal,
      allocatedCents,
      diffCents,
      remainingCents: 0,
      excessCents,
      status: 'excess',
      isBalanced: false,
      validationReason: validation.reason,
      normalizedLegs: [],
      statusLabel: `Passou ${formatBRL(excessCents)} do valor total.`,
    };
  }

  return {
    totalAmountCents: safeTotal,
    allocatedCents,
    diffCents,
    remainingCents,
    excessCents,
    status: 'missing',
    isBalanced: false,
    validationReason: validation.reason,
    normalizedLegs: [],
    statusLabel:
      validation.reason ??
      'Confira os bancos selecionados e os valores informados.',
  };
}

/**
 * Converte o resumo de caixa da família em itens prontos para barras horizontais por banco.
 */
export function buildBankLiquidityBarItems(
  summary: FamilyCashPoolSummary,
  memberNamesByUid: Record<string, string> = {},
): BankLiquidityBarItem[] {
  const sorted = [...summary.byAccount].sort(
    (a, b) => b.balanceCents - a.balanceCents,
  );
  const positiveTotal = sorted.reduce(
    (acc, accItem) => safeAdd(acc, Math.max(0, cleanIntCents(accItem.balanceCents))),
    0,
  );

  return sorted.map((item) => {
    const balanceCents = cleanIntCents(item.balanceCents);
    const positiveBalance = Math.max(0, balanceCents);
    const rawPct =
      positiveTotal > 0 ? (positiveBalance / positiveTotal) * 100 : 0;
    const boundedPct = Number.isFinite(rawPct)
      ? Math.max(0, Math.min(100, Math.round(rawPct)))
      : 0;
    const sharePercent = boundedPct === 0 ? 0 : boundedPct;
    const barWidthPct =
      positiveBalance > 0 ? Math.max(6, sharePercent) : 0;

    const ownerLabel =
      item.ownerUid === 'joint'
        ? 'Conta conjunta'
        : memberNamesByUid[item.ownerUid] ?? 'Conta pessoal';

    return {
      accountId: item.accountId,
      name: item.name,
      institution: item.institution,
      ownerLabel,
      balanceCents,
      sharePercent,
      sharePercentLabel: `${sharePercent}%`,
      barWidthPct,
    };
  });
}

/**
 * Retorna textos calmos e sem termos punitivos conforme `SplitRuleMode` e `ProfileMode`.
 */
export function getHouseholdModeCopy(
  mode: SplitRuleMode,
  profileMode: ProfileMode,
): HouseholdModeUiCopy {
  const isSolo = profileMode === 'individual_solo';
  const isFamilyPool = mode === 'family_pool';

  if (isSolo) {
    return {
      isFamilyPool: true,
      isSolo: true,
      title: 'Seus bancos reunidos',
      subtitle: 'Todas as contas operacionais somam no seu caixa disponível.',
      statusBadge: 'Visão individual',
      benefits: [
        'Saldo reunido sem precisar ficar somando banco por banco.',
        'Permite registrar quando uma despesa sai de duas contas ao mesmo tempo.',
      ],
    };
  }

  if (isFamilyPool) {
    return {
      isFamilyPool: true,
      isSolo: false,
      title: FAMILY_POOL_COPY.modeLabel,
      subtitle: FAMILY_POOL_COPY.equalizationSubtitle,
      statusBadge: FAMILY_POOL_COPY.noSettlementLabel,
      benefits: [
        'Cada conta bancária segue separada só para mostrar onde o dinheiro está hoje.',
        'Tudo entra e sai de um caixa único da casa, sem dívida entre vocês.',
        'Compras ou receitas em dois bancos continuam contando uma única vez no mês.',
      ],
    };
  }

  return {
    isFamilyPool: false,
    isSolo: false,
    title: `Modo antigo (${resolveSplitRuleLabel(mode)})`,
    subtitle:
      'Calcula diferença mensal entre as contas — recomendado apenas se vocês fazem acertos separados.',
    statusBadge: 'Modo antigo ativado',
    benefits: [
      'Mantém divisão mensal conforme o combinado anterior da casa.',
      'Você pode voltar ao Dinheiro da Família com 1 toque a qualquer momento.',
    ],
  };
}

/**
 * Soma entradas, saídas e aportes em potes no mês sem alterar fórmulas do domínio.
 */
export function summarizeFamilyPoolMonthFlow(
  ledgerEntries: FullAppDomainSnapshot['flowHub']['ledgerEntries'],
  potMovements: PotMovement[],
  targetMonth: MonthKey,
): FamilyPoolMonthFlowSummary {
  let inflowsCents: Cents = 0;
  let outflowsCents: Cents = 0;

  for (const entry of ledgerEntries) {
    if (entry.flowDirection === 'inflow') {
      inflowsCents = safeAdd(inflowsCents, entry.effectiveAmountCents);
    } else if (entry.flowDirection === 'outflow') {
      outflowsCents = safeAdd(outflowsCents, entry.effectiveAmountCents);
    }
  }

  let contributedToPotsCents: Cents = 0;
  for (const mov of potMovements) {
    if (mov.date.startsWith(targetMonth) && mov.type === 'contribution') {
      contributedToPotsCents = safeAdd(contributedToPotsCents, mov.amountCents);
    }
  }

  return {
    inflowsCents,
    outflowsCents,
    contributedToPotsCents,
  };
}
