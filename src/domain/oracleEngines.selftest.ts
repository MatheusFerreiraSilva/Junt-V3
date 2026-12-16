import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput, MedicalTaxProfile } from '../types/finance';
import { simulateInstallmentPurchaseV2 } from './creditDebitEngine';
import { calculateHybridMedicalShiftTax } from './taxShiftEngine';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

export function runOracleEnginesSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let allOk = true;

  const assert = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      allOk = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // ============================================================================
  // 1. LEI #15 — ORÁCULO FISCAL HÍBRIDO PF/PJ (calculateHybridMedicalShiftTax)
  // ============================================================================

  // 1a. PF Carnê-Leão com Livro-Caixa deduzido reduz alíquota efetiva abaixo de 27,5%
  const pfProfile: MedicalTaxProfile = {
    id: 'prof_pf_test',
    doctorUid: 'u_camila',
    hospitalName: 'Hospital Santa Casa',
    contractRegime: 'pf_carne_leao',
    primaryRegime: 'pf_carne_leao',
    hybridSplitEnabled: true,
    pjFactorRRatioPercent: 0,
    pfMonthlyDeductionsCents: 150_000, // R$ 1.500,00 dedutível
    rolling12MonthsPjRevenueCents: 0,
  };

  const pfCalc = calculateHybridMedicalShiftTax({
    grossAmountCents: 400_000, // R$ 4.000,00
    hospitalName: 'Hospital Santa Casa',
    profiles: [pfProfile],
    fallbackTaxRatePercent: 27.5,
  });

  // Base tributável: 400_000 - 150_000 = 250_000 -> faixa 7.5% (18_750 - 16_944 = 1_806 cents)
  assert(
    pfCalc.regimeUsed === 'pf_carne_leao' &&
      pfCalc.deductibleBaseReductionCents === 150_000 &&
      pfCalc.taxReservedCents === 1_806 &&
      pfCalc.effectiveTaxRateBps > 0 &&
      pfCalc.effectiveTaxRateBps < 2750 &&
      pfCalc.netShiftCents === 400_000 - 1_806,
    'Lei #15: PF Carnê-Leão deduz Livro-Caixa/INSS e aplica tabela progressiva em centavos (< 27,5%)',
  );

  // 1b. PJ Simples Nacional Anexo III (6%) com Fator R >= 28%
  const pjAnexo3Profile: MedicalTaxProfile = {
    id: 'prof_pj3_test',
    doctorUid: 'u_camila',
    hospitalName: 'Hospital São Lucas',
    contractRegime: 'pj_simples_anexo3',
    primaryRegime: 'pj_simples_iii',
    hybridSplitEnabled: true,
    pjFactorRRatioPercent: 31,
    pfMonthlyDeductionsCents: 0,
    rolling12MonthsPjRevenueCents: 15_600_000, // R$ 156k <= R$ 180k
  };

  const pj3Calc = calculateHybridMedicalShiftTax({
    grossAmountCents: 220_000, // R$ 2.200,00
    hospitalName: 'Hospital São Lucas',
    profiles: [pjAnexo3Profile],
    fallbackTaxRatePercent: 6,
  });

  assert(
    pj3Calc.regimeUsed === 'pj_simples_anexo3' &&
      pj3Calc.effectiveTaxRateBps === 600 &&
      pj3Calc.taxReservedCents === 13_200 &&
      pj3Calc.netShiftCents === 206_800 &&
      pj3Calc.warnings.length === 0,
    'Lei #15: PJ Simples Anexo III (Fator R 31%, RBT12 <= 180k) aplica 6,00% exatos (600 bps)',
  );

  // 1c. Reenquadramento automático Anexo III -> Anexo V quando Fator R < 28%
  const pjAnexo5FallbackProfile: MedicalTaxProfile = {
    ...pjAnexo3Profile,
    id: 'prof_pj5_test',
    pjFactorRRatioPercent: 25,
  };

  const pj5Calc = calculateHybridMedicalShiftTax({
    grossAmountCents: 220_000,
    hospitalName: 'Hospital São Lucas',
    profiles: [pjAnexo5FallbackProfile],
    fallbackTaxRatePercent: 6,
  });

  assert(
    pj5Calc.regimeUsed === 'pj_simples_anexo5' &&
      pj5Calc.effectiveTaxRateBps === 1550 &&
      pj5Calc.taxReservedCents === 34_100 &&
      pj5Calc.warnings.some((w) => w.includes('Fator R')),
    'Lei #15: Fator R abaixo de 28% reenquadra automaticamente para Anexo V (15,50%) com alerta',
  );

  // 1d. Alerta preventivo quando RBT12 >= 80% do teto anual de R$ 4.800.000,00
  const highRbtProfile: MedicalTaxProfile = {
    ...pjAnexo3Profile,
    id: 'prof_rbt_high',
    rolling12MonthsPjRevenueCents: 408_000_000, // 85% de 480M
  };

  const highRbtCalc = calculateHybridMedicalShiftTax({
    grossAmountCents: 300_000,
    hospitalName: 'Hospital São Lucas',
    profiles: [highRbtProfile],
    fallbackTaxRatePercent: 6,
  });

  assert(
    highRbtCalc.annualLimitUtilizationPercent === 85 &&
      highRbtCalc.effectiveTaxRateBps > 600 &&
      highRbtCalc.warnings.some((w) => w.includes('85.0%') && w.includes('4,8M')),
    'Lei #15: RBT12 em 85% do teto anual do Simples Nacional emite alerta preventivo e eleva faixa progressiva',
  );

  // 1e. Seed médica híbrida resolve hospitais distintos (São Lucas PJ vs Santa Casa PF) e Lucro Presumido (11,33%)
  const medSeed = createSeedSnapshot('medical_shift', '2026-12-14');
  const seedSaoLucas = calculateHybridMedicalShiftTax({
    grossAmountCents: 220_000,
    hospitalName: 'Hospital São Lucas',
    profiles: medSeed.medicalTaxProfiles,
    fallbackTaxRatePercent: 6,
  });
  const seedSantaCasa = calculateHybridMedicalShiftTax({
    grossAmountCents: 380_000,
    hospitalName: 'Hospital Santa Casa',
    profiles: medSeed.medicalTaxProfiles,
    fallbackTaxRatePercent: 6,
  });
  const lpCalc = calculateHybridMedicalShiftTax({
    grossAmountCents: 1_000_000,
    profiles: [
      {
        id: 'prof_lp',
        doctorUid: 'u_camila',
        contractRegime: 'pj_lucro_presumido',
        primaryRegime: 'pj_lucro_presumido',
        hybridSplitEnabled: false,
        pjFactorRRatioPercent: 0,
        pfMonthlyDeductionsCents: 0,
        rolling12MonthsPjRevenueCents: 50_000_000,
      },
    ],
    fallbackTaxRatePercent: 11.33,
  });

  assert(
    seedSaoLucas.regimeUsed === 'pj_simples_anexo3' &&
      seedSantaCasa.regimeUsed === 'pf_carne_leao' &&
      lpCalc.regimeUsed === 'pj_lucro_presumido' &&
      lpCalc.effectiveTaxRateBps === 1133 &&
      lpCalc.taxReservedCents === 113_300,
    'Lei #15: Seed híbrida diferencia São Lucas (PJ) de Santa Casa (PF) e Lucro Presumido fixa 11,33%',
  );

  // ============================================================================
  // 2. ORÁCULO VPL 2.0 (simulateInstallmentPurchaseV2)
  // ============================================================================

  // 2a. Compra excedendo limite disponível do cartão deve retornar card_limit_blocked
  const overLimit = simulateInstallmentPurchaseV2({
    purchaseAmountCents: 2_500_000, // R$ 25.000 > R$ 18.000 Nubank Ultravioleta
    installments: 10,
    cashDiscountPercent: 5,
    cardId: 'card_nu_ultra',
    state: medSeed,
    referenceDate: '2026-12-14',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    overLimit.verdict === 'card_limit_blocked' &&
      !overLimit.hasSufficientCardLimit &&
      overLimit.cardLimitShortfallCents > 0,
    'VPL 2.0: compra acima do limite disponível do cartão selecionado é bloqueada (card_limit_blocked)',
  );

  // 2b. Integração direta com Radar de Ciclo de Cartão e Rendimento Líquido do Escudo (LASTRO)
  const expectedWealth = buildWealthStudioProjections(medSeed, '2026-12', 12);
  const expectedShieldMonthlyRate =
    expectedWealth.potProjections.shield_p1.effectiveNetMonthlyRate;

  const cashWins = simulateInstallmentPurchaseV2({
    purchaseAmountCents: 300_000, // R$ 3.000,00
    installments: 6,
    cashDiscountPercent: 10, // 10% à vista supera ~2,5% de VPL no Escudo
    cardId: 'card_xp_infinite',
    state: medSeed,
    referenceDate: '2026-12-14',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    cashWins.hasSufficientCardLimit &&
      cashWins.selectedCardId === 'card_xp_infinite' &&
      cashWins.daysOfFloatIfBoughtToday === 13 &&
      Math.abs(cashWins.shieldMonthlyYieldRate - expectedShieldMonthlyRate) <
        1e-9 &&
      cashWins.cashDiscountedCents === 270_000 &&
      cashWins.npvSavingsVsCashCents < 0 &&
      cashWins.verdict === 'prefer_cash_discount' &&
      cashWins.minimumCashDiscountPercentToBeatInstallments > 1 &&
      cashWins.minimumCashDiscountPercentToBeatInstallments < 5,
    'VPL 2.0: desconto 10% à vista supera rendimento líquido do Escudo (prefer_cash_discount) e mede 13 dias de fôlego',
  );

  // 2c. Sem desconto relevante no PIX e dentro do limite/teto -> optimal_installments
  const installmentsWin = simulateInstallmentPurchaseV2({
    purchaseAmountCents: 300_000, // R$ 3.000,00 em 10x
    installments: 10,
    cashDiscountPercent: 0,
    state: medSeed,
    referenceDate: '2026-12-14',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    installmentsWin.verdict === 'optimal_installments' &&
      installmentsWin.hasSufficientCardLimit &&
      !installmentsWin.exceedsInstallmentCap &&
      installmentsWin.npvSavingsVsCashCents > 0 &&
      installmentsWin.presentValueOfInstallmentsCents < 300_000 &&
      installmentsWin.selectedCardId === 'card_nu_ultra' &&
      installmentsWin.daysOfFloatIfBoughtToday === 34,
    'VPL 2.0: sem desconto no PIX, escolhe melhor cartão do dia e recomenda parcelamento (optimal_installments)',
  );

  // 2d. Compra que cabe no limite do cartão mas estoura o Teto de Parcelas -> cap_risk
  const tightCapState: DomainSnapshotInput = {
    ...medSeed,
    household: {
      ...medSeed.household,
      settings: {
        ...medSeed.household.settings,
        installmentCapPercent: 18,
      },
    },
  };

  const capRisk = simulateInstallmentPurchaseV2({
    purchaseAmountCents: 1_200_000, // R$ 12.000 em 10x (+1.200/mês além dos carnês ativos)
    installments: 10,
    cashDiscountPercent: 0,
    cardId: 'card_xp_infinite',
    state: tightCapState,
    referenceDate: '2026-12-14',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    capRisk.hasSufficientCardLimit &&
      capRisk.exceedsInstallmentCap &&
      capRisk.projectedInstallmentCapPercent > 18 &&
      capRisk.verdict === 'cap_risk',
    'VPL 2.0: compra dentro do limite do cartão mas acima do Teto de Parcelas dispara cap_risk',
  );

  return {
    passed: allOk,
    results,
  };
}
