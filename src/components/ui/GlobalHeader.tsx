import React from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  MonthKey,
  ProfileMode,
  SuperTabId,
  SuperTabViewMode,
  ThemeMode,
  ViewScope,
} from '../../types/finance';
import { JuntoLogo } from './JuntoLogo';
import type { PartnerAvatarSpec } from './PartnerMonogram';

export interface GlobalHeaderProps {
  householdName: string;
  profileMode: ProfileMode;
  partnerA: PartnerAvatarSpec;
  partnerB?: PartnerAvatarSpec;
  activeMonthKey: MonthKey;
  currentMonthKey: MonthKey;
  activeSuperTab: SuperTabId;
  activeSuperTabLabel: string;
  activeSubModuleLabel: string;
  activeViewMode: SuperTabViewMode;
  resolvedTheme: 'obsidian_dark' | 'warm_paper_light';
  isClosingWindowOpen?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  viewScope: ViewScope;
  onChangeViewScope: (scope: ViewScope) => void;
  unreadNotificationsCount?: number;
  onOpenSuperTabHub: (superTab: SuperTabId) => void;
  onOpenSettings: () => void;
  onOpenClosingRitual: () => void;
  onToggleTheme: (nextTheme: ThemeMode) => void;
  onOpenNotifications: () => void;
  onOpenAssistant: () => void;
}

const MONTH_ABBR = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

