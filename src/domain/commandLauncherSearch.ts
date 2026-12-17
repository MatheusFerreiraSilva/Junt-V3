import type {
  ProfileMode,
  SubModuleId,
  SuperTabId,
} from '../types/finance';
import type {
  MicroenvironmentDefinition,
  MicroenvironmentSubModule,
} from './microenvironmentConfig';

export type QuickActionId =
  | 'omni'
  | 'closing_ritual'
  | 'what_if'
  | 'reconcile_bank'
  | 'import_statement'
  | 'diagnostics_20_laws';

export interface CommandLauncherQuickAction {
  id: QuickActionId;
  label: string;
  subtitle: string;
  badgeText: string;
  shortcut?: string;
  highlightOpenWindow?: boolean;
  disabled?: boolean;
  keywords: string[];
}

export interface CommandLauncherModuleMatch {
  superTab: SuperTabId;
  superTabLabel: string;
  subModule: MicroenvironmentSubModule;
  keywords: string[];
}

export interface CommandLauncherSearchResult {
  actions: CommandLauncherQuickAction[];
  modules: CommandLauncherModuleMatch[];
}

const SUB_MODULE_KEYWORDS: Record<SubModuleId, string[]> = {
  overview: ['cockpit', 'visao geral', 'liquidez', 'saldo', 'resumo'],
  safe_to_spend: ['livre hoje', 'cota diaria', 'saldo livre', 'cofre', 'disponivel'],
  pacing: ['ritmo diario', 'velocidade', 'alimentacao', 'pacing', 'variaveis'],
  fixed_commitments: ['contas proximas', 'despesas fixas', 'boletos', 'vencimentos', 'cofre'],
  shifts: ['plantoes', 'renda', 'repasses', 'hospital', 'carreira medica', 'glosa', 'imposto pj'],
  ledger: ['extrato', 'fixas', 'lancamentos', 'livro razao', 'recorrencias', 'triagem', 'calendario'],
  credit: ['cartoes', 'cartao', 'parcelas', 'fatura', 'teto', 'melhor dia', 'ciclo', 'decisao'],
  budgets_rollover: ['orcamento', 'orcamentos', 'teto', 'tetos', '60 30 10', 'elasticidade', 'rollover'],
  shield: ['escudo', 'd0', 'emergencia', 'blindagem', 'pote 1', 'liquidez'],
  pots: ['3 potes', 'potes', 'metas', 'sonhos', 'longo prazo', 'protocolo x', 'patrimonio'],
  projections: ['juros', 'projecao', 'juros compostos', 'ipca', 'lastro', 'horizonte'],
  windfall: ['destino de sobras', 'sobras', '13', 'bonus', 'roteador', 'excedente'],
  couple_sync: ['casal', 'acerto', 'rateio', 'equalizacao', 'whatsapp', 'meu espaco'],
  agreements: ['mesada', 'acordos', 'combinados', 'carimbado', 'copiloto'],
  decision: ['decidir', 'decisao', 'compra', 'arena', 'quarentena', 'vpl'],
  whatif: ['e se', 'simulador', 'sandbox', 'oraculo', 'cenario'],
};

const SUPER_TAB_ORDER: readonly SuperTabId[] = [
  'cockpit',
  'operations',
  'wealth',
  'strategy',
];

/**
 * Normaliza texto para busca tolerante a acentos, cedilha e caixa alta/baixa.
 */
