/**
 * Helpers puros de apresentação e validação da "Mesada" Opcional (Etapa V3-12).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero efeitos colaterais.
 * - Zero recálculo paralelo: lê exclusivamente `AllowanceMonthlySummary` do `allowanceEngine.ts`.
 * - Valores em centavos inteiros (`Cents`), sem `NaN`, `Infinity` ou `-0`.
 * - Vocabulário estrito Protocolo Refino V3 (zero termos técnicos ou jargões bancários).
 */

import type {
  AllowanceConfig,
  AllowanceInvoiceReserveCoverageMode,
  AllowanceRolloverPolicy,
  AllowanceSplitMode,
  AllowanceUnallocatedDestination,
  Cents,
  Household,
  MonthKey,
  Transaction,
} from '../types/finance';
import {
  allocateByWeights,
  formatBRL,
  parseBRLInput,
  safeAdd,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import {
  isEligibleAllowanceExpense,
  normalizeAllowanceConfig,
  resolveAllowancePartners,
  type AllowanceMonthlySummary,
  type AllowancePartnerRef,
} from './allowanceEngine';
import type { HorizontalComparisonBarItem } from './flowChartsViewHelpers';

export const ALLOWANCE_REFINO_COPY = Object.freeze({
  cardTitle: 'Mesada do mês',
  cardSubtitleCouple:
    'Valor livre para cada pessoa gastar sem culpa depois das contas da casa',
  cardSubtitleSolo:
    'Valor livre para você gastar sem culpa depois das contas essenciais',
  offTitle: 'Mesada opcional desligada',
  offDescriptionCouple:
    'Quando vocês quiserem, dá para separar um valor combinado da sobra para gastos pessoais sem mexer no restante da família.',
  offDescriptionSolo:
    'Quando você quiser, dá para separar um valor mensal da sobra para gastos livres sem mexer nas contas essenciais.',
  activateButton: 'Ativar mesada',
  configureButton: 'Configurar mesada',
  closeMonthButton: 'Encerrar mês da mesada',
  confirmCloseMonthTitle: 'Confirmar fechamento do mês da mesada?',
  confirmCloseMonthButton: 'Confirmar fechamento',
  cancelButton: 'Cancelar',
  shortfallBadge: 'Ajustado à sobra disponível',
  emptySurplusTitle: 'Sem sobra livre para alimentar a mesada neste mês',
  emptySurplusBody:
    'Assim que houver saldo disponível após as contas protegidas, a mesada é preenchida automaticamente sem tocar no Escudo.',
  loadingLabel: 'Atualizando os valores da mesada...',
  errorFallbackTitle: 'Não foi possível carregar o resumo da mesada agora',
  antiDoubleCountingTitle: 'Sem descontar duas vezes no cartão',
  antiDoubleCountingBody:
    'Compras no crédito já aparecem na fatura e em Guardado para fatura. A reserva restante da mesada nunca subtrai o mesmo gasto em dobro.',
  tagActionLabel: 'Marcar como mesada',
  untagActionLabel: 'Tirar da mesada',
  taggedBadgeLabel: 'Mesada',
});

export interface AllowanceDestinationMeta {
  id: AllowanceUnallocatedDestination;
  label: string;
  shortDescription: string;
}

export const ALLOWANCE_DESTINATION_OPTIONS: readonly AllowanceDestinationMeta[] =
  Object.freeze([
    {
      id: 'shield_p1',
      label: 'Escudo',
      shortDescription: 'Reforça a reserva de emergência primeiro.',
    },
    {
      id: 'dreams_p2',
      label: 'Sonhos',
      shortDescription: 'Ajuda nos planos e metas com data da casa.',
    },
    {
      id: 'fire_queue',
      label: 'Carteira FIRE',
      shortDescription: 'Separa a folga para aportes de longo prazo.',
    },
    {
      id: 'keep_in_cash',
      label: 'Gasto livre',
      shortDescription: 'Mantém o restante livre no saldo do mês.',
    },
  ]);

export type AllowanceViewState =
  | 'off'
  | 'loading'
  | 'empty_surplus'
  | 'ready'
  | 'error';

export interface AllowancePartnerCardModel {
  partnerId: string;
  partnerName: string;
  firstName: string;
  allocatedCents: Cents;
  allocatedFormatted: string;
  carryoverInCents: Cents;
  carryoverInFormatted: string;
  availableBudgetCents: Cents;
  availableBudgetFormatted: string;
  spentCents: Cents;
  spentFormatted: string;
  remainingCents: Cents;
  remainingFormatted: string;
  overageCents: Cents;
  overageFormatted: string;
  projectedCarryoverOutCents: Cents;
  projectedCarryoverOutFormatted: string;
  projectedReturnedFormatted: string;
  usagePercent: number;
  progressBarPercent: number;
  tone: 'calm' | 'watch' | 'over';
  statusLabel: string;
}

export interface AllowanceDisplayModel {
  viewState: AllowanceViewState;
  isSolo: boolean;
  monthKey: MonthKey;
  subtitle: string;
  availableSurplusCents: Cents;
  availableSurplusFormatted: string;
  desiredPoolFormatted: string;
  effectivePoolCents: Cents;
  effectivePoolFormatted: string;
  totalAvailableBudgetFormatted: string;
  totalSpentCents: Cents;
  totalSpentFormatted: string;
  totalRemainingCents: Cents;
  totalRemainingFormatted: string;
  totalOverageCents: Cents;
  totalOverageFormatted: string;
  unallocatedSurplusCents: Cents;
  unallocatedSurplusFormatted: string;
  hasShortfall: boolean;
  shortfallBannerTitle: string | null;
  shortfallBannerDetail: string | null;
  splitModeLabel: string;
  rolloverRuleLabel: string;
  invoiceCoverageLabel: string;
  destinationMeta: AllowanceDestinationMeta;
  antiDoubleCountingNote: string;
  creditOverlapFormatted: string;
  nextMonthKey: MonthKey;
  partnerCards: readonly AllowancePartnerCardModel[];
  chartItems: readonly HorizontalComparisonBarItem[];
  errorMessage: string | null;
}

function cleanZero(value: number): number {
  if (!Number.isFinite(value) || value === 0 || Object.is(value, -0)) return 0;
  return value;
}

function cleanCents(value: unknown): Cents {
  return cleanZero(Math.round(sanitizeNumber(value, 0)));
}

function extractFirstName(fullName: string, fallback: string): string {
  const clean = fullName.replace(/^dra?\.\s+/i, '').trim();
  const part = clean.split(/\s+/)[0];
  return part || fallback;
}

export function computeNextMonthKey(monthKey: MonthKey): MonthKey {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!m) return monthKey;
  const year = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthKey;
  if (month >= 12) {
    return `${year + 1}-01`;
  }
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

export function getDestinationMeta(
  destination: AllowanceUnallocatedDestination,
): AllowanceDestinationMeta {
  return (
    ALLOWANCE_DESTINATION_OPTIONS.find((item) => item.id === destination) ??
    ALLOWANCE_DESTINATION_OPTIONS[3]
  );
}

function resolveRolloverRuleLabel(config: AllowanceConfig): string {
  switch (config.rolloverPolicy) {
    case 'reset':
      return 'Zerar todo mês';
    case 'accumulate_capped':
      return config.rolloverCapPerPartnerCents > 0
        ? `Acumular com teto de ${formatBRL(config.rolloverCapPerPartnerCents)}`
        : 'Acumular com teto';
    case 'return_to_surplus':
      return 'Devolver à sobra no fim do mês';
  }
}

function resolveSplitModeLabel(
  splitMode: AllowanceSplitMode,
  isSolo: boolean,
): string {
  if (isSolo) return 'Valor único mensal';
  switch (splitMode) {
    case 'equal':
      return 'Divisão igual';
    case 'proportional_income':
      return 'Proporcional à renda real';
    case 'custom_fixed':
      return 'Valor definido por pessoa';
  }
}

export function buildAllowanceDisplayModel(params: {
  summary: AllowanceMonthlySummary;
  household: Household;
  isLoading?: boolean;
  errorMessage?: string | null;
}): AllowanceDisplayModel {
  const { summary, household, isLoading = false, errorMessage = null } = params;
  const isSolo =
    household.profileMode === 'individual_solo' || summary.partners.length <= 1;

  const destinationMeta = getDestinationMeta(
    summary.config.defaultSurplusDestination,
  );
  const nextMonthKey = computeNextMonthKey(summary.monthKey);
  const availableSurplusCents = cleanCents(summary.surplus.availableSurplusCents);
  const effectivePoolCents = cleanCents(summary.effectivePoolCents);
  const totalSpentCents = cleanCents(summary.totals.spentCents);
  const totalRemainingCents = cleanCents(summary.totals.remainingCents);
  const totalOverageCents = cleanCents(summary.totals.overageCents);
  const unallocatedSurplusCents = cleanCents(summary.unallocatedSurplusCents);

  const partnerCards: AllowancePartnerCardModel[] = summary.partners.map(
    (partner, idx) => {
      const budget = Math.max(0, cleanCents(partner.availableBudgetCents));
      const spent = Math.max(0, cleanCents(partner.spentCents));
      const remaining = Math.max(0, cleanCents(partner.remainingCents));
      const overage = Math.max(0, cleanCents(partner.overageCents));

      const rawUsage =
        budget > 0
          ? Math.round((spent / budget) * 1000) / 10
          : spent > 0
            ? 100
            : 0;
      const usagePercent = cleanZero(rawUsage);
      const progressBarPercent = Math.min(100, Math.max(0, usagePercent));

      const tone: 'calm' | 'watch' | 'over' =
        overage > 0 ? 'over' : usagePercent >= 80 ? 'watch' : 'calm';

      const statusLabel =
        overage > 0
          ? `Passou ${formatBRL(overage)}`
          : remaining === 0 && budget > 0
            ? 'Limite usado'
            : `Resta ${formatBRL(remaining)}`;

      return {
        partnerId: partner.partnerId,
        partnerName: partner.partnerName,
        firstName: isSolo
          ? 'Você'
          : extractFirstName(partner.partnerName, `Pessoa ${idx + 1}`),
        allocatedCents: cleanCents(partner.allocatedCents),
        allocatedFormatted: formatBRL(partner.allocatedCents),
        carryoverInCents: cleanCents(partner.carryoverInCents),
        carryoverInFormatted: formatBRL(partner.carryoverInCents),
        availableBudgetCents: budget,
        availableBudgetFormatted: formatBRL(budget),
        spentCents: spent,
        spentFormatted: formatBRL(spent),
        remainingCents: remaining,
        remainingFormatted: formatBRL(remaining),
        overageCents: overage,
        overageFormatted: formatBRL(overage),
        projectedCarryoverOutCents: cleanCents(partner.projectedCarryoverOutCents),
        projectedCarryoverOutFormatted: formatBRL(
          partner.projectedCarryoverOutCents,
        ),
        projectedReturnedFormatted: formatBRL(
          partner.projectedReturnedToSurplusCents,
        ),
        usagePercent,
        progressBarPercent,
        tone,
        statusLabel,
      };
    },
  );

  const viewState: AllowanceViewState = errorMessage
    ? 'error'
    : isLoading
      ? 'loading'
      : summary.mode === 'off'
        ? 'off'
        : availableSurplusCents <= 0 && effectivePoolCents <= 0
          ? 'empty_surplus'
          : 'ready';

  const shortfallBannerTitle = summary.hasShortfall
    ? ALLOWANCE_REFINO_COPY.shortfallBadge
    : null;
  const shortfallBannerDetail = summary.hasShortfall
    ? `Pedido de ${formatBRL(summary.desiredPoolCents)}, ajustado para ${formatBRL(effectivePoolCents)} conforme a sobra real de hoje.`
    : null;

  const chartItems = buildAllowanceSvgBars(summary);

  return {
    viewState,
    isSolo,
    monthKey: summary.monthKey,
    subtitle: isSolo
      ? ALLOWANCE_REFINO_COPY.cardSubtitleSolo
      : ALLOWANCE_REFINO_COPY.cardSubtitleCouple,
    availableSurplusCents,
    availableSurplusFormatted: formatBRL(availableSurplusCents),
    desiredPoolFormatted: formatBRL(summary.desiredPoolCents),
    effectivePoolCents,
    effectivePoolFormatted: formatBRL(effectivePoolCents),
    totalAvailableBudgetFormatted: formatBRL(summary.totals.availableBudgetCents),
    totalSpentCents,
    totalSpentFormatted: formatBRL(totalSpentCents),
    totalRemainingCents,
    totalRemainingFormatted: formatBRL(totalRemainingCents),
    totalOverageCents,
    totalOverageFormatted: formatBRL(totalOverageCents),
    unallocatedSurplusCents,
    unallocatedSurplusFormatted: formatBRL(unallocatedSurplusCents),
    hasShortfall: summary.hasShortfall,
    shortfallBannerTitle,
    shortfallBannerDetail,
    splitModeLabel: resolveSplitModeLabel(summary.config.splitMode, isSolo),
    rolloverRuleLabel: resolveRolloverRuleLabel(summary.config),
    invoiceCoverageLabel:
      summary.config.invoiceReserveCoverageMode === 'full_open_invoice'
        ? 'Cobre compras à vista e parcelas da fatura aberta'
        : 'Cobre compras à vista no cartão',
    destinationMeta,
    antiDoubleCountingNote:
      summary.safeToSpendImpact.creditAlreadyReservedOverlapCents > 0
        ? `Desse gasto no cartão, ${formatBRL(summary.safeToSpendImpact.creditAlreadyReservedOverlapCents)} já estão protegidos em Guardado para fatura sem duplicar a subtração.`
        : ALLOWANCE_REFINO_COPY.antiDoubleCountingBody,
    creditOverlapFormatted: formatBRL(
      summary.safeToSpendImpact.creditAlreadyReservedOverlapCents,
    ),
    nextMonthKey,
    partnerCards,
    chartItems,
    errorMessage,
  };
}

/**
 * Converte o resumo da Mesada e o destino da sobra em barras SVG compatíveis com
 * `SvgHorizontalComparisonBars` para leitura visual imediata.
 */
export function buildAllowanceSvgBars(
  summary: AllowanceMonthlySummary,
): HorizontalComparisonBarItem[] {
  if (summary.mode === 'off') return [];

  const availableBudget = Math.max(0, cleanCents(summary.totals.availableBudgetCents));
  const spent = Math.max(0, cleanCents(summary.totals.spentCents));
  const overage = Math.max(0, cleanCents(summary.totals.overageCents));
  const surplus = Math.max(0, cleanCents(summary.surplus.availableSurplusCents));
  const poolUsed = Math.max(0, cleanCents(summary.effectivePoolCents));
  const unallocated = Math.max(0, cleanCents(summary.unallocatedSurplusCents));
  const destination = getDestinationMeta(summary.config.defaultSurplusDestination);

  const spendUsagePct =
    availableBudget > 0
      ? Math.round((spent / availableBudget) * 1000) / 10
      : spent > 0
        ? 100
        : 0;

  const surplusSharePct =
    surplus > 0 ? Math.round((poolUsed / surplus) * 1000) / 10 : 0;

  const destRatioPct =
    surplus > 0 ? Math.round((unallocated / surplus) * 1000) / 10 : 0;

  return [
    {
      id: 'allowance-usage',
      label: 'Gasto na mesada vs. limite',
      actualCents: spent,
      targetCents: availableBudget,
      actualFormatted: formatBRL(spent),
      targetFormatted: formatBRL(availableBudget),
      usagePercent: cleanZero(spendUsagePct),
      statusLabel:
        overage > 0
          ? summary.totals.remainingCents > 0
            ? 'Acima em uma cota'
            : 'Passou do limite'
          : spendUsagePct >= 80
            ? 'Perto do limite'
            : 'Dentro do limite',
      tone: overage > 0 ? 'over' : spendUsagePct >= 80 ? 'watch' : 'calm',
      detailText:
        overage > 0
          ? summary.totals.remainingCents > 0
            ? `Passou ${formatBRL(overage)} em uma cota; ainda resta ${formatBRL(summary.totals.remainingCents)} na outra.`
            : `Passou ${formatBRL(overage)} do valor disponível neste mês.`
          : `Ainda resta ${formatBRL(summary.totals.remainingCents)} para gastar sem culpa.`,
    },
    {
      id: 'allowance-vs-surplus',
      label: 'Mesada frente à sobra do mês',
      actualCents: poolUsed,
      targetCents: surplus,
      actualFormatted: formatBRL(poolUsed),
      targetFormatted: formatBRL(surplus),
      usagePercent: cleanZero(surplusSharePct),
      statusLabel: `${cleanZero(Math.round(surplusSharePct))}% da sobra`,
      tone: summary.hasShortfall ? 'watch' : 'calm',
      detailText:
        unallocated > 0
          ? `Sobram ${formatBRL(unallocated)} livres para ${destination.label}.`
          : 'Toda a sobra disponível deste mês foi reservada para a mesada.',
    },
    {
      id: 'surplus-destination',
      label: `Folga para ${destination.label}`,
      actualCents: unallocated,
      targetCents: surplus,
      actualFormatted: formatBRL(unallocated),
      targetFormatted: formatBRL(surplus),
      usagePercent: cleanZero(destRatioPct),
      statusLabel: destination.label,
      tone: unallocated > 0 ? 'calm' : 'watch',
      detailText: destination.shortDescription,
    },
  ];
}

export interface AllowanceQuickToggleAction {
  partnerId: string;
  label: string;
  isSelected: boolean;
}

export interface AllowanceQuickToggleModel {
  isTagged: boolean;
  badgeText: string | null;
  primaryButtonLabel: string;
  partnerActions: readonly AllowanceQuickToggleAction[];
}

export function buildAllowanceQuickToggleLabel(params: {
  currentPartnerId?: string | null;
  isSolo: boolean;
  partners: readonly AllowancePartnerRef[];
}): AllowanceQuickToggleModel {
  const { currentPartnerId, isSolo, partners } = params;
  const activePartner = currentPartnerId
    ? partners.find((p) => p.uid === currentPartnerId)
    : undefined;
  const isTagged = Boolean(activePartner);

  if (isSolo || partners.length <= 1) {
    const firstUid = partners[0]?.uid ?? currentPartnerId ?? '';
    return {
      isTagged,
      badgeText: isTagged ? ALLOWANCE_REFINO_COPY.taggedBadgeLabel : null,
      primaryButtonLabel: isTagged
        ? ALLOWANCE_REFINO_COPY.untagActionLabel
        : ALLOWANCE_REFINO_COPY.tagActionLabel,
      partnerActions: firstUid
        ? [
            {
              partnerId: firstUid,
              label: isTagged
                ? ALLOWANCE_REFINO_COPY.untagActionLabel
                : ALLOWANCE_REFINO_COPY.tagActionLabel,
              isSelected: isTagged,
            },
          ]
        : [],
    };
  }

  const activeFirstName = activePartner
    ? extractFirstName(activePartner.name, 'Pessoa')
    : null;

  return {
    isTagged,
    badgeText: activeFirstName ? `Mesada · ${activeFirstName}` : null,
    primaryButtonLabel: isTagged
      ? ALLOWANCE_REFINO_COPY.untagActionLabel
      : ALLOWANCE_REFINO_COPY.tagActionLabel,
    partnerActions: partners.map((p, idx) => {
      const firstName = extractFirstName(p.name, `Pessoa ${idx + 1}`);
      const isSelected = p.uid === currentPartnerId;
      return {
        partnerId: p.uid,
        label: isSelected ? `Na mesada: ${firstName}` : `Mesada ${firstName}`,
        isSelected,
      };
    }),
  };
}

// ============================================================================
// VALIDAÇÃO & PARSE DO FORMULÁRIO DE CONFIGURAÇÃO DA MESADA
// ============================================================================

export type AllowancePoolInputMode = 'off' | 'fixed_amount' | 'percent_of_surplus';
export type AllowanceSplitUiMode =
  | 'equal'
  | 'proportional_income'
  | 'custom_percent'
  | 'custom_fixed';

export interface AllowanceConfigDraftInput {
  poolInputMode: AllowancePoolInputMode;
  fixedPoolBrl: string;
  surplusPercent: string;
  splitUiMode: AllowanceSplitUiMode;
  customPercentByPartnerId: Record<string, string>;
  customFixedByPartnerId: Record<string, string>;
  rolloverPolicy: AllowanceRolloverPolicy;
  rolloverCapBrl: string;
  invoiceReserveCoverageMode: AllowanceInvoiceReserveCoverageMode;
  defaultSurplusDestination: AllowanceUnallocatedDestination;
  isSolo: boolean;
  partners: readonly AllowancePartnerRef[];
  availableSurplusCents: Cents;
}

export interface ParsedAllowanceDraftResult {
  ok: boolean;
  error?: string;
  patch?: Partial<AllowanceConfig>;
}

function formatCentsAsInputBrl(cents: Cents): string {
  return formatBRL(Math.max(0, cleanCents(cents)), { showSymbol: false });
}

export function buildInitialAllowanceDraft(params: {
  config?: Partial<AllowanceConfig> | null;
  partners: readonly AllowancePartnerRef[];
  availableSurplusCents: Cents;
}): Omit<AllowanceConfigDraftInput, 'isSolo' | 'partners' | 'availableSurplusCents'> {
  const { config, partners } = params;
  const normalized = normalizeAllowanceConfig(config);
  const poolInputMode: AllowancePoolInputMode =
    normalized.mode === 'off' ? 'off' : 'fixed_amount';

  const customPercentByPartnerId: Record<string, string> = {};
  const customFixedByPartnerId: Record<string, string> = {};

  const evenPct = partners.length > 0 ? Math.floor(100 / partners.length) : 100;
  let remainingPct = 100;

  partners.forEach((p, idx) => {
    const isLast = idx === partners.length - 1;
    const pct = isLast ? remainingPct : evenPct;
    remainingPct -= pct;
    customPercentByPartnerId[p.uid] = String(pct);
    customFixedByPartnerId[p.uid] = formatCentsAsInputBrl(
      normalized.customFixedByPartnerId?.[p.uid] ?? 0,
    );
  });

  const splitUiMode: AllowanceSplitUiMode =
    normalized.splitMode === 'proportional_income'
      ? 'proportional_income'
      : normalized.splitMode === 'custom_fixed'
        ? 'custom_fixed'
        : 'equal';

  return {
    poolInputMode,
    fixedPoolBrl: formatCentsAsInputBrl(normalized.monthlyPoolTargetCents),
    surplusPercent: '20',
    splitUiMode,
    customPercentByPartnerId,
    customFixedByPartnerId,
    rolloverPolicy: normalized.rolloverPolicy,
    rolloverCapBrl: formatCentsAsInputBrl(normalized.rolloverCapPerPartnerCents),
    invoiceReserveCoverageMode: normalized.invoiceReserveCoverageMode,
    defaultSurplusDestination: normalized.defaultSurplusDestination,
  };
}

export function parseAllowanceConfigDraft(
  draft: AllowanceConfigDraftInput,
): ParsedAllowanceDraftResult {
  const rolloverCapPerPartnerCents = Math.max(0, parseBRLInput(draft.rolloverCapBrl));

  if (draft.poolInputMode === 'off') {
    return {
      ok: true,
      patch: {
        mode: 'off',
        rolloverPolicy: draft.rolloverPolicy,
        rolloverCapPerPartnerCents,
        invoiceReserveCoverageMode: draft.invoiceReserveCoverageMode,
        defaultSurplusDestination: draft.defaultSurplusDestination,
      },
    };
  }

  let monthlyPoolTargetCents = 0;

  if (draft.poolInputMode === 'fixed_amount') {
    monthlyPoolTargetCents = parseBRLInput(draft.fixedPoolBrl);
  } else {
    const rawPct = sanitizeNumber(
      draft.surplusPercent.replace(',', '.'),
      Number.NaN,
    );
    if (!Number.isFinite(rawPct) || rawPct <= 0 || rawPct > 100) {
      return {
        ok: false,
        error: 'Informe uma porcentagem entre 1% e 100% da sobra disponível.',
      };
    }
    const safeSurplus = Math.max(0, cleanCents(draft.availableSurplusCents));
    monthlyPoolTargetCents = cleanCents(Math.round((safeSurplus * rawPct) / 100));
  }

  if (
    draft.splitUiMode !== 'custom_fixed' &&
    draft.poolInputMode === 'fixed_amount' &&
    monthlyPoolTargetCents <= 0
  ) {
    return {
      ok: false,
      error: 'Informe um valor mensal maior que R$ 0,00 para ativar a mesada.',
    };
  }

  if (draft.isSolo || draft.partners.length <= 1) {
    return {
      ok: true,
      patch: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: Math.max(0, monthlyPoolTargetCents),
        splitMode: 'equal',
        rolloverPolicy: draft.rolloverPolicy,
        rolloverCapPerPartnerCents,
        invoiceReserveCoverageMode: draft.invoiceReserveCoverageMode,
        defaultSurplusDestination: draft.defaultSurplusDestination,
      },
    };
  }

  if (draft.splitUiMode === 'custom_fixed') {
    const customFixedMap: Record<string, Cents> = {};
    let totalCustomCents = 0;
    for (const p of draft.partners) {
      const val = Math.max(0, parseBRLInput(draft.customFixedByPartnerId[p.uid] ?? '0'));
      customFixedMap[p.uid] = val;
      totalCustomCents = safeAdd(totalCustomCents, val);
    }
    if (totalCustomCents <= 0) {
      return {
        ok: false,
        error: 'Informe pelo menos um valor mensal maior que R$ 0,00.',
      };
    }
    return {
      ok: true,
      patch: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: totalCustomCents,
        splitMode: 'custom_fixed',
        customFixedByPartnerId: customFixedMap,
        rolloverPolicy: draft.rolloverPolicy,
        rolloverCapPerPartnerCents,
        invoiceReserveCoverageMode: draft.invoiceReserveCoverageMode,
        defaultSurplusDestination: draft.defaultSurplusDestination,
      },
    };
  }

  if (draft.splitUiMode === 'custom_percent') {
    const weights: number[] = [];
    let totalPct = 0;
    for (const p of draft.partners) {
      const raw = (draft.customPercentByPartnerId[p.uid] ?? '').replace(',', '.');
      const pct = sanitizeNumber(raw, Number.NaN);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return {
          ok: false,
          error: 'Cada porcentagem personalizada deve ficar entre 0% e 100%.',
        };
      }
      weights.push(pct);
      totalPct += pct;
    }
    if (Math.round(totalPct * 100) !== 10_000) {
      return {
        ok: false,
        error: 'As porcentagens do casal precisam somar exatamente 100%.',
      };
    }
    const exactShares = allocateByWeights(monthlyPoolTargetCents, weights);
    const customFixedMap: Record<string, Cents> = {};
    draft.partners.forEach((p, idx) => {
      customFixedMap[p.uid] = cleanCents(exactShares[idx]);
    });
    return {
      ok: true,
      patch: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: Math.max(0, monthlyPoolTargetCents),
        splitMode: 'custom_fixed',
        customFixedByPartnerId: customFixedMap,
        rolloverPolicy: draft.rolloverPolicy,
        rolloverCapPerPartnerCents,
        invoiceReserveCoverageMode: draft.invoiceReserveCoverageMode,
        defaultSurplusDestination: draft.defaultSurplusDestination,
      },
    };
  }

  const splitMode: AllowanceSplitMode =
    draft.splitUiMode === 'proportional_income' ? 'proportional_income' : 'equal';

  return {
    ok: true,
    patch: {
      mode: 'optional_enabled',
      monthlyPoolTargetCents: Math.max(0, monthlyPoolTargetCents),
      splitMode,
      rolloverPolicy: draft.rolloverPolicy,
      rolloverCapPerPartnerCents,
      invoiceReserveCoverageMode: draft.invoiceReserveCoverageMode,
      defaultSurplusDestination: draft.defaultSurplusDestination,
    },
  };
}