function formatMonthLabel(monthKey: MonthKey): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number.parseInt(yearStr ?? '', 10);
  const monthIdx = Number.parseInt(monthStr ?? '', 10) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) {
    return monthKey;
  }
  return `${MONTH_ABBR[monthIdx]} ${year}`;
}

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  profileMode,
  partnerA,
  partnerB,
  activeMonthKey,
  currentMonthKey,
  activeSuperTab,
  activeSuperTabLabel,
  activeSubModuleLabel,
  activeViewMode,
  resolvedTheme,
  isClosingWindowOpen = false,
  onPrevMonth,
  onNextMonth,
  viewScope,
  onChangeViewScope,
  unreadNotificationsCount = 0,
  onOpenSuperTabHub,
  onOpenSettings,
  onOpenClosingRitual,
  onToggleTheme,
  onOpenNotifications,
  onOpenAssistant,
}) => {
  const isSolo = profileMode === 'individual_solo';
  const monthLabel = formatMonthLabel(activeMonthKey);
  const temporalHint =
    activeMonthKey < currentMonthKey
      ? 'Passado'
      : activeMonthKey > currentMonthKey
        ? 'Previsto'
        : null;

  const firstNameA =
    partnerA.name.replace(/^dra?\.\s+/i, '').split(' ')[0] ?? 'Parceiro A';
  const firstNameB =
    partnerB?.name.replace(/^dra?\.\s+/i, '').split(' ')[0] ?? 'Parceiro B';

  const scopeOptions: Array<{ value: ViewScope; label: string }> = [
    { value: 'couple', label: 'Casal' },
    { value: 'partnerA', label: firstNameA },
    { value: 'partnerB', label: firstNameB },
  ];

  const nextTheme: ThemeMode =
    resolvedTheme === 'obsidian_dark' ? 'warm_paper_light' : 'obsidian_dark';

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-2.5 sm:px-6 min-h-[62px] flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Esquerda: Mobile/Tablet (< 1024px) mostra marca compacta | Desktop (>= 1024px) mostra apenas Breadcrumb contextual */}
        <div className="flex items-center min-w-0 shrink-0 lg:shrink">
          <button
            type="button"
            onClick={() => onOpenSuperTabHub('cockpit')}
            aria-label="Ir para o Cockpit do Juntô"
            className="lg:hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl px-1 hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
          >
            <JuntoLogo size="sm" iconOnly />
            <span className="hidden min-[420px]:inline font-editorial text-base font-bold text-[var(--text-primary)] tracking-tight">
              Juntô
            </span>
          </button>

          <nav
            aria-label="Localização atual"
            data-testid="desktop-header-breadcrumb"
            className="hidden lg:flex items-center gap-1.5 text-sm min-w-0"
          >
            {activeViewMode === 'settings' ? (
              <span className="font-semibold text-[var(--text-primary)] truncate">
                Ajustes &amp; Saúde do Sistema
              </span>
            ) : activeViewMode === 'hub' ? (
              <>
                <span className="font-bold text-[var(--text-primary)]">
                  {activeSuperTabLabel}
                </span>
                <span className="text-[var(--text-secondary)]">·</span>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Visão da Área
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenSuperTabHub(activeSuperTab)}
                  className="font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {activeSuperTabLabel}
                </button>
                <span className="text-[var(--text-secondary)]">/</span>
                <span className="font-bold text-[var(--text-primary)] truncate">
                  {activeSubModuleLabel}
                </span>
              </>
            )}
          </nav>
        </div>

        {/* Centro: Seletor Temporal (< Dez 2026 >) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-0.5">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Mês anterior"
              className="min-h-[40px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-1 sm:px-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap select-none">
              {monthLabel}
            </span>

            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Próximo mês"
              className="min-h-[40px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {temporalHint && (
            <span className="hidden md:inline text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
              · {temporalHint}
            </span>
          )}
        </div>

        {/* Direita: Escopo (Desktop/Tablet) + Selo Café (Tablet se janela aberta) + Tema + Sino + Engrenagem Mobile + Copiloto */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {!isSolo && (
            <div
              role="group"
              aria-label="Escopo de visualização"
              className="hidden md:inline-flex items-center p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
            >
              {scopeOptions.map((opt) => {
                const isActive = viewScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeViewScope(opt.value)}
                    aria-pressed={isActive}
                    className={`min-h-[32px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Selo Discreto Ritual do Café em Tablet se janela aberta */}
          {isClosingWindowOpen && (
            <button
              type="button"
              onClick={onOpenClosingRitual}
              className="hidden sm:inline-flex lg:hidden min-h-[40px] px-2.5 items-center gap-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#047857] dark:text-[#34D399] whitespace-nowrap cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Café</span>
            </button>
          )}

          {/* Alternador de Tema */}
          <button
            type="button"
            onClick={() => onToggleTheme(nextTheme)}
            data-testid="header-theme-toggle-btn"
            aria-label={
              resolvedTheme === 'obsidian_dark'
                ? 'Alternar para Warm Paper Light'
                : 'Alternar para Obsidian Dark'
            }
            className="min-h-[44px] min-w-[40px] sm:min-w-[44px] inline-flex items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer shrink-0"
          >
            {resolvedTheme === 'obsidian_dark' ? (
              <Sun className="w-4 h-4 text-[var(--text-marigold)]" />
            ) : (
              <Moon className="w-4 h-4 text-[#4B6BFB]" />
            )}
          </button>

          {/* Sino de Notificações */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={
              unreadNotificationsCount > 0
                ? `Notificações (${unreadNotificationsCount} não lidas)`
                : 'Notificações'
            }
            className="relative min-h-[44px] min-w-[40px] sm:min-w-[44px] inline-flex items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--pop-coral)] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Botão Engrenagem Mobile/Tablet -> Ajustes & Saúde */}
          <button
            type="button"
            onClick={onOpenSettings}
            data-testid="mobile-settings-btn"
            aria-label="Abrir Ajustes e Saúde do Sistema"
            className={`lg:hidden min-h-[44px] min-w-[40px] sm:min-w-[44px] inline-flex items-center justify-center rounded-full border transition-colors cursor-pointer shrink-0 ${
              activeViewMode === 'settings'
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Gatilho Copiloto IA */}
          <button
            type="button"
            onClick={onOpenAssistant}
            aria-label="Abrir Copiloto Juntô"
            className="min-h-[44px] min-w-[40px] sm:min-w-[44px] sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--pop-pink)] text-[#141518] font-semibold text-xs whitespace-nowrap shrink-0 hover:brightness-105 active:scale-95 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Copiloto</span>
          </button>
        </div>
      </div>

      {/* Linha compacta mobile: Escopo + Ritual do Café (se aberto) */}
      {(!isSolo || isClosingWindowOpen) && (
        <div className="md:hidden px-3 pb-2.5 flex items-center justify-between gap-2">
          {!isSolo ? (
            <div
              role="group"
              aria-label="Escopo de visualização"
              className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex-1 max-w-xs"
            >
              {scopeOptions.map((opt) => {
                const isActive = viewScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeViewScope(opt.value)}
                    aria-pressed={isActive}
                    className={`flex-1 min-h-[34px] px-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {temporalHint && (
              <span className="text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                {temporalHint}
              </span>
            )}
            {isClosingWindowOpen && (
              <button
                type="button"
                onClick={onOpenClosingRitual}
                className="sm:hidden min-h-[32px] px-2.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#047857] dark:text-[#34D399] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Coffee className="w-3 h-3" />
                <span>Café aberto</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
