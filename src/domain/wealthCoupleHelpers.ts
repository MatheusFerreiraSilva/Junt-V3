import type {
  BankAccount,
  Cents,
  Household,
  ISODate,
  PartnerEqualizationResult,
  PotMovementType,
  PotPillar,
  ShieldStatusResult,
  Transaction,
} from '../types/finance';
import { formatBRL, sanitizeNumber } from '../utils/currency';
import { isFamilyPoolMode } from './familyPoolHelpers';
import { resolveHouseholdPartners } from './unifiedLedger';

export interface WindfallPreset {
  id: 'shield_focus' | 'balanced' | 'acceleration';
  label: string;
  shortLabel: string;
  weights: [number, number, number];
  description: string;
}

export const WINDFALL_PRESETS: WindfallPreset[] = [
  {
    id: 'shield_focus',
    label: 'Modo Blindagem',
    shortLabel: '70% Escudo / 20% Sonhos / 10% Lazer',
    weights: [70, 20, 10],
    description:
      'Prioriza atingir o piso de segurança de 3 a 6 meses no Escudo Patrimonial.',
  },
  {
    id: 'balanced',
    label: 'Modo Equilibrado',
    shortLabel: '50% Escudo / 30% Sonhos / 20% Lazer',
    weights: [50, 30, 20],
    description:
      'Equilibra proteção do caixa, projetos de médio prazo e fôlego para o casal.',
  },
  {
    id: 'acceleration',
    label: 'Modo Aceleração',
    shortLabel: '20% Escudo / 40% Sonhos / 40% Liberdade',
    weights: [20, 40, 40],
    description:
      'Foco em multiplicação patrimonial e aceleração de metas após blindagem.',
  },
];

export interface ShieldTankMetrics {
  tankMaxMonths: number;
  tankFillPercent: number;
  floorMarkerPercent: number;
  targetMarkerPercent: number;
  freedomMonthsCovered: number;
}

export function computeShieldTankMetrics(
  shieldStatus: ShieldStatusResult,
  overrideFirePortfolioTotalCents?: Cents,
): ShieldTankMetrics {
  const targetMonths = Math.max(1, shieldStatus.targetMonths);
  const tankMaxMonths = Math.max(targetMonths, 6);
  const clampedMonths = Math.max(
    0,
    Math.min(tankMaxMonths, shieldStatus.shieldedMonths),
  );
  const tankFillPercent = Math.round((clampedMonths / tankMaxMonths) * 100);
  const floorMarkerPercent = Math.min(
    95,
    Math.round((3 / tankMaxMonths) * 100),
  );
  const targetMarkerPercent = Math.min(
    100,
    Math.round((targetMonths / tankMaxMonths) * 100),
  );
  const effectiveFreedomCents =
    typeof overrideFirePortfolioTotalCents === 'number' &&
    Number.isFinite(overrideFirePortfolioTotalCents)
      ? Math.max(0, Math.round(overrideFirePortfolioTotalCents))
      : shieldStatus.freedomBalanceCents;
  const freedomMonthsCovered =
    shieldStatus.essentialMonthlyBaseCents > 0
      ? Math.round(
          (effectiveFreedomCents /
            shieldStatus.essentialMonthlyBaseCents) *
            10,
        ) / 10
      : 0;

  return {
    tankMaxMonths,
    tankFillPercent,
    floorMarkerPercent,
    targetMarkerPercent,
    freedomMonthsCovered,
  };
}

export interface SyncedIncomeWeights {
  partnerAPercent: number;
  partnerBPercent: number;
  partnerAWeight: number;
  partnerBWeight: number;
}

export function computeSyncedIncomeWeights(
  partnerAPercentRaw: number,
): SyncedIncomeWeights {
  const clampedPercent = Math.min(
    95,
    Math.max(5, Math.round(sanitizeNumber(partnerAPercentRaw, 50))),
  );
  const partnerBPercent = 100 - clampedPercent;
  const partnerAWeight = Math.round(clampedPercent) / 100;
  const partnerBWeight = Math.round(partnerBPercent) / 100;

  return {
    partnerAPercent: clampedPercent,
    partnerBPercent,
    partnerAWeight,
    partnerBWeight,
  };
}

