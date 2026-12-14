import type {
  Cents,
  DreamGoalProjection,
  HouseholdSettings,
  MascotMood,
  MonthKey,
  Pot,
  PotMovement,
  ShieldStatusResult,
  WindfallAllocationResult,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  safeDivCents,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import { diffMonths } from './occurrenceProjection';

export interface EvaluateProtocolXParams {
  pots: Pot[];
  settings: HouseholdSettings;
  potMovements: PotMovement[];
  targetMonth: MonthKey;
}

/**
 * Motor puro do Protocolo X (3 Potes: Escudo, Sonhos e Liberdade) e cálculo de Meses Blindados (Lei #7).
 */
export function evaluateProtocolXStatus({
  pots,
  settings,
  potMovements,
  targetMonth,
}: EvaluateProtocolXParams): ShieldStatusResult {
  const pot1 = pots.find((p) => p.pillar === 'shield_p1');
  const pot2 = pots.find((p) => p.pillar === 'dreams_p2');
  const pot3 = pots.find((p) => p.pillar === 'freedom_p3');

  const shieldBalanceCents = Math.max(0, pot1?.balanceCents ?? 0);
  const dreamsBalanceCents = Math.max(0, pot2?.balanceCents ?? 0);
  const freedomBalanceCents = Math.max(0, pot3?.balanceCents ?? 0);

  const essentialMonthlyBaseCents = Math.max(
    0,
    Math.round(sanitizeNumber(settings.essentialMonthlyCostCents, 0)),
  );
  const targetMonths = Math.max(
    1,
    Math.trunc(sanitizeNumber(settings.shieldTargetMonths, 6)),
  );
  const shieldTargetCents = essentialMonthlyBaseCents * targetMonths;

  const shieldedMonths =
    essentialMonthlyBaseCents > 0
      ? Math.round((shieldBalanceCents / essentialMonthlyBaseCents) * 10) / 10
      : 0;

  const shieldProgressPercent =
    shieldTargetCents > 0
      ? Math.min(
          100,
          Math.round((shieldBalanceCents / shieldTargetCents) * 1000) / 10,
        )
      : 100;
  const coveragePercent = Math.min(100, Math.round(shieldProgressPercent));

  const totalWealthCents = safeAdd(
    shieldBalanceCents,
    dreamsBalanceCents,
    freedomBalanceCents,
  );
  const totalInvestedPrincipalCents = safeAdd(
    Math.max(0, pot1?.investedPrincipalCents ?? 0),
    Math.max(0, pot2?.investedPrincipalCents ?? 0),
    Math.max(0, pot3?.investedPrincipalCents ?? 0),
  );

  // Soma rendimentos de marcação a mercado e preserva aderência caso potMovements registre ajustes
  const monthMarkToMarketDelta = potMovements
    .filter((m) => m.monthKey === targetMonth && m.type === 'mark_to_market')
    .reduce((acc, m) => safeAdd(acc, m.amountCents), 0);
  const rawBalanceVsPrincipal = safeSub(
    totalWealthCents,
    totalInvestedPrincipalCents,
  );
  const totalMarketYieldCents =
    rawBalanceVsPrincipal !== 0
      ? rawBalanceVsPrincipal
      : monthMarkToMarketDelta;

  let phase: 1 | 2 | 3 = 1;
  let phaseLabel = 'Blindagem';

  if (shieldBalanceCents < shieldTargetCents) {
    phase = 1;
    phaseLabel = 'Blindagem';
  } else if (freedomBalanceCents < essentialMonthlyBaseCents * 24) {
    phase = 2;
    phaseLabel = 'Aceleração Equilibrada';
  } else {
    phase = 3;
    phaseLabel = 'Independência & Multiplicação';
  }

  const isShieldFloorBreached = shieldedMonths < 3;

  let mascotMood: MascotMood = 'cloud_calm';
  if (isShieldFloorBreached) {
    mascotMood = 'coral_alert';
  } else if (phase === 1) {
    mascotMood = 'cloud_calm';
  } else if (phase === 2) {
    mascotMood = 'sun_cheerful';
  } else {
    mascotMood = 'flower_wink';
  }

  const dreamProjections: DreamGoalProjection[] = (pot2?.dreams ?? []).map(
    (dream) => {
      const targetAmount = Math.max(0, dream.targetAmountCents);
      const allocated = Math.max(0, dream.allocatedAmountCents);
      const remainingCents = Math.max(0, safeSub(targetAmount, allocated));
      const dreamTargetMonth = dream.targetDate.slice(0, 7);
      const monthsRemaining = Math.max(
        1,
        diffMonths(targetMonth, dreamTargetMonth),
      );
      const requiredMonthlyContributionCents =
        remainingCents > 0
          ? safeDivCents(remainingCents, monthsRemaining)
          : 0;
      const progressPercent =
        targetAmount > 0
          ? Math.min(100, Math.round((allocated / targetAmount) * 1000) / 10)
          : 100;

      return {
        id: dream.id,
        title: dream.title,
        targetAmountCents: targetAmount,
        allocatedAmountCents: allocated,
        remainingCents,
        targetDate: dream.targetDate,
        monthsRemaining,
        requiredMonthlyContributionCents,
        progressPercent,
        icon: dream.icon,
      };
    },
  );

  return {
    shieldBalanceCents,
    targetShieldCents: shieldTargetCents,
    shieldTargetCents,
    essentialMonthlyBaseCents,
    targetMonths,
    shieldedMonths,
    coveragePercent,
    shieldProgressPercent,
    dreamsBalanceCents,
    freedomBalanceCents,
    totalWealthCents,
    totalInvestedPrincipalCents,
    totalMarketYieldCents,
    phase,
    phaseLabel,
    shouldPrioritizeShield: isShieldFloorBreached,
    isShieldFloorBreached,
    mascotMood,
    dreamProjections,
  };
}

export interface CalculateWindfallAllocationParams {
  windfallAmountCents: Cents;
  shieldStatus: ShieldStatusResult;
  weights?: [number, number, number];
}

/**
 * WindfallRouter: divide recursos extraordinários (13º, restituição, bônus ou plantão extra)
 * entre Escudo, Sonhos e Lazer Livre sem perder nenhum centavo.
 */
export function calculateWindfallAllocation({
  windfallAmountCents,
  shieldStatus,
  weights,
}: CalculateWindfallAllocationParams): WindfallAllocationResult {
  const safeAmount = Math.max(
    0,
    Math.round(sanitizeNumber(windfallAmountCents, 0)),
  );
  const prioritizedShield = shieldStatus.isShieldFloorBreached;
  const weightsUsed: [number, number, number] =
    weights ?? (prioritizedShield ? [70, 20, 10] : [50, 30, 20]);

  const [
    shieldAllocationCents,
    dreamsAllocationCents,
    coupleFreeAllocationCents,
  ] = allocateByWeights(safeAmount, weightsUsed);

  return {
    windfallAmountCents: safeAmount,
    weightsUsed,
    shieldAllocationCents: shieldAllocationCents ?? 0,
    dreamsAllocationCents: dreamsAllocationCents ?? 0,
    coupleFreeAllocationCents: coupleFreeAllocationCents ?? 0,
    prioritizedShield,
  };
}
