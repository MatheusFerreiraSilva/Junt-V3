import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ModuleAccentColor,
  ProfileMode,
  SubModuleId,
  SuperTabId,
} from '../types/finance';
import { formatBRL, safeAdd } from '../utils/currency';

export type LegacyNavDestination =
  | 'cockpit'
  | 'flow'
  | 'credit'
  | 'wealth_medical'
  | 'couple_hub';

export interface SubModuleVisualToken {
  accent: ModuleAccentColor;
  borderClass: string;
  bgSoftClass: string;
  textClass: string;
  badgeClass: string;
  glowHex: string;
}

export const SUB_MODULE_VISUAL_TOKENS: Record<
  ModuleAccentColor,
  SubModuleVisualToken
> = {
  lime: {
    accent: 'lime',
    borderClass: 'border-[#D2F865]/45',
    bgSoftClass: 'bg-[#D2F865]/14',
    textClass: 'text-[#D2F865]',
    badgeClass: 'bg-[#D2F865] text-[#141518]',
    glowHex: '#D2F865',
  },
  emerald: {
    accent: 'emerald',
    borderClass: 'border-[#10B981]/45',
    bgSoftClass: 'bg-[#10B981]/14',
    textClass: 'text-[#10B981]',
    badgeClass: 'bg-[#10B981]/18 text-[#10B981] border border-[#10B981]/35',
    glowHex: '#10B981',
  },
  cobalt: {
    accent: 'cobalt',
    borderClass: 'border-[#4B6BFB]/45',
    bgSoftClass: 'bg-[#4B6BFB]/14',
    textClass: 'text-[#4B6BFB]',
    badgeClass: 'bg-[#4B6BFB]/18 text-[#6E88FF] border border-[#4B6BFB]/35',
    glowHex: '#4B6BFB',
  },
  coral: {
    accent: 'coral',
    borderClass: 'border-[#F15B4C]/45',
    bgSoftClass: 'bg-[#F15B4C]/14',
    textClass: 'text-[#F15B4C]',
    badgeClass: 'bg-[#F15B4C]/18 text-[#F15B4C] border border-[#F15B4C]/35',
    glowHex: '#F15B4C',
  },
  amber: {
    accent: 'amber',
    borderClass: 'border-[#F9C846]/45',
    bgSoftClass: 'bg-[#F9C846]/14',
    textClass: 'text-[#F9C846]',
    badgeClass: 'bg-[#F9C846] text-[#141518]',
    glowHex: '#F9C846',
  },
  violet: {
    accent: 'violet',
    borderClass: 'border-[#8B5CF6]/45',
    bgSoftClass: 'bg-[#8B5CF6]/14',
    textClass: 'text-[#8B5CF6]',
    badgeClass: 'bg-[#8B5CF6]/18 text-[#A78BFA] border border-[#8B5CF6]/35',
    glowHex: '#8B5CF6',
  },
  sky: {
    accent: 'sky',
    borderClass: 'border-[#0EA5E9]/45',
    bgSoftClass: 'bg-[#0EA5E9]/14',
    textClass: 'text-[#0EA5E9]',
    badgeClass: 'bg-[#0EA5E9]/18 text-[#38BDF8] border border-[#0EA5E9]/35',
    glowHex: '#0EA5E9',
  },
  slate: {
    accent: 'slate',
    borderClass: 'border-slate-400/35',
    bgSoftClass: 'bg-slate-500/12',
    textClass: 'text-slate-300',
    badgeClass: 'bg-slate-500/20 text-slate-200 border border-slate-400/30',
    glowHex: '#64748B',
  },
};

export function getSubModuleVisualToken(
  accent: ModuleAccentColor,
): SubModuleVisualToken {
  return SUB_MODULE_VISUAL_TOKENS[accent];
}

export interface MicroenvironmentSubModule {
  id: SubModuleId;
  superTab: SuperTabId;
  label: string;
  shortLabel: string;
  description: string;
  accentColor: ModuleAccentColor;
  iconName: string;
  badgeText: string;
  badgeTone: 'positive' | 'warning' | 'danger' | 'neutral';
  hidden: boolean;
}

export interface MicroenvironmentDefinition {
  id: SuperTabId;
  label: string;
  subtitle: string;
  iconName: string;
  defaultSubModule: SubModuleId;
  subModules: MicroenvironmentSubModule[];
}

const PROFILE_BADGE_LABELS: Record<ProfileMode, string> = {
  medical_shift: 'Casal Médico',
  couple_standard: 'Casal Padrão',
  college_mode: 'Faculdade',
  individual_solo: 'Solo',
};

