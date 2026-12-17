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
    borderClass: 'border-[#A3C938]/55 dark:border-[#D2F865]/45',
    bgSoftClass: 'bg-[#D2F865]/18 dark:bg-[#D2F865]/14',
    textClass: 'text-[#4D6308] dark:text-[#D2F865]',
    badgeClass: 'bg-[#D2F865] text-[#141518]',
    glowHex: '#D2F865',
  },
  emerald: {
    accent: 'emerald',
    borderClass: 'border-[#10B981]/45',
    bgSoftClass: 'bg-[#10B981]/14',
    textClass: 'text-[#047857] dark:text-[#34D399]',
    badgeClass:
      'bg-[#10B981]/18 text-[#047857] dark:text-[#34D399] border border-[#10B981]/35',
    glowHex: '#10B981',
  },
  cobalt: {
    accent: 'cobalt',
    borderClass: 'border-[#4B6BFB]/45',
    bgSoftClass: 'bg-[#4B6BFB]/14',
    textClass: 'text-[#2D4AE0] dark:text-[#7C95FF]',
    badgeClass:
      'bg-[#4B6BFB]/18 text-[#2D4AE0] dark:text-[#7C95FF] border border-[#4B6BFB]/35',
    glowHex: '#4B6BFB',
  },
  coral: {
    accent: 'coral',
    borderClass: 'border-[#F15B4C]/45',
    bgSoftClass: 'bg-[#F15B4C]/14',
    textClass: 'text-[#C93629] dark:text-[#F87171]',
    badgeClass:
      'bg-[#F15B4C]/18 text-[#C93629] dark:text-[#F87171] border border-[#F15B4C]/35',
    glowHex: '#F15B4C',
  },
  amber: {
    accent: 'amber',
    borderClass: 'border-[#F9C846]/50',
    bgSoftClass: 'bg-[#F9C846]/16',
    textClass: 'text-[#B45309] dark:text-[#F9C846]',
    badgeClass:
      'bg-[#F9C846]/25 text-[#92400E] dark:text-[#F9C846] border border-[#F9C846]/45',
    glowHex: '#F9C846',
  },
  violet: {
    accent: 'violet',
    borderClass: 'border-[#8B5CF6]/45',
    bgSoftClass: 'bg-[#8B5CF6]/14',
    textClass: 'text-[#6D28D9] dark:text-[#A78BFA]',
    badgeClass:
      'bg-[#8B5CF6]/18 text-[#6D28D9] dark:text-[#A78BFA] border border-[#8B5CF6]/35',
    glowHex: '#8B5CF6',
  },
  sky: {
    accent: 'sky',
    borderClass: 'border-[#0EA5E9]/45',
    bgSoftClass: 'bg-[#0EA5E9]/14',
    textClass: 'text-[#0369A1] dark:text-[#38BDF8]',
    badgeClass:
      'bg-[#0EA5E9]/18 text-[#0369A1] dark:text-[#38BDF8] border border-[#0EA5E9]/35',
    glowHex: '#0EA5E9',
  },
  slate: {
    accent: 'slate',
    borderClass: 'border-slate-400/35',
    bgSoftClass: 'bg-slate-500/12',
    textClass: 'text-slate-700 dark:text-slate-300',
    badgeClass:
      'bg-slate-500/18 text-slate-700 dark:text-slate-200 border border-slate-400/30',
    glowHex: '#64748B',
  },
};

export function getSubModuleVisualToken(
  accent: ModuleAccentColor,
): SubModuleVisualToken {
  return SUB_MODULE_VISUAL_TOKENS[accent];
}

export interface SuperTabMeta {
  id: SuperTabId;
  label: string;
  sidebarSubtitle: string;
  hubEyebrow: string;
  hubTitle: string;
  hubSubtitle: string;
  accentColor: ModuleAccentColor;
  iconName: string;
  shortcutKey: '1' | '2' | '3' | '4';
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
  requiresMedicalMode?: boolean;
}

export interface MicroenvironmentDefinition {
  id: SuperTabId;
  label: string;
  subtitle: string;
  sidebarSubtitle: string;
  hubEyebrow: string;
  hubSubtitle: string;
  accentColor: ModuleAccentColor;
  shortcutKey: '1' | '2' | '3' | '4';
  iconName: string;
  defaultSubModule: SubModuleId;
  subModules: MicroenvironmentSubModule[];
}

export const SUPER_TAB_ORDER: readonly SuperTabId[] = [
  'cockpit',
  'operations',
  'wealth',
  'strategy',
];

/**
 * Metadados descritivos de cada uma das 4 Super-Abas (Cockpit, Fluxo, Patrimônio, Casal),
 * adaptados em linguagem clara ao `ProfileMode` ativo.
 */
