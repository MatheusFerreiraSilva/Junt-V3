/**
 * Suíte #53 (V3-D) — Etapa V3-07: Contratos de UI "Liberdade = Carteira FIRE",
 * Espelho Somente Leitura do Pote 3, Migração Assistida, Fila "Aporte a distribuir",
 * Sem Duplo Débito Bancário e Blindagem Refino V3 (100% browser-safe).
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { PendingFireContribution } from '../types/fire';
import { selectFullAppSnapshot, selectWealthProtocolXData } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  FREEDOM_FIRE_BRIDGE_COPY,
  buildUnifiedNetWorth,
  planPot3ToFireMigration,
  shouldCreateBankDebitForFireContribution,
} from './freedomFireBridge';
import {
  buildMigrationChoiceCards,
  buildPendingQueueRows,
  buildPot3DisplayModel,
  formatIsoDatePtBrFull,
  formatMarketDeltaPercentLabel,
} from './freedomFireViewHelpers';
import { buildThreePotsDonutModel } from './wealthAndFireChartsHelpers';
import { computeShieldTankMetrics } from './wealthCoupleHelpers';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

const BANNED_UI_STRINGS = [
  'pot3legacy',
  'canonicalpot3',
  'principalinvestedcents',
  'marketdeltacents',
  'idempotencykey',
  'ontological fusion',
  'mark-to-market',
  'intransittofirecents',
  'needs_reconciliation',
  'pending_choice',
  'last-write-wins',
  'protocolo x',
  'safetospend',
  'rollover',
  'equalização',
  'burn gauge',
  'quarentena',
  'd+0',
  'vpl',
];

function containsBannedCopy(text: string): string | null {
  const lower = text.toLowerCase();
  for (const banned of BANNED_UI_STRINGS) {
    if (lower.includes(banned)) return banned;
  }
  return null;
}

export function runFreedomFireUiContractsSelfTests(): {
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

  // ============================================================================
  // 1. Espelho do Pote 3 (Solo vs. Casal, ganho/perda, principal zero, zero -0/NaN)
  // ============================================================================
  const baseCouple = createSeedSnapshot('couple_standard', '2026-12-21');
  const firePortfolio = createDefaultFirePortfolioState();
  const pillarsGain = firePortfolio.pillars.map((p, idx) => ({
    ...p,
    currentBalanceCents: idx === 0 ? 550_000 : 150_000, // soma = 1.000.000 (R$ 10.000)
    costBasisCents: idx === 0 ? 450_000 : 150_000, // principal = 900.000 (R$ 9.000)
  }));
  const fireGain = { ...firePortfolio, pillars: pillarsGain };
  const coreCouple = selectFullAppSnapshot(baseCouple, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-21',
    viewScope: 'couple',
  });

  const pendingSample: PendingFireContribution[] = [
    {
      id: 'pfc_1',
      idempotencyKey: 'k_1',
      origin: 'windfall_split',
      amountCents: 120_000,
      createdAtLocal: '2026-12-20',
      note: 'Parcela de renda extra',
      status: 'pending',
    },
    {
      id: 'pfc_2',
      idempotencyKey: 'k_2',
      origin: 'monthly_closing',
      amountCents: 80_000,
      createdAtLocal: '2026-12-21',
      note: 'Sobras de dezembro',
      status: 'pending',
    },
    {
      id: 'pfc_done',
      idempotencyKey: 'k_done',
      origin: 'manual_pot_contribution',
      amountCents: 50_000,
      createdAtLocal: '2026-12-19',
      status: 'allocated',
      allocatedAtLocal: '2026-12-19',
    },
  ];

  const stateWithPending = { ...baseCouple, pendingFireContributions: pendingSample };
  const familySnapGain = buildFamilyFinancialSnapshot({
    state: stateWithPending,
    coreSnapshot: coreCouple,
    fireState: fireGain,
    asOfDateLocal: '2026-12-21',
    referenceMonthKey: '2026-12',
  });

  const pot3Couple = buildPot3DisplayModel({
    snapshot: familySnapGain,
    profileMode: 'couple',
  });
  const pot3Solo = buildPot3DisplayModel({
    snapshot: familySnapGain,
    profileMode: 'individual_solo',
  });

  check(
    'Pote 3 reflete Carteira FIRE e diferencia Solo vs Casal',
    pot3Couple.canonicalValueCents === 1_000_000 &&
      pot3Couple.principalInvestedCents === 900_000 &&
      pot3Couple.marketDeltaCents === 100_000 &&
      pot3Couple.marketDeltaTone === 'positive' &&
      pot3Couple.inTransitCents === 200_000 &&
      pot3Couple.labels.principalLabel === 'Quanto vocês colocaram' &&
      pot3Solo.labels.principalLabel === 'Quanto você colocou',
  );

  check(
    'Formatação percentual evita NaN/Infinity com principal zero e evita -0%',
    formatMarketDeltaPercentLabel(50_000, 0) === '—' &&
      formatMarketDeltaPercentLabel(0, 100_000) === '0%' &&
      formatMarketDeltaPercentLabel(-25_000, 100_000) === '-25%' &&
      !formatMarketDeltaPercentLabel(-0, 100_000).includes('-0'),
  );

  // ============================================================================
  // 2. Cartões da Migração Assistida (legacy_only, divergent, aligned)
  // ============================================================================
  const emptyFire = {
    ...firePortfolio,
    pillars: firePortfolio.pillars.map((p) => ({
      ...p,
      currentBalanceCents: 0,
      costBasisCents: 0,
    })),
  };

  const legacyPlan = planPot3ToFireMigration({
    pot3LegacyCents: 1_000_000,
    portfolio: emptyFire,
    todayLocal: '2026-12-21',
  });
  const legacyCardsSolo = buildMigrationChoiceCards(legacyPlan, 'individual_solo');
  const legacyCardsCouple = buildMigrationChoiceCards(legacyPlan, 'couple_standard');

  check(
    'Migração legacy_only gera opções Refino e conserva centavos na sugestão dos ETFs',
    legacyCardsSolo.shouldShowBanner === true &&
      legacyCardsSolo.summaryText.includes('Você tinha') &&
      legacyCardsCouple.summaryText.includes('Vocês tinham') &&
      legacyCardsSolo.options.some(
        (o) => o.resolution === 'distribute_by_target_weights' && o.recommended,
      ) &&
      legacyCardsSolo.suggestedAllocations.reduce((s, a) => s + a.amountCents, 0) ===
        1_000_000,
  );

  const divergentPlan = planPot3ToFireMigration({
    pot3LegacyCents: 600_000,
    portfolio: fireGain,
    todayLocal: '2026-12-21',
  });
  const divergentCards = buildMigrationChoiceCards(divergentPlan, 'couple');
  check(
    'Migração divergent calcula diferença absoluta e recomenda Carteira FIRE oficial',
    divergentCards.shouldShowBanner === true &&
      divergentCards.absGapCents === 400_000 &&
      divergentCards.options.some(
        (o) => o.resolution === 'use_fire_as_truth' && o.recommended,
      ) &&
      divergentCards.options.some(
        (o) => o.resolution === 'record_gap_as_adjustment',
      ),
  );

  const alignedPlan = planPot3ToFireMigration({
    pot3LegacyCents: 1_000_000,
    portfolio: fireGain,
    todayLocal: '2026-12-21',
  });
  const alignedCards = buildMigrationChoiceCards(alignedPlan, 'couple');
  check(
    'Migração aligned oculta banner automaticamente',
    alignedCards.shouldShowBanner === false,
  );

  // ============================================================================
  // 3. Fila "Aporte a distribuir" (ordenação, PT-BR, filtro pending)
  // ============================================================================
  const queueModel = buildPendingQueueRows(pendingSample);
  check(
    'Fila exibe apenas pendentes, ordena do mais recente para o mais antigo e formata DD/MM/AAAA',
    queueModel.hasPending === true &&
      queueModel.pendingCount === 2 &&
      queueModel.totalInTransitCents === 200_000 &&
      queueModel.rows[0].id === 'pfc_2' &&
      queueModel.rows[0].dateLabel === '21/12/2026' &&
      queueModel.rows[0].originLabel === 'Sobras do fechamento do mês' &&
      queueModel.rows[1].id === 'pfc_1' &&
      queueModel.rows[1].dateLabel === formatIsoDatePtBrFull('2026-12-20') &&
      queueModel.rows[1].originLabel === 'Renda extra dividida',
  );

  // ============================================================================
  // 4. Consistência visual entre 3 Potes, Rosca, Projeções e Tanque (zero dupla contagem)
  // ============================================================================
  const netWorth = buildUnifiedNetWorth({
    pot1ShieldCents: coreCouple.wealth.shieldStatus.shieldBalanceCents,
    pot2DreamsCents: coreCouple.wealth.shieldStatus.dreamsBalanceCents,
    pot3LegacyCents: 999_999,
    firePortfolio: fireGain,
    pendingFireContributionsCents: 200_000,
    profileMode: 'couple',
  });

  const unifiedWealth = selectWealthProtocolXData(
    baseCouple,
    {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    },
    netWorth.canonicalPot3Cents,
  );
  const donutModel = buildThreePotsDonutModel(
    unifiedWealth.shieldStatus,
    netWorth.canonicalPot3Cents,
  );
  const donutBpsSum = donutModel.segments.reduce((s, seg) => s + seg.shareBps, 0);
  const tank = computeShieldTankMetrics(
    unifiedWealth.shieldStatus,
    netWorth.canonicalPot3Cents,
  );
  const projections = buildWealthStudioProjections(
    baseCouple,
    '2026-12',
    60,
    netWorth.canonicalPot3Cents,
  );

  check(
    'Rosca 3 Potes, Projeções e Liberdade usam exatamente canonicalPot3Cents sem soma dupla',
    unifiedWealth.shieldStatus.totalWealthCents === netWorth.totalNetWorthCents &&
      donutModel.totalValueCents === netWorth.totalNetWorthCents &&
      donutBpsSum === 10_000 &&
      tank.freedomMonthsCovered >= 0 &&
      projections.potProjections.freedom_p3.points[0].nominalBalanceCents ===
        1_000_000,
  );

  // ============================================================================
  // 5. Política anti-duplo-débito bancário na UI
  // ============================================================================
  check(
    'Política de débito bancário impede desconto em dobro em sobras/alocação pendente',
    shouldCreateBankDebitForFireContribution({
      origin: 'windfall_split',
      debitBankAccount: true,
    }) === false &&
      shouldCreateBankDebitForFireContribution({
        origin: 'monthly_closing',
        debitBankAccount: true,
      }) === false &&
      shouldCreateBankDebitForFireContribution({
        origin: 'migration_adjustment',
        debitBankAccount: true,
      }) === false &&
      shouldCreateBankDebitForFireContribution({
        origin: 'manual_pot_contribution',
        debitBankAccount: false,
      }) === false &&
      shouldCreateBankDebitForFireContribution({
        origin: 'manual_pot_contribution',
        debitBankAccount: true,
      }) === true,
  );

  // ============================================================================
  // 6. Varredura Refino V3 em todas as strings produzidas pelos ViewModels
  // ============================================================================
  const allCopyStrings: string[] = [
    ...Object.values(FREEDOM_FIRE_BRIDGE_COPY),
    ...Object.values(pot3Couple.labels),
    ...Object.values(pot3Solo.labels),
    legacyCardsSolo.headline,
    legacyCardsSolo.summaryText,
    legacyCardsSolo.safetyNote,
    divergentCards.headline,
    divergentCards.summaryText,
    ...legacyCardsSolo.options.flatMap((o) => [
      o.title,
      o.description,
      o.confirmationPrompt,
    ]),
    ...divergentCards.options.flatMap((o) => [
      o.title,
      o.description,
      o.confirmationPrompt,
    ]),
    ...queueModel.rows.flatMap((r) => [r.originLabel, r.note, r.dateLabel]),
  ];

  const leaked = allCopyStrings
    .map((txt) => ({ txt, term: containsBannedCopy(txt) }))
    .filter((x) => x.term !== null);

  check(
    'Zero jargões técnicos ou identificadores proibidos nos textos visíveis V3-07',
    leaked.length === 0,
    leaked.map((l) => `${l.term} em "${l.txt}"`).join('; '),
  );

  return { passed, results };
}
