import React from 'react';
import {
  ArrowLeftRight,
  Coffee,
  LayoutGrid,
  Plus,
  Settings,
  Users,
  Vault,
} from 'lucide-react';
import {
  getSuperTabMeta,
  SUPER_TAB_ORDER,
} from '../../domain/microenvironmentConfig';
import type {
  ModuleAccentColor,
  ProfileMode,
  SuperTabId,
  SuperTabViewMode,
} from '../../types/finance';
import { JuntoLogo } from './JuntoLogo';

export type NavDestination =
  | 'cockpit'
  | 'flow'
  | 'credit'
  | 'wealth_medical'
  | 'couple_hub';

export interface FloatingPillDockProps {
  activeSuperTab: SuperTabId;
  activeViewMode: SuperTabViewMode;
  profileMode: ProfileMode;
  isClosingWindowOpen?: boolean;
  onSelectSuperTab: (superTab: SuperTabId) => void;
  onOpenOmniInput: () => void;
  onOpenClosingRitual: () => void;
  onOpenSettings: () => void;
}

const PROFILE_BADGE_LABEL: Record<ProfileMode, string> = {
  couple_standard: 'Casal Padrão',
  medical_shift: 'Casal Médico',
  college_mode: 'Faculdade',
  individual_solo: 'Solo',
};

const ICON_BADGE_CLASS: Record<ModuleAccentColor, { active: string; idle: string }> = {
  emerald: {
    active: 'bg-[#10B981] text-white',
    idle: 'bg-[#10B981]/14 text-[#047857] dark:text-[#34D399]',
  },
  cobalt: {
    active: 'bg-[#4B6BFB] text-white',
    idle: 'bg-[#4B6BFB]/14 text-[#2D4AE0] dark:text-[#7C95FF]',
  },
  amber: {
    active: 'bg-[#F9C846] text-[#141518]',
    idle: 'bg-[#F9C846]/20 text-[#B45309] dark:text-[#F9C846]',
  },
  violet: {
    active: 'bg-[#8B5CF6] text-white',
    idle: 'bg-[#8B5CF6]/14 text-[#6D28D9] dark:text-[#A78BFA]',
  },
  lime: {
    active: 'bg-[#D2F865] text-[#141518]',
    idle: 'bg-[#D2F865]/20 text-[#3F6212] dark:text-[#D2F865]',
  },
  sky: {
    active: 'bg-[#0EA5E9] text-white',
    idle: 'bg-[#0EA5E9]/14 text-[#0369A1] dark:text-[#38BDF8]',
  },
  coral: {
    active: 'bg-[#F15B4C] text-white',
    idle: 'bg-[#F15B4C]/14 text-[#C93629] dark:text-[#F87171]',
  },
  slate: {
    active: 'bg-[var(--text-primary)] text-[var(--bg-canvas)]',
    idle: 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]',
  },
};

const ACTIVE_ROW_RING: Record<ModuleAccentColor, string> = {
  emerald:
    'bg-[#10B981]/10 border-[#10B981]/40 text-[var(--text-primary)] shadow-xs',
  cobalt:
    'bg-[#4B6BFB]/10 border-[#4B6BFB]/40 text-[var(--text-primary)] shadow-xs',
  amber:
    'bg-[#F9C846]/14 border-[#F59E0B]/45 text-[var(--text-primary)] shadow-xs',
  violet:
    'bg-[#8B5CF6]/10 border-[#8B5CF6]/40 text-[var(--text-primary)] shadow-xs',
  lime: 'bg-[#D2F865]/15 border-[#A3C938]/50 text-[var(--text-primary)] shadow-xs',
  sky: 'bg-[#0EA5E9]/10 border-[#0EA5E9]/40 text-[var(--text-primary)] shadow-xs',
  coral:
    'bg-[#F15B4C]/10 border-[#F15B4C]/40 text-[var(--text-primary)] shadow-xs',
  slate: 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)]',
};