/**
 * Resolve o sub-módulo inicial padrão de uma Super-Aba conforme o perfil operacional ativo.
 */
export function resolveDefaultSubModule(
  superTab: SuperTabId,
  profileMode: ProfileMode,
): SubModuleId {
  switch (superTab) {
    case 'cockpit':
      return 'overview';
    case 'operations':
      return profileMode === 'medical_shift' ? 'shifts' : 'credit';
    case 'wealth':
      return 'all_pots';
    case 'strategy':
      return 'calendar_invoices';
  }
}

/**
 * Mapeia rotas legadas da V1 (`NavDestination`) para a hierarquia V2 (`SuperTabId` + `SubModuleId`).
 */
export function mapLegacyDestinationToModule(
  legacyDest: LegacyNavDestination,
  profileMode: ProfileMode,
): { superTab: SuperTabId; subModule: SubModuleId } {
  switch (legacyDest) {
    case 'cockpit':
      return { superTab: 'cockpit', subModule: 'overview' };
    case 'flow':
      return { superTab: 'operations', subModule: 'ledger' };
    case 'credit':
      return { superTab: 'operations', subModule: 'credit' };
    case 'wealth_medical':
      return profileMode === 'medical_shift'
        ? { superTab: 'operations', subModule: 'shifts' }
        : { superTab: 'wealth', subModule: 'all_pots' };
    case 'couple_hub':
      return { superTab: 'strategy', subModule: 'couple_sync' };
  }
}

/**
 * Mapeia a hierarquia V2 (`SuperTabId` + `SubModuleId`) de volta à rota legada V1 (`LegacyNavDestination`),
 * preservando 100% da compatibilidade com atalhos e telas existentes até a conclusão da Onda V2-4.
 */
export function mapModuleToLegacyDestination(
  superTab: SuperTabId,
  subModule?: SubModuleId,
): LegacyNavDestination {
  switch (superTab) {
    case 'cockpit':
      return 'cockpit';
    case 'operations':
      if (subModule === 'shifts') return 'wealth_medical';
      if (subModule === 'ledger' || subModule === 'budgets') return 'flow';
      return 'credit';
    case 'wealth':
      return 'wealth_medical';
    case 'strategy':
      if (subModule === 'calendar_invoices' || subModule === 'forecast_macro') {
        return 'flow';
      }
      return 'couple_hub';
  }
}

/**
 * Constrói o mapa declarativo completo das 4 Super-Abas Institucionais e seus 15 Sub-módulos
 * com KPIs vivos extraídos exclusivamente de `FullAppDomainSnapshot` e `DomainSnapshotInput`.
 */
