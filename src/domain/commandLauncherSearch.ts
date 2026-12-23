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
  overview: ['cockpit', 'visao geral', 'liquidez', 'saldo', 'resumo', 'clean slate'],
  safe_to_spend: [
    'livre hoje',
    'cota diaria',
    'saldo livre',
    'cofre',
    'disponivel',
    'safe to spend',
    'safetospend',
    'd0',
  ],
  pacing: [
    'ritmo diario',
    'velocidade',
    'alimentacao',
    'pacing',
    'food pacing',
    'variaveis',
  ],
  fixed_commitments: [
    'contas proximas',
    'despesas fixas',
    'boletos',
    'vencimentos',
    'cofre',
    'materializar',
    'recorrencia',
  ],
  shifts: [
    'plantoes',
    'plantao',
    'renda',
    'repasses',
    'hospital',
    'carreira medica',
    'glosa',
    'imposto pj',
    'fator r',
    'rbt12',
    'carne leao',
    'carne-leao',
    'simples nacional',
    'pagadores',
    'atrasos',
    'cobranca',
    'recebimento parcial',
  ],
  ledger: [
    'extrato',
    'fixas',
    'lancamentos',
    'livro razao',
    'ledger',
    'recorrencias',
    'materializar',
    'triagem',
    'calendario',
    'reconciliacao',
    'reconciliation',
  ],
  credit: [
    'cartoes',
    'cartao',
    'parcelas',
    'fatura',
    'teto',
    'melhor dia',
    'ciclo',
    'float',
    'decisao',
    'front-loaded',
    'front loaded',
    'vpl',
  ],
  budgets_rollover: [
    'orcamento',
    'orcamentos',
    'teto',
    'tetos',
    '60 30 10',
    'elasticidade',
    'rollover',
    'carryover',
    'reconciliacao',
    'reconciliation',
  ],
  shield: ['escudo', 'd0', 'd+0', 'emergencia', 'blindagem', 'pote 1', 'liquidez'],
  pots: [
    '3 potes',
    'potes',
    'metas',
    'sonhos',
    'longo prazo',
    'protocolo x',
    'patrimonio',
    'd+0',
  ],
  fire_freedom: [
    'liberdade',
    'fire',
    'independencia',
    'independencia financeira',
    'swr',
    'coast',
    'coast fire',
    '4%',
    '3,5%',
    '3.5%',
    'aposentadoria',
    'viver de renda',
    'retorno real',
  ],
  fire_portfolio: [
    'carteira',
    'etf',
    'etfs',
    'wrld11',
    'imab11',
    'b5p211',
    'divo11',
    'darf',
    'darf 6015',
    '6015',
    'irpf',
    'rebalanceamento',
    'aportes',
    'backup carteira',
  ],
  projections: [
    'juros',
    'projecao',
    'juros compostos',
    'ipca',
    'lastro',
    'horizonte',
  ],
  windfall: [
    'destino de sobras',
    'para onde vai',
    'sobras',
    '13',
    'bonus',
    'roteador',
    'excedente',
  ],
  couple_sync: [
    'casal',
    'acerto',
    'rateio',
    'equalizacao',
    'whatsapp',
    'meu espaco',
  ],
  agreements: [
    'mesada',
    'acordos',
    'combinados',
    'carimbado',
    'burn gauge',
    'copiloto',
  ],
  decision: [
    'decidir',
    'decisao',
    'compra',
    'arena',
    'esfriar',
    'quarentena',
    'vpl',
    '3 caminhos',
  ],
  whatif: [
    'e se',
    'simulador',
    'sandbox',
    'oraculo',
    'what-if',
    'whatif',
    'cenario',
  ],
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
  profileMode?: ProfileMode;
}): CommandLauncherQuickAction[] {
  const isMedical = params.profileMode === 'medical_shift';
  return [
    {
      id: 'omni',
      label: 'Novo lançamento',
      subtitle: isMedical
        ? 'Receita, gasto, parcelado, plantão ou transferência'
        : 'Receita, gasto, parcelado ou transferência',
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
        ...(isMedical ? ['plantao'] : []),
      ],
    },
    {
      id: 'closing_ritual',
      label: 'Ritual do Café',
      subtitle: 'Fecha o mês em 7 passos leves e prepara o próximo',
      badgeText: params.isClosingWindowOpen ? 'Janela Aberta' : 'Prévia',
      highlightOpenWindow: params.isClosingWindowOpen,
      keywords: [
        'ritual do cafe',
        'fechamento',
        'fechamento mensal',
        'fechamento do mes',
        'encerrar mes',
        'virada de ciclo',
        'wrapped',
        'carryover',
        'rollover',
      ],
    },
    {
      id: 'what_if',
      label: 'Simulador "E Se?"',
      subtitle: 'Teste compras, metas ou renda extra sem mexer no saldo real',
      badgeText: 'Sem salvar',
      keywords: [
        'e se',
        'sandbox',
        'simulador',
        'oraculo',
        'decisao',
        'cenario',
        'simular',
        'what-if',
        'whatif',
      ],
    },
    {
      id: 'reconcile_bank',
      label: 'Bater com o banco',
      subtitle: 'Ajuste o saldo para ficar igual ao extrato do banco',
      badgeText: 'Banco',
      disabled: !params.hasBankAccount,
      keywords: [
        'calibrar',
        'saldo real',
        'banco',
        'bater',
        'reconciliacao',
        'reconciliation',
        'rollover',
        'ajuste',
      ],
    },
    {
      id: 'import_statement',
      label: 'Importar extrato',
      subtitle: 'Traga CSV ou OFX com lojas lembradas automaticamente',
      badgeText: 'CSV / OFX',
      keywords: [
        'importar',
        'extrato',
        'csv',
        'ofx',
        'fatura',
        'cadencia',
        'lojas lembradas',
        'learnedmerchants',
        'deduplicacao',
      ],
    },
    {
      id: 'diagnostics_20_laws',
      label: 'Ajustes e checagem',
      subtitle: 'Perfil da casa, visual, backup e testes das contas',
      badgeText: 'Ajustes',
      keywords: [
        'ajustes',
        'configuracoes',
        'saude',
        'diagnostico',
        '20 leis',
        '26 leis',
        'inviolaveis',
        'invariant',
        'runtime invariant audit',
        'testes',
        'integridade',
        'auditoria',
        'backup',
        'perfil',
        'dopamina',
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
    profileMode: params.profileMode,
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