/**
 * Helper puro para formatar o saldo restante do mini-card no Cockpit sem acoplamento ao DOM.
 */
export function buildCockpitAllowanceMiniSummary(summary: AllowanceMonthlySummary): {
  isEnabled: boolean;
  headlineValueFormatted: string;
  helperText: string;
  tone: 'off' | 'calm' | 'watch' | 'over';
} {
  if (summary.mode === 'off') {
    return {
      isEnabled: false,
      headlineValueFormatted: 'Desligada',
      helperText:
        'Opcional: reserve um valor pessoal da sobra sem mexer nas contas essenciais.',
      tone: 'off',
    };
  }

  const remaining = Math.max(0, cleanCents(summary.totals.remainingCents));
  const available = Math.max(0, cleanCents(summary.totals.availableBudgetCents));
  const overage = Math.max(0, cleanCents(summary.totals.overageCents));

  if (overage > 0) {
    return {
      isEnabled: true,
      headlineValueFormatted: formatBRL(0),
      helperText: `Passou ${formatBRL(overage)} do limite de ${formatBRL(available)} neste mês.`,
      tone: 'over',
    };
  }

  const usedRatio = available > 0 ? safeSub(available, remaining) / available : 0;
  return {
    isEnabled: true,
    headlineValueFormatted: formatBRL(remaining),
    helperText: `De ${formatBRL(available)} disponíveis neste mês.`,
    tone: usedRatio >= 0.8 || summary.hasShortfall ? 'watch' : 'calm',
  };
}

