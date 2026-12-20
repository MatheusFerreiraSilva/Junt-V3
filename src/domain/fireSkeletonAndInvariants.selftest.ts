/**
 * Suíte #32 — Etapa V2-25: Esqueleto FIRE & Carteira (Protocolos 13 & 14) + Leis #21–#26
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { BPS_TOTAL, FIRE_WHATIF_ID_PREFIX } from '../types/fire';
import { filterCommandLauncherItems } from './commandLauncherSearch';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  escapeCsvCell,
  exportFirePortfolioSnapshotCsv,
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from './fireBackupSchema';
import {
  createDefaultFirePortfolioState,
  DEFAULT_FIRE_PILLARS_TEMPLATE,
  FIRE_TAX_REGIMES_2026,
  isValidFireWeightSum,
  sumPillarTargetWeightsBps,
} from './firePortfolioDefaults';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';

export function runFireSkeletonAndInvariantsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  // 1. Preset oficial dos 4 ETFs (zero saldo inventado, soma 10.000 bps, revisão fiscal 2026)
  const defaultFire = createDefaultFirePortfolioState('2026-12-20T12:00:00.000Z');
  const tickers = defaultFire.pillars.map((p) => p.ticker);
  check(
    'Preset contém os 4 ETFs oficiais (WRLD11, IMAB11, B5P211, DIVO11)',
    tickers.length === 4 &&
      tickers[0] === 'WRLD11' &&
      tickers[1] === 'IMAB11' &&
      tickers[2] === 'B5P211' &&
      tickers[3] === 'DIVO11',
  );
  check(
    'Pesos do preset somam exatamente 10.000 bps (45/25/15/15)',
    sumPillarTargetWeightsBps(defaultFire.pillars) === BPS_TOTAL &&
      isValidFireWeightSum(defaultFire.pillars) &&
      defaultFire.pillars[0].targetWeightBps === 4500 &&
      defaultFire.pillars[1].targetWeightBps === 2500 &&
      defaultFire.pillars[2].targetWeightBps === 1500 &&
      defaultFire.pillars[3].targetWeightBps === 1500,
  );
  check(
    'Preset inicia desativado com saldos e custos médios zerados (zero fantasia)',
    defaultFire.isEnabled === false &&
      defaultFire.pillars.every(
        (p) => p.currentBalanceCents === 0 && p.costBasisCents === 0,
      ),
  );
  check(
    'Regimes fiscais 2026 configurados (RV DARF 6015 Grupo 07/09, RF IRRF Grupo 07/08)',
    FIRE_TAX_REGIMES_2026.etf_rv_br_2026.collectionMode === 'darf_6015' &&
      !FIRE_TAX_REGIMES_2026.etf_rv_br_2026.has20kMonthlyExemption &&
      FIRE_TAX_REGIMES_2026.etf_rv_br_2026.irpfItemCode === '09' &&
      FIRE_TAX_REGIMES_2026.etf_rf_br_2026.collectionMode === 'withheld_irrf' &&
      !FIRE_TAX_REGIMES_2026.etf_rf_br_2026.hasComeCotas &&
      !FIRE_TAX_REGIMES_2026.etf_rf_br_2026.hasIof &&
      FIRE_TAX_REGIMES_2026.etf_rf_br_2026.irpfItemCode === '08' &&
      defaultFire.pillars.every(
        (p) => p.taxRegime.taxNotesLastReviewedYear === 2026,
      ),
  );

  // 2. Roundtrip JSON válido
  const enriched = createDefaultFirePortfolioState('2026-12-20T12:00:00.000Z');
  enriched.isEnabled = true;
  enriched.settings.swrBps = 350;
  enriched.pillars[0].currentBalanceCents = 150000;
  enriched.pillars[0].costBasisCents = 120000;
  const json = exportFirePortfolioToJson(enriched);
  const roundtrip = validateAndParseFirePortfolioJson(json);
  check(
    'Roundtrip exportFirePortfolioToJson -> validateAndParseFirePortfolioJson preserva estado completo',
    roundtrip.ok &&
      roundtrip.state.isEnabled === true &&
      roundtrip.state.settings.swrBps === 350 &&
      roundtrip.state.pillars[0].currentBalanceCents === 150000 &&
      roundtrip.state.pillars[0].costBasisCents === 120000,
  );

  // 3. Rejeições seguras sem lançar exceção
  const badSamples: Array<{ label: string; raw: string }> = [
    { label: 'JSON malformado', raw: '{invalido' },
    { label: 'String vazia', raw: '' },
    { label: 'Raiz array', raw: '[]' },
    {
      label: 'schemaVersion !== 1',
      raw: json.replace('"schemaVersion": 1', '"schemaVersion": 2'),
    },
    {
      label: 'Prototype pollution (__proto__)',
      raw: `{"schemaVersion":1,"__proto__":{"polluted":true}}`,
    },
    {
      label: 'Chave perigosa constructor',
      raw: `{"schemaVersion":1,"constructor":{"x":1}}`,
    },
    {
      label: 'Valor -0 explícito',
      raw: json.replace('"extraBufferCents": 0', '"extraBufferCents": -0'),
    },
    {
      label: 'Saldo negativo',
      raw: json.replace('"currentBalanceCents": 150000', '"currentBalanceCents": -50'),
    },
    {
      label: 'Saldo float não inteiro',
      raw: json.replace('"currentBalanceCents": 150000', '"currentBalanceCents": 1500.5'),
    },
    {
      label: 'Soma de pesos != 10000 bps',
      raw: json.replace('"targetWeightBps": 4500', '"targetWeightBps": 4400'),
    },
    {
      label: 'collectionMode inválido',
      raw: json.replace('"collectionMode": "darf_6015"', '"collectionMode": "magic_tax"'),
    },
    {
      label: 'ID reservado __fire_whatif_',
      raw: json.replace('"fire_pillar_wrld11"', `"${FIRE_WHATIF_ID_PREFIX}fake"`),
    },
  ];
  const allRejectedCleanly = badSamples.every((sample) => {
    try {
      const res = validateAndParseFirePortfolioJson(sample.raw);
      return !res.ok && res.error.length > 0;
    } catch {
      return false;
    }
  });
  check(
    'Validador JSON rejeita todos os 12 payloads maliciosos/inválidos sem lançar exceção',
    allRejectedCleanly,
  );

  // 4. Proteção contra CSV Formula Injection
  const dangerCells = ['=SUM(A1:A2)', '+cmd', '-100', '@evil', '\ttab', '\rcr'];
  const allEscaped = dangerCells.every((cell) => {
    const out = escapeCsvCell(cell);
    return out.startsWith('"\'') && out.endsWith('"');
  });
  const csv = exportFirePortfolioSnapshotCsv(enriched);
  check(
    'Exportação CSV neutraliza prefixos de fórmula (=, +, -, @, tab, cr) e inclui os 4 ETFs',
    allEscaped &&
      csv.includes('"WRLD11"') &&
      csv.includes('"IMAB11"') &&
      csv.includes('"B5P211"') &&
      csv.includes('"DIVO11"') &&
      csv.includes('"DARF 6015"') &&
      csv.includes('"Retido na fonte"'),
  );

  // 5. Leis #21–#26 positivas + negativas individuais
  const baseState = createSeedSnapshot('couple_standard', '2026-12-20');
  const baseSnap = selectFullAppSnapshot(baseState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const cleanAudit = auditSnapshotInvariants(baseState, baseSnap, defaultFire);
  check(
    `Auditoria base aprova ${cleanAudit.passedCount}/${cleanAudit.totalLaws} Leis (incluindo #21–#26)`,
    cleanAudit.totalLaws === 26 && cleanAudit.allPassed,
  );

  // Negativa Lei #21
  const bad21 = createDefaultFirePortfolioState();
  bad21.pillars[0].targetWeightBps = 5000;
  const audit21 = auditSnapshotInvariants(baseState, baseSnap, bad21);
  check(
    'Lei #21 detecta soma de pesos diferente de 10.000 bps',
    audit21.laws.find((l) => l.lawNumber === 21)?.passed === false,
  );

  // Negativa Lei #22
  const bad22 = createDefaultFirePortfolioState();
  bad22.pillars[0].currentBalanceCents = -10;
  const audit22 = auditSnapshotInvariants(baseState, baseSnap, bad22);
  check(
    'Lei #22 detecta saldo negativo no módulo FIRE',
    audit22.laws.find((l) => l.lawNumber === 22)?.passed === false,
  );

  // Negativa Lei #23
  const leakedMain = createSeedSnapshot('couple_standard', '2026-12-20');
  leakedMain.transactions.push({
    ...leakedMain.transactions[0],
    id: 'fire_pillar_leaked_tx',
  });
  const audit23 = auditSnapshotInvariants(leakedMain, baseSnap, defaultFire);
  check(
    'Lei #23 detecta vazamento de pilar FIRE no snapshot operacional mensal',
    audit23.laws.find((l) => l.lawNumber === 23)?.passed === false,
  );

  // Negativa Lei #24
  const bad24 = createDefaultFirePortfolioState();
  bad24.contributions.push({
    id: 'contrib_bad',
    date: '2026-12-20',
    totalAmountCents: 10000,
    lines: [{ pillarId: bad24.pillars[0].id, ticker: 'WRLD11', amountCents: 5000 }],
    createdAt: '2026-12-20T12:00:00.000Z',
  });
  const audit24 = auditSnapshotInvariants(baseState, baseSnap, bad24);
  check(
    'Lei #24 detecta divergência entre total e soma das linhas de aporte',
    audit24.laws.find((l) => l.lawNumber === 24)?.passed === false,
  );

  // Negativa Lei #25
  const bad25 = createDefaultFirePortfolioState();
  bad25.pillars[0].taxRegime.taxNotesLastReviewedYear = 2024;
  const audit25 = auditSnapshotInvariants(baseState, baseSnap, bad25);
  check(
    'Lei #25 detecta revisão fiscal desatualizada (< 2026)',
    audit25.laws.find((l) => l.lawNumber === 25)?.passed === false,
  );

  // Negativa Lei #26
  const bad26 = createDefaultFirePortfolioState();
  bad26.contributions.push({
    id: `${FIRE_WHATIF_ID_PREFIX}sim_1`,
    date: '2026-12-20',
    totalAmountCents: 0,
    lines: [],
    createdAt: '2026-12-20T12:00:00.000Z',
  });
  const audit26 = auditSnapshotInvariants(baseState, baseSnap, bad26);
  check(
    'Lei #26 detecta vazamento de ID sintético __fire_whatif_ em registro real',
    audit26.laws.find((l) => l.lawNumber === 26)?.passed === false,
  );

  // 6. Sinônimos ⌘K + zero termos médicos no domínio FIRE
  const fireQueries: Array<{ query: string; expected: string }> = [
    { query: 'wrld11', expected: 'fire_portfolio' },
    { query: 'imab11', expected: 'fire_portfolio' },
    { query: 'b5p211', expected: 'fire_portfolio' },
    { query: 'divo11', expected: 'fire_portfolio' },
    { query: 'darf 6015', expected: 'fire_portfolio' },
    { query: 'swr', expected: 'fire_freedom' },
    { query: 'coast fire', expected: 'fire_freedom' },
    { query: 'fechamento mensal', expected: 'closing_ritual' },
  ];
  const synonymsOk = fireQueries.every(({ query, expected }) => {
    const res = filterCommandLauncherItems({
      microenvironments: baseSnap.microenvironments,
      profileMode: 'couple_standard',
      query,
      isClosingWindowOpen: true,
      hasBankAccount: true,
    });
    return (
      res.modules.some((m) => m.subModule.id === expected) ||
      res.actions.some((a) => a.id === expected)
    );
  });
  check('Sinônimos ⌘K resolvem ETFs, DARF 6015, SWR, Coast FIRE e fechamento mensal', synonymsOk);

  const medicalRegex = /plant[aã]o|m[eé]dic|hospital|\bcrm\b|glosa/i;
  const serializedDefaults = JSON.stringify(DEFAULT_FIRE_PILLARS_TEMPLATE);
  check(
    'Zero termos de profissão acoplados no template FIRE',
    !medicalRegex.test(serializedDefaults) && !medicalRegex.test(csv),
  );

  return { passed, results };
}
