/**
 * Suíte #26 — Protocolo Refino (V2-19).
 * Valida orçamento mobile 390px, ausência de jargões/termos punitivos,
 * grafia oficial "Juntô", sinônimos técnicos ocultos no ⌘K e isolamento de perfil.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { filterCommandLauncherItems } from './commandLauncherSearch';
import { selectFullAppSnapshot } from './domainSelectors';
import { getSuperTabMeta } from './microenvironmentConfig';

const BANNED_VISIBLE_TERMS = [
  'protocolo x',
  'safetospend',
  'rollover',
  'equalização',
  'burn gauge',
  'quarentena',
  'runtime invariant',
  'completed_pending',
  'd30_medium',
  'locked_long',
  'wealth_acceleration',
  'defensive_compression',
  'clean_slate',
  'inadimplente',
  'violação',
  'estourado',
  'erro fatal',
  'punição',
  'sandbox seguro',
  'd+0',
  'vpl',
];

export function runRefinoCopyContractSelfTests(): {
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

  const medState = createSeedSnapshot('medical_shift');
  const medSnap = selectFullAppSnapshot(medState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-19',
    viewScope: 'couple',
  });

  const coupleState = createSeedSnapshot('couple_standard');
  const coupleSnap = selectFullAppSnapshot(coupleState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-19',
    viewScope: 'couple',
  });

  // 1. Orçamento mobile 390px
  const superTabs = Object.values(medSnap.microenvironments);
  let dockOk = true;
  let dockFail = '';
  let blockLabelOk = true;
  let blockLabelFail = '';
  let chipOk = true;
  let chipFail = '';

  for (const env of superTabs) {
    if (env.label.length > 10) {
      dockOk = false;
      dockFail = `${env.id}="${env.label}" (${env.label.length})`;
    }
    for (const sub of env.subModules) {
      if (sub.shortLabel.length > 10) {
        dockOk = false;
        dockFail = `${sub.id}.shortLabel="${sub.shortLabel}" (${sub.shortLabel.length})`;
      }
      if (sub.label.length > 20) {
        blockLabelOk = false;
        blockLabelFail = `${sub.id}.label="${sub.label}" (${sub.label.length})`;
      }
      if (sub.badgeText.length > 22) {
        // Badges de moeda formatada podem ter até ~18-22 chars; valida chips estáticos <= 14
        if (!sub.badgeText.includes('R$')) {
          chipOk = false;
          chipFail = `${sub.id}.badgeText="${sub.badgeText}" (${sub.badgeText.length})`;
        }
      } else if (!sub.badgeText.includes('R$') && sub.badgeText.length > 14) {
        chipOk = false;
        chipFail = `${sub.id}.badgeText="${sub.badgeText}" (${sub.badgeText.length})`;
      }
    }
  }

  check('Orçamento mobile 390px: Super-Abas e shortLabel <= 10 chars', dockOk, dockFail);
  check('Orçamento mobile 390px: Títulos de sub-módulo <= 20 chars', blockLabelOk, blockLabelFail);
  check('Orçamento mobile 390px: Chips estáticos <= 14 chars', chipOk, chipFail);

  // 2. Zero termos banidos / jargão técnico / tom punitivo nos rótulos visíveis
  const visibleTexts: string[] = [];
  for (const env of superTabs) {
    visibleTexts.push(env.label, env.subtitle, env.hubSubtitle);
    for (const sub of env.subModules) {
      visibleTexts.push(sub.label, sub.shortLabel, sub.description, sub.badgeText);
    }
  }
  const medQuick = filterCommandLauncherItems({
    microenvironments: medSnap.microenvironments,
    profileMode: 'medical_shift',
    query: '',
    isClosingWindowOpen: true,
    hasBankAccount: true,
  });
  for (const act of medQuick.actions) {
    visibleTexts.push(act.label, act.subtitle, act.badgeText);
  }

  const leakedTerms: string[] = [];
  for (const txt of visibleTexts) {
    const low = txt.toLowerCase();
    for (const banned of BANNED_VISIBLE_TERMS) {
      if (low.includes(banned)) {
        leakedTerms.push(`"${banned}" em "${txt}"`);
      }
    }
  }
  check(
    'Zero jargões técnicos ou palavras punitivas em rótulos visíveis',
    leakedTerms.length === 0,
    leakedTerms.join('; '),
  );

  // 3. Grafia oficial "Juntô" (sem "Junto OS" ou "Junto " sem acento)
  const hasWrongSpelling = visibleTexts.some((txt) => /\bJunto\b/.test(txt));
  check('Grafia oficial "Juntô" preservada sem variante sem acento', !hasWrongSpelling);

  // 4. Sinônimos técnicos ocultos no ⌘K (encontram destino mesmo após Refino)
  const synonymExpectations: Array<{ query: string; expectedSubOrAction: string }> = [
    { query: 'rollover', expectedSubOrAction: 'budgets_rollover' },
    { query: 'reconciliação', expectedSubOrAction: 'reconcile_bank' },
    { query: 'equalização', expectedSubOrAction: 'couple_sync' },
    { query: 'vpl', expectedSubOrAction: 'decision' },
    { query: 'fator r', expectedSubOrAction: 'shifts' },
    { query: 'rbt12', expectedSubOrAction: 'shifts' },
    { query: 'protocolo x', expectedSubOrAction: 'pots' },
    { query: 'float', expectedSubOrAction: 'credit' },
    { query: 'burn gauge', expectedSubOrAction: 'agreements' },
    { query: 'quarentena', expectedSubOrAction: 'decision' },
    { query: 'what-if', expectedSubOrAction: 'whatif' },
    { query: 'materializar', expectedSubOrAction: 'ledger' },
    { query: 'invariant', expectedSubOrAction: 'diagnostics_20_laws' },
    { query: 'clean slate', expectedSubOrAction: 'overview' },
    { query: 'd+0', expectedSubOrAction: 'shield' },
  ];

  const missingSynonyms: string[] = [];
  for (const spec of synonymExpectations) {
    const res = filterCommandLauncherItems({
      microenvironments: medSnap.microenvironments,
      profileMode: 'medical_shift',
      query: spec.query,
      isClosingWindowOpen: false,
      hasBankAccount: true,
    });
    const found =
      res.actions.some((a) => a.id === spec.expectedSubOrAction) ||
      res.modules.some((m) => m.subModule.id === spec.expectedSubOrAction);
    if (!found) {
      missingSynonyms.push(`${spec.query} -> ${spec.expectedSubOrAction}`);
    }
  }
  check(
    'Sinônimos técnicos ocultos no ⌘K resolvem todos os 15 termos mapeados',
    missingSynonyms.length === 0,
    missingSynonyms.join(', '),
  );

  // 5. Isolamento estrito de perfil: couple_standard nunca vaza plantão/Fator R/Carnê-Leão
  const medicalQueries = ['plantão', 'fator r', 'carnê-leão'];
  const leakedInCouple: string[] = [];
  for (const q of medicalQueries) {
    const res = filterCommandLauncherItems({
      microenvironments: coupleSnap.microenvironments,
      profileMode: 'couple_standard',
      query: q,
      isClosingWindowOpen: false,
      hasBankAccount: true,
    });
    if (res.actions.length > 0 || res.modules.length > 0) {
      leakedInCouple.push(
        `"${q}" retornou ${res.actions.length} ações e ${res.modules.length} módulos`,
      );
    }
  }
  const fluxMetaCouple = getSuperTabMeta('operations', 'couple_standard');
  check(
    'Isolamento couple_standard: zero vazamento de plantão/Fator R/Carnê-Leão no ⌘K e no Fluxo',
    leakedInCouple.length === 0 && !fluxMetaCouple.hubSubtitle.toLowerCase().includes('plant'),
    leakedInCouple.join('; '),
  );

  return { passed, results };
}
