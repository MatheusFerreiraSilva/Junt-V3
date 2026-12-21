export interface ChunkFallbackCopy {
  title: string;
  description: string;
  primaryActionLabel: string;
  secondaryActionLabel: string;
  tone: 'offline' | 'update';
}

export interface LiveAnnouncementInput {
  action: 'loading' | 'loaded' | 'opened' | 'closed' | 'saved' | 'error';
  contextLabel: string;
  status?: string;
}

export type LazyModuleKind = 'screen' | 'modal' | 'drawer';

export interface LazyModuleMeta {
  id: string;
  label: string;
  kind: LazyModuleKind;
  offlineNote: string;
  preloadPriority: 'high' | 'medium' | 'low';
}

/**
 * Lista canônica de telas, modais e drawers sob demanda (React.lazy + Suspense).
 * Mantém metadados puros sem importar componentes React neste módulo.
 */
export const LAZY_MODULE_REGISTRY: readonly LazyModuleMeta[] = [
  {
    id: 'flow_hub',
    label: 'Fluxo e Extrato',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'high',
  },
  {
    id: 'credit_screen',
    label: 'Cartões e Parcelas',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'medium',
  },
  {
    id: 'wealth_screen',
    label: 'Patrimônio e 3 Potes',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'high',
  },
  {
    id: 'fire_freedom',
    label: 'Liberdade',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'medium',
  },
  {
    id: 'fire_portfolio',
    label: 'Carteira',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'medium',
  },
  {
    id: 'couple_hub',
    label: 'Casal e Decisões',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'medium',
  },
  {
    id: 'medical_career',
    label: 'Carreira Médica',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'low',
  },
  {
    id: 'settings_screen',
    label: 'Ajustes e Saúde',
    kind: 'screen',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'medium',
  },
  {
    id: 'omni_input_drawer',
    label: 'Novo Lançamento',
    kind: 'drawer',
    offlineNote: 'Abre instantaneamente após o primeiro carregamento.',
    preloadPriority: 'high',
  },
  {
    id: 'statement_import_modal',
    label: 'Importar Extrato',
    kind: 'modal',
    offlineNote: 'Precisa carregar uma vez antes de usar offline.',
    preloadPriority: 'low',
  },
  {
    id: 'command_launcher_modal',
    label: 'Busca Rápida',
    kind: 'modal',
    offlineNote: 'Disponível offline após o primeiro uso.',
    preloadPriority: 'high',
  },
  {
    id: 'onboarding_wizard_modal',
    label: 'Configuração Inicial',
    kind: 'modal',
    offlineNote: 'Experiência rápida em 3 passos.',
    preloadPriority: 'medium',
  },
  {
    id: 'gemini_advisor_drawer',
    label: 'Copiloto Juntô',
    kind: 'drawer',
    offlineNote: 'Funciona com cálculos locais mesmo sem internet.',
    preloadPriority: 'medium',
  },
  {
    id: 'coffee_ritual_modal',
    label: 'Ritual do Café',
    kind: 'modal',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'low',
  },
  {
    id: 'cinema_room_drawer',
    label: 'Sala de Cinema',
    kind: 'drawer',
    offlineNote: 'Disponível offline após a primeira abertura.',
    preloadPriority: 'low',
  },
  {
    id: 'cinema_cutscene_overlay',
    label: 'Conquista em Tela Cheia',
    kind: 'modal',
    offlineNote: 'Carregada apenas em grandes marcos.',
    preloadPriority: 'low',
  },
  {
    id: 'system_diagnostics_modal',
    label: 'Diagnóstico do App',
    kind: 'modal',
    offlineNote: 'Carregado apenas quando solicitado em Ajustes.',
    preloadPriority: 'low',
  },
] as const;

const CHUNK_ERROR_PATTERNS = [
  /chunkloaderror/i,
  /loading chunk\s+[\w-]+/i,
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /load failed.*assets\//i,
];

/**
 * Reconhece falhas de carregamento de chunks dinâmicos em Chrome, Firefox e Safari
 * sem confundir com erros comuns de lógica (ex.: TypeError de propriedade indefinida).
 */
export function isDynamicImportChunkError(err: unknown): boolean {
  if (!err) return false;
  const name =
    typeof err === 'object' && 'name' in err && typeof (err as { name: unknown }).name === 'string'
      ? (err as { name: string }).name
      : '';
  const message =
    typeof err === 'string'
      ? err
      : typeof err === 'object' &&
          'message' in err &&
          typeof (err as { message: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';

  if (CHUNK_ERROR_PATTERNS.some((re) => re.test(name))) return true;
  if (CHUNK_ERROR_PATTERNS.some((re) => re.test(message))) return true;
  return false;
}

export function getChunkFallbackCopy(isOffline: boolean): ChunkFallbackCopy {
  if (isOffline) {
    return {
      title: 'Este painel precisa de internet na primeira abertura',
      description:
        'Você está sem conexão agora. Seus dados continuam salvos neste aparelho — conecte-se para abrir este painel ou volte ao início.',
      primaryActionLabel: 'Recarregar com segurança',
      secondaryActionLabel: 'Voltar ao início',
      tone: 'offline',
    };
  }

  return {
    title: 'O Juntô recebeu uma atualização',
    description:
      'Este painel precisa recarregar o aplicativo para buscar a versão mais recente. Seus registros seguem protegidos neste aparelho.',
    primaryActionLabel: 'Recarregar com segurança',
    secondaryActionLabel: 'Voltar ao início',
    tone: 'update',
  };
}

export function getNextRovingIndex(
  currentIndex: number,
  key: string,
  total: number,
  loop = true,
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeTotal = Math.floor(total);
  const safeCurrent =
    Number.isFinite(currentIndex) && currentIndex >= 0
      ? Math.min(safeTotal - 1, Math.floor(currentIndex))
      : 0;

  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return safeTotal - 1;
    case 'ArrowRight':
    case 'ArrowDown': {
      const next = safeCurrent + 1;
      if (next >= safeTotal) return loop ? 0 : safeTotal - 1;
      return next;
    }
    case 'ArrowLeft':
    case 'ArrowUp': {
      const prev = safeCurrent - 1;
      if (prev < 0) return loop ? safeTotal - 1 : 0;
      return prev;
    }
    default:
      return safeCurrent;
  }
}

export function buildLiveAnnouncement({
  action,
  contextLabel,
  status,
}: LiveAnnouncementInput): string {
  const cleanLabel = contextLabel.trim() || 'painel';
  const suffix = status?.trim() ? ` — ${status.trim()}` : '';

  switch (action) {
    case 'loading':
      return `Carregando ${cleanLabel}...${suffix}`;
    case 'loaded':
      return `${cleanLabel} pronto${suffix}`;
    case 'opened':
      return `${cleanLabel} aberto${suffix}`;
    case 'closed':
      return `${cleanLabel} fechado${suffix}`;
    case 'saved':
      return `${cleanLabel} salvo${suffix}`;
    case 'error':
      return `Não foi possível abrir ${cleanLabel}${suffix}`;
  }
}

export function shouldReduceMotionFromMedia(
  mediaMatches: boolean,
  appPref: 'system' | 'reduce' | 'full' = 'system',
): boolean {
  // Preferência explícita do sistema sempre tem precedência de acessibilidade
  if (mediaMatches) return true;
  if (appPref === 'reduce') return true;
  return false;
}
