import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { Cloud, HardDrive, RotateCcw, User } from 'lucide-react';
import type { SeedScenarioKey } from '../../data/seedHouseholdData';
import {
  DEFAULT_MONTH_KEY,
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { getSuperTabMeta } from '../../domain/microenvironmentConfig';
import { buildUpcomingAndAlertsReport } from '../../domain/upcomingAndAlertsEngine';
import { mergeBellEntries } from '../../domain/upcomingAndAlertsViewHelpers';
import {
  applyA11yDocumentAttributes,
  readA11yPreferences,
} from '../../domain/medicalA11yPwaHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { LazyModuleFallback } from '../shared/LazyModuleFallback';
import { FloatingPillDock } from './FloatingPillDock';
import { GlobalHeader } from './GlobalHeader';
import { OfflineQueueBanner } from './OfflineQueueBanner';
import type { PartnerAvatarSpec } from './PartnerMonogram';

const LazyCommandLauncherModal = lazy(() =>
  import('./CommandLauncherModal').then((m) => ({
    default: m.CommandLauncherModal,
  })),
);

export interface AppShellProps {
  children: React.ReactNode;
}

const SCENARIO_STUDIO_OPTIONS: Array<{
  key: SeedScenarioKey;
  label: string;
}> = [
  { key: 'medical_shift', label: 'Casal Médico' },
  { key: 'couple_standard', label: 'Casal Padrão' },
  { key: 'college_mode', label: 'Modo Faculdade' },
  { key: 'clean_slate', label: 'Conta Limpa' },
];

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { state, snapshot, scenarioKey, syncStatus } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    activeViewMode,
    openSuperTabHub,
    openSettingsPanel,
    setClosingRitualOpen,
    targetMonth,
    stepMonth,
    referenceDate,
    viewScope,
    setViewScope,
    setThemeMode,
    resolvedTheme,
    openOmni,
    setNotificationsOpen,
    setAssistantOpen,
    isCommandLauncherOpen,
  } = useFinanceUI();
  const { switchScenario, switchProfileMode, resetScenario } =
    useFinanceActions();

  useEffect(() => {
    applyA11yDocumentAttributes(readA11yPreferences());
  }, []);

  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const isMedical = state.household.profileMode === 'medical_shift';
  const isSolo = state.household.profileMode === 'individual_solo';

  const partnerASpec: PartnerAvatarSpec = partnerA
    ? {
        name: partnerA.name,
        monogram: partnerA.monogram,
        color: partnerA.color,
        shape: isMedical ? 'hexagon' : 'flower',
      }
    : {
        name: 'Você',
        monogram: 'JU',
        color: '#D2F865',
        shape: 'squircle',
      };

  const partnerBSpec: PartnerAvatarSpec | undefined =
    !isSolo && partnerB
      ? {
          name: partnerB.name,
          monogram: partnerB.monogram,
          color: partnerB.color,
          shape: isMedical ? 'circle' : 'squircle',
        }
      : undefined;

  const upcomingReport = useMemo(
    () =>
      buildUpcomingAndAlertsReport({
        household: state.household,
        creditCards: state.creditCards,
        transactions: state.transactions,
        installments: state.installments,
        fixedBills: state.fixedBills,
        recurringRules: state.recurringRules,
        medicalShifts: state.medicalShifts,
        plannedExpenseConfirmations: state.plannedExpenseConfirmations,
        alertUserStates: state.alertUserStates,
        alertPreferences: state.alertPreferences,
        targetMonth,
        todayLocal: referenceDate,
        scope: snapshot.effectiveScope,
      }),
    [
      referenceDate,
      snapshot.effectiveScope,
      state.alertPreferences,
      state.alertUserStates,
      state.creditCards,
      state.fixedBills,
      state.household,
      state.installments,
      state.medicalShifts,
      state.plannedExpenseConfirmations,
      state.recurringRules,
      state.transactions,
      targetMonth,
    ],
  );

  const unreadNotificationsCount = useMemo(
    () => mergeBellEntries(upcomingReport, snapshot.notifications).unreadCount,
    [upcomingReport, snapshot.notifications],
  );

  const isCloudSynced = syncStatus === 'synced';
  const activeSuperTabMeta = getSuperTabMeta(
    activeSuperTab,
    state.household.profileMode,
  );
  const activeSubModuleLabel =
    snapshot.microenvironments[activeSuperTab]?.subModules.find(
      (s) => s.id === activeSubModule,
    )?.label ?? activeSuperTabMeta.label;

  return (
    <div
      data-theme={resolvedTheme}
      className="junto-canvas min-h-screen font-ui text-[var(--text-primary)]"
    >
      <a href="#main-content" className="junto-skip-link">
        Pular para o conteúdo principal
      </a>

      <FloatingPillDock
        activeSuperTab={activeSuperTab}
        activeViewMode={activeViewMode}
        profileMode={state.household.profileMode}
        isClosingWindowOpen={snapshot.closingEligibility.isWindowOpen}
        onSelectSuperTab={openSuperTabHub}
        onOpenOmniInput={() => openOmni()}
        onOpenClosingRitual={() => setClosingRitualOpen(true)}
        onOpenSettings={openSettingsPanel}
      />

      <div className="lg:pl-[272px] min-h-screen flex flex-col">
        <GlobalHeader
          householdName={state.household.name}
          profileMode={state.household.profileMode}
          partnerA={partnerASpec}
          partnerB={partnerBSpec}
          activeMonthKey={targetMonth}
          currentMonthKey={DEFAULT_MONTH_KEY}
          activeSuperTab={activeSuperTab}
          activeSuperTabLabel={activeSuperTabMeta.label}
          activeSubModuleLabel={activeSubModuleLabel}
          activeViewMode={activeViewMode}
          resolvedTheme={resolvedTheme}
          isClosingWindowOpen={snapshot.closingEligibility.isWindowOpen}
          onPrevMonth={() => stepMonth(-1)}
          onNextMonth={() => stepMonth(1)}
          viewScope={viewScope}
          onChangeViewScope={setViewScope}
          unreadNotificationsCount={unreadNotificationsCount}
          onOpenSuperTabHub={openSuperTabHub}
          onOpenSettings={openSettingsPanel}
          onOpenClosingRitual={() => setClosingRitualOpen(true)}
          onToggleTheme={setThemeMode}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenAssistant={() => setAssistantOpen(true)}
        />

          <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-10 space-y-5 outline-none focus-visible:outline-none"
        >
          <OfflineQueueBanner />
          {/* Estúdio de Cenários Juntô (barra discreta conectada ao FinanceContext) */}
          <section
            aria-label="Estúdio de Cenários Juntô"
            className="bento-card p-3 sm:p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
                  Estúdio de Cenários Juntô
                </span>

                <span
                  data-testid="sync-status-badge"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] whitespace-nowrap"
                >
                  {isCloudSynced ? (
                    <Cloud className="w-3.5 h-3.5 text-[var(--pop-emerald)]" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5 text-[var(--pop-lime)]" />
                  )}
                  <span>
                    {isCloudSynced ? 'Nuvem Sincronizada' : 'Local-First'}
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Selecionar tema"
                  className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
                >
                  <button
                    type="button"
                    onClick={() => setThemeMode('obsidian_dark')}
                    aria-pressed={resolvedTheme === 'obsidian_dark'}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      resolvedTheme === 'obsidian_dark'
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Obsidian Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('warm_paper_light')}
                    aria-pressed={resolvedTheme === 'warm_paper_light'}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      resolvedTheme === 'warm_paper_light'
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Warm Paper Light
                  </button>
                </div>

                <button
                  type="button"
                  onClick={resetScenario}
                  className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Resetar Dados Demo</span>
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Alternar cenário de demonstração"
              className="flex flex-wrap items-center gap-1.5"
            >
              {SCENARIO_STUDIO_OPTIONS.map((opt) => {
                const active = scenarioKey === opt.key && !isSolo;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => switchScenario(opt.key)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--pop-cobalt)] text-white'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => switchProfileMode('individual_solo')}
                aria-pressed={isSolo}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSolo
                    ? 'bg-[var(--pop-cobalt)] text-white'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Individual Solo</span>
              </button>
            </div>
          </section>

          {children}
        </main>
      </div>

      {isCommandLauncherOpen && (
        <Suspense fallback={<LazyModuleFallback variant="modal" label="Busca Rápida" />}>
          <LazyCommandLauncherModal />
        </Suspense>
      )}
    </div>
  );
};
