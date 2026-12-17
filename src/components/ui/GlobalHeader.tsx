import React from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Search,
  Sparkles,
} from 'lucide-react';
import type { MonthKey, ProfileMode, ViewScope } from '../../types/finance';
import { PartnerMonogram, type PartnerAvatarSpec } from './PartnerMonogram';

export interface GlobalHeaderProps {
  householdName: string;
  profileMode: ProfileMode;
  partnerA: PartnerAvatarSpec;
  partnerB?: PartnerAvatarSpec;
  activeMonthKey: MonthKey;
  currentMonthKey: MonthKey;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  viewScope: ViewScope;
  onChangeViewScope: (scope: ViewScope) => void;
  unreadNotificationsCount?: number;
  onOpenCoupleHub: () => void;
  onOpenCommandLauncher?: () => void;
  onOpenNotifications: () => void;
  onOpenAssistant: () => void;
  onOpenShortcuts?: () => void;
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
  householdName,
  profileMode,
  partnerA,
  partnerB,
  activeMonthKey,
  currentMonthKey,
  onPrevMonth,
  onNextMonth,
  viewScope,
  onChangeViewScope,
  unreadNotificationsCount = 0,
  onOpenCoupleHub,
  onOpenCommandLauncher,
  onOpenNotifications,
  onOpenAssistant,
  onOpenShortcuts,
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

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-2.5 sm:px-6 min-h-[64px] flex items-center justify-between gap-1 sm:gap-4">
        {/* Esquerda: Avatar Duplo ou Solo -> Hub do Casal & Ajustes */}
        <button
          type="button"
          onClick={onOpenCoupleHub}
          aria-label={
            isSolo
              ? `Abrir Meu Espaço e Ajustes (${partnerA.name})`
              : `Abrir Hub do Casal e Ajustes (${householdName})`
          }
          className="group inline-flex items-center gap-2 sm:gap-2.5 min-h-[44px] pr-0 sm:pr-2 rounded-2xl hover:bg-[var(--bg-surface-elevated)] transition-colors text-left shrink-0 cursor-pointer"
        >
          <PartnerMonogram
            {...partnerA}
            partnerB={isSolo ? undefined : partnerB}
            size="sm"
          />
          <span className="hidden sm:inline-block text-sm font-semibold text-[var(--text-primary)] truncate max-w-[140px] whitespace-nowrap">
            {isSolo ? partnerA.name : householdName}
          </span>
        </button>

        {/* Centro: Seletor Temporal (MonthSelector) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-0.5">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Mês anterior"
              className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-1.5 sm:px-3 text-xs sm:text-sm font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap select-none">
              {monthLabel}
            </span>

            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Próximo mês"
              className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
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

        {/* Direita: Seletor de Escopo + Atalhos (Desktop) + Sino + Assistente IA */}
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

          {onOpenCommandLauncher && (
            <button
              type="button"
              onClick={onOpenCommandLauncher}
              data-testid="open-command-launcher-btn"
              aria-label="Explorar módulos e ações rápidas (⌘K)"
              className="min-h-[44px] min-w-[44px] sm:min-w-0 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden sm:inline">Explorar</span>
              <kbd className="hidden md:inline px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[10px] font-mono font-bold">
                ⌘K
              </kbd>
            </button>
          )}

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Abrir guia de atalhos de teclado"
              className="hidden lg:inline-flex min-h-[44px] px-3 items-center justify-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>Atalhos</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[10px] font-mono font-bold">
                ?
              </kbd>
            </button>
          )}

          {/* Sino de Notificações */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={
              unreadNotificationsCount > 0
                ? `Notificações (${unreadNotificationsCount} não lidas)`
                : 'Notificações'
            }
            className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--pop-coral)] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Gatilho Assistente IA */}
          <button
            type="button"
            onClick={onOpenAssistant}
            aria-label="Abrir Assistente Juntô"
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--pop-pink)] text-[#141518] font-semibold text-xs whitespace-nowrap shrink-0 hover:brightness-105 active:scale-95 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Copiloto IA</span>
          </button>
        </div>
      </div>

      {/* Linha compacta mobile para escopo quando não for individual_solo */}
      {!isSolo && (
        <div className="md:hidden px-4 pb-2.5 flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Escopo de visualização"
            className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] w-full max-w-xs"
          >
            {scopeOptions.map((opt) => {
              const isActive = viewScope === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeViewScope(opt.value)}
                  aria-pressed={isActive}
                  className={`flex-1 min-h-[36px] px-2.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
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

          {temporalHint && (
            <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
              {temporalHint}
            </span>
          )}
        </div>
      )}
    </header>
  );
};