function renderSuperTabIcon(superTab: SuperTabId, className: string) {
  switch (superTab) {
    case 'cockpit':
      return <LayoutGrid className={className} />;
    case 'operations':
      return <ArrowLeftRight className={className} />;
    case 'wealth':
      return <Vault className={className} />;
    case 'strategy':
      return <Users className={className} />;
  }
}

export const FloatingPillDock: React.FC<FloatingPillDockProps> = ({
  activeSuperTab,
  activeViewMode,
  profileMode,
  isClosingWindowOpen = false,
  onSelectSuperTab,
  onOpenOmniInput,
  onOpenClosingRitual,
  onOpenSettings,
}) => {
  const tabs = SUPER_TAB_ORDER.map((id) => getSuperTabMeta(id, profileMode));
  const leftTabs = tabs.slice(0, 2);
  const rightTabs = tabs.slice(2, 4);

  return (
    <>
      {/* 1. Desktop (>= 1024px): Sidebar Arquitetural Descritiva (w-[272px]) */}
      <aside
        aria-label="Navegação principal"
        data-testid="desktop-sidebar"
        className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-[272px] flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5"
      >
        <div className="space-y-5 overflow-y-auto junto-no-scrollbar pr-0.5">
          {/* Topo: Marca + Ciclo/Perfil */}
          <div className="px-1.5 flex items-center justify-between gap-2">
            <JuntoLogo size="md" />
            <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
              {PROFILE_BADGE_LABEL[profileMode]}
            </span>
          </div>

          {/* Botão Primário + Novo Lançamento */}
          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento (atalho N)"
            data-testid="sidebar-new-entry-btn"
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--pop-lime)] text-[#141518] font-bold text-sm flex items-center justify-between gap-2 hover:brightness-95 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] focus-visible:ring-offset-2"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-5 h-5 stroke-[2.5]" />
              <span>Novo Lançamento</span>
            </span>
            <kbd className="px-1.5 py-0.5 rounded-md bg-[#141518]/12 text-[10px] font-bold font-mono text-[#141518] tabular-nums">
              N
            </kbd>
          </button>

          {/* 4 Super-Abas com Rótulo + Subtítulo Descritivo Literal */}
          <nav className="space-y-1.5" aria-label="4 Super-Abas do Juntô">
            {tabs.map((tab) => {
              const isActive =
                activeViewMode !== 'settings' && activeSuperTab === tab.id;
              const badgePalette = ICON_BADGE_CLASS[tab.accentColor];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectSuperTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`sidebar-tab-${tab.id}`}
                  className={`w-full px-3 py-2.5 rounded-2xl border flex items-start justify-between gap-2.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] focus-visible:ring-offset-1 ${
                    isActive
                      ? ACTIVE_ROW_RING[tab.accentColor]
                      : 'border-transparent hover:bg-[var(--bg-surface-elevated)] hover:border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        isActive ? badgePalette.active : badgePalette.idle
                      }`}
                    >
                      {renderSuperTabIcon(tab.id, 'w-4 h-4')}
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-bold text-[var(--text-primary)] leading-tight">
                        {tab.label}
                      </span>
                      <span className="block text-[11px] text-[var(--text-secondary)] leading-snug">
                        {tab.sidebarSubtitle}
                      </span>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`text-[10px] font-mono tabular-nums mt-1 shrink-0 ${
                      isActive
                        ? 'text-[var(--text-primary)] font-bold'
                        : 'text-[var(--text-secondary)]/65'
                    }`}
                  >
                    {tab.shortcutKey}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Rodapé Utilitário */}
        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onOpenClosingRitual}
            data-testid="sidebar-coffee-ritual-btn"
            className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[var(--bg-surface-elevated)]/70 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] focus-visible:ring-offset-1"
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Coffee className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                Ritual do Café
              </span>
            </span>
            {isClosingWindowOpen && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/18 text-[#047857] dark:text-[#34D399] text-[10px] font-bold whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                <span>Aberto</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ajustes e saúde do Juntô"
            aria-current={activeViewMode === 'settings' ? 'page' : undefined}
            data-testid="sidebar-settings-btn"
            className={`w-full min-h-[44px] px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] focus-visible:ring-offset-1 ${
              activeViewMode === 'settings'
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 font-bold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] font-semibold'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Settings className="w-4 h-4 shrink-0" />
              <span className="text-xs truncate">Ajustes &amp; Saúde</span>
            </span>
          </button>

          <p className="px-2 pt-1 text-[11px] text-[var(--text-secondary)] text-center select-none">
            Atalho rápido:{' '}
            <kbd className="font-mono font-semibold text-[var(--text-primary)]">
              ⌘K
            </kbd>
          </p>
        </div>
      </aside>

      {/* 2. Tablet (768px..1023px): Dock Glass Expandida com 4 Super-Abas + Centro (+) */}
      <nav
        aria-label="Navegação tablet"
        data-testid="tablet-dock"
        className="hidden md:flex lg:hidden fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl"
      >
        <div className="liquid-glass-dock w-full rounded-full px-3 py-2 flex items-center justify-between gap-1.5">
          {leftTabs.map((tab) => {
            const isActive =
              activeViewMode !== 'settings' && activeSuperTab === tab.id;
            return (
              <button
                key={`tablet_${tab.id}`}
                type="button"
                onClick={() => onSelectSuperTab(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`tablet-dock-${tab.id}`}
                className={`min-h-[44px] px-3.5 rounded-full inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {renderSuperTabIcon(tab.id, 'w-4 h-4 shrink-0')}
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento rápido"
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md hover:brightness-95 active:scale-95 transition-all whitespace-nowrap cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Novo</span>
          </button>

          {rightTabs.map((tab) => {
            const isActive =
              activeViewMode !== 'settings' && activeSuperTab === tab.id;
            return (
              <button
                key={`tablet_${tab.id}`}
                type="button"
                onClick={() => onSelectSuperTab(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`tablet-dock-${tab.id}`}
                className={`min-h-[44px] px-3.5 rounded-full inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {renderSuperTabIcon(tab.id, 'w-4 h-4 shrink-0')}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3. Smartphone (< 768px): Liquid Glass Dock 4 Super-Abas + (+) Central sem truncar "Patrimônio" */}
      <nav
        aria-label="Navegação inferior"
        data-testid="mobile-dock"
        className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1rem)] max-w-md"
      >
        <div className="liquid-glass-dock rounded-full px-1.5 py-1.5 flex items-center justify-between gap-0.5">
          {leftTabs.map((tab) => {
            const isActive =
              activeViewMode !== 'settings' && activeSuperTab === tab.id;
            return (
              <button
                key={`mobile_${tab.id}`}
                type="button"
                onClick={() => onSelectSuperTab(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`mobile-dock-${tab.id}`}
                className={`flex-1 min-w-0 min-h-[44px] px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {renderSuperTabIcon(tab.id, 'w-4 h-4 shrink-0')}
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}

          {/* Botão Central Elevado Acid Lime (+) */}
          <button
            type="button"
            onClick={onOpenOmniInput}
            aria-label="Novo lançamento rápido"
            data-testid="mobile-dock-omni-btn"
            className="shrink-0 w-12 h-12 -mt-4 mx-0.5 rounded-full bg-[var(--pop-lime)] text-[#141518] shadow-lg ring-4 ring-[var(--bg-canvas)] flex items-center justify-center hover:brightness-95 active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>

          {rightTabs.map((tab) => {
            const isActive =
              activeViewMode !== 'settings' && activeSuperTab === tab.id;
            return (
              <button
                key={`mobile_${tab.id}`}
                type="button"
                onClick={() => onSelectSuperTab(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`mobile-dock-${tab.id}`}
                className={`flex-1 min-w-0 min-h-[44px] px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] ${
                  isActive
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {renderSuperTabIcon(tab.id, 'w-4 h-4 shrink-0')}
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