export function normalizeLauncherSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLauncherQuickActions(params: {
  isClosingWindowOpen: boolean;
  hasBankAccount: boolean;
}): CommandLauncherQuickAction[] {
  return [
    {
      id: 'omni',
      label: 'Novo Lançamento Omni',
      subtitle: 'Receita, gasto, parcelado, plantão ou transferência',
      badgeText: 'Atalho N',
      shortcut: 'N',
      keywords: [
        'novo lancamento',
        'omni',
        'despesa',
        'receita',
        'gasto',
        'parcelado',
        'registrar',
      ],
    },
    {
      id: 'closing_ritual',
      label: 'Ritual do Café · Ciclo',
      subtitle: 'Cerimônia guiada em 7 atos para encerrar e abrir ciclo',
      badgeText: params.isClosingWindowOpen ? 'Janela Aberta' : 'Prévia do Ciclo',
      highlightOpenWindow: params.isClosingWindowOpen,
      keywords: [
        'ritual do cafe',
        'fechamento',
        'fechamento do mes',
        'encerrar mes',
        'virada de ciclo',
        'wrapped',
        'carryover',
      ],
    },
    {
      id: 'what_if',
      label: 'Laboratório "E Se?"',
      subtitle: 'Simule compras, financiamentos ou plantões sem alterar saldos',
      badgeText: 'Sandbox',
      keywords: [
        'e se',
        'sandbox',
        'simulador',
        'oraculo',
        'decisao',
        'cenario',
        'simular',
      ],
    },
    {
      id: 'reconcile_bank',
      label: 'Calibrar Saldo Real',
      subtitle: 'Reconciliação auditada entre saldo bancário e razão',
      badgeText: 'ROLLOVER',
      disabled: !params.hasBankAccount,
      keywords: [
        'calibrar',
        'saldo real',
        'banco',
        'reconciliacao',
        'rollover',
        'ajuste',
      ],
    },
    {
      id: 'import_statement',
      label: 'Importar Extrato',
      subtitle: 'Conciliar CSV ou OFX com memória de estabelecimentos',
      badgeText: 'CSV / OFX',
      keywords: [
        'importar',
        'extrato',
        'csv',
        'ofx',
        'fatura',
        'cadencia',
      ],
    },
    {
      id: 'diagnostics_20_laws',
      label: 'Ajustes, Saúde & 20 Leis',
      subtitle: 'Perfil de uso, contas, cartões, backup e diagnóstico em tempo real',
      badgeText: 'Ajustes',
      keywords: [
        'ajustes',
        'configuracoes',
        'saude',
        'diagnostico',
        '20 leis',
        'inviolaveis',
        'testes',
        'integridade',
        'auditoria',
        'backup',
        'perfil',
      ],
    },
  ];
}

/**
 * Retorna a lista plana de sub-módulos visíveis para o `ProfileMode` atual,
 * ocultando `shifts` quando o perfil não for `medical_shift`.
 */
export function getVisibleLauncherSubModules(
  microenvironments: Record<SuperTabId, MicroenvironmentDefinition>,
  profileMode: ProfileMode,
): CommandLauncherModuleMatch[] {
  const results: CommandLauncherModuleMatch[] = [];

  for (const superTab of SUPER_TAB_ORDER) {
    const group = microenvironments[superTab];
    if (!group) continue;

    for (const sub of group.subModules) {
      if (sub.hidden) continue;
      if (sub.id === 'shifts' && profileMode !== 'medical_shift') continue;

      results.push({
        superTab,
        superTabLabel: group.label,
        subModule: sub,
        keywords: SUB_MODULE_KEYWORDS[sub.id] ?? [],
      });
    }
  }

  return results;
}

/**
 * Filtra ações rápidas e os sub-módulos visíveis por busca textual semântica
 * (insensível a acentos e maiúsculas/minúsculas).
 */
export function filterCommandLauncherItems(params: {
  microenvironments: Record<SuperTabId, MicroenvironmentDefinition>;
  profileMode: ProfileMode;
  query: string;
  isClosingWindowOpen: boolean;
  hasBankAccount: boolean;
}): CommandLauncherSearchResult {
  const actions = buildLauncherQuickActions({
    isClosingWindowOpen: params.isClosingWindowOpen,
    hasBankAccount: params.hasBankAccount,
  });
  const modules = getVisibleLauncherSubModules(
    params.microenvironments,
    params.profileMode,
  );

  const normalizedQuery = normalizeLauncherSearchText(params.query);
  if (!normalizedQuery) {
    return { actions, modules };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const matchesAllTokens = (haystack: string): boolean => {
    const normalizedHaystack = normalizeLauncherSearchText(haystack);
    return tokens.every((token) => normalizedHaystack.includes(token));
  };

  return {
    actions: actions.filter((action) =>
      matchesAllTokens(
        `${action.label} ${action.subtitle} ${action.badgeText} ${action.keywords.join(' ')}`,
      ),
    ),
    modules: modules.filter((mod) =>
      matchesAllTokens(
        `${mod.superTabLabel} ${mod.subModule.label} ${mod.subModule.shortLabel} ${mod.subModule.description} ${mod.subModule.badgeText} ${mod.keywords.join(' ')}`,
      ),
    ),
  };
}
