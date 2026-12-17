import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { getSuperTabMeta } from '../../domain/microenvironmentConfig';
import type { ModuleAccentColor } from '../../types/finance';

const BACK_CHIP_STYLE: Record<ModuleAccentColor, string> = {
  emerald:
    'border-[#10B981]/35 bg-[#10B981]/10 text-[#047857] dark:text-[#34D399] hover:bg-[#10B981]/18',
  lime: 'border-[#84CC16]/40 bg-[#D2F865]/20 text-[#3F6212] dark:text-[#D2F865]',
  cobalt:
    'border-[#4B6BFB]/35 bg-[#4B6BFB]/10 text-[#2D4AE0] dark:text-[#7C95FF] hover:bg-[#4B6BFB]/18',
  amber:
    'border-[#F59E0B]/40 bg-[#F9C846]/15 text-[#B45309] dark:text-[#F9C846] hover:bg-[#F9C846]/25',
  violet:
    'border-[#8B5CF6]/35 bg-[#8B5CF6]/10 text-[#6D28D9] dark:text-[#A78BFA] hover:bg-[#8B5CF6]/18',
  sky: 'border-[#0EA5E9]/35 bg-[#0EA5E9]/10 text-[#0369A1] dark:text-[#38BDF8]',
  coral:
    'border-[#F15B4C]/35 bg-[#F15B4C]/10 text-[#C93629] dark:text-[#F87171]',
  slate:
    'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]',
};

const ACTIVE_CHIP_STYLE: Record<ModuleAccentColor, string> = {
  emerald: 'bg-[#10B981] text-white border-[#10B981]',
  lime: 'bg-[#D2F865] text-[#141518] border-[#A3C938]',
  cobalt: 'bg-[#4B6BFB] text-white border-[#4B6BFB]',
  amber: 'bg-[#F9C846] text-[#141518] border-[#D97706]',
  violet: 'bg-[#8B5CF6] text-white border-[#8B5CF6]',
  sky: 'bg-[#0EA5E9] text-white border-[#0EA5E9]',
  coral: 'bg-[#F15B4C] text-white border-[#F15B4C]',
  slate: 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-transparent',
};

export const SubModuleContextBar: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    openSuperTabHub,
    openSubModule,
  } = useFinanceUI();

  const profileMode = state.household.profileMode;
  const meta = getSuperTabMeta(activeSuperTab, profileMode);
  const definition = snapshot.microenvironments[activeSuperTab];

  const siblingModules = (definition?.subModules ?? []).filter(
    (sub) =>
      !sub.hidden &&
      (!sub.requiresMedicalMode || profileMode === 'medical_shift'),
  );

  return (
    <div
      aria-label={`Navegação interna de ${meta.label}`}
      data-testid="submodule-context-bar"
      className="flex flex-col sm:flex-row sm:items-center gap-2.5 pb-1"
    >
      <button
        type="button"
        onClick={() => openSuperTabHub(activeSuperTab)}
        data-testid="back-to-supertab-hub"
        className={`self-start min-h-[40px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${BACK_CHIP_STYLE[meta.accentColor]}`}
      >
        <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
        <span>{meta.label}</span>
      </button>

      <div
        role="navigation"
        aria-label={`Blocos de ${meta.label}`}
        className="junto-no-scrollbar flex items-center gap-1.5 overflow-x-auto py-0.5"
      >
        {siblingModules.map((sub) => {
          const isCurrent = activeSubModule === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => openSubModule(activeSuperTab, sub.id)}
              aria-current={isCurrent ? 'page' : undefined}
              data-testid={`context-chip-${sub.id}`}
              className={`min-h-[38px] px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isCurrent
                  ? ACTIVE_CHIP_STYLE[meta.accentColor]
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              {sub.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
