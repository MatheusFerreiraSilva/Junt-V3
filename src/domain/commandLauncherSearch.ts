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
  overview: ['cockpit', 'visao geral', 'liquidez', 'livre hoje', 'saldo', 'resumo'],
  daily_pace: ['ritmo diario', 'cota diaria', 'alimentacao', 'pacing', 'velocidade'],
  fixed_commitments: ['despesas fixas', 'contas fixas', 'boletos', 'cofre', 'reservas'],
  shifts: ['plantoes', 'repasses', 'hospital', 'carreira medica', 'glosa', 'imposto pj', 'crm'],
  credit: ['credito', 'cartoes', 'cartao', 'fatura', 'parcelas', 'parcelamento', 'teto', 'vpl', 'decisao'],
  ledger: ['extrato', 'lancamentos', 'livro razao', 'recorrencias', 'triagem', 'historico'],
  budgets: ['orcamentos', 'orcamento', 'tetos', 'remanejamento', '60 30 10', 'elasticidade', 'categorias'],
  all_pots: ['patrimonio', 'potes', 'protocolo x', 'blocos', 'roteador', 'distribuicao'],
  shield_p1: ['escudo', 'emergencia', 'blindagem', 'bloco 1', 'pote 1', 'liquidez d0'],
  dreams_p2: ['sonhos', 'metas', 'bloco 2', 'pote 2', 'objetivos', 'viagem'],
  freedom_p3: ['longo prazo', 'liberdade financeira', 'bloco 3', 'pote 3', 'juros compostos', 'lastro'],
  calendar_invoices: ['calendario', 'faturas', 'cartoes', 'cartao', 'vencimentos', 'vales de caixa', 'ciclo'],
  forecast_macro: ['horizonte', 'previsao', 'projecao', '3 24 meses', 'macro', 'futuro'],
  couple_sync: ['casal', 'acerto', 'equalizacao', 'combinados', 'copiloto', 'whatsapp', 'perfil'],
  settings_vault: ['ajustes', 'configuracoes', 'cofre', 'regime fiscal', 'backup', 'diagnostico', '20 leis'],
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
      label: 'Diagnóstico · 20 Leis',
      subtitle: 'Auditoria matemática em tempo real e ajustes do espaço',
      badgeText: 'Auditoria',
      keywords: [
        'diagnostico',
        '20 leis',
        'inviolaveis',
        'testes',
        'integridade',
        'auditoria',
        'ajustes',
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
