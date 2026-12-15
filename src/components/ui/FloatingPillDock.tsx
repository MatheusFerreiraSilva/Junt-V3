import React from 'react';
import {
  ArrowLeftRight,
  CreditCard,
  Keyboard,
  LayoutGrid,
  Moon,
  Plus,
  ShieldCheck,
  Stethoscope,
  Sun,
  User,
  Users,
} from 'lucide-react';
import type { ProfileMode, ThemeMode } from '../../types/finance';
import { JuntoLogo } from './JuntoLogo';

export type NavDestination =
  | 'cockpit'
  | 'flow'
  | 'credit'
  | 'wealth_medical'
  | 'couple_hub';

export interface FloatingPillDockProps {
  activeDestination: NavDestination;
  profileMode: ProfileMode;
  resolvedTheme: 'obsidian_dark' | 'warm_paper_light';
  shieldedMonths?: number;
  isShieldFloorBreached?: boolean;
  onNavigate: (destination: NavDestination) => void;
  onOpenOmniInput: () => void;
  onToggleTheme: (nextTheme: ThemeMode) => void;
  onOpenShortcuts?: () => void;
}

const PROFILE_BADGE_LABEL: Record<ProfileMode, string> = {
  couple_standard: 'Casal Padrão',
  medical_shift: 'Casal Médico',
  college_mode: 'Modo Faculdade',
  individual_solo: 'Individual Solo',
};

