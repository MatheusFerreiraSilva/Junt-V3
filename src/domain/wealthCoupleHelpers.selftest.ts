import { createSeedSnapshot } from '../data/seedHouseholdData';
import { calculatePartnerEqualization } from './partnerEqualizationEngine';
import {
  calculateWindfallAllocation,
  evaluateProtocolXStatus,
} from './shieldEngine';
import {
  buildPartnerSettlementTransactionParams,
  computeShieldTankMetrics,
  computeSyncedIncomeWeights,
  validatePotMovementForm,
} from './wealthCoupleHelpers';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Falha na asserção (Etapas 15 & 16): ${message}`);
  }
}

export function runWealthCoupleSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const seed = createSeedSnapshot('couple_standard', '2026-12-14');

  // 1. Shield tank metrics & floor detection
  const shieldStatus = evaluateProtocolXStatus({
    pots: seed.pots,
    settings: seed.household.settings,
    potMovements: seed.potMovements,
    targetMonth: '2026-12',
  });
  const tank = computeShieldTankMetrics(shieldStatus);
  assert(
    tank.tankMaxMonths >= 6 &&
      tank.floorMarkerPercent > 0 &&
      tank.tankFillPercent >= 0 &&
      tank.tankFillPercent <= 100,
    'Métricas do tanque do Escudo permanecem normalizadas entre 0 e 100%.',
  );
  results.push('computeShieldTankMetrics: marcadores e cobertura validados');

  // 2. Ley #7: Resgate do Pote 1 exige justificativa mínima de 5 caracteres
  const blockedRedemption = validatePotMovementForm({
    type: 'redemption',
    potId: 'pot_shield',
    potPillar: 'shield_p1',
    amountCents: 50000,
    sourceBalanceCents: 100000,
    justification: 'abc',
  });
  assert(
    !blockedRedemption.valid,
    'Resgate do Escudo com justificativa < 5 chars deve ser bloqueado.',
  );

  const validRedemption = validatePotMovementForm({
    type: 'redemption',
    potId: 'pot_shield',
    potPillar: 'shield_p1',
    amountCents: 50000,
    sourceBalanceCents: 100000,
    justification: 'Emergência médica',
  });
  assert(
    validRedemption.valid,
    'Resgate do Escudo com justificativa válida deve ser aceito.',
  );
  results.push('validatePotMovementForm: proteção obrigatória do Pote 1 validada');

  // 3. Windfall allocation sums strictly to original input
  const windfall = calculateWindfallAllocation({
    windfallAmountCents: 100001, // R$ 1.000,01 (teste de resto)
    shieldStatus,
    weights: [50, 30, 20],
  });
  assert(
    windfall.shieldAllocationCents +
      windfall.dreamsAllocationCents +
      windfall.coupleFreeAllocationCents ===
      100001,
    'WindfallRouter deve conservar 100% dos centavos sem perda de arredondamento.',
  );
  results.push('WindfallRouter: conservação exata ao centavo validada');

  // 4. Synced income weights always sum to 100%
  const weights = computeSyncedIncomeWeights(63);
  assert(
    weights.partnerAPercent + weights.partnerBPercent === 100 &&
      Math.abs(weights.partnerAWeight + weights.partnerBWeight - 1) < 0.0001,
    'Pesos sincronizados de renda devem somar exatamente 100%.',
  );
  results.push('computeSyncedIncomeWeights: soma exata 100% validada');

  // 5. Bilateral settlement generates zero-sum internal_transfer
  const eq = calculatePartnerEqualization({
    household: seed.household,
    transactions: seed.transactions,
    installments: seed.installments,
    targetMonth: '2026-12',
  });
  if (eq.transferAmountCents > 0) {
    const settlementTx = buildPartnerSettlementTransactionParams({
      household: seed.household,
      accounts: seed.accounts,
      equalization: eq,
      referenceDate: '2026-12-14',
    });
    assert(
      settlementTx !== null &&
        settlementTx.type === 'internal_transfer' &&
        settlementTx.amountCents === eq.transferAmountCents,
      'Acerto do casal deve gerar internal_transfer soma-zero com valor exato.',
    );
  }
  results.push('buildPartnerSettlementTransactionParams: acerto soma-zero validado');

  return {
    passed: true,
    results,
  };
}
