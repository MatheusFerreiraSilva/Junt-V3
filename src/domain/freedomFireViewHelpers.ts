/**
 * Helpers puros de apresentação & view-models da UI "Liberdade = Carteira FIRE"
 * (Etapa V3-07 · Protocolo 18).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero localStorage.
 * - Inteiros estritos em `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 * - Textos visíveis estritamente no Protocolo Refino V3 em português natural.
 */

import type { BankAccount } from '../types/finance';
import {
  type Bps,
  type Cents,
  type PendingFireContribution,
  type PendingFireContributionOrigin,
  type Pot3FireMigrationResolution,
} from '../types/fire';
import { formatBRL, sanitizeNumber } from '../utils/currency';
import type {
  FamilyFinancialSnapshot,
  Pot3FireReconciliationStatus,
} from './familyFinancialSnapshot';
import { formatBpsLabel } from './firePortfolioDefaults';
import {
  FREEDOM_FIRE_BRIDGE_COPY,
  type FreedomProfileContext,
  type Pot3MigrationCaseId,
  type Pot3ToFireMigrationPlan,
  type SuggestedMigrationAllocation,
  sumPendingFireContributionsCents,
} from './freedomFireBridge';

function normalizeZero(value: number): number {
  return value === 0 || Object.is(value, -0) ? 0 : value;
}

function toSafeInt(value: unknown): number {
  const n = Math.round(sanitizeNumber(value, 0));
  return normalizeZero(n);
}

function toNonNegInt(value: unknown): number {
  const n = toSafeInt(value);
  return n > 0 ? n : 0;
}

function isSoloProfile(profileMode?: FreedomProfileContext): boolean {
  return profileMode === 'solo' || profileMode === 'individual_solo';
}