export interface ValidatePotMovementInput {
  type: PotMovementType;
  potId: string;
  potPillar: PotPillar;
  targetPotId?: string;
  amountCents: Cents;
  sourceBalanceCents: Cents;
  justification: string;
}

export interface ValidatePotMovementResult {
  valid: boolean;
  reason?: string;
}

export function validatePotMovementForm({
  type,
  potId,
  potPillar,
  targetPotId,
  amountCents,
  sourceBalanceCents,
  justification,
}: ValidatePotMovementInput): ValidatePotMovementResult {
  const safeAmount = Math.round(sanitizeNumber(amountCents, 0));

  if (type === 'mark_to_market') {
    if (safeAmount === 0) {
      return {
        valid: false,
        reason: 'Informe uma variação positiva ou negativa diferente de zero.',
      };
    }
    return { valid: true };
  }

  if (safeAmount <= 0) {
    return {
      valid: false,
      reason: 'Informe um valor maior que R$ 0,00.',
    };
  }

  if (type === 'redemption' || type === 'internal_pot_transfer') {
    if (safeAmount > sourceBalanceCents) {
      return {
        valid: false,
        reason: `Saldo disponível no pote (${formatBRL(sourceBalanceCents)}) é menor que o valor informado.`,
      };
    }
  }

  if (type === 'internal_pot_transfer') {
    if (!targetPotId || targetPotId === potId) {
      return {
        valid: false,
        reason: 'Escolha um pote de destino diferente do pote de origem.',
      };
    }
  }

  if (type === 'redemption' && potPillar === 'shield_p1') {
    if (justification.trim().length < 5) {
      return {
        valid: false,
        reason:
          'Lei do Escudo: informe uma justificativa (mínimo 5 caracteres) para resgatar da reserva de proteção.',
      };
    }
  }

  return { valid: true };
}

export function buildPartnerSettlementTransactionParams(params: {
  household: Household;
  accounts: BankAccount[];
  equalization: PartnerEqualizationResult;
  referenceDate: ISODate;
}): Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'> | null {
  const { household, accounts, equalization, referenceDate } = params;
  if (
    isFamilyPoolMode(household) ||
    !equalization.enabled ||
    equalization.transferAmountCents <= 0 ||
    !equalization.debtorUid ||
    !equalization.creditorUid
  ) {
    return null;
  }

  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  const debtorName =
    equalization.debtorUid === partnerA?.uid
      ? partnerA.name
      : (partnerB?.name ?? 'Parceiro');
  const creditorName =
    equalization.creditorUid === partnerA?.uid
      ? partnerA.name
      : (partnerB?.name ?? 'Parceiro');

  const operationalAccounts = accounts.filter((a) => !a.isVaultAccount);
  const pool = operationalAccounts.length > 0 ? operationalAccounts : accounts;

  const debtorAccount =
    pool.find((a) => a.ownerUid === equalization.debtorUid) ??
    pool.find((a) => a.ownerUid === 'joint') ??
    pool[0];
  const creditorAccount =
    pool.find((a) => a.ownerUid === equalization.creditorUid) ??
    pool.find((a) => a.id !== debtorAccount?.id) ??
    pool[0];

  return {
    type: 'internal_transfer',
    description: `Acerto do casal (${equalization.monthKey}): ${debtorName} → ${creditorName}`,
    amountCents: equalization.transferAmountCents,
    date: referenceDate,
    categoryId: 'cat_transfer',
    paymentMethod: 'transfer',
    accountId: debtorAccount?.id,
    targetAccountId: creditorAccount?.id,
    paidByUid: equalization.debtorUid,
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    notes: 'Equalização bilateral soma-zero registrada no Hub do Casal.',
  };
}
