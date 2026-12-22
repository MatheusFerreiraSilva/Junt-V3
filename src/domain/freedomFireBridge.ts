/**
 * Engine "Liberdade = Carteira FIRE" (`freedomFireBridge`)
 * (Etapa V3-06 · Protocolo 18).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% pura: zero React, zero DOM, zero Firebase, zero Date.now() implícito.
 * - Todo valor monetário é inteiro em centavos (`Cents`) e toda taxa/peso em `Bps` (10.000 = 100%).
 * - Zero `-0`, `NaN` ou `Infinity`.
 * - Zero dupla contagem: o Patrimônio Oficial usa SEMPRE `pot1 + pot2 + canonicalPot3Cents`,
 *   onde `canonicalPot3Cents` vem exclusivamente da soma dos pilares ativos da Carteira FIRE.
 * - Textos visíveis seguem o Protocolo Refino V3 em português natural.
 */

import type { ProfileMode } from '../types/finance';
import {
  BPS_TOTAL,
  type Bps,
  type Cents,
  type FirePortfolioState,
  type PendingFireContribution,
  type PendingFireContributionOrigin,
  type Pot3FireMigrationRecord,
  type Pot3FireMigrationResolution,
} from '../types/fire';
import { formatBRL, safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { allocateByHamilton } from './contributionAllocationEngine';

export const FREEDOM_FIRE_BRIDGE_COPY = Object.freeze({
  sectionTitle: 'Liberdade',
  portfolioLabel: 'Carteira FIRE',
  principalCoupleLabel: 'Quanto vocês colocaram',
  principalSoloLabel: 'Quanto você colocou',
  marketDeltaLabel: 'Quanto variou no mercado',
  pendingQueueLabel: 'Aporte a distribuir',
  reviewGapLabel: 'Conferir diferença',
  legacyBackupLabel: 'Valor antigo guardado',
});

export type FreedomProfileContext = 'solo' | 'couple' | ProfileMode;

function normalizeZero(value: number): number {
  return value === 0 || Object.is(value, -0) ? 0 : value;
}

function toSafeInt(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return normalizeZero(n);
}

function toNonNegInt(value: unknown): Cents {
  const n = toSafeInt(value);
  return n > 0 ? n : 0;
}

function toSafeBps(value: unknown): Bps {
  const n = Math.round(sanitizeNumber(value, 0));
  return normalizeZero(n);
}

function isSoloProfile(profileMode?: FreedomProfileContext): boolean {
  return profileMode === 'solo' || profileMode === 'individual_solo';
}

export interface FirePortfolioSummary {
  fireMarketValueCents: Cents;
  principalInvestedCents: Cents;
  marketDeltaCents: Cents;
  /** Variação percentual sobre o valor colocado em bps (ex.: 1000 = +10,00%); `null` quando principal = 0. */
  marketDeltaPctBps: Bps | null;
  activePillarsCount: number;
  weightSumBps: Bps;
  isWeightSumValid: boolean;
  labels: {
    sectionTitle: string;
    portfolioLabel: string;
    principalLabel: string;
    marketDeltaLabel: string;
  };
}

/**
 * Resume o valor real atual, o total colocado e a variação de mercado da Carteira FIRE.
 * Fonte canônica única para o bloco **Liberdade**.
 */
export function computeFirePortfolioSummary(
  portfolio: Pick<FirePortfolioState, 'pillars'>,
  profileMode?: FreedomProfileContext,
): FirePortfolioSummary {
  const activePillars = (portfolio.pillars ?? []).filter((p) => p.isActive);

  let fireMarketValueCents = 0;
  let principalInvestedCents = 0;
  let weightSumBps = 0;

  for (const pillar of activePillars) {
    fireMarketValueCents = safeAdd(
      fireMarketValueCents,
      toNonNegInt(pillar.currentBalanceCents),
    );
    principalInvestedCents = safeAdd(
      principalInvestedCents,
      toNonNegInt(pillar.costBasisCents),
    );
    weightSumBps = safeAdd(weightSumBps, toNonNegInt(pillar.targetWeightBps));
  }

  const marketDeltaCents = normalizeZero(
    safeSub(fireMarketValueCents, principalInvestedCents),
  );
  const marketDeltaPctBps: Bps | null =
    principalInvestedCents > 0
      ? toSafeBps((marketDeltaCents * BPS_TOTAL) / principalInvestedCents)
      : null;

  return Object.freeze({
    fireMarketValueCents: normalizeZero(fireMarketValueCents),
    principalInvestedCents: normalizeZero(principalInvestedCents),
    marketDeltaCents,
    marketDeltaPctBps,
    activePillarsCount: activePillars.length,
    weightSumBps: normalizeZero(weightSumBps),
    isWeightSumValid: activePillars.length > 0 && weightSumBps === BPS_TOTAL,
    labels: Object.freeze({
      sectionTitle: FREEDOM_FIRE_BRIDGE_COPY.sectionTitle,
      portfolioLabel: FREEDOM_FIRE_BRIDGE_COPY.portfolioLabel,
      principalLabel: isSoloProfile(profileMode)
        ? FREEDOM_FIRE_BRIDGE_COPY.principalSoloLabel
        : FREEDOM_FIRE_BRIDGE_COPY.principalCoupleLabel,
      marketDeltaLabel: FREEDOM_FIRE_BRIDGE_COPY.marketDeltaLabel,
    }),
  });
}

export interface SuggestedMigrationAllocation {
  pillarId: string;
  ticker: string;
  displayName: string;
  targetWeightBps: Bps;
  amountCents: Cents;
}

export interface MigrationOptionPtBr {
  resolution: Pot3FireMigrationResolution;
  title: string;
  description: string;
}

export type Pot3MigrationCaseId =
  | 'already_migrated'
  | 'both_empty'
  | 'legacy_only'
  | 'fire_only'
  | 'aligned'
  | 'divergent';

export interface Pot3ToFireMigrationPlan {
  caseId: Pot3MigrationCaseId;
  needsUserDecision: boolean;
  record: Pot3FireMigrationRecord;
  suggestedAllocations: readonly SuggestedMigrationAllocation[];
  summaryPtBr: string;
  optionsPtBr: readonly MigrationOptionPtBr[];
}

export interface PlanPot3ToFireMigrationInput {
  pot3LegacyCents: Cents;
  portfolio: Pick<FirePortfolioState, 'pillars'>;
  existingRecord?: Pot3FireMigrationRecord | null;
  todayLocal: string;
}

function buildHamiltonAllocations(
  amountCents: Cents,
  portfolio: Pick<FirePortfolioState, 'pillars'>,
): SuggestedMigrationAllocation[] {
  const safeAmount = toNonNegInt(amountCents);
  const activePillars = (portfolio.pillars ?? []).filter((p) => p.isActive);
  if (safeAmount === 0 || activePillars.length === 0) return [];

  const weights = activePillars.map((p) => toNonNegInt(p.targetWeightBps));
  const shares = allocateByHamilton(safeAmount, weights);

  return activePillars.map((pillar, index) => ({
    pillarId: pillar.id,
    ticker: pillar.ticker,
    displayName: pillar.displayName,
    targetWeightBps: toNonNegInt(pillar.targetWeightBps),
    amountCents: toNonNegInt(shares[index] ?? 0),
  }));
}

/**
 * Avalia de forma pura e idempotente a migração assistida do valor antigo guardado em Liberdade
 * para a Carteira FIRE, sem sobrescrever automaticamente nem duplicar patrimônio.
 */
export function planPot3ToFireMigration(
  input: PlanPot3ToFireMigrationInput,
): Pot3ToFireMigrationPlan {
  const pot3LegacyBackupCents = toNonNegInt(input.pot3LegacyCents);
  const summary = computeFirePortfolioSummary(input.portfolio);
  const fireValueAtCheckCents = summary.fireMarketValueCents;
  const gapCents = normalizeZero(
    safeSub(fireValueAtCheckCents, pot3LegacyBackupCents),
  );
  const checkedAtLocal = input.todayLocal;

  // Idempotência: se já foi migrado anteriormente, não reabre decisão automaticamente.
  if (input.existingRecord?.status === 'migrated') {
    return Object.freeze({
      caseId: 'already_migrated',
      needsUserDecision: false,
      record: Object.freeze({ ...input.existingRecord }),
      suggestedAllocations: Object.freeze([]),
      summaryPtBr:
        'A conferência de Liberdade com a Carteira FIRE já foi concluída e o valor antigo guardado segue preservado apenas para consulta.',
      optionsPtBr: Object.freeze([]),
    });
  }

  // Caso 1: ambos zerados
  if (pot3LegacyBackupCents === 0 && fireValueAtCheckCents === 0) {
    return Object.freeze({
      caseId: 'both_empty',
      needsUserDecision: false,
      record: Object.freeze({
        status: 'not_needed',
        pot3LegacyBackupCents: 0,
        fireValueAtCheckCents: 0,
        gapCents: 0,
        checkedAtLocal,
      }),
      suggestedAllocations: Object.freeze([]),
      summaryPtBr:
        'Liberdade e Carteira FIRE ainda estão zeradas. Quando fizer o primeiro aporte, ele já entra direto na Carteira FIRE.',
      optionsPtBr: Object.freeze([]),
    });
  }

  // Caso 2: valor antigo > 0 e Carteira FIRE zerada
  if (pot3LegacyBackupCents > 0 && fireValueAtCheckCents === 0) {
    const suggestedAllocations = buildHamiltonAllocations(
      pot3LegacyBackupCents,
      input.portfolio,
    );
    return Object.freeze({
      caseId: 'legacy_only',
      needsUserDecision: true,
      record: Object.freeze({
        status: 'pending_review',
        pot3LegacyBackupCents,
        fireValueAtCheckCents: 0,
        gapCents,
        checkedAtLocal,
      }),
      suggestedAllocations: Object.freeze(suggestedAllocations),
      summaryPtBr: `Há um valor antigo guardado de ${formatBRL(pot3LegacyBackupCents)} em Liberdade e a Carteira FIRE ainda está zerada. Escolha como prefere organizar sem contar em dobro.`,
      optionsPtBr: Object.freeze<readonly MigrationOptionPtBr[]>([
        {
          resolution: 'distribute_by_target_weights',
          title: 'Distribuir pelos pesos da carteira',
          description:
            'Prepara uma divisão exata pelos percentuais definidos na Carteira FIRE.',
        },
        {
          resolution: 'keep_unallocated_pending',
          title: 'Deixar como aporte a distribuir',
          description:
            'Mantém o valor guardado como aporte a distribuir até escolher os ativos.',
        },
        {
          resolution: 'use_fire_as_truth',
          title: 'Começar pela Carteira FIRE',
          description:
            'Usa a Carteira FIRE como referência oficial e preserva o valor antigo guardado só para consulta.',
        },
      ]),
    });
  }

  // Caso 3: valor antigo zerado e Carteira FIRE > 0
  if (pot3LegacyBackupCents === 0 && fireValueAtCheckCents > 0) {
    return Object.freeze({
      caseId: 'fire_only',
      needsUserDecision: false,
      record: Object.freeze({
        status: 'not_needed',
        resolution: 'use_fire_as_truth',
        pot3LegacyBackupCents: 0,
        fireValueAtCheckCents,
        gapCents,
        checkedAtLocal,
        resolvedAtLocal: checkedAtLocal,
      }),
      suggestedAllocations: Object.freeze([]),
      summaryPtBr:
        'A Carteira FIRE já é a referência oficial de Liberdade, sem valor antigo guardado para conferir.',
      optionsPtBr: Object.freeze([]),
    });
  }

  // Caso 4: valores exatamente iguais (> 0)
  if (pot3LegacyBackupCents === fireValueAtCheckCents) {
    return Object.freeze({
      caseId: 'aligned',
      needsUserDecision: false,
      record: Object.freeze({
        status: 'migrated',
        resolution: 'use_fire_as_truth',
        pot3LegacyBackupCents,
        fireValueAtCheckCents,
        gapCents: 0,
        checkedAtLocal,
        resolvedAtLocal: checkedAtLocal,
      }),
      suggestedAllocations: Object.freeze([]),
      summaryPtBr:
        'Tudo alinhado: o valor antigo guardado coincide exatamente com a Carteira FIRE.',
      optionsPtBr: Object.freeze([]),
    });
  }

  // Caso 5: ambos > 0 e divergentes
  const absGap = Math.abs(gapCents);
  return Object.freeze({
    caseId: 'divergent',
    needsUserDecision: true,
    record: Object.freeze({
      status: 'pending_review',
      pot3LegacyBackupCents,
      fireValueAtCheckCents,
      gapCents,
      checkedAtLocal,
    }),
    suggestedAllocations: Object.freeze(
      pot3LegacyBackupCents > fireValueAtCheckCents
        ? buildHamiltonAllocations(absGap, input.portfolio)
        : [],
    ),
    summaryPtBr: `Precisamos conferir diferença de ${formatBRL(absGap)} entre o valor antigo guardado (${formatBRL(pot3LegacyBackupCents)}) e a Carteira FIRE (${formatBRL(fireValueAtCheckCents)}). Nenhum valor foi somado em dobro.`,
    optionsPtBr: Object.freeze<readonly MigrationOptionPtBr[]>([
      {
        resolution: 'use_fire_as_truth',
        title: 'Usar a Carteira FIRE como oficial',
        description:
          'Define a Carteira FIRE como saldo oficial de Liberdade e mantém o valor antigo guardado só como histórico.',
      },
      {
        resolution: 'record_gap_as_adjustment',
        title: 'Conferir diferença e registrar nota',
        description:
          'Conclui a conferência registrando a diferença como ajuste de conferência, sem mexer no caixa do mês.',
      },
      {
        resolution: 'keep_unallocated_pending',
        title: 'Guardar diferença como aporte a distribuir',
        description:
          'Separa a diferença como aporte a distribuir para você revisar com calma.',
      },
      {
        resolution: 'distribute_by_target_weights',
        title: 'Distribuir diferença pelos pesos',
        description:
          'Sugere dividir a diferença seguindo os percentuais da Carteira FIRE.',
      },
    ]),
  });
}

export interface ApplyPot3MigrationChoiceInput {
  record: Pot3FireMigrationRecord;
  resolution: Pot3FireMigrationResolution;
  portfolio: Pick<FirePortfolioState, 'pillars'>;
  todayLocal: string;
}

export interface ApplyPot3MigrationChoiceResult {
  updatedRecord: Pot3FireMigrationRecord;
  suggestedAllocations: readonly SuggestedMigrationAllocation[];
  pendingContributionToEnqueue: PendingFireContribution | null;
  notePtBr: string;
}

/**
 * Aplica de forma pura a escolha do usuário na conferência Liberdade ↔ Carteira FIRE.
 * Nunca altera diretamente saldos bancários nem o orçamento do mês.
 */
export function applyPot3ToFireMigrationChoice(
  input: ApplyPot3MigrationChoiceInput,
): ApplyPot3MigrationChoiceResult {
  const { record, resolution, portfolio, todayLocal } = input;
  const legacyCents = toNonNegInt(record.pot3LegacyBackupCents);
  const fireCents = toNonNegInt(record.fireValueAtCheckCents);
  const gapCents = normalizeZero(safeSub(fireCents, legacyCents));
  const amountToRoute =
    legacyCents > 0 && fireCents === 0 ? legacyCents : Math.abs(gapCents);

  if (resolution === 'distribute_by_target_weights') {
    const allocations = buildHamiltonAllocations(amountToRoute, portfolio);
    return Object.freeze({
      updatedRecord: Object.freeze({
        ...record,
        status: 'migrated',
        resolution,
        pot3LegacyBackupCents: legacyCents,
        fireValueAtCheckCents: fireCents,
        gapCents,
        resolvedAtLocal: todayLocal,
      }),
      suggestedAllocations: Object.freeze(allocations),
      pendingContributionToEnqueue: null,
      notePtBr:
        amountToRoute > 0
          ? `Divisão sugerida de ${formatBRL(amountToRoute)} pronta pelos pesos da Carteira FIRE.`
          : 'Conferência concluída sem saldo pendente para distribuir.',
    });
  }

  if (resolution === 'keep_unallocated_pending') {
    const pendingContribution: PendingFireContribution | null =
      amountToRoute > 0
        ? Object.freeze({
            id: `pfc_mig_${todayLocal.replace(/-/g, '')}_${amountToRoute}`,
            idempotencyKey: `migration_legacy:${record.checkedAtLocal}:${legacyCents}:${fireCents}`,
            origin: 'migration_adjustment' as PendingFireContributionOrigin,
            amountCents: amountToRoute,
            createdAtLocal: todayLocal,
            note: 'Valor antigo guardado separado como aporte a distribuir.',
            status: 'pending',
          })
        : null;

    return Object.freeze({
      updatedRecord: Object.freeze({
        ...record,
        status: 'kept_pending_allocation',
        resolution,
        pot3LegacyBackupCents: legacyCents,
        fireValueAtCheckCents: fireCents,
        gapCents,
        resolvedAtLocal: todayLocal,
      }),
      suggestedAllocations: Object.freeze([]),
      pendingContributionToEnqueue: pendingContribution,
      notePtBr:
        amountToRoute > 0
          ? `${formatBRL(amountToRoute)} guardado como aporte a distribuir até você escolher os ativos.`
          : 'Nenhum valor pendente para guardar.',
    });
  }

  if (resolution === 'record_gap_as_adjustment') {
    const adjustmentNote = `Conferir diferença: ${formatBRL(Math.abs(gapCents))} registrado como ajuste entre o valor antigo guardado (${formatBRL(legacyCents)}) e a Carteira FIRE (${formatBRL(fireCents)}).`;
    return Object.freeze({
      updatedRecord: Object.freeze({
        ...record,
        status: 'migrated',
        resolution,
        pot3LegacyBackupCents: legacyCents,
        fireValueAtCheckCents: fireCents,
        gapCents,
        adjustmentNote,
        resolvedAtLocal: todayLocal,
      }),
      suggestedAllocations: Object.freeze([]),
      pendingContributionToEnqueue: null,
      notePtBr: adjustmentNote,
    });
  }

  // 'use_fire_as_truth'
  return Object.freeze({
    updatedRecord: Object.freeze({
      ...record,
      status: 'migrated',
      resolution: 'use_fire_as_truth',
      pot3LegacyBackupCents: legacyCents,
      fireValueAtCheckCents: fireCents,
      gapCents,
      resolvedAtLocal: todayLocal,
    }),
    suggestedAllocations: Object.freeze([]),
    pendingContributionToEnqueue: null,
    notePtBr:
      'Carteira FIRE definida como valor oficial de Liberdade. O valor antigo guardado segue salvo só para consulta.',
  });
}

/**
 * Reconcilia de forma idempotente um novo evento na fila `Aporte a distribuir`.
 * Se a mesma chave de controle já existir, retorna uma cópia equivalente sem duplicar.
 */
export function reconcilePendingFireContributions(
  existingQueue: readonly PendingFireContribution[],
  incomingEvent: PendingFireContribution,
): PendingFireContribution[] {
  const safeQueue = Array.isArray(existingQueue)
    ? existingQueue.map((item) => ({ ...item }))
    : [];

  const key = incomingEvent.idempotencyKey?.trim();
  const amount = toNonNegInt(incomingEvent.amountCents);
  if (!key || amount <= 0) {
    return safeQueue;
  }

  const alreadyExists = safeQueue.some(
    (item) => item.idempotencyKey.trim() === key,
  );
  if (alreadyExists) {
    return safeQueue;
  }

  safeQueue.unshift({
    ...incomingEvent,
    id: incomingEvent.id.trim() || `pfc_${key}`,
    idempotencyKey: key,
    amountCents: amount,
    status: incomingEvent.status ?? 'pending',
  });
  return safeQueue;
}

/**
 * Marca um aporte da fila como alocado na Carteira FIRE (remove do total em trânsito).
 */
export function markPendingFireContributionAllocated(
  existingQueue: readonly PendingFireContribution[],
  idempotencyKey: string,
  allocatedAtLocal?: string,
): PendingFireContribution[] {
  const key = idempotencyKey.trim();
  return (existingQueue ?? []).map((item) => {
    if (item.idempotencyKey.trim() !== key || item.status !== 'pending') {
      return { ...item };
    }
    return {
      ...item,
      status: 'allocated',
      ...(allocatedAtLocal ? { allocatedAtLocal } : {}),
    };
  });
}

/**
 * Cancela um aporte pendente da fila sem alterar lançamentos bancários.
 */
export function cancelPendingFireContribution(
  existingQueue: readonly PendingFireContribution[],
  idempotencyKey: string,
): PendingFireContribution[] {
  const key = idempotencyKey.trim();
  return (existingQueue ?? []).map((item) => {
    if (item.idempotencyKey.trim() !== key || item.status !== 'pending') {
      return { ...item };
    }
    return { ...item, status: 'cancelled' };
  });
}

/**
 * Soma apenas os itens com status `'pending'` na fila `Aporte a distribuir`.
 */
export function sumPendingFireContributionsCents(
  queue: readonly PendingFireContribution[] | undefined,
): Cents {
  if (!Array.isArray(queue) || queue.length === 0) return 0;
  return queue.reduce(
    (acc, item) =>
      item.status === 'pending'
        ? safeAdd(acc, toNonNegInt(item.amountCents))
        : acc,
    0,
  );
}

export type UnifiedPot3Status =
  | 'empty'
  | 'aligned'
  | 'fire_empty_with_legacy'
  | 'divergent';

export interface BuildUnifiedNetWorthInput {
  pot1ShieldCents: Cents;
  pot2DreamsCents: Cents;
  pot3LegacyCents: Cents;
  firePortfolio: Pick<FirePortfolioState, 'pillars'>;
  pendingFireContributionsCents?: Cents;
  profileMode?: FreedomProfileContext;
}

export interface UnifiedNetWorthResult {
  pot1ShieldCents: Cents;
  pot2DreamsCents: Cents;
  /** Valor canônico oficial do Pote 3 = valor de mercado da Carteira FIRE. */
  canonicalPot3Cents: Cents;
  /** Valor antigo guardado em Liberdade apenas para conferência (NUNCA somado ao total oficial). */
  pot3LegacyBackupCents: Cents;
  /** Aportes em trânsito aguardando distribuição na Carteira FIRE. */
  inTransitToFireCents: Cents;
  /** Patrimônio oficial sem dupla contagem: `pot1 + pot2 + canonicalPot3Cents`. */
  totalNetWorthCents: Cents;
  /** Total oficial somado ao aporte a distribuir ainda não investido. */
  totalNetWorthWithInTransitCents: Cents;
  /** Total apenas para comparação com o modelo antigo (`pot1 + pot2 + pot3LegacyCents`). */
  legacyComparisonNetWorthCents: Cents;
  /** Diferença `canonicalPot3Cents - pot3LegacyBackupCents`. */
  fireVsLegacyGapCents: Cents;
  pot3Status: UnifiedPot3Status;
  isDoubleCountingBlocked: true;
  fireSummary: FirePortfolioSummary;
}

/**
 * Calcula o Patrimônio Oficial da casa sem dupla contagem entre Liberdade e Carteira FIRE.
 * Regra V3-04: `totalNetWorthCents = pot1 + pot2 + canonicalPot3Cents`.
 */
export function buildUnifiedNetWorth(
  input: BuildUnifiedNetWorthInput,
): UnifiedNetWorthResult {
  const pot1ShieldCents = toNonNegInt(input.pot1ShieldCents);
  const pot2DreamsCents = toNonNegInt(input.pot2DreamsCents);
  const pot3LegacyBackupCents = toNonNegInt(input.pot3LegacyCents);
  const inTransitToFireCents = toNonNegInt(
    input.pendingFireContributionsCents ?? 0,
  );

  const fireSummary = computeFirePortfolioSummary(
    input.firePortfolio,
    input.profileMode,
  );
  const canonicalPot3Cents = fireSummary.fireMarketValueCents;

  const totalNetWorthCents = safeAdd(
    pot1ShieldCents,
    pot2DreamsCents,
    canonicalPot3Cents,
  );
  const totalNetWorthWithInTransitCents = safeAdd(
    totalNetWorthCents,
    inTransitToFireCents,
  );
  const legacyComparisonNetWorthCents = safeAdd(
    pot1ShieldCents,
    pot2DreamsCents,
    pot3LegacyBackupCents,
  );
  const fireVsLegacyGapCents = normalizeZero(
    safeSub(canonicalPot3Cents, pot3LegacyBackupCents),
  );

  let pot3Status: UnifiedPot3Status = 'aligned';
  if (canonicalPot3Cents === 0 && pot3LegacyBackupCents === 0) {
    pot3Status = 'empty';
  } else if (canonicalPot3Cents === 0 && pot3LegacyBackupCents > 0) {
    pot3Status = 'fire_empty_with_legacy';
  } else if (canonicalPot3Cents !== pot3LegacyBackupCents) {
    pot3Status = 'divergent';
  }

  return Object.freeze({
    pot1ShieldCents,
    pot2DreamsCents,
    canonicalPot3Cents,
    pot3LegacyBackupCents,
    inTransitToFireCents,
    totalNetWorthCents,
    totalNetWorthWithInTransitCents,
    legacyComparisonNetWorthCents,
    fireVsLegacyGapCents,
    pot3Status,
    isDoubleCountingBlocked: true as const,
    fireSummary,
  });
}

/**
 * Evita débito bancário duplicado quando um aporte vem de um fluxo que já movimentou o banco
 * (como divisão de renda extra, fechamento mensal ou ajuste de conferência).
 */
export function shouldCreateBankDebitForFireContribution(input: {
  origin: PendingFireContributionOrigin;
  debitBankAccount: boolean;
}): boolean {
  if (
    input.origin === 'windfall_split' ||
    input.origin === 'monthly_closing' ||
    input.origin === 'migration_adjustment'
  ) {
    return false;
  }
  return Boolean(input.debitBankAccount);
}
