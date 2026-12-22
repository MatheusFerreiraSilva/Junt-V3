/**
 * Suíte #51 — UI Dinheiro da Família (Etapa V3-05 · Protocolo 17).
 *
 * Valida:
 * 1. `buildSplitEditorSummary` (zero/vazio, faltando, passando, fechado >= 2 bancos, < 2 bancos, NaN/-0);
 * 2. `buildBankLiquidityBarItems` (ordenação por saldo, proprietário, percentuais, largura limitada, lista vazia);
 * 3. `getHouseholdModeCopy` (Dinheiro da Família, Modo antigo e Individual Solo sem vazar termos de casal);
 * 4. `summarizeFamilyPoolMonthFlow`, `computeFamilyCashPoolSummary` e orçamentos 390px em `microenvironmentConfig`;
 * 5. Contrato Refino V3-05 sem termos punitivos ou jargão interno em cópia visível.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { migrateSnapshotToV2 } from '../services/storagePersistence';
import type { BankAccount, Household, PotMovement } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  FAMILY_POOL_COPY,
  SPLIT_RULE_REFINO_LABELS,
  computeFamilyCashPoolSummary,
  resolveSplitRuleLabel,
} from './familyPoolHelpers';
import {
  buildBankLiquidityBarItems,
  buildSplitEditorSummary,
  getHouseholdModeCopy,
  summarizeFamilyPoolMonthFlow,
} from './familyPoolViewHelpers';
import { buildMicroenvironmentsMap, getSuperTabMeta } from './microenvironmentConfig';

const FORBIDDEN_VISIBLE_TERMS = [
  'family_pool',
  'poolmode',
  'splitpayments',
  'rateio proporcional',
  'acerto de contas',
  'você deve',
  'quem pagou mais',
  'saldo devedor entre parceiros',
  'equalização',
  'interpartnerdebtcents',
] as const;

function findForbiddenCopy(text: string): string | null {
  const lower = text.toLowerCase();
  for (const term of FORBIDDEN_VISIBLE_TERMS) {
    if (lower.includes(term)) return term;
  }
  return null;
}

function isCleanNumber(n: number): boolean {
  return Number.isFinite(n) && !Object.is(n, -0);
}

export function runFamilyPoolUiContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (cond: boolean, label: string) => {
    if (cond) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // 1. buildSplitEditorSummary (estados e invariantes)
  const validIds = new Set(['acc_1', 'acc_2', 'acc_3']);
  const emptyRes = buildSplitEditorSummary(0, [], validIds);
  const missingRes = buildSplitEditorSummary(
    40_000,
    [
      { accountId: 'acc_1', amountCents: 15_000 },
      { accountId: 'acc_2', amountCents: 20_000 },
    ],
    validIds,
  );
  const excessRes = buildSplitEditorSummary(
    40_000,
    [
      { accountId: 'acc_1', amountCents: 25_000 },
      { accountId: 'acc_2', amountCents: 20_000 },
    ],
    validIds,
  );
  const balancedRes = buildSplitEditorSummary(
    40_000,
    [
      { accountId: 'acc_1', amountCents: 15_000 },
      { accountId: 'acc_2', amountCents: 25_000 },
    ],
    validIds,
  );
  const singleBankSameTotal = buildSplitEditorSummary(
    40_000,
    [
      { accountId: 'acc_1', amountCents: 20_000 },
      { accountId: 'acc_1', amountCents: 20_000 },
    ],
    validIds,
  );
  const nanRes = buildSplitEditorSummary(Number.NaN, [
    { accountId: 'acc_1', amountCents: -0 },
    { accountId: 'acc_2', amountCents: Number.POSITIVE_INFINITY },
  ]);

  check(
    emptyRes.status === 'empty' &&
      !emptyRes.isBalanced &&
      missingRes.status === 'missing' &&
      missingRes.remainingCents === 5_000 &&
      !missingRes.isBalanced &&
      excessRes.status === 'excess' &&
      excessRes.excessCents === 5_000 &&
      !excessRes.isBalanced &&
      balancedRes.status === 'balanced' &&
      balancedRes.isBalanced &&
      balancedRes.normalizedLegs.length === 2 &&
      !singleBankSameTotal.isBalanced &&
      isCleanNumber(nanRes.totalAmountCents) &&
      isCleanNumber(nanRes.allocatedCents) &&
      nanRes.allocatedCents === 0,
    'buildSplitEditorSummary valida vazio, falta, excesso, equilíbrio (>= 2 bancos), banco único e NaN/-0',
  );

  // 2. buildBankLiquidityBarItems (ordenação, donos, % e bordas)
  const seedCouple = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', '2026-12-14'),
  );
  const memberIds = Object.values(seedCouple.household.members).map((m) => m.uid);
  const uidA = memberIds[0] ?? 'u_a';
  const uidB = memberIds[1] ?? uidA;

  const accounts: BankAccount[] = [
    {
      id: 'b_small',
      name: 'Conta Pequena',
      institution: 'Banco Um',
      ownerUid: uidA,
      initialBalanceCents: 100_000,
      currentBalanceCents: 100_000,
    },
    {
      id: 'b_big',
      name: 'Conta Principal',
      institution: 'Banco Dois',
      ownerUid: uidB,
      initialBalanceCents: 900_000,
      currentBalanceCents: 900_000,
    },
    {
      id: 'b_joint',
      name: 'Conta Casa',
      institution: 'Banco Tres',
      ownerUid: 'joint',
      initialBalanceCents: 0,
      currentBalanceCents: 0,
    },
    {
      id: 'b_vault',
      name: 'Cofre Oculto',
      institution: 'Cofre',
      ownerUid: 'joint',
      isVaultAccount: true,
      initialBalanceCents: 500_000,
      currentBalanceCents: 500_000,
    },
  ];

  const poolSummary = computeFamilyCashPoolSummary(accounts, seedCouple.household);
  const barItems = buildBankLiquidityBarItems(poolSummary, {
    [uidA]: 'Ana',
    [uidB]: 'Bruno',
  });
  const emptyPool = computeFamilyCashPoolSummary([], seedCouple.household);
  const emptyBars = buildBankLiquidityBarItems(emptyPool, {});

  check(
    poolSummary.totalFamilyCashCents === 1_000_000 &&
      poolSummary.interPartnerDebtCents === 0 &&
      barItems.length === 3 &&
      barItems[0].accountId === 'b_big' &&
      barItems[0].sharePercent === 90 &&
      barItems[0].ownerLabel === 'Bruno' &&
      barItems[1].accountId === 'b_small' &&
      barItems[1].sharePercent === 10 &&
      barItems[2].accountId === 'b_joint' &&
      barItems[2].ownerLabel === 'Conta conjunta' &&
      barItems[2].barWidthPct === 0 &&
      emptyBars.length === 0,
    'buildBankLiquidityBarItems ordena por saldo decrescente, ignora cofre, resolve donos e trata saldo zero/vazio',
  );

  // 3. getHouseholdModeCopy & microambiente 390px
  const copyFamily = getHouseholdModeCopy('family_pool', 'couple_standard');
  const copyLegacy = getHouseholdModeCopy('proportional', 'couple_standard');
  const copySolo = getHouseholdModeCopy('family_pool', 'individual_solo');

  const soloState = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', '2026-12-14'),
  );
  const soloPatched = {
    ...soloState,
    household: {
      ...soloState.household,
      profileMode: 'individual_solo' as const,
    },
  };
  const coupleSnap = selectFullAppSnapshot(seedCouple, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const soloSnap = selectFullAppSnapshot(soloPatched, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const coupleEnvs = buildMicroenvironmentsMap(coupleSnap, seedCouple);
  const soloEnvs = buildMicroenvironmentsMap(soloSnap, soloPatched);
  const coupleSyncSub = coupleEnvs.strategy.subModules.find((s) => s.id === 'couple_sync');
  const soloSyncSub = soloEnvs.strategy.subModules.find((s) => s.id === 'couple_sync');
  const metaCouple = getSuperTabMeta('strategy', 'couple_standard');

  check(
    copyFamily.isFamilyPool &&
      copyFamily.title === 'Dinheiro da Família' &&
      copyFamily.statusBadge === 'Sem acerto entre vocês' &&
      !copyLegacy.isFamilyPool &&
      copyLegacy.statusBadge === 'Modo antigo ativado' &&
      copySolo.isSolo &&
      !copySolo.title.toLowerCase().includes('casal') &&
      coupleSyncSub?.label === 'Dinheiro da Família' &&
      coupleSyncSub.label.length <= 20 &&
      coupleSyncSub.shortLabel.length <= 10 &&
      coupleSyncSub.badgeText.length <= 14 &&
      soloSyncSub?.label === 'Meu Espaço' &&
      metaCouple.hubSubtitle.includes('Dinheiro da Família'),
    'getHouseholdModeCopy e microenvironmentConfig respeitam Dinheiro da Família, Modo antigo, Solo e orçamento de caracteres 390px',
  );

  // 4. summarizeFamilyPoolMonthFlow
  const potMovements: PotMovement[] = [
    {
      id: 'pm_1',
      potId: 'pot_1',
      type: 'contribution',
      amountCents: 150_000,
      date: '2026-12-05',
      monthKey: '2026-12',
      justification: 'Aporte escudo',
    },
    {
      id: 'pm_2',
      potId: 'pot_3',
      type: 'contribution',
      amountCents: 50_000,
      date: '2026-11-28',
      monthKey: '2026-11',
      justification: 'Mês anterior',
    },
  ];
  const monthFlow = summarizeFamilyPoolMonthFlow(
    [
      {
        id: 'le_1',
        date: '2026-12-02',
        monthKey: '2026-12',
        description: 'Salário',
        categoryId: 'cat_income',
        flowDirection: 'inflow',
        effectiveAmountCents: 800_000,
        originalAmountCents: 800_000,
        sourceKind: 'transaction',
        paymentMethod: 'pix',
        paidByUid: uidA,
        scope: 'couple',
        isSettled: true,
        triageStatus: 'verified',
        badgeLabel: 'PIX',
      },
      {
        id: 'le_2',
        date: '2026-12-08',
        monthKey: '2026-12',
        description: 'Mercado dividido',
        categoryId: 'cat_mercado',
        flowDirection: 'outflow',
        effectiveAmountCents: 40_000,
        originalAmountCents: 40_000,
        sourceKind: 'transaction',
        paymentMethod: 'pix',
        paidByUid: uidA,
        scope: 'couple',
        isSettled: true,
        triageStatus: 'verified',
        badgeLabel: 'Divisão entre bancos',
      },
    ],
    potMovements,
    '2026-12',
  );
  check(
    monthFlow.inflowsCents === 800_000 &&
      monthFlow.outflowsCents === 40_000 &&
      monthFlow.contributedToPotsCents === 150_000,
    'summarizeFamilyPoolMonthFlow consolida entradas, saídas e aportes do mês sem dupla contagem',
  );

  // 5. Contrato Refino na cópia exposta pelos módulos
  const exposedCopy = [
    FAMILY_POOL_COPY.modeLabel,
    FAMILY_POOL_COPY.splitLegsLabel,
    FAMILY_POOL_COPY.noSettlementLabel,
    FAMILY_POOL_COPY.equalizationSubtitle,
    SPLIT_RULE_REFINO_LABELS.family_pool,
    resolveSplitRuleLabel('family_pool'),
    copyFamily.title,
    copyFamily.subtitle,
    copyFamily.statusBadge,
    ...copyFamily.benefits,
    copyLegacy.title,
    copyLegacy.subtitle,
    copyLegacy.statusBadge,
    ...copyLegacy.benefits,
    copySolo.title,
    copySolo.subtitle,
    ...copySolo.benefits,
    emptyRes.statusLabel,
    missingRes.statusLabel,
    excessRes.statusLabel,
    balancedRes.statusLabel,
    singleBankSameTotal.statusLabel,
    coupleSyncSub?.label ?? '',
    coupleSyncSub?.description ?? '',
    coupleSyncSub?.badgeText ?? '',
  ].join('\n');

  const forbiddenHit = findForbiddenCopy(exposedCopy);
  check(
    forbiddenHit === null,
    forbiddenHit === null
      ? 'Protocolo Refino V3-05: zero termos proibidos na cópia visível dos helpers e microambiente'
      : `Termo proibido detectado em cópia visível: "${forbiddenHit}"`,
  );

  // Garante compatibilidade de tipo com Household (sanidade estática)
  const householdCheck: Household = seedCouple.household;
  check(
    householdCheck.settings.splitRuleMode === 'family_pool',
    'Household padrão migrado opera em Dinheiro da Família',
  );

  return { passed, results };
}
