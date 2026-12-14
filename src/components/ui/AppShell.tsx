import React, { useEffect, useState } from 'react';
import type { MonthKey, ProfileMode, ThemeMode, ViewScope } from '../../types/finance';
import { FloatingPillDock, type NavDestination } from './FloatingPillDock';
import { GlobalHeader } from './GlobalHeader';
import type { PartnerAvatarSpec } from './PartnerMonogram';

export interface AppShellProps {
  householdName: string;
  profileMode: ProfileMode;
  themeMode: ThemeMode;
  activeDestination: NavDestination;
  activeMonthKey: MonthKey;
  currentMonthKey: MonthKey;
  viewScope: ViewScope;
  partnerA: PartnerAvatarSpec;
  partnerB?: PartnerAvatarSpec;
  unreadNotificationsCount?: number;
  onNavigate: (destination: NavDestination) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onChangeViewScope: (scope: ViewScope) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeProfileMode: (mode: ProfileMode) => void;
  onOpenOmniInput: () => void;
  onOpenNotifications: () => void;
  onOpenAssistant: () => void;
  children: React.ReactNode;
}

const PROFILE_MODE_OPTIONS: Array<{ value: ProfileMode; label: string }> = [
  { value: 'couple_standard', label: 'Casal Padrão' },
  { value: 'medical_shift', label: 'Médico Plantonista' },
  { value: 'college_mode', label: 'Modo Faculdade' },
  { value: 'individual_solo', label: 'Individual Solo' },
];

export const AppShell: React.FC<AppShellProps> = ({
  householdName,
  profileMode,
  themeMode,
  activeDestination,
  activeMonthKey,
  currentMonthKey,
  viewScope,
  partnerA,
  partnerB,
  unreadNotificationsCount = 0,
  onNavigate,
  onPrevMonth,
  onNextMonth,
  onChangeViewScope,
  onChangeTheme,
  onChangeProfileMode,
  onOpenOmniInput,
  onOpenNotifications,
  onOpenAssistant,
  children,
}) => {
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const resolvedTheme: 'obsidian_dark' | 'warm_paper_light' =
    themeMode === 'system'
      ? systemPrefersDark
        ? 'obsidian_dark'
        : 'warm_paper_light'
      : themeMode;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolvedTheme);
    }
  }, [resolvedTheme]);

  return (
    <div
      data-theme={resolvedTheme}
      className="junto-canvas min-h-screen font-ui text-[var(--text-primary)]"
    >
      <FloatingPillDock
        activeDestination={activeDestination}
        profileMode={profileMode}
        resolvedTheme={resolvedTheme}
        onNavigate={onNavigate}
        onOpenOmniInput={onOpenOmniInput}
        onToggleTheme={onChangeTheme}
      />

      <div className="lg:pl-64 min-h-screen flex flex-col">
        <GlobalHeader
          householdName={householdName}
          profileMode={profileMode}
          partnerA={partnerA}
          partnerB={partnerB}
          activeMonthKey={activeMonthKey}
          currentMonthKey={currentMonthKey}
          onPrevMonth={onPrevMonth}
          onNextMonth={onNextMonth}
          viewScope={viewScope}
          onChangeViewScope={onChangeViewScope}
          unreadNotificationsCount={unreadNotificationsCount}
          onOpenCoupleHub={() => onNavigate('couple_hub')}
          onOpenNotifications={onOpenNotifications}
          onOpenAssistant={onOpenAssistant}
        />

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-28 lg:pb-10 space-y-5">
          {/* Estúdio de Preview (Etapa 03) */}
          <section
            aria-label="Estúdio de Preview (Etapa 03)"
            className="bento-card p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <span className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                Estúdio de Preview (Etapa 03)
              </span>
              <div
                role="group"
                aria-label="Selecionar tema"
                className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] self-start"
              >
                <button
                  type="button"
                  onClick={() => onChangeTheme('obsidian_dark')}
                  aria-pressed={resolvedTheme === 'obsidian_dark'}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    resolvedTheme === 'obsidian_dark'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Obsidian Dark
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('warm_paper_light')}
                  aria-pressed={resolvedTheme === 'warm_paper_light'}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    resolvedTheme === 'warm_paper_light'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Warm Paper Light
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Selecionar modo de perfil"
              className="flex flex-wrap items-center gap-1.5"
            >
              {PROFILE_MODE_OPTIONS.map((opt) => {
                const active = profileMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeProfileMode(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--pop-cobalt)] text-white'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {children}
        </main>
      </div>
    </div>
  );
};