export function getSuperTabMeta(
  superTab: SuperTabId,
  profileMode: ProfileMode,
): SuperTabMeta {
  const isMedical = profileMode === 'medical_shift';
  const isSolo = profileMode === 'individual_solo';

  switch (superTab) {
    case 'cockpit':
      return {
        id: 'cockpit',
        label: 'Cockpit',
        sidebarSubtitle: 'Livre hoje, ritmo e contas',
        hubEyebrow: 'Comando do Dia',
        hubTitle: 'Cockpit',
        hubSubtitle:
          'Quanto está livre hoje, em que ritmo vai o mês e quais contas vencem logo.',
        accentColor: 'emerald',
        iconName: 'LayoutGrid',
        shortcutKey: '1',
      };
    case 'operations':
      return {
        id: 'operations',
        label: 'Fluxo',
        sidebarSubtitle: isMedical
          ? 'Plantões, extrato, cartões e teto'
          : 'Extrato, cartões e teto',
        hubEyebrow: 'Dinheiro em Movimento',
        hubTitle: 'Fluxo',
        hubSubtitle: isMedical
          ? 'Entradas, plantões médicos, extrato do mês, cartões de crédito e orçamento.'
          : 'Entradas e saídas do mês, cartões de crédito, parcelas e orçamento por categoria.',
        accentColor: 'cobalt',
        iconName: 'ArrowLeftRight',
        shortcutKey: '2',
      };
    case 'wealth':
      return {
        id: 'wealth',
        label: 'Patrimônio',
        sidebarSubtitle: 'Escudo, 3 potes, juros e sobras',
        hubEyebrow: 'Reserva & Futuro',
        hubTitle: 'Patrimônio',
        hubSubtitle:
          'Proteção imediata D+0, seus 3 potes de longo prazo, juros reais e destino das sobras.',
        accentColor: 'amber',
        iconName: 'Vault',
        shortcutKey: '3',
      };
    case 'strategy':
      return {
        id: 'strategy',
        label: 'Casal',
        sidebarSubtitle: isSolo
          ? 'Acordos, compras e "E Se?"'
          : 'Rateio, acordos, compras e "E Se?"',
        hubEyebrow: isSolo ? 'Plano & Decisões' : 'Casa, Acordos & Decisões',
        hubTitle: isSolo ? 'Meu Espaço' : 'Casal',
        hubSubtitle: isSolo
          ? 'Combinados pessoais, decisão de compras grandes e simulações "E Se?" sem risco.'
          : 'Quem deve a quem, combinados do casal, decisão de compra e simulações "E Se?".',
        accentColor: 'violet',
        iconName: 'Users',
        shortcutKey: '4',
      };
  }
}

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
      return profileMode === 'medical_shift' ? 'shifts' : 'ledger';
    case 'wealth':
      return 'shield';
    case 'strategy':
      return 'couple_sync';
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
        : { superTab: 'wealth', subModule: 'pots' };
    case 'couple_hub':
      return { superTab: 'strategy', subModule: 'couple_sync' };
  }
}