export const FloatingPillDock: React.FC<FloatingPillDockProps> = ({
  activeDestination,
  profileMode,
  resolvedTheme,
  shieldedMonths = 0,
  isShieldFloorBreached = false,
  onNavigate,
  onOpenOmniInput,
  onToggleTheme,
  onOpenShortcuts,
}) => {
  const isMedical = profileMode === 'medical_shift';
  const isSolo = profileMode === 'individual_solo';

  const fourthLabel = isMedical ? 'Plantões & Potes' : 'Patrimônio';
  const FourthIcon = isMedical ? Stethoscope : ShieldCheck;

  const dockItems: Array<{
    id: Exclude<NavDestination, 'couple_hub'>;
    label: string;
    mobileLabel: string;
    shortcutKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'cockpit',
      label: 'Cockpit',
      mobileLabel: 'Cockpit',
      shortcutKey: '1',
      icon: LayoutGrid,
    },
    {
      id: 'flow',
      label: 'Fluxo',
      mobileLabel: 'Fluxo',
      shortcutKey: '2',
      icon: ArrowLeftRight,
    },
    {
      id: 'credit',
      label: 'Crédito',
      mobileLabel: 'Crédito',
      shortcutKey: '3',
      icon: CreditCard,
    },
    {
      id: 'wealth_medical',
      label: fourthLabel,
      mobileLabel: isMedical ? 'Plantões' : 'Potes',
      shortcutKey: '4',
      icon: FourthIcon,
    },
  ];

  const leftItems = dockItems.slice(0, 2);
  const rightItems = dockItems.slice(2, 4);

  return (
    <>
      {/* 1. Desktop (>= 1024px): Sidebar Arquitetural Esquerda Sólida */}
      <aside
        aria-label="Navegação principal"
        className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5"
      >
        <div className="space-y-5">
          <div className="px-2 flex items-center justify-between gap-2">
            <JuntoLogo size="md" />
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
              {PROFILE_BADGE_LABEL[profileMode]}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenOmniInput}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--pop-lime)] text-[#141518] font-bold text-sm flex items-center justify-between gap-2 hover:brightness-95 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-sm"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-5 h-5 stroke-[2.5]" />
              <span>Novo Lançamento</span>
            </span>
            <kbd className="px-1.5 py-0.5 rounded-md bg-[#141518]/12 text-[10px] font-bold font-mono text-[#141518] tabular-nums">
              N
            </kbd>
          </button>

          <nav className="space-y-1" aria-label="Destinos do Juntô">
            {dockItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeDestination === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between gap-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`text-[10px] font-mono tabular-nums ${
                      isActive
                        ? 'text-[#141518]/70 font-bold'
                        : 'text-[var(--text-secondary)]/60'
                    }`}
                  >
                    {item.shortcutKey}
                  </span>
                </button>
              );
            })}

            <div className="my-2 border-t border-[var(--border-subtle)]" />

            <button
              type="button"
              onClick={() => onNavigate('couple_hub')}
              aria-current={
                activeDestination === 'couple_hub' ? 'page' : undefined
              }
              className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between gap-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeDestination === 'couple_hub'
                  ? 'bg-[var(--pop-lime)] text-[#141518]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                {isSolo ? (
                  <User className="w-4 h-4 shrink-0" />
                ) : (
                  <Users className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {isSolo ? 'Meu Espaço & Ajustes' : 'Hub do Casal & Ajustes'}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`text-[10px] font-mono tabular-nums ${
                  activeDestination === 'couple_hub'
                    ? 'text-[#141518]/70 font-bold'
                    : 'text-[var(--text-secondary)]/60'
                }`}
              >
                5
              </span>
            </button>
          </nav>
        </div>

        {/* Rodapé da Sidebar: Mini-card Saúde do Escudo + Tema + Atalhos */}
        <div className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onNavigate('wealth_medical')}
            className="w-full bento-subcard p-3 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <ShieldCheck
                  className={`w-3.5 h-3.5 ${
                    isShieldFloorBreached
                      ? 'text-[var(--text-coral)]'
                      : 'text-[var(--text-emerald)]'
                  }`}
                />
                <span>Escudo Patrimonial</span>
              </span>
              <span
                className={`font-bold tabular-nums ${
                  isShieldFloorBreached
                    ? 'text-[var(--text-coral)]'
                    : 'text-[var(--text-emerald)]'
                }`}
              >
                {shieldedMonths.toFixed(1).replace('.', ',')}m
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-tight">
              {isShieldFloorBreached
                ? 'Abaixo do piso de 3 meses'
                : 'Blindagem operacional ativa'}
            </p>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onToggleTheme(
                  resolvedTheme === 'obsidian_dark'
                    ? 'warm_paper_light'
                    : 'obsidian_dark',
                )
              }
              aria-label={
                resolvedTheme === 'obsidian_dark'
                  ? 'Alternar para Warm Paper Light'
                  : 'Alternar para Obsidian Dark'
              }
              className="flex-1 min-h-[44px] px-3 rounded-2xl flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {resolvedTheme === 'obsidian_dark' ? (
                <Sun className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
              )}
              <span className="truncate">
                {resolvedTheme === 'obsidian_dark' ? 'Warm Paper' : 'Obsidian'}
              </span>
            </button>

            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                aria-label="Abrir guia de atalhos de teclado"
                className="min-h-[44px] px-3 rounded-2xl inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Keyboard className="w-4 h-4 shrink-0" />
                <kbd className="text-[11px] font-mono font-bold">?</kbd>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* 2. Tablet (768px..1023px): Dock Glass Expandida com Ícone + Rótulo Completo */}
      <nav
        aria-label="Navegação tablet"
        className="hidden md:flex lg:hidden fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl"
      >
        <div className="liquid-glass-dock w-full rounded-full px-3 py-2 flex items-center justify-between gap-1.5">
          {leftItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeDestination === item.id;
            return (
              <button
                key={`tablet_${item.id}`}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] px-3.5 rounded-full inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento rápido"
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md hover:brightness-95 active:scale-95 transition-all whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Novo</span>
          </button>

          {rightItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeDestination === item.id;
            return (
              <button
                key={`tablet_${item.id}`}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] px-3.5 rounded-full inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3. Smartphone (< 768px): Liquid Glass Dock Flutuante */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md"
      >
        <div className="liquid-glass-dock rounded-full px-2 py-1.5 flex items-center justify-between gap-1">
          {leftItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeDestination === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`flex-1 min-h-[44px] min-w-[44px] px-2 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          {/* Botão Central Elevado Acid Lime (+) */}
          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento rápido"
            className="shrink-0 w-12 h-12 -mt-4 rounded-full bg-[var(--pop-lime)] text-[#141518] shadow-lg ring-4 ring-[var(--bg-canvas)] flex items-center justify-center hover:brightness-95 active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>

          {rightItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeDestination === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`flex-1 min-h-[44px] min-w-[44px] px-2 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
