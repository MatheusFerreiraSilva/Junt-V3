import React from 'react';
import {
  ArrowLeftRight,
  CreditCard,
  LayoutGrid,
  Moon,
  Plus,
  ShieldCheck,
  Stethoscope,
  Sun,
  Users,
  User,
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
  onNavigate: (destination: NavDestination) => void;
  onOpenOmniInput: () => void;
  onToggleTheme: (nextTheme: ThemeMode) => void;
}

export const FloatingPillDock: React.FC<FloatingPillDockProps> = ({
  activeDestination,
  profileMode,
  resolvedTheme,
  onNavigate,
  onOpenOmniInput,
  onToggleTheme,
}) => {
  const isMedical = profileMode === 'medical_shift';
  const isSolo = profileMode === 'individual_solo';

  const fourthLabel = isMedical ? 'Plantões & Potes' : 'Patrimônio';
  const FourthIcon = isMedical ? Stethoscope : ShieldCheck;

  const dockItems: Array<{
    id: Exclude<NavDestination, 'couple_hub'>;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'cockpit',
      label: 'Cockpit',
      mobileLabel: 'Cockpit',
      icon: LayoutGrid,
    },
    {
      id: 'flow',
      label: 'Fluxo',
      mobileLabel: 'Fluxo',
      icon: ArrowLeftRight,
    },
    {
      id: 'credit',
      label: 'Crédito',
      mobileLabel: 'Crédito',
      icon: CreditCard,
    },
    {
      id: 'wealth_medical',
      label: fourthLabel,
      mobileLabel: isMedical ? 'Plantões' : 'Potes',
      icon: FourthIcon,
    },
  ];

  const leftItems = dockItems.slice(0, 2);
  const rightItems = dockItems.slice(2, 4);

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Navegação principal"
        className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6"
      >
        <div className="space-y-6">
          <div className="px-2">
            <JuntoLogo size="md" />
          </div>

          <button
            type="button"
            onClick={onOpenOmniInput}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--pop-pink)] text-[#141518] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>Novo Lançamento</span>
          </button>

          <nav className="space-y-1.5" aria-label="Destinos do Juntô">
            {dockItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeDestination === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onNavigate('couple_hub')}
            aria-current={activeDestination === 'couple_hub' ? 'page' : undefined}
            className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeDestination === 'couple_hub'
                ? 'bg-[var(--pop-lime)] text-[#141518]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
            }`}
          >
            {isSolo ? (
              <User className="w-4 h-4 shrink-0" />
            ) : (
              <Users className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">
              {isSolo ? 'Meu Espaço & Ajustes' : 'Hub do Casal & Ajustes'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onToggleTheme(
                resolvedTheme === 'obsidian_dark'
                  ? 'warm_paper_light'
                  : 'obsidian_dark',
              )
            }
            className="w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              {resolvedTheme === 'obsidian_dark' ? (
                <Sun className="w-4 h-4 text-[var(--pop-marigold)]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--pop-cobalt)]" />
              )}
              <span>
                {resolvedTheme === 'obsidian_dark'
                  ? 'Warm Paper Light'
                  : 'Obsidian Dark'}
              </span>
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Floating Pill Dock */}
      <nav
        aria-label="Navegação inferior"
        className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-[420px]"
      >
        <div className="bg-[#141518]/95 backdrop-blur-md border border-white/10 rounded-full px-2 py-1.5 shadow-2xl flex items-center justify-between gap-1">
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
                className={`flex-1 min-h-[44px] min-w-[44px] px-2 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive
                    ? 'bg-[#D2F865] text-[#141518]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          {/* Botão Central Omni-Input (+) */}
          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento rápido"
            className="shrink-0 w-12 h-12 -mt-4 rounded-full bg-[#F472B6] text-[#141518] shadow-lg ring-4 ring-[var(--bg-canvas)] flex items-center justify-center hover:brightness-105 active:scale-95 transition-transform"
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
                className={`flex-1 min-h-[44px] min-w-[44px] px-2 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive
                    ? 'bg-[#D2F865] text-[#141518]'
                    : 'text-slate-300 hover:text-white'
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