export const ALLOWANCE_POOL_INPUT_OPTIONS: ReadonlyArray<
  readonly [AllowancePoolInputMode, string]
> = Object.freeze([
  ['off', 'Desligada'],
  ['fixed_amount', 'Valor fixo'],
  ['percent_of_surplus', '% da sobra'],
]);

export const ALLOWANCE_SPLIT_UI_OPTIONS: ReadonlyArray<
  readonly [AllowanceSplitUiMode, string]
> = Object.freeze([
  ['equal', 'Divisão igual'],
  ['proportional_income', 'Proporcional à renda real'],
  ['custom_percent', 'Porcentagem (%)'],
  ['custom_fixed', 'Valor fixo por pessoa'],
]);

export const ALLOWANCE_ROLLOVER_OPTIONS: ReadonlyArray<
  readonly [AllowanceRolloverPolicy, string]
> = Object.freeze([
  ['reset', 'Zerar todo mês'],
  ['accumulate_capped', 'Acumular com teto'],
  ['return_to_surplus', 'Devolver à sobra no fim do mês'],
]);

export const ALLOWANCE_RESERVE_COVERAGE_OPTIONS: ReadonlyArray<
  readonly [AllowanceInvoiceReserveCoverageMode, string]
> = Object.freeze([
  ['credit_1x_only', 'Só à vista no cartão'],
  ['full_open_invoice', 'Fatura aberta completa'],
]);

export function getLedgerAllowanceUiModel(params: {
  config?: AllowanceConfig | null;
  household: Household;
  tx?: Transaction;
}): AllowanceQuickToggleModel | null {
  const { config, household, tx } = params;
  if (config?.mode !== 'optional_enabled' || !tx || !isEligibleAllowanceExpense(tx)) {
    return null;
  }
  const partners = resolveAllowancePartners(household);
  const isSolo = household.profileMode === 'individual_solo' || partners.length <= 1;
  return buildAllowanceQuickToggleLabel({
    currentPartnerId: tx.allowancePartnerId,
    isSolo,
    partners,
  });
}

export function buildOpenAllowanceDraft(params: {
  config?: Partial<AllowanceConfig> | null;
  partners: readonly AllowancePartnerRef[];
  availableSurplusCents: Cents;
}) {
  const d = buildInitialAllowanceDraft(params);
  return {
    ...d,
    poolInputMode: (d.poolInputMode === 'off' ? 'fixed_amount' : d.poolInputMode) as AllowancePoolInputMode,
    fixedPoolBrl: d.fixedPoolBrl === '0,00' ? '400,00' : d.fixedPoolBrl,
  };
}