export function formatIsoDatePtBrFull(isoDate: string | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMarketDeltaPercentLabel(
  marketDeltaCents: Cents,
  principalInvestedCents: Cents,
): string {
  const safePrincipal = toNonNegInt(principalInvestedCents);
  if (safePrincipal <= 0) return '—';
  const safeDelta = toSafeInt(marketDeltaCents);
  if (safeDelta === 0) return '0%';
  const bps: Bps = toSafeInt((safeDelta * 10_000) / safePrincipal);
  if (bps === 0) return '0%';
  const prefix = bps > 0 ? '+' : '-';
  return `${prefix}${formatBpsLabel(Math.abs(bps))}`;
}

export interface Pot3DisplayModel {
  canonicalValueCents: Cents;
  principalInvestedCents: Cents;
  marketDeltaCents: Cents;
  marketDeltaPctLabel: string;
  marketDeltaTone: 'positive' | 'negative' | 'neutral';
  inTransitCents: Cents;
  legacyBackupCents: Cents;
  reconciliationStatus: Pot3FireReconciliationStatus;
  needsMigrationReview: boolean;
  hasPendingInTransit: boolean;
  hasAnyBalance: boolean;
  labels: {
    sectionTitle: string;
    sourceLabel: string;
    principalLabel: string;
    marketDeltaLabel: string;
    inTransitLabel: string;
    legacyBackupLabel: string;
    statusText: string;
  };
}

export interface BuildPot3DisplayModelInput {
  snapshot: {
    potsAndFireBridge: Pick<
      FamilyFinancialSnapshot['potsAndFireBridge'],
      | 'canonicalPot3Cents'
      | 'firePrincipalInvestedCents'
      | 'inTransitToFireCents'
      | 'pot3LegacyBackupCents'
      | 'reconciliationStatus'
    > & {
      migrationPlan?: Pick<Pot3ToFireMigrationPlan, 'needsUserDecision'> | null;
    };
  };
  profileMode?: FreedomProfileContext;
}

/**
 * Monta o modelo de exibição do card Pote 3 (Liberdade) como espelho somente leitura
 * da Carteira FIRE, respeitando idioma natural e contexto Solo vs. Casal.
 */
export function buildPot3DisplayModel(
  input: BuildPot3DisplayModelInput,
): Pot3DisplayModel {
  const bridge = input.snapshot.potsAndFireBridge;
  const canonicalValueCents = toNonNegInt(bridge.canonicalPot3Cents);
  const principalInvestedCents = toNonNegInt(bridge.firePrincipalInvestedCents);
  const marketDeltaCents = normalizeZero(
    toSafeInt(canonicalValueCents - principalInvestedCents),
  );
  const inTransitCents = toNonNegInt(bridge.inTransitToFireCents);
  const legacyBackupCents = toNonNegInt(bridge.pot3LegacyBackupCents);
  const needsMigrationReview = Boolean(bridge.migrationPlan?.needsUserDecision);
  const solo = isSoloProfile(input.profileMode);

  const marketDeltaTone: Pot3DisplayModel['marketDeltaTone'] =
    principalInvestedCents <= 0 || marketDeltaCents === 0
      ? 'neutral'
      : marketDeltaCents > 0
        ? 'positive'
        : 'negative';

  const marketDeltaPctLabel = formatMarketDeltaPercentLabel(
    marketDeltaCents,
    principalInvestedCents,
  );

  let statusText = 'Saldo oficial da Carteira FIRE';
  if (needsMigrationReview) {
    statusText = FREEDOM_FIRE_BRIDGE_COPY.reviewGapLabel;
  } else if (canonicalValueCents === 0 && inTransitCents > 0) {
    statusText = FREEDOM_FIRE_BRIDGE_COPY.pendingQueueLabel;
  } else if (canonicalValueCents === 0) {
    statusText = 'Ainda sem saldo na Carteira FIRE';
  }

  return Object.freeze({
    canonicalValueCents,
    principalInvestedCents,
    marketDeltaCents,
    marketDeltaPctLabel,
    marketDeltaTone,
    inTransitCents,
    legacyBackupCents,
    reconciliationStatus: bridge.reconciliationStatus,
    needsMigrationReview,
    hasPendingInTransit: inTransitCents > 0,
    hasAnyBalance: canonicalValueCents > 0,
    labels: Object.freeze({
      sectionTitle: FREEDOM_FIRE_BRIDGE_COPY.sectionTitle,
      sourceLabel: FREEDOM_FIRE_BRIDGE_COPY.portfolioLabel,
      principalLabel: solo
        ? FREEDOM_FIRE_BRIDGE_COPY.principalSoloLabel
        : FREEDOM_FIRE_BRIDGE_COPY.principalCoupleLabel,
      marketDeltaLabel: FREEDOM_FIRE_BRIDGE_COPY.marketDeltaLabel,
      inTransitLabel: 'Em trânsito para a Carteira FIRE',
      legacyBackupLabel: FREEDOM_FIRE_BRIDGE_COPY.legacyBackupLabel,
      statusText,
    }),
  });
}

export interface MigrationChoiceCardItem {
  resolution: Pot3FireMigrationResolution;
  title: string;
  description: string;
  amountToHandleCents: Cents;
  recommended: boolean;
  confirmationPrompt: string;
}

export interface MigrationChoiceCardsViewModel {
  shouldShowBanner: boolean;
  caseId: Pot3MigrationCaseId;
  legacyBackupCents: Cents;
  fireValueCents: Cents;
  gapCents: Cents;
  absGapCents: Cents;
  headline: string;
  summaryText: string;
  safetyNote: string;
  options: readonly MigrationChoiceCardItem[];
  suggestedAllocations: readonly SuggestedMigrationAllocation[];
}

const REFINO_OPTION_TITLES: Readonly<Record<Pot3FireMigrationResolution, string>> = {
  distribute_by_target_weights: 'Distribuir pelos seus percentuais',
  keep_unallocated_pending: 'Guardar como aporte a distribuir',
  use_fire_as_truth: 'Usar apenas a Carteira FIRE',
  record_gap_as_adjustment: 'Registrar diferença como ajuste',
};

/**
 * Converte `Pot3ToFireMigrationPlan` em cartões claros de escolha assistida
 * para `Pot3MigrationBanner`, sempre no Protocolo Refino V3.
 */
export function buildMigrationChoiceCards(
  migrationPlan: Pot3ToFireMigrationPlan,
  profileMode?: FreedomProfileContext,
): MigrationChoiceCardsViewModel {
  const solo = isSoloProfile(profileMode);
  const legacyBackupCents = toNonNegInt(migrationPlan.record.pot3LegacyBackupCents);
  const fireValueCents = toNonNegInt(migrationPlan.record.fireValueAtCheckCents);
  const gapCents = normalizeZero(toSafeInt(fireValueCents - legacyBackupCents));
  const absGapCents = toNonNegInt(Math.abs(gapCents));
  const amountToHandleCents =
    legacyBackupCents > 0 && fireValueCents === 0 ? legacyBackupCents : absGapCents;

  const headline =
    migrationPlan.caseId === 'legacy_only'
      ? 'Valor antigo guardado em Liberdade pronto para organizar'
      : 'Conferir diferença entre Liberdade e Carteira FIRE';

  const summaryText =
    migrationPlan.caseId === 'legacy_only'
      ? solo
        ? `Você tinha ${formatBRL(legacyBackupCents)} no valor antigo guardado e a Carteira FIRE ainda está zerada. Escolha como prefere levar esse saldo para a Carteira FIRE.`
        : `Vocês tinham ${formatBRL(legacyBackupCents)} no valor antigo guardado e a Carteira FIRE ainda está zerada. Escolham como preferem levar esse saldo para a Carteira FIRE.`
      : solo
        ? `Há uma diferença de ${formatBRL(absGapCents)} entre o valor antigo guardado (${formatBRL(legacyBackupCents)}) e sua Carteira FIRE (${formatBRL(fireValueCents)}).`
        : `Há uma diferença de ${formatBRL(absGapCents)} entre o valor antigo guardado (${formatBRL(legacyBackupCents)}) e a Carteira FIRE de vocês (${formatBRL(fireValueCents)}).`;

  const recommendedResolution: Pot3FireMigrationResolution =
    migrationPlan.caseId === 'legacy_only'
      ? 'distribute_by_target_weights'
      : 'use_fire_as_truth';

  const options: MigrationChoiceCardItem[] = migrationPlan.optionsPtBr.map((opt) => {
    const title = REFINO_OPTION_TITLES[opt.resolution] ?? opt.title;
    let confirmationPrompt = 'Confirma esta escolha para concluir a conferência?';
    if (opt.resolution === 'distribute_by_target_weights') {
      confirmationPrompt = `Vamos abrir a Carteira FIRE com ${formatBRL(amountToHandleCents)} pronto para dividir pelos seus percentuais.`;
    } else if (opt.resolution === 'keep_unallocated_pending') {
      confirmationPrompt = `Vamos guardar ${formatBRL(amountToHandleCents)} como aporte a distribuir até você escolher os ativos.`;
    } else if (opt.resolution === 'use_fire_as_truth') {
      confirmationPrompt = `O saldo oficial de Liberdade passa a ser ${formatBRL(fireValueCents)}, mantendo ${formatBRL(legacyBackupCents)} apenas no histórico.`;
    } else if (opt.resolution === 'record_gap_as_adjustment') {
      confirmationPrompt = `A diferença de ${formatBRL(absGapCents)} será salva como nota de conferência sem mexer no mês.`;
    }

    return {
      resolution: opt.resolution,
      title,
      description: opt.description,
      amountToHandleCents,
      recommended: opt.resolution === recommendedResolution,
      confirmationPrompt,
    };
  });

  return Object.freeze({
    shouldShowBanner: Boolean(migrationPlan.needsUserDecision),
    caseId: migrationPlan.caseId,
    legacyBackupCents,
    fireValueCents,
    gapCents,
    absGapCents,
    headline,
    summaryText,
    safetyNote:
      'Nenhum valor foi somado em dobro e nada altera suas contas do mês.',
    options: Object.freeze(options),
    suggestedAllocations: migrationPlan.suggestedAllocations,
  });
}

export interface PendingQueueRowItem {
  id: string;
  idempotencyKey: string;
  origin: PendingFireContributionOrigin;
  originLabel: string;
  amountCents: Cents;
  formattedAmount: string;
  createdAtLocal: string;
  dateLabel: string;
  note: string;
  sourceMonthKey?: string;
  rawItem: PendingFireContribution;
}

export interface PendingFireQueueViewModel {
  totalInTransitCents: Cents;
  formattedTotalInTransit: string;
  pendingCount: number;
  hasPending: boolean;
  rows: readonly PendingQueueRowItem[];
}

const ORIGIN_LABELS_PT_BR: Readonly<
  Record<PendingFireContributionOrigin, string>
> = {
  windfall_split: 'Renda extra dividida',
  monthly_closing: 'Sobras do fechamento do mês',
  manual_pot_contribution: 'Aporte em Liberdade',
  migration_adjustment: 'Valor antigo guardado',
};

/**
 * Monta as linhas ativas (`status === 'pending'`) da fila `Aporte a distribuir`,
 * ordenadas da mais recente para a mais antiga e com data PT-BR `DD/MM/AAAA`.
 */
export function buildPendingQueueRows(
  queue: readonly PendingFireContribution[] | undefined,
  _accounts?: readonly BankAccount[],
): PendingFireQueueViewModel {
  const pending = (queue ?? [])
    .filter(
      (item) =>
        item &&
        item.status === 'pending' &&
        toNonNegInt(item.amountCents) > 0,
    )
    .sort((a, b) => {
      const dateCmp = (b.createdAtLocal ?? '').localeCompare(
        a.createdAtLocal ?? '',
      );
      if (dateCmp !== 0) return dateCmp;
      return (a.id ?? '').localeCompare(b.id ?? '');
    });

  const totalInTransitCents = sumPendingFireContributionsCents(pending);

  const rows: PendingQueueRowItem[] = pending.map((item) => {
    const amountCents = toNonNegInt(item.amountCents);
    const originLabel =
      ORIGIN_LABELS_PT_BR[item.origin] ?? 'Aporte em Liberdade';
    return {
      id: item.id,
      idempotencyKey: item.idempotencyKey,
      origin: item.origin,
      originLabel,
      amountCents,
      formattedAmount: formatBRL(amountCents),
      createdAtLocal: item.createdAtLocal,
      dateLabel: formatIsoDatePtBrFull(item.createdAtLocal),
      note: item.note?.trim() || 'Aguardando escolha dos investimentos',
      sourceMonthKey: item.sourceMonthKey,
      rawItem: item,
    };
  });

  return Object.freeze({
    totalInTransitCents,
    formattedTotalInTransit: formatBRL(totalInTransitCents),
    pendingCount: rows.length,
    hasPending: rows.length > 0,
    rows: Object.freeze(rows),
  });
}
