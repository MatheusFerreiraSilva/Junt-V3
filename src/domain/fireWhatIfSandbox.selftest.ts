import { createSeedSnapshot } from '../data/seedHouseholdData';
import { FIRE_WHATIF_ID_PREFIX, type FirePortfolioState } from '../types/fire';
import { selectFullAppSnapshot } from './domainSelectors';
import { exportFirePortfolioToJson } from './fireBackupSchema';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  CAREER_STEP_PRESETS,
  FIRE_WHATIF_STORAGE_KEY,
  MAX_SAVED_FIRE_WHATIF_SCENARIOS,
  compareBaseVsWhatIf,
  createDefaultWhatIfScenario,
  ensureWhatIfScenarioId,
  loadFireWhatIfScenarios,
  removeFireWhatIfScenario,
  sanitizeWhatIfScenario,
  saveFireWhatIfScenarios,
  simulateFireWhatIfScenario,
  upsertFireWhatIfScenario,
  type FireWhatIfScenario,
} from './fireWhatIfSandboxHelpers';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function buildConfiguredFireState(baseIso: string): FirePortfolioState {
  const base = createDefaultFirePortfolioState(baseIso);
  return {
    ...base,
    isEnabled: true,
    settings: {
      ...base.settings,
      essentialMonthlySpendCents: 600_000,
      monthlyTargetSpendCents: 800_000, // R$ 8.000/mês -> FIRE = R$ 2.400.000 a 4%
      comfortMonthlySpendCents: 1_100_000,
      monthlyPlannedContributionCents: 300_000, // R$ 3.000/mês
      swrBps: 400,
      realReturnBps: 500,
      inflationBps: 450,
      coastYearsToRetirement: 20,
    },
    pillars: base.pillars.map((p) =>
      p.ticker === 'WRLD11'
        ? { ...p, currentBalanceCents: 20_000_000, costBasisCents: 15_000_000 }
        : p,
    ),
  };
}

export function runFireWhatIfSandboxSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (cond: boolean, label: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}`);
  };

  const baseIso = '2026-12-20T12:00:00.000Z';
  const emptyFire = { ...createDefaultFirePortfolioState(baseIso), isEnabled: true };
  const configuredFire = buildConfiguredFireState(baseIso);

  // 1. Criação do cenário default + prefixo __fire_whatif_
  const defaultDraft = createDefaultWhatIfScenario(configuredFire, baseIso);
  const emptySim = simulateFireWhatIfScenario(createDefaultWhatIfScenario(emptyFire, baseIso));
  assert(
    defaultDraft.id.startsWith(FIRE_WHATIF_ID_PREFIX) &&
      defaultDraft.initialBalanceCents === 20_000_000 &&
      emptySim.status === 'no_target' &&
      emptySim.targetFireNumberCents === 0 &&
      emptySim.milestones.length === 5,
    'Cenário default usa prefixo __fire_whatif_ e trata clean_slate sem NaN ou erro',
  );

  // 2. Degraus de carreira (até 4) aceleram ETA e melhoram comparação
  const acceleratedScenario: FireWhatIfScenario = {
    ...defaultDraft,
    id: ensureWhatIfScenarioId('step_boost'),
    name: 'Aportes crescentes',
    horizonYears: 25,
    careerSteps: [
      { id: 's1', label: 'Ano 2', fromYear: 2, monthlyContributionCents: 450_000 },
      { id: 's2', label: 'Ano 5', fromYear: 5, monthlyContributionCents: 650_000 },
      { id: 's3', label: 'Ano 10', fromYear: 10, monthlyContributionCents: 800_000 },
      { id: 's4', label: 'Ano 15', fromYear: 15, monthlyContributionCents: 900_000 },
    ],
  };
  const compAccel = compareBaseVsWhatIf(configuredFire, acceleratedScenario);
  assert(
    compAccel.scenario.status === 'reached' &&
      compAccel.etaDeltaMonths !== null &&
      compAccel.etaDeltaMonths < 0 &&
      compAccel.verdictTitle.startsWith('Você ganha ') &&
      compAccel.milestoneRows.length === 5,
    'Degraus de carreira antecipam ETA e comparam 5 marcos lado a lado',
  );

  // 3. Grande saque único futuro e trava contra saldo negativo (lumpSumCapped)
  const lumpScenario: FireWhatIfScenario = {
    ...defaultDraft,
    id: ensureWhatIfScenarioId('lump_house'),
    horizonYears: 20,
    lumpSums: [
      { id: 'l1', label: 'Imóvel', atYear: 5, amountCents: 30_000_000 }, // R$ 300k
    ],
  };
  const compLump = compareBaseVsWhatIf(configuredFire, lumpScenario);
  assert(
    compLump.scenario.lumpSumAppliedTotalCents === 30_000_000 &&
      !compLump.scenario.lumpSumCapped &&
      compLump.horizonBalanceDeltaCents < 0,
    'Grande saque único de R$ 300k é abatido no ano 5 reduzindo saldo futuro',
  );

  const oversizedLump: FireWhatIfScenario = {
    ...defaultDraft,
    id: ensureWhatIfScenarioId('lump_huge'),
    horizonYears: 20,
    lumpSums: [
      { id: 'l1', label: 'Retirada extrema', atYear: 1, amountCents: 9_999_999_900 },
    ],
  };
  const compOversized = compareBaseVsWhatIf(configuredFire, oversizedLump);
  assert(
    compOversized.scenario.lumpSumCapped === true &&
      compOversized.scenario.horizonRealBalanceCents >= 0 &&
      compOversized.verdictTitle.includes('Saque maior'),
    'Saque único exagerado trava em R$ 0,00 com flag lumpSumCapped (nunca fica negativo)',
  );

  // 4. Folga extra mensal eleva capital-alvo equivalente e modo Nominal aplica Fisher
  const bufferScenario: FireWhatIfScenario = {
    ...defaultDraft,
    extraMonthlyBufferCents: 200_000, // +R$ 2.000/mês -> +R$ 600.000 na meta a 4%
    modeView: 'nominal',
    horizonYears: 30,
  };
  const simBuffer = simulateFireWhatIfScenario(bufferScenario);
  assert(
    simBuffer.extraBufferCapitalEquivalentCents === 60_000_000 &&
      simBuffer.targetFireNumberCents === 300_000_000 &&
      simBuffer.displayHorizonBalanceCents > simBuffer.horizonRealBalanceCents &&
      simBuffer.checkpoints[simBuffer.checkpoints.length - 1].year === 30,
    'Folga extra soma capital equivalente e modo Nominal aplica correção de Fisher até 30 anos',
  );

  // 5. Persistência isolada em junto_fire_whatif_v1 + anti-prototype-pollution + limite 5 cenários
  const memStorage = createMemoryStorage();
  memStorage.setItem(
    FIRE_WHATIF_STORAGE_KEY,
    '[{"id":"hack","__proto__":{"polluted":true},"name":"X"}]',
  );
  assert(
    loadFireWhatIfScenarios(memStorage).length === 0,
    'Parser de cenários salvos bloqueia payloads com __proto__/constructor/prototype',
  );

  let savedList: FireWhatIfScenario[] = [];
  for (let i = 1; i <= 7; i += 1) {
    savedList = upsertFireWhatIfScenario(savedList, {
      ...defaultDraft,
      id: `raw_unprefixed_${i}`,
      name: `Cenário ${i}`,
    });
  }
  saveFireWhatIfScenarios(savedList, memStorage);
  const reloaded = loadFireWhatIfScenarios(memStorage);
  assert(
    reloaded.length === MAX_SAVED_FIRE_WHATIF_SCENARIOS &&
      reloaded.every((s) => s.id.startsWith(FIRE_WHATIF_ID_PREFIX)),
    'Storage do Sandbox força prefixo __fire_whatif_ e respeita teto de 5 cenários',
  );

  const afterRemove = removeFireWhatIfScenario(reloaded, reloaded[0].id);
  assert(
    afterRemove.length === MAX_SAVED_FIRE_WHATIF_SCENARIOS - 1 &&
      sanitizeWhatIfScenario(null) === null,
    'Remoção e sanitização de entradas inválidas funcionam com segurança',
  );

  // 6. Isolamento total da carteira real e 26/26 Leis em todos os 4 seeds
  const backupJson = exportFirePortfolioToJson(configuredFire);
  assert(
    !backupJson.includes(FIRE_WHATIF_ID_PREFIX) &&
      !backupJson.includes('Aportes crescentes'),
    'Backup real da Carteira nunca contém cenários __fire_whatif_ do Sandbox',
  );

  const seeds = ['medical_shift', 'couple_standard', 'college_mode', 'clean_slate'] as const;
  const allSeedsOk = seeds.every((profile) => {
    const seed = createSeedSnapshot(profile, '2026-12-20');
    const snap = selectFullAppSnapshot(seed, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-20',
      viewScope: profile === 'couple_standard' || profile === 'medical_shift' ? 'couple' : 'partnerA',
    });
    const audit = auditSnapshotInvariants(seed, snap, configuredFire);
    return audit.allPassed && audit.totalLaws === 26;
  });
  assert(allSeedsOk, 'Todas as 26 Leis Invioláveis passam nos 4 perfis após V2-31');

  // 7. Zero jargão de profissão em presets e veredictos
  const copyBlob = JSON.stringify({
    presets: CAREER_STEP_PRESETS,
    verdicts: [compAccel.verdictTitle, compAccel.verdictSubtitle, compLump.verdictTitle],
  });
  assert(
    !/médic|plantão|plantões|crm|fator r|rbt12|residência/i.test(copyBlob),
    'Sandbox E se? FIRE é 100% agnóstico a profissão',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
