import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  CalendarDays,
  ChevronRight,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  Gauge,
  LayoutGrid,
  LineChart,
  PieChart,
  Plus,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  Vault,
  X,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import {
  filterCommandLauncherItems,
  type CommandLauncherModuleMatch,
  type CommandLauncherQuickAction,
  type QuickActionId,
} from '../../domain/commandLauncherSearch';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import type { SubModuleId, SuperTabId } from '../../types/finance';

type BentoVisualTheme = {
  borderClass: string;
  headerBgClass: string;
  accentTextClass: string;
  chipBorderClass: string;
  dotColorHex: string;
};

const SUPER_TAB_BENTO_THEME: Record<SuperTabId, BentoVisualTheme> = {
  cockpit: {
    borderClass: 'border-[#10B981]/30 hover:border-[#10B981]/55',
    headerBgClass: 'bg-[#10B981]/10',
    accentTextClass: 'text-[#047857] dark:text-[#34D399]',
    chipBorderClass: 'hover:border-[#10B981]/50',
    dotColorHex: '#10B981',
  },
  operations: {
    borderClass: 'border-[#4B6BFB]/30 hover:border-[#4B6BFB]/55',
    headerBgClass: 'bg-[#4B6BFB]/10',
    accentTextClass: 'text-[#3B55E6] dark:text-[#7C95FF]',
    chipBorderClass: 'hover:border-[#4B6BFB]/50',
    dotColorHex: '#4B6BFB',
  },
  wealth: {
    borderClass: 'border-[#F9C846]/35 hover:border-[#F9C846]/65',
    headerBgClass: 'bg-[#F9C846]/12',
    accentTextClass: 'text-[#B45309] dark:text-[#F9C846]',
    chipBorderClass: 'hover:border-[#F9C846]/55',
    dotColorHex: '#F9C846',
  },
  strategy: {
    borderClass: 'border-[#8B5CF6]/30 hover:border-[#8B5CF6]/55',
    headerBgClass: 'bg-[#8B5CF6]/10',
    accentTextClass: 'text-[#6D28D9] dark:text-[#A78BFA]',
    chipBorderClass: 'hover:border-[#8B5CF6]/50',
    dotColorHex: '#8B5CF6',
  },
};

const SUPER_TAB_ORDER: readonly SuperTabId[] = [
  'cockpit',
  'operations',
  'wealth',
  'strategy',
];

function renderIconByName(iconName: string, className: string) {
  switch (iconName) {
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'Gauge':
      return <Gauge className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Stethoscope':
      return <Stethoscope className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'ArrowLeftRight':
      return <ArrowLeftRight className={className} />;
    case 'PieChart':
      return <PieChart className={className} />;
    case 'Vault':
      return <Vault className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'TrendingUp':
      return <TrendingUp className={className} />;
    case 'CalendarDays':
      return <CalendarDays className={className} />;
    case 'LineChart':
      return <LineChart className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'SlidersHorizontal':
      return <SlidersHorizontal className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'FlaskConical':
      return <FlaskConical className={className} />;
    default:
      return <LayoutGrid className={className} />;
  }
}

function renderQuickActionIcon(actionId: QuickActionId, className: string) {
  switch (actionId) {
    case 'omni':
      return <Plus className={className} />;
    case 'closing_ritual':
      return <Sparkles className={className} />;
    case 'what_if':
      return <FlaskConical className={className} />;
    case 'reconcile_bank':
      return <Scale className={className} />;
    case 'import_statement':
      return <FileSpreadsheet className={className} />;
    case 'diagnostics_20_laws':
      return <Activity className={className} />;
  }
}

type FlatNavEntry =
  | { kind: 'action'; action: CommandLauncherQuickAction }
  | { kind: 'module'; match: CommandLauncherModuleMatch };

