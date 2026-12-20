import { createSeedSnapshot } from '../data/seedHouseholdData';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  assertNoWhatIfMutation,
  buildWhatIfComparison,
  computeStateDigest,
  createEmptyWhatIfInputs,
  getWhatIfPresets,
  MAX_SAVED_WHATIF_SCENARIOS,
  removeSavedWhatIfScenario,
  upsertSavedWhatIfScenario,
  WHATIF_ID_PREFIX,
  type SavedWhatIfScenario,
} from './whatIfWorkbenchHelpers';

export function runWhatIfWorkbenchSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(
      cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` (${detail})` : ''}`,
    );
  };

  // Cenário 1: medical_shift +2 plantões -> líquido < bruto (imposto separado) e prefixo __whatif_
  const medState = createSeedSnapshot('medical_shift');
  const medDigestBefore = computeStateDigest(medState);
  const medBase = selectFullAppSnapshot(medState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const shiftInputs = {
    ...createEmptyWhatIfInputs(180_000),
    extraShiftsCount: 2,
    extraShiftGrossCents: 180_000,
  };
  const shiftComp = buildWhatIfComparison({
    state: medState,
    baselineSnapshot: medBase,
    inputs: shiftInputs,
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  check(
    'Cenário 1: medical_shift +2 plantões separa imposto (líquido < bruto)',
    Boolean(
      shiftComp.taxBreakdown &&
        shiftComp.taxBreakdown.grossExtraCents === 360_000 &&
        shiftComp.taxBreakdown.netExtraCents < shiftComp.taxBreakdown.grossExtraCents &&
        shiftComp.deltas.safeToSpendCents > 0 &&
        shiftComp.deltas.safeToSpendCents <= shiftComp.taxBreakdown.netExtraCents,
    ),
    `delta=${shiftComp.deltas.safeToSpendCents}, net=${shiftComp.taxBreakdown?.netExtraCents}`,
  );
  check(
    'Cenário 1b: todas as entidades sintéticas usam prefixo __whatif_',
    shiftComp.syntheticIdsUsed.length > 0 &&
      shiftComp.syntheticIdsUsed.every((id) => id.startsWith(WHATIF_ID_PREFIX)),
  );

  // Cenário 2: corte de 15% nos variáveis + aporte de R$ 1.000 no Escudo
  const cutShieldComp = buildWhatIfComparison({
    state: medState,
    baselineSnapshot: medBase,
    inputs: {
      ...createEmptyWhatIfInputs(180_000),
      variableCutPercent: 15,
      extraShieldDepositCents: 100_000,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  check(
    'Cenário 2: corte 15% gera economia > 0 e reforço no Escudo eleva meses cobertos',
    cutShieldComp.variableCutSavedCents > 0 &&
      cutShieldComp.deltas.shieldMonthsCovered >= 0 &&
      cutShieldComp.scenario.shieldMonthsCovered >= cutShieldComp.baseline.shieldMonthsCovered,
    `saved=${cutShieldComp.variableCutSavedCents}, dShield=${cutShieldComp.deltas.shieldMonthsCovered}`,
  );

  // Cenário 3: quitar parcela ativa reduz ou zera comprometimento de parcelas
  const firstInst = medState.installments.find((i) => i.isActive);
  const payoffComp = buildWhatIfComparison({
    state: medState,
    baselineSnapshot: medBase,
    inputs: {
      ...createEmptyWhatIfInputs(180_000),
      payoffInstallmentGroupId: firstInst?.id ?? null,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  check(
    'Cenário 3: quitar parcela ativa não eleva teto de parcelas e registra tag',
    !firstInst ||
      (payoffComp.deltas.installmentCapRatioBps <= 0 &&
        payoffComp.impactTags.includes('Parcela quitada')),
    `dCap=${payoffComp.deltas.installmentCapRatioBps}`,
  );

  // Cenário 4: zero mutação no estado real + teto máximo de 3 rascunhos
  const medDigestAfter = computeStateDigest(medState);
  check(
    'Cenário 4: digest do estado real permanece idêntico (Lei #16)',
    assertNoWhatIfMutation(medDigestBefore, medDigestAfter),
  );
  let drafts: SavedWhatIfScenario[] = [];
  for (let i = 1; i <= 5; i += 1) {
    drafts = upsertSavedWhatIfScenario(drafts, {
      id: `d_${i}`,
      name: `Plano ${i}`,
      savedAtISO: '2026-12-20T12:00:00Z',
      inputs: createEmptyWhatIfInputs(),
      safeToSpendDeltaCents: i * 1000,
      shieldMonthsDelta: 0.1,
    });
  }
  const afterRemove = removeSavedWhatIfScenario(drafts, 'd_5');
  check(
    'Cenário 4b: limite máximo de 3 rascunhos salvos e remoção limpa',
    drafts.length === MAX_SAVED_WHATIF_SCENARIOS &&
      afterRemove.length === MAX_SAVED_WHATIF_SCENARIOS - 1,
    `len=${drafts.length}, afterRemove=${afterRemove.length}`,
  );

  // Cenário 5: couple_standard e clean_slate sem vazamento médico, sem NaN e sem -0
  const coupleState = createSeedSnapshot('couple_standard');
  const coupleBase = selectFullAppSnapshot(coupleState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const couplePresets = getWhatIfPresets('couple_standard', {
    defaultShiftGrossCents: 180_000,
    firstActiveInstallmentId: coupleState.installments[0]?.id ?? null,
  });
  const coupleComp = buildWhatIfComparison({
    state: coupleState,
    baselineSnapshot: coupleBase,
    inputs: {
      ...createEmptyWhatIfInputs(),
      extraShiftsCount: 3, // deve ser zerado fora de medical_shift
      genericExtraIncomeCents: 150_000,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  const cleanState = createSeedSnapshot('clean_slate');
  const cleanBase = selectFullAppSnapshot(cleanState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const cleanComp = buildWhatIfComparison({
    state: cleanState,
    baselineSnapshot: cleanBase,
    inputs: createEmptyWhatIfInputs(),
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  const hasMedicalLeak = couplePresets.some((p) =>
    /plant[aã]o|hospital|glosa/i.test(`${p.label} ${p.hint}`),
  );
  const allFiniteNoNegZero = [
    coupleComp.scenario.safeToSpendCents,
    coupleComp.deltas.safeToSpendCents,
    cleanComp.scenario.safeToSpendCents,
    cleanComp.scenario.shieldMonthsCovered,
  ].every((n) => Number.isFinite(n) && !Object.is(n, -0));
  check(
    'Cenário 5: couple_standard e clean_slate sem vazamento médico, NaN ou -0',
    !hasMedicalLeak &&
      coupleComp.taxBreakdown === null &&
      allFiniteNoNegZero,
  );

  // Cenário 6: plano extra muito alto gera veredito calmo sem culpar o usuário
  const tightComp = buildWhatIfComparison({
    state: coupleState,
    baselineSnapshot: coupleBase,
    inputs: {
      ...createEmptyWhatIfInputs(),
      extraLeisureCents: 5_000_000,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
  });
  check(
    'Cenário 6: plano extra excessivo produz veredito calmo (coral_care)',
    tightComp.deltas.safeToSpendCents <= 0 &&
      tightComp.verdictTone !== 'positive' &&
      !/culpa|erro|burro|fracasso/i.test(
        `${tightComp.verdictTitle} ${tightComp.verdictSubtitle}`,
      ),
    `tone=${tightComp.verdictTone}`,
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