export function buildMicroenvironmentsMap(
  snapshot: FullAppDomainSnapshot,
  state: DomainSnapshotInput,
): Record<SuperTabId, MicroenvironmentDefinition> {
  const { profileMode, settings } = state.household;
  const { safeToSpend, budgetsReport, foodPacing, fixedBillsSummary } =
    snapshot.cockpit;
  const { tripartiteSummary, capHorizon } = snapshot.credit;
  const { shiftsSummary } = snapshot.medical;
  const { shieldStatus } = snapshot.wealth;
  const { equalization } = snapshot.couple;

  const rawNetCents = safeToSpend.rawNetBalanceCents;
  const pendingBillsCount = fixedBillsSummary.pendingCount;

  const shiftsHeadlineCents =
    shiftsSummary.pendingNetCents > 0
      ? shiftsSummary.pendingNetCents
      : shiftsSummary.producedNetExpectedCents;

  const capLimitPct = Math.max(1, settings.installmentCapPercent);
  const currentIcPct = Math.round(capHorizon.currentCommitmentPercent);

  const ledgerCount = snapshot.flowHub.ledgerEntries.length;

  const totalEffectiveBudgetCents = budgetsReport.statuses.reduce(
    (acc, status) => safeAdd(acc, status.effectiveLimitCents),
    0,
  );
  const budgetUsedPct =
    totalEffectiveBudgetCents > 0
      ? Math.round(
          (budgetsReport.totalSpentCents / totalEffectiveBudgetCents) * 100,
        )
      : 0;
  const hasBudgetOverrun = budgetsReport.statuses.some(
    (s) => s.overrunCents > 0,
  );

  const shieldedMonthsLabel = `${shieldStatus.shieldedMonths
    .toFixed(1)
    .replace('.', ',')} meses`;

  const forecastPoints = snapshot.flowHub.macroForecast.points;
  const endHorizonCashCents =
    forecastPoints.length > 0
      ? forecastPoints[forecastPoints.length - 1].projectedCashEndCents
      : 0;

  const isSolo = profileMode === 'individual_solo';
  const cardsCount = state.creditCards.length;

  return {
    cockpit: {
      id: 'cockpit',
      label: 'Cockpit',
      subtitle: 'Comando Diário',
      iconName: 'LayoutGrid',
      defaultSubModule: resolveDefaultSubModule('cockpit', profileMode),
      subModules: [
        {
          id: 'overview',
          superTab: 'cockpit',
          label: 'Visão Geral',
          shortLabel: 'Visão Geral',
          description: 'Liquidez verificável e pulso imediato do mês.',
          accentColor: 'lime',
          iconName: 'LayoutGrid',
          badgeText: formatBRL(rawNetCents),
          badgeTone: rawNetCents < 0 ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'daily_pace',
          superTab: 'cockpit',
          label: 'Livre Hoje & Ritmo',
          shortLabel: 'Ritmo Diário',
          description: 'Cota diária segura e velocidade dos gastos variáveis.',
          accentColor: 'amber',
          iconName: 'Gauge',
          badgeText: `${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia`,
          badgeTone:
            foodPacing.status === 'critical'
              ? 'danger'
              : foodPacing.status === 'attention'
                ? 'warning'
                : 'positive',
          hidden: false,
        },
        {
          id: 'fixed_commitments',
          superTab: 'cockpit',
          label: 'Despesas Fixas',
          shortLabel: 'Fixas & Cofre',
          description: 'Boletos carimbados no cofre e contas do ciclo.',
          accentColor: 'cobalt',
          iconName: 'ShieldCheck',
          badgeText:
            pendingBillsCount > 0
              ? `${pendingBillsCount} ${pendingBillsCount === 1 ? 'pendente' : 'pendentes'}`
              : 'Tudo pago',
          badgeTone: pendingBillsCount > 0 ? 'warning' : 'positive',
          hidden: false,
        },
      ],
    },
    operations: {
      id: 'operations',
      label: 'Operações',
      subtitle: 'Fluxo, Plantões & Crédito',
      iconName: 'ArrowLeftRight',
      defaultSubModule: resolveDefaultSubModule('operations', profileMode),
      subModules: [
        {
          id: 'shifts',
          superTab: 'operations',
          label: 'Plantões & Repasses',
          shortLabel: 'Plantões',
          description: 'Competência vs. caixa, cofre fiscal e placar hospitalar.',
          accentColor: 'emerald',
          iconName: 'Stethoscope',
          badgeText: formatBRL(shiftsHeadlineCents),
          badgeTone:
            shiftsSummary.totalShiftsCount > 0 ? 'positive' : 'neutral',
          hidden: !snapshot.visibilityFlags.showMedicalModule,
        },
        {
          id: 'credit',
          superTab: 'operations',
          label: 'Crédito & Parcelas',
          shortLabel: 'Crédito',
          description: 'Raio-X tripartite da fatura, teto 12m e carnês.',
          accentColor: 'cobalt',
          iconName: 'CreditCard',
          badgeText: `${formatBRL(tripartiteSummary.totalInvoiceCents)} · ${currentIcPct}%`,
          badgeTone:
            capHorizon.currentCommitmentPercent > capLimitPct
              ? 'danger'
              : capHorizon.currentCommitmentPercent > capLimitPct * 0.85
                ? 'warning'
                : 'neutral',
          hidden: false,
        },
        {
          id: 'ledger',
          superTab: 'operations',
          label: 'Despesas Fixas & Extrato',
          shortLabel: 'Extrato',
          description: 'Livro-razão unificado, triagem e recorrências.',
          accentColor: 'coral',
          iconName: 'ArrowLeftRight',
          badgeText: `${ledgerCount} ${ledgerCount === 1 ? 'lançamento' : 'lançamentos'}`,
          badgeTone:
            snapshot.flowHub.possibleDuplicateCount > 0
              ? 'warning'
              : 'neutral',
          hidden: false,
        },
        {
          id: 'budgets',
          superTab: 'operations',
          label: 'Orçamentos & Tetos',
          shortLabel: 'Orçamentos',
          description: 'Limites por categoria com proveniência rastreável.',
          accentColor: 'violet',
          iconName: 'PieChart',
          badgeText: `${budgetUsedPct}% usado`,
          badgeTone: hasBudgetOverrun
            ? 'danger'
            : budgetUsedPct >= 85
              ? 'warning'
              : 'positive',
          hidden: false,
        },
      ],
    },
    wealth: {
      id: 'wealth',
      label: 'Patrimônio',
      subtitle: 'Protocolo X em 3 Blocos',
      iconName: 'Vault',
      defaultSubModule: resolveDefaultSubModule('wealth', profileMode),
      subModules: [
        {
          id: 'all_pots',
          superTab: 'wealth',
          label: 'Visão Geral & Roteador',
          shortLabel: '3 Blocos',
          description: 'Patrimônio consolidado e distribuição automática.',
          accentColor: 'lime',
          iconName: 'Vault',
          badgeText: formatBRL(shieldStatus.totalWealthCents),
          badgeTone:
            shieldStatus.totalWealthCents > 0 ? 'positive' : 'neutral',
          hidden: false,
        },
        {
          id: 'shield_p1',
          superTab: 'wealth',
          label: 'Bloco 1 · Escudo',
          shortLabel: 'Escudo',
          description: 'Reserva imediata D+0/D+1 de blindagem familiar.',
          accentColor: 'emerald',
          iconName: 'Shield',
          badgeText: shieldedMonthsLabel,
          badgeTone: shieldStatus.isShieldFloorBreached ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'dreams_p2',
          superTab: 'wealth',
          label: 'Bloco 2 · Sonhos',
          shortLabel: 'Sonhos',
          description: 'Metas de curto e médio prazo com data alvo.',
          accentColor: 'sky',
          iconName: 'Sparkles',
          badgeText: formatBRL(shieldStatus.dreamsBalanceCents),
          badgeTone:
            shieldStatus.dreamsBalanceCents > 0 ? 'positive' : 'neutral',
          hidden: false,
        },
        {
          id: 'freedom_p3',
          superTab: 'wealth',
          label: 'Bloco 3 · Longo Prazo',
          shortLabel: 'Longo Prazo',
          description: 'Liberdade financeira e juros compostos reais.',
          accentColor: 'amber',
          iconName: 'TrendingUp',
          badgeText: formatBRL(shieldStatus.freedomBalanceCents),
          badgeTone:
            shieldStatus.freedomBalanceCents > 0 ? 'positive' : 'neutral',
          hidden: false,
        },
      ],
    },
    strategy: {
      id: 'strategy',
      label: 'Estratégia',
      subtitle: 'Calendário, Faturas & Casal',
      iconName: 'Compass',
      defaultSubModule: resolveDefaultSubModule('strategy', profileMode),
      subModules: [
        {
          id: 'calendar_invoices',
          superTab: 'strategy',
          label: 'Calendário & Faturas',
          shortLabel: 'Calendário',
          description: 'Fluxo diário com vales de caixa e radar de cartões.',
          accentColor: 'cobalt',
          iconName: 'CalendarDays',
          badgeText: `${cardsCount} ${cardsCount === 1 ? 'cartão' : 'cartões'}`,
          badgeTone: snapshot.flowHub.calendarCashflow.hasCashValley
            ? 'danger'
            : 'neutral',
          hidden: false,
        },
        {
          id: 'forecast_macro',
          superTab: 'strategy',
          label: 'Horizonte 3–24m',
          shortLabel: 'Horizonte',
          description: 'Projeção de longo alcance e simulações estratégicas.',
          accentColor: 'violet',
          iconName: 'LineChart',
          badgeText: formatBRL(endHorizonCashCents),
          badgeTone: endHorizonCashCents < 0 ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'couple_sync',
          superTab: 'strategy',
          label: isSolo ? 'Meu Perfil' : 'Casal & Acerto',
          shortLabel: isSolo ? 'Perfil' : 'Casal',
          description: isSolo
            ? 'Metas individuais, combinados próprios e resumo.'
            : 'Equalização bilateral, combinados e resumo WhatsApp.',
          accentColor: 'emerald',
          iconName: 'Users',
          badgeText: isSolo
            ? 'Solo'
            : equalization.settlementAmountCents > 0
              ? formatBRL(equalization.settlementAmountCents)
              : 'Equalizado',
          badgeTone: isSolo
            ? 'neutral'
            : equalization.settlementAmountCents > 0
              ? 'warning'
              : 'positive',
          hidden: false,
        },
        {
          id: 'settings_vault',
          superTab: 'strategy',
          label: 'Ajustes & Cofre',
          shortLabel: 'Ajustes',
          description: 'Regime fiscal, contas, cartões, importação e backup.',
          accentColor: 'slate',
          iconName: 'SlidersHorizontal',
          badgeText: PROFILE_BADGE_LABELS[profileMode],
          badgeTone: 'neutral',
          hidden: false,
        },
      ],
    },
  };
}