export const CommandLauncherModal: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    isCommandLauncherOpen,
    setCommandLauncherOpen,
    navigateToModule,
    openSettingsPanel,
    openOmni,
    setClosingRitualOpen,
    setWhatIfDrawerOpen,
    setReconcilingAccountId,
    setImportOpen,
  } = useFinanceUI();

  const { shouldRender, isClosing } = useAnimatedPresence(
    isCommandLauncherOpen,
    220,
  );

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const profileMode = state.household.profileMode;
  const isClosingWindowOpen = snapshot.closingEligibility.isWindowOpen;
  const primaryAccountId =
    state.accounts.find((acc) => !acc.isVaultAccount)?.id ??
    state.accounts[0]?.id ??
    null;

  const filtered = useMemo(
    () =>
      filterCommandLauncherItems({
        microenvironments: snapshot.microenvironments,
        profileMode,
        query,
        isClosingWindowOpen,
        hasBankAccount: primaryAccountId !== null,
      }),
    [
      snapshot.microenvironments,
      profileMode,
      query,
      isClosingWindowOpen,
      primaryAccountId,
    ],
  );

  const flatEntries = useMemo<FlatNavEntry[]>(() => {
    const list: FlatNavEntry[] = [];
    for (const action of filtered.actions) {
      if (!action.disabled) {
        list.push({ kind: 'action', action });
      }
    }
    for (const match of filtered.modules) {
      list.push({ kind: 'module', match });
    }
    return list;
  }, [filtered.actions, filtered.modules]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, isCommandLauncherOpen]);

  useEffect(() => {
    if (!isCommandLauncherOpen) {
      setQuery('');
      return;
    }
    if (typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      if (window.innerWidth >= 768) {
        inputRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isCommandLauncherOpen]);

  const handleClose = useCallback(() => {
    setCommandLauncherOpen(false);
  }, [setCommandLauncherOpen]);

  const executeQuickAction = useCallback(
    (actionId: QuickActionId) => {
      switch (actionId) {
        case 'omni':
          setCommandLauncherOpen(false);
          openOmni();
          break;
        case 'closing_ritual':
          setCommandLauncherOpen(false);
          setClosingRitualOpen(true);
          break;
        case 'what_if':
          setCommandLauncherOpen(false);
          setWhatIfDrawerOpen(true);
          break;
        case 'reconcile_bank':
          setCommandLauncherOpen(false);
          setReconcilingAccountId(primaryAccountId);
          break;
        case 'import_statement':
          navigateToModule('operations', 'ledger');
          setImportOpen(true);
          break;
        case 'diagnostics_20_laws':
          openSettingsPanel();
          break;
      }
    },
    [
      navigateToModule,
      openOmni,
      openSettingsPanel,
      primaryAccountId,
      setClosingRitualOpen,
      setCommandLauncherOpen,
      setImportOpen,
      setReconcilingAccountId,
      setWhatIfDrawerOpen,
    ],
  );

  const handleSelectModule = useCallback(
    (superTab: SuperTabId, subModule?: SubModuleId) => {
      navigateToModule(superTab, subModule);
    },
    [navigateToModule],
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatEntries.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatEntries.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex(
        (prev) => (prev - 1 + flatEntries.length) % flatEntries.length,
      );
      return;
    }
    if (event.key === 'Enter') {
      const current = flatEntries[selectedIndex];
      if (!current) return;
      event.preventDefault();
      if (current.kind === 'action') {
        executeQuickAction(current.action.id);
      } else {
        handleSelectModule(current.match.superTab, current.match.subModule.id);
      }
    }
  };

  if (!shouldRender) {
    return null;
  }

  const isSearching = query.trim().length > 0;
  const activeFlatEntry = flatEntries[selectedIndex];

  return (
    <div
      role="presentation"
      onClick={handleClose}
      className={`fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 bg-black/55 ${
        isClosing ? 'junto-backdrop-exit' : 'junto-backdrop-enter'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Launcher do Juntô"
        data-testid="command-launcher-modal"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[58rem] max-h-[92vh] overflow-hidden rounded-[1.75rem] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl flex flex-col ${
          isClosing ? 'junto-modal-spring-exit' : 'junto-modal-spring-enter'
        }`}
      >
        {/* Cabeçalho & Barra de Busca Semântica */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-3">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              data-testid="command-launcher-search-input"
              placeholder="Buscar módulos, ações, cartões, escudo, plantões ou fechamento..."
              aria-label="Buscar no Command Launcher"
              className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--pop-cobalt)] dark:focus:border-[var(--pop-lime)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
            <kbd className="px-2 py-1 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-mono">
              ↑↓
            </kbd>
            <kbd className="px-2 py-1 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-mono">
              Enter
            </kbd>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar Command Launcher"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 space-y-4">
          {/* Seção 1: Ações Rápidas (1-Clique) */}
          {filtered.actions.length > 0 && (
            <section aria-label="Ações rápidas do Juntô" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Ações Rápidas
                </h2>
                <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                  {filtered.actions.length}{' '}
                  {filtered.actions.length === 1 ? 'ação' : 'ações'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filtered.actions.map((action) => {
                  const isHighlighted =
                    activeFlatEntry?.kind === 'action' &&
                    activeFlatEntry.action.id === action.id;
                  return (
                    <button
                      key={action.id}
                      type="button"
                      disabled={action.disabled}
                      onClick={() => executeQuickAction(action.id)}
                      data-testid={`launcher-action-${action.id}`}
                      className={`junto-bento-press min-h-[50px] p-2.5 rounded-2xl border text-left flex items-start gap-2.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isHighlighted
                          ? 'bg-[var(--bg-surface-elevated)] border-[var(--pop-cobalt)] dark:border-[var(--pop-lime)]'
                          : 'bg-[var(--bg-surface-elevated)]/70 border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-elevated)]'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-primary)]">
                        {renderQuickActionIcon(action.id, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-bold leading-snug text-[var(--text-primary)]">
                            {action.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                              action.highlightOpenWindow
                                ? 'bg-[#10B981]/18 text-[#047857] dark:text-[#34D399] border border-[#10B981]/40'
                                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                            }`}
                          >
                            {action.badgeText}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-[var(--text-secondary)] line-clamp-2">
                          {action.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Seção 2: Grade Bento Colorido 2x2 (quando busca vazia) */}
          {!isSearching ? (
            <section
              aria-label="Microambientes do Juntô"
              data-testid="command-launcher-bento-grid"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Ecossistema em 4 Super-Abas
                </h2>
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  1 clique para saltar ao módulo
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SUPER_TAB_ORDER.map((superTab) => {
                  const group = snapshot.microenvironments[superTab];
                  const theme = SUPER_TAB_BENTO_THEME[superTab];
                  const isCurrentSuperTab = activeSuperTab === superTab;
                  const visibleSubs = group.subModules.filter(
                    (sub) =>
                      !sub.hidden &&
                      (sub.id !== 'shifts' || profileMode === 'medical_shift'),
                  );

                  return (
                    <div
                      key={superTab}
                      data-testid={`launcher-bento-${superTab}`}
                      className={`rounded-3xl border bg-[var(--bg-surface-elevated)]/60 overflow-hidden transition-colors ${theme.borderClass} ${
                        isCurrentSuperTab ? 'ring-1 ring-[var(--border-strong)]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectModule(superTab)}
                        className={`w-full px-3.5 py-2.5 ${theme.headerBgClass} border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-left cursor-pointer hover:brightness-105 transition-all`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 ${theme.accentTextClass}`}
                          >
                            {renderIconByName(group.iconName, 'w-4 h-4')}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                                {group.label}
                              </span>
                              {isCurrentSuperTab && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap">
                                  Ativo agora
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              {group.subtitle}
                            </p>
                          </div>
                        </div>

                        <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                      </button>

                      <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {visibleSubs.map((sub) => {
                          const isCurrentSub =
                            isCurrentSuperTab && activeSubModule === sub.id;
                          const isKeyboardFocused =
                            activeFlatEntry?.kind === 'module' &&
                            activeFlatEntry.match.subModule.id === sub.id;

                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() =>
                                handleSelectModule(superTab, sub.id)
                              }
                              data-testid={`launcher-submodule-${sub.id}`}
                              className={`junto-bento-press min-h-[48px] px-2.5 py-2 rounded-2xl border text-left flex flex-col justify-between gap-1 bg-[var(--bg-surface)] transition-colors cursor-pointer ${theme.chipBorderClass} ${
                                isKeyboardFocused
                                  ? 'border-[var(--pop-cobalt)] dark:border-[var(--pop-lime)]'
                                  : isCurrentSub
                                    ? 'border-[var(--border-strong)]'
                                    : 'border-[var(--border-subtle)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <span className={theme.accentTextClass}>
                                    {renderIconByName(
                                      sub.iconName,
                                      'w-3.5 h-3.5 shrink-0',
                                    )}
                                  </span>
                                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                    {sub.label}
                                  </span>
                                </span>
                                {isCurrentSub && (
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: theme.dotColorHex }}
                                    aria-label="Sub-módulo ativo"
                                  />
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold tabular-nums text-[var(--text-secondary)] truncate">
                                  {sub.badgeText}
                                </span>
                                <span className="text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">
                                  Abrir
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            /* Resultados filtrados da busca */
            <section aria-label="Módulos encontrados" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Módulos Correspondentes
                </h2>
                <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                  {filtered.modules.length}{' '}
                  {filtered.modules.length === 1 ? 'resultado' : 'resultados'}
                </span>
              </div>

              {filtered.modules.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filtered.modules.map((match) => {
                    const theme = SUPER_TAB_BENTO_THEME[match.superTab];
                    const isKeyboardFocused =
                      activeFlatEntry?.kind === 'module' &&
                      activeFlatEntry.match.subModule.id === match.subModule.id;
                    return (
                      <button
                        key={match.subModule.id}
                        type="button"
                        onClick={() =>
                          handleSelectModule(match.superTab, match.subModule.id)
                        }
                        data-testid={`launcher-search-result-${match.subModule.id}`}
                        className={`junto-bento-press min-h-[58px] p-3 rounded-2xl border text-left flex items-center justify-between gap-3 bg-[var(--bg-surface-elevated)]/75 transition-colors cursor-pointer ${
                          isKeyboardFocused
                            ? 'border-[var(--pop-cobalt)] dark:border-[var(--pop-lime)]'
                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 ${theme.accentTextClass}`}
                          >
                            {renderIconByName(
                              match.subModule.iconName,
                              'w-4 h-4',
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {match.subModule.label}
                              </span>
                              <span className="text-[10px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                                · {match.superTabLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              {match.subModule.description}
                            </p>
                          </div>
                        </div>

                        <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap shrink-0">
                          {match.subModule.badgeText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : filtered.actions.length === 0 ? (
                <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Nenhum módulo ou ação encontrado para &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Tente buscar por cartões, escudo, plantões, orçamento,
                    fechamento ou saldo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    Limpar busca
                  </button>
                </div>
              ) : null}
            </section>
          )}
        </div>

        {/* Rodapé discreto */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            Juntô · Navegação instantânea por intenção
          </span>
          <span className="font-mono">
            ⌘K / Ctrl+K para alternar · Esc para fechar
          </span>
        </div>
      </div>
    </div>
  );
};