/**
 * Mapeia a hierarquia V2 (`SuperTabId` + `SubModuleId`) de volta à rota legada V1 (`LegacyNavDestination`),
 * preservando compatibilidade com componentes internos até a conclusão de V2-17 e V2-18.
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
      if (subModule === 'credit') return 'credit';
      return 'flow';
    case 'wealth':
      return 'wealth_medical';
    case 'strategy':
      return 'couple_hub';
  }
}

/**
 * Constrói o mapa declarativo completo das 4 Super-Abas (Cockpit, Fluxo, Patrimônio, Casal)
 * e seus 16 blocos de produto com KPIs vivos vindos exclusivamente de `FullAppDomainSnapshot`.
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

  const projected12mRealCents =
    snapshot.wealthProjections?.totalProjected12mRealCents ??
    shieldStatus.totalWealthCents;

  const windfallBaseCents =
    snapshot.rolloverSummary?.elasticity.structuralSlackCents > 0
      ? snapshot.rolloverSummary.elasticity.structuralSlackCents
      : Math.max(0, safeToSpend.safeToSpendCents);

  const quarantineWaitingCount = (state.wishQuarantine ?? []).filter(
    (w) => w.status === 'cooling_off' || w.status === 'ready_to_decide',
  ).length;

  const activeAgreementsCount = state.agreements.length;
  const isSolo = profileMode === 'individual_solo';

  const cockpitMeta = getSuperTabMeta('cockpit', profileMode);
  const operationsMeta = getSuperTabMeta('operations', profileMode);
  const wealthMeta = getSuperTabMeta('wealth', profileMode);
  const strategyMeta = getSuperTabMeta('strategy', profileMode);

  return {
    cockpit: {
      id: 'cockpit',
      label: cockpitMeta.label,
      subtitle: cockpitMeta.sidebarSubtitle,
      sidebarSubtitle: cockpitMeta.sidebarSubtitle,
      hubEyebrow: cockpitMeta.hubEyebrow,
      hubSubtitle: cockpitMeta.hubSubtitle,
      accentColor: cockpitMeta.accentColor,
      shortcutKey: cockpitMeta.shortcutKey,
      iconName: cockpitMeta.iconName,
      defaultSubModule: resolveDefaultSubModule('cockpit', profileMode),
      subModules: [
        {
          id: 'overview',
          superTab: 'cockpit',
          label: 'Visão Geral',
          shortLabel: 'Visão Geral',
          description: 'Resumo completo do mês e pulso imediato em um olhar.',
          accentColor: 'emerald',
          iconName: 'LayoutGrid',
          badgeText: formatBRL(rawNetCents),
          badgeTone: rawNetCents < 0 ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'safe_to_spend',
          superTab: 'cockpit',
          label: 'Livre Hoje',
          shortLabel: 'Livre Hoje',
          description: 'Cota diária segura já descontando cofre de fixas e impostos.',
          accentColor: 'lime',
          iconName: 'ShieldCheck',
          badgeText: `${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia`,
          badgeTone:
            safeToSpend.safeToSpendCents < 0 ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'pacing',
          superTab: 'cockpit',
          label: 'Ritmo Diário',
          shortLabel: 'Ritmo Diário',
          description: 'Velocidade dos gastos variáveis frente aos dias do ciclo.',
          accentColor: 'amber',
          iconName: 'Gauge',
          badgeText: foodPacing.noBudgetConfigured
            ? formatBRL(foodPacing.spentCents)
            : `${Math.round(foodPacing.percentSpent)}% do teto`,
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
          label: 'Contas Próximas',
          shortLabel: 'Contas',
          description: 'Boletos carimbados no cofre e contas fixas do ciclo.',
          accentColor: 'cobalt',
          iconName: 'CalendarDays',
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
      label: operationsMeta.label,
      subtitle: operationsMeta.sidebarSubtitle,
      sidebarSubtitle: operationsMeta.sidebarSubtitle,
      hubEyebrow: operationsMeta.hubEyebrow,
      hubSubtitle: operationsMeta.hubSubtitle,
      accentColor: operationsMeta.accentColor,
      shortcutKey: operationsMeta.shortcutKey,
      iconName: operationsMeta.iconName,
      defaultSubModule: resolveDefaultSubModule('operations', profileMode),
      subModules: [
        {
          id: 'shifts',
          superTab: 'operations',
          label: 'Plantões & Renda',
          shortLabel: 'Plantões',
          description: 'Agenda médica, repasses por hospital e cofre fiscal.',
          accentColor: 'emerald',
          iconName: 'Stethoscope',
          badgeText: formatBRL(shiftsHeadlineCents),
          badgeTone:
            shiftsSummary.totalShiftsCount > 0 ? 'positive' : 'neutral',
          hidden: !snapshot.visibilityFlags.showMedicalModule,
          requiresMedicalMode: true,
        },
        {
          id: 'ledger',
          superTab: 'operations',
          label: 'Extrato & Fixas',
          shortLabel: 'Extrato',
          description: 'Livro-razão unificado, triagem e contas recorrentes.',
          accentColor: 'cobalt',
          iconName: 'ArrowLeftRight',
          badgeText: `${ledgerCount} ${ledgerCount === 1 ? 'item' : 'itens'}`,
          badgeTone:
            snapshot.flowHub.possibleDuplicateCount > 0
              ? 'warning'
              : 'neutral',
          hidden: false,
        },
        {
          id: 'credit',
          superTab: 'operations',
          label: 'Cartões & Parcelas',
          shortLabel: 'Cartões',
          description: 'Fatura tripartite, melhor cartão hoje e teto 12m.',
          accentColor: 'amber',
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
          id: 'budgets_rollover',
          superTab: 'operations',
          label: 'Orçamento & Teto',
          shortLabel: 'Orçamento',
          description: 'Elasticidade 60/30/10, remanejamento e tetos do mês.',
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
      label: wealthMeta.label,
      subtitle: wealthMeta.sidebarSubtitle,
      sidebarSubtitle: wealthMeta.sidebarSubtitle,
      hubEyebrow: wealthMeta.hubEyebrow,
      hubSubtitle: wealthMeta.hubSubtitle,
      accentColor: wealthMeta.accentColor,
      shortcutKey: wealthMeta.shortcutKey,
      iconName: wealthMeta.iconName,
      defaultSubModule: resolveDefaultSubModule('wealth', profileMode),
      subModules: [
        {
          id: 'shield',
          superTab: 'wealth',
          label: 'Escudo D+0',
          shortLabel: 'Escudo',
          description: 'Reserva imediata D+0/D+1 de blindagem familiar.',
          accentColor: 'emerald',
          iconName: 'Shield',
          badgeText: shieldedMonthsLabel,
          badgeTone: shieldStatus.isShieldFloorBreached ? 'danger' : 'positive',
          hidden: false,
        },
        {
          id: 'pots',
          superTab: 'wealth',
          label: '3 Potes & Metas',
          shortLabel: '3 Potes',
          description: 'Escudo, Sonhos com data alvo e Liberdade Financeira.',
          accentColor: 'amber',
          iconName: 'Vault',
          badgeText: formatBRL(shieldStatus.totalWealthCents),
          badgeTone:
            shieldStatus.totalWealthCents > 0 ? 'positive' : 'neutral',
          hidden: false,
        },
        {
          id: 'projections',
          superTab: 'wealth',
          label: 'Juros & Projeção',
          shortLabel: 'Projeção',
          description: 'Crescimento nominal vs. poder de compra descontado IPCA.',
          accentColor: 'sky',
          iconName: 'TrendingUp',
          badgeText: `${formatBRL(projected12mRealCents)} · 12m`,
          badgeTone: 'positive',
          hidden: false,
        },
        {
          id: 'windfall',
          superTab: 'wealth',
          label: 'Destino de Sobras',
          shortLabel: 'Sobras',
          description: 'Roteador automático de sobras do mês, bônus e 13º.',
          accentColor: 'lime',
          iconName: 'Sparkles',
          badgeText: formatBRL(windfallBaseCents),
          badgeTone: windfallBaseCents > 0 ? 'positive' : 'neutral',
          hidden: false,
        },
      ],
    },
    strategy: {
      id: 'strategy',
      label: strategyMeta.label,
      subtitle: strategyMeta.sidebarSubtitle,
      sidebarSubtitle: strategyMeta.sidebarSubtitle,
      hubEyebrow: strategyMeta.hubEyebrow,
      hubSubtitle: strategyMeta.hubSubtitle,
      accentColor: strategyMeta.accentColor,
      shortcutKey: strategyMeta.shortcutKey,
      iconName: strategyMeta.iconName,
      defaultSubModule: resolveDefaultSubModule('strategy', profileMode),
      subModules: [
        {
          id: 'couple_sync',
          superTab: 'strategy',
          label: isSolo ? 'Meu Espaço' : 'Acerto & Rateio',
          shortLabel: isSolo ? 'Espaço' : 'Acerto',
          description: isSolo
            ? 'Metas individuais e resumo completo do ciclo.'
            : 'Quem deve a quem no mês e resumo pronto para WhatsApp.',
          accentColor: 'violet',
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
          id: 'agreements',
          superTab: 'strategy',
          label: 'Mesada & Acordos',
          shortLabel: 'Acordos',
          description: 'Combinados da casa, mesadas carimbadas e histórico.',
          accentColor: 'cobalt',
          iconName: 'SlidersHorizontal',
          badgeText: `${activeAgreementsCount} ${activeAgreementsCount === 1 ? 'acordo' : 'acordos'}`,
          badgeTone: 'neutral',
          hidden: false,
        },
        {
          id: 'decision',
          superTab: 'strategy',
          label: 'Decidir Compra',
          shortLabel: 'Decidir',
          description: 'Arena 3 caminhos, catálogo rápido e Quarentena 48h.',
          accentColor: 'amber',
          iconName: 'Compass',
          badgeText:
            quarantineWaitingCount > 0
              ? `${quarantineWaitingCount} em espera`
              : 'Arena 3 vias',
          badgeTone: quarantineWaitingCount > 0 ? 'warning' : 'neutral',
          hidden: false,
        },
        {
          id: 'whatif',
          superTab: 'strategy',
          label: 'Simulador "E Se?"',
          shortLabel: 'E Se?',
          description:
            profileMode === 'medical_shift'
              ? 'Teste plantões, compras ou cortes sem salvar nos saldos.'
              : 'Teste renda extra, compras ou cortes sem salvar nos saldos.',
          accentColor: 'emerald',
          iconName: 'FlaskConical',
          badgeText: 'Sandbox seguro',
          badgeTone: 'positive',
          hidden: false,
        },
      ],
    },
  };
}
