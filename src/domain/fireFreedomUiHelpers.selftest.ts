import {
  buildCockpitFreedomPillText,
  buildFreedomScreenViewModel,
  formatEtaHuman,
  formatSwrLabel,
  validateHorizonGoalsInput,
} from './fireFreedomViewHelpers';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';

const VALID_MASCOT_MOODS = new Set([
  'cloud_calm',
  'mint_spark',
  'lime_cheer',
  'amber_focus',
  'violet_zen',
]);

export function runFireFreedomUiHelpersSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (cond: boolean, label: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}`);
  };

  // 1. formatSwrLabel
  assert(formatSwrLabel(400) === '4,0% (25×)', 'formatSwrLabel(400) === "4,0% (25×)"');
  assert(formatSwrLabel(350) === '3,5% (28,6×)', 'formatSwrLabel(350) === "3,5% (28,6×)"');

  // 2. formatEtaHuman bordas
  assert(formatEtaHuman(0, 'already_reached') === 'Já alcançado', 'ETA already_reached');
  assert(formatEtaHuman(null, 'no_target') === 'Defina sua meta mensal', 'ETA no_target');
  assert(
    formatEtaHuman(null, 'unreachable_within_horizon') === 'Além de 100 anos no ritmo atual',
    'ETA unreachable_within_horizon',
  );
  assert(formatEtaHuman(8, 'reached') === '8 meses', 'ETA 8 meses');
  assert(formatEtaHuman(12, 'reached') === '1 ano', 'ETA 1 ano');
  assert(formatEtaHuman(171, 'reached') === '14 anos e 3 meses', 'ETA 14 anos e 3 meses');

  // 3. Clean slate sem meta
  const baseState = {
    ...createDefaultFirePortfolioState('2026-12-20T12:00:00.000Z'),
    isEnabled: true,
  };
  const cleanVm = buildFreedomScreenViewModel(baseState);
  assert(
    !cleanVm.hasTargetConfigured &&
      cleanVm.targetFireNumberCents === 0 &&
      cleanVm.unlockedMonthlyIncomeCents === 0 &&
      cleanVm.etaLabel === 'Defina sua meta mensal' &&
      VALID_MASCOT_MOODS.has(cleanVm.mascotMood) &&
      buildCockpitFreedomPillText(cleanVm) === 'Liberdade · Definir meta',
    'clean_slate sem meta gera estados calmos, mood válido e pílula curta',
  );

  // 4. Troca SWR 400 -> 350 bps altera meta, renda e margem Δ
  const configured = {
    ...baseState,
    settings: {
      ...baseState.settings,
      essentialMonthlySpendCents: 600000, // R$ 6.000
      monthlyTargetSpendCents: 800000, // R$ 8.000
      comfortMonthlySpendCents: 1050000, // R$ 10.500
      monthlyPlannedContributionCents: 300000, // R$ 3.000/mês
      swrBps: 400,
      realReturnBps: 500,
      inflationBps: 450,
      coastYearsToRetirement: 20,
      modeView: 'real' as const,
    },
    pillars: baseState.pillars.map((p) =>
      p.ticker === 'WRLD11'
        ? { ...p, currentBalanceCents: 30_000_000, costBasisCents: 25_000_000 }
        : p,
    ),
  };

  const vm400 = buildFreedomScreenViewModel(configured);
  const vm350 = buildFreedomScreenViewModel({
    ...configured,
    settings: { ...configured.settings, swrBps: 350 },
  });
  assert(
    vm400.targetFireNumberCents === 240_000_000 &&
      vm350.targetFireNumberCents > vm400.targetFireNumberCents &&
      vm350.unlockedMonthlyIncomeCents < vm400.unlockedMonthlyIncomeCents &&
      vm400.marginDeltaBps === 100 &&
      vm350.marginDeltaBps === 150,
    'Troca 4,0% → 3,5% aumenta meta FIRE, reduz renda desbloqueada e eleva margem Δ',
  );

  // 5. Toggle Real vs Nominal via equação de Fisher
  const vmNominal = buildFreedomScreenViewModel({
    ...configured,
    settings: { ...configured.settings, modeView: 'nominal' },
  });
  assert(
    vmNominal.modeView === 'nominal' &&
      vmNominal.displayTargetFireNumberCents > vm400.displayTargetFireNumberCents &&
      vmNominal.expectedRateLabel.includes('nominal'),
    'Modo Nominal aplica Fisher e exibe meta futura maior que o valor real de hoje',
  );

  // 6. Ordem canônica dos 5 marcos
  const milestoneIds = vm400.milestones.map((m) => m.id).join(',');
  assert(
    milestoneIds === 'one_million,coast_fire,essential,target,comfort' &&
      vm400.milestones.length === 5 &&
      VALID_MASCOT_MOODS.has(vm400.mascotMood),
    'Escada mantém os 5 marcos canônicos e mood pertencente ao JuntoMascot',
  );

  // 7. Validação do editor de metas
  const invalidOrder = validateHorizonGoalsInput({
    essentialMonthlySpendCents: 900000,
    monthlyTargetSpendCents: 800000,
    comfortMonthlySpendCents: 1000000,
    monthlyPlannedContributionCents: 200000,
    realReturnBps: 500,
    inflationBps: 450,
    coastYearsToRetirement: 20,
  });
  assert(!invalidOrder.ok, 'Rejeita Essencial > Alvo com erro amigável');

  const invalidComfort = validateHorizonGoalsInput({
    essentialMonthlySpendCents: 500000,
    monthlyTargetSpendCents: 800000,
    comfortMonthlySpendCents: 700000,
    monthlyPlannedContributionCents: 200000,
    realReturnBps: 500,
    inflationBps: 450,
    coastYearsToRetirement: 20,
  });
  assert(!invalidComfort.ok, 'Rejeita Conforto < Alvo com erro amigável');

  const validGoals = validateHorizonGoalsInput({
    essentialMonthlySpendCents: 600000,
    monthlyTargetSpendCents: 800000,
    comfortMonthlySpendCents: 1050000,
    monthlyPlannedContributionCents: 300000,
    realReturnBps: 500,
    inflationBps: 450,
    coastYearsToRetirement: 20,
  });
  assert(validGoals.ok, 'Aceita metas válidas em ordem crescente');

  // 8. Pílula do Cockpit respeita limite <= 36 caracteres
  const pillText = buildCockpitFreedomPillText(vm400);
  assert(
    pillText.startsWith('Liberdade · ') && pillText.length <= 36,
    `Pílula do Cockpit <= 36 chars (obtido ${pillText.length}: "${pillText}")`,
  );

  // 9. Zero termos médicos/profissão nos textos gerados
  const copyBlob = JSON.stringify({
    caption: vm400.mascotCaption,
    eta: vm400.etaLabel,
    pillText,
    milestones: vm400.milestones.map((m) => `${m.label} ${m.subtitle}`),
  });
  assert(
    !/médic|plantão|plantões|crm|residência/i.test(copyBlob),
    'Helpers da tela Liberdade são 100% agnósticos de profissão',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
