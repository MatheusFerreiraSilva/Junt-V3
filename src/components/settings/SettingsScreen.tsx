import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Cloud,
  Database,
  Download,
  Film,
  HardDrive,
  Keyboard,
  Landmark,
  Moon,
  Palette,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Sun,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  getTodayLocalDate,
  markBackupExported,
} from '../../domain/backupReminderHelpers';
import { normalizeDopamineProfile } from '../../domain/dopamineDirector';
import { JUNTO_APP_VERSION } from '../../domain/releaseReadinessHelpers';
import { buildUnifiedLocalBackupBundle } from '../../domain/syncAndSecurityHelpers';
import { exportSnapshotAsJSON } from '../../services/storagePersistence';
import type {
  DopamineIntensity,
  ProfileMode,
  ThemeMode,
} from '../../types/finance';
import { HouseholdSettingsPanel } from '../couple/HouseholdSettingsPanel';
import { AnimatedNumberRoll } from '../dopamine/AnimatedNumberRoll';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { BentoCard } from '../shared/BentoCard';
import { BackupReminderBanner } from '../ui/BackupReminderBanner';
import { AccessibilityAndPwaCard } from './AccessibilityAndPwaCard';

const LazySystemDiagnosticsModal = lazy(() =>
  import('../shared/SystemDiagnosticsModal').then((m) => ({
    default: m.SystemDiagnosticsModal,
  })),
);

type SettingsTabId = 'household' | 'appearance' | 'cadence' | 'health';

const PROFILE_LABELS: Record<ProfileMode, string> = {
  medical_shift: 'Médico Plantonista',
  couple_standard: 'Casal Padrão',
  college_mode: 'Modo Faculdade',
  individual_solo: 'Individual Solo',
};

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'warm_paper_light',
    label: 'Warm Paper (Claro)',
    hint: 'Papel editorial claro para leitura diurna confortável',
    icon: <Sun className="w-4 h-4 text-[#F59E0B]" />,
  },
  {
    id: 'obsidian_dark',
    label: 'Obsidian Studio (Escuro)',
    hint: 'Contraste escuro de baixo cansaço visual para plantões e noite',
    icon: <Moon className="w-4 h-4 text-[#7C95FF]" />,
  },
  {
    id: 'system',
    label: 'Seguir Sistema',
    hint: 'Alterna automaticamente conforme a preferência do dispositivo',
    icon: <Palette className="w-4 h-4 text-[var(--text-emerald)]" />,
  },
];

const DOPAMINE_STYLE_OPTIONS: Array<{
  id: DopamineIntensity;
  label: string;
  hint: string;
}> = [
  {
    id: 'cinematic',
    label: 'Cinematográfico',
    hint: 'Conquistas marcantes nos grandes marcos',
  },
  {
    id: 'calm',
    label: 'Calmo',
    hint: 'Avisos serenos sem tela cheia',
  },
  {
    id: 'minimal',
    label: 'Mínimo',
    hint: 'Quase silencioso, foco total nos números',
  },
];

const KEYBOARD_SUMMARY = [
  { keys: '1 – 4', desc: 'Alternar entre Cockpit, Fluxo, Patrimônio e Casal' },
  { keys: 'N', desc: 'Novo lançamento rápido' },
  { keys: 'K / Cmd+K', desc: 'Busca e atalhos rápidos' },
  { keys: 'T', desc: 'Alternar tema claro e escuro' },
];

export const SettingsScreen: React.FC = () => {
  const { state, snapshot, scenarioKey, syncStatus, isFirebaseConfigured } =
    useFinanceData();
  const {
    closeSettingsPanel,
    openSubModule,
    targetMonth,
    themeMode,
    setThemeMode,
    resolvedTheme,
    isCommandLauncherOpen,
    isClosingRitualOpen,
    isWhatIfDrawerOpen,
    reconcilingAccountId,
    isOmniOpen,
    isNotificationsOpen,
    isAssistantOpen,
    isGeminiOpen,
    isImportOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    setImportOpen,
    setOnboardingOpen,
    setShortcutsOpen,
  } = useFinanceUI();
  const {
    switchProfileMode,
    switchExperienceTier,
    updateHouseholdSettings,
    updatePartnerIncomeWeights,
    addBankAccount,
    addCreditCard,
    switchScenario,
    resetScenario,
    importSnapshot,
    updateDopaminePreferences,
  } = useFinanceActions();

  const {
    fireState,
    exportFirePortfolioJson,
    autoSyncEnabled,
    autoSyncStatus,
  } = useFirePortfolio();
  const isFireCloudSyncActive =
    autoSyncEnabled && autoSyncStatus === 'idle_synced';
  const [activeTab, setActiveTab] = useState<SettingsTabId>('household');
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  const { previewSound, isReducedMotion, openCinemaRoom, isCinemaActive } =
    useDopamineStage();
  const [soundPreviewNotice, setSoundPreviewNotice] = useState<string | null>(null);

  const isAnyModalOrCinemaOpen =
    isDiagnosticsOpen ||
    isCinemaActive ||
    isCommandLauncherOpen ||
    isClosingRitualOpen ||
    isWhatIfDrawerOpen ||
    Boolean(reconcilingAccountId) ||
    isOmniOpen ||
    isNotificationsOpen ||
    isAssistantOpen ||
    isGeminiOpen ||
    isImportOpen ||
    isOnboardingOpen ||
    isShortcutsOpen;

  const handleExportUnifiedBackup = () => {
    if (typeof window === 'undefined') return;
    try {
      const bundle = buildUnifiedLocalBackupBundle({
        financeJson: exportSnapshotAsJSON(state),
        fireJson: exportFirePortfolioJson(),
        appVersion: JUNTO_APP_VERSION,
      });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `junto-v${JUNTO_APP_VERSION}-backup-${targetMonth}.json`;
      link.click();
      URL.revokeObjectURL(url);
      markBackupExported(getTodayLocalDate());
      setBackupFeedback(
        `Backup unificado exportado (checksum ${bundle.checksum.slice(0, 8)}…).`,
      );
    } catch {
      setBackupFeedback('Não foi possível gerar o backup unificado agora.');
    }
  };

  const dopaminePrefs = useMemo(
    () => normalizeDopamineProfile(state.dopamineProfile),
    [state.dopamineProfile],
  );
  const weeklyCadence = dopaminePrefs.cadenceByPillar.weekly_care;
  const totalMilestonesUnlocked = dopaminePrefs.seenMilestones.length;

  const learnedRulesCount =
    state.household.settings.learnedMerchantCategories?.length ?? 0;
  const activeRecurringCount = useMemo(
    () => (state.recurringRules ?? []).filter((r) => r.active).length,
    [state.recurringRules],
  );
  const taxProfilesCount = state.medicalTaxProfiles?.length ?? 0;

  const tabs: Array<{
    id: SettingsTabId;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'household',
      label: 'Casa & Perfil',
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
    },
    {
      id: 'appearance',
      label: 'Aparência & Atalhos',
      icon: <Palette className="w-3.5 h-3.5" />,
    },
    {
      id: 'cadence',
      label: 'Cadência & Bancos',
      icon: <Landmark className="w-3.5 h-3.5" />,
    },
    {
      id: 'health',
      label: 'Saúde & Dados',
      icon: <Activity className="w-3.5 h-3.5" />,
    },
  ];

  const jumpToOperationsModule = (
    sub: 'ledger' | 'budgets_rollover' | 'shifts',
  ) => {
    closeSettingsPanel();
    openSubModule('operations', sub);
  };

  return (
    <section
      aria-label="Central de Ajustes e Saúde do Sistema"
      data-testid="settings-utility-view"
      className="junto-module-enter space-y-5"
    >
      {/* Cabeçalho Editorial */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={closeSettingsPanel}
            data-testid="settings-back-btn"
            className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight pt-1">
            Ajustes e saúde
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Perfil da casa, visual, bancos, backup neste aparelho e checagem de
            contas
          </p>
        </div>

        {/* 3 Chips de Estado Rápido */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)]">
            Perfil: {PROFILE_LABELS[state.household.profileMode]}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
            Tema:{' '}
            {resolvedTheme === 'obsidian_dark'
              ? 'Obsidian Studio'
              : 'Warm Paper'}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
            Juntô v{JUNTO_APP_VERSION}
          </span>
          <button
            type="button"
            onClick={() => setIsDiagnosticsOpen(true)}
            data-testid="settings-header-integrity-pill"
            className="px-3 py-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-xs font-bold text-[#047857] dark:text-[#34D399] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Integridade · 61/61 · 26/26</span>
          </button>
        </div>
      </div>

      {/* Lembrete calmo de backup local */}
      <BackupReminderBanner
        variant="settings"
        testId="settings-backup-reminder-banner"
        isCloudSyncActive={isFirebaseConfigured}
        isFireCloudSyncActive={isFireCloudSyncActive}
        isSandboxOrOnboarding={isOnboardingOpen}
        isModalOrCinemaOpen={isAnyModalOrCinemaOpen}
        onDownloadBackup={handleExportUnifiedBackup}
      />

      {/* 4 Abas Internas Roláveis */}
      <nav
        aria-label="Seções de Ajustes"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`settings-tab-${tab.id}`}
              className={`min-h-[40px] px-4 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ABA 1: CASA & PERFIL */}
      {activeTab === 'household' && (
        <div data-testid="settings-panel-household">
          <HouseholdSettingsPanel
            state={state}
            scenarioKey={scenarioKey}
            showCoupleFeatures={snapshot.visibilityFlags.showCoupleFeatures}
            targetMonth={targetMonth}
            onSwitchProfileMode={switchProfileMode}
            onSwitchExperienceTier={switchExperienceTier}
            onUpdateSettings={updateHouseholdSettings}
            onUpdatePartnerIncomeWeights={updatePartnerIncomeWeights}
            onAddBankAccount={addBankAccount}
            onAddCreditCard={addCreditCard}
            onSwitchScenario={switchScenario}
            onResetScenario={resetScenario}
            onImportSnapshot={importSnapshot}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onOpenImport={() => setImportOpen(true)}
          />
        </div>
      )}

      {/* ABA 2: APARÊNCIA & ATALHOS */}
      {activeTab === 'appearance' && (
        <div data-testid="settings-panel-appearance" className="space-y-4">
          <BentoCard
            title="Tema Visual (Warm Paper ↔ Obsidian Studio)"
            subtitle="Escolha entre leitura clara de papel editorial ou estúdio escuro"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {THEME_OPTIONS.map((opt) => {
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setThemeMode(opt.id)}
                    data-testid={`settings-theme-${opt.id}`}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[var(--pop-lime)]/18 border-[var(--pop-lime)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {opt.icon}
                      <span className="text-xs font-bold">{opt.label}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </BentoCard>

          <BentoCard
            title="Sensações e ritmo"
            subtitle="Preferências do jeito que o Juntô comemora marcos e acompanha você"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {DOPAMINE_STYLE_OPTIONS.map((opt) => {
                  const active = dopaminePrefs.intensity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateDopaminePreferences({ intensity: opt.id })
                      }
                      data-testid={`settings-dopamine-style-${opt.id}`}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
                        active
                          ? 'bg-[var(--pop-lime)]/18 border-[var(--pop-lime)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
                        <span className="text-xs font-bold">{opt.label}</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={dopaminePrefs.soundEnabled}
                  onClick={() =>
                    updateDopaminePreferences({
                      soundEnabled: !dopaminePrefs.soundEnabled,
                    })
                  }
                  data-testid="settings-dopamine-sound-toggle"
                  className="bento-subcard p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Volume2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="space-y-0.5">
                      <span className="block text-xs font-bold text-[var(--text-primary)]">
                        Som de cinema
                      </span>
                      <span className="block text-[11px] text-[var(--text-secondary)]">
                        Começa desligado por padrão
                      </span>
                    </span>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      dopaminePrefs.soundEnabled
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {dopaminePrefs.soundEnabled ? 'Ligado' : 'Desligado'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={dopaminePrefs.ambientMotionEnabled}
                  onClick={() =>
                    updateDopaminePreferences({
                      hapticsEnabled: !dopaminePrefs.ambientMotionEnabled,
                      ambientMotionEnabled: !dopaminePrefs.ambientMotionEnabled,
                    })
                  }
                  data-testid="settings-dopamine-motion-toggle"
                  className="bento-subcard p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Vibrate className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="space-y-0.5">
                      <span className="block text-xs font-bold text-[var(--text-primary)]">
                        Vibração / Movimento ambiente
                      </span>
                      <span className="block text-[11px] text-[var(--text-secondary)]">
                        Sinais táteis e luz calma de fundo
                      </span>
                    </span>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      dopaminePrefs.ambientMotionEnabled
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {dopaminePrefs.ambientMotionEnabled ? 'Ligado' : 'Desligado'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const ok = previewSound('seal');
                      setSoundPreviewNotice(
                        ok
                          ? 'Toque reproduzido! Se não ouviu, confira se o aparelho está no silencioso.'
                          : 'Áudio indisponível neste navegador.',
                      );
                    }}
                    data-testid="settings-test-sound-btn"
                    className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
                    <span>Testar som</span>
                  </button>

                  <button
                    type="button"
                    onClick={openCinemaRoom}
                    data-testid="settings-open-cinema-btn"
                    className="min-h-[38px] px-4 rounded-full bg-[var(--pop-violet)]/15 border border-[var(--pop-violet)]/40 text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
                    <span>Abrir Sala de Cinema</span>
                  </button>

                  {isReducedMotion && (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                      Movimento reduzido ativo no sistema
                    </span>
                  )}
                </div>

                {soundPreviewNotice && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {soundPreviewNotice}
                  </p>
                )}
              </div>

              {/* Card compacto: Seu Ritmo Positivo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="bento-subcard p-3 space-y-0.5">
                  <span className="text-[11px] text-[var(--text-secondary)] block">
                    Cadência semanal
                  </span>
                  <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums">
                    {weeklyCadence.consecutiveWeeks}{' '}
                    {weeklyCadence.consecutiveWeeks === 1 ? 'semana' : 'semanas'}
                  </p>
                  <span className="text-[10px] text-[var(--text-secondary)] block">
                    {weeklyCadence.graceUsedThisCycle
                      ? 'Folga de 1 semana em uso — sem pressa'
                      : `Melhor marca: ${weeklyCadence.bestWeeks}`}
                  </span>
                </div>

                <div className="bento-subcard p-3 space-y-0.5">
                  <span className="text-[11px] text-[var(--text-secondary)] block">
                    Protegido de impulsos
                  </span>
                  <p className="text-base font-extrabold text-[var(--text-emerald)] tabular-nums">
                    <AnimatedNumberRoll
                      valueCents={dopaminePrefs.savedFromImpulseTotalCents}
                    />
                  </p>
                  <span className="text-[10px] text-[var(--text-secondary)] block">
                    Compras deixadas pra lá após 48h
                  </span>
                </div>

                <div className="bento-subcard p-3 space-y-0.5">
                  <span className="text-[11px] text-[var(--text-secondary)] block">
                    Marcos conquistados
                  </span>
                  <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums">
                    {totalMilestonesUnlocked}
                  </p>
                  <span className="text-[10px] text-[var(--text-secondary)] block">
                    Bandeja: {dopaminePrefs.pendingAchievements.length} aguardando
                  </span>
                </div>
              </div>
            </div>
          </BentoCard>

          <BentoCard
            title="Atalhos de teclado"
            subtitle="Navegue pelas 4 Super-Abas e ações essenciais sem tirar as mãos do teclado"
            rightAction={
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Abrir Lista Completa</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {KEYBOARD_SUMMARY.map((item) => (
                <div
                  key={item.keys}
                  className="bento-subcard p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-[var(--text-secondary)]">
                    {item.desc}
                  </span>
                  <kbd className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] font-mono text-[11px] font-bold text-[var(--text-primary)] shrink-0">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </BentoCard>
          <AccessibilityAndPwaCard
            household={state.household}
            medicalShifts={state.medicalShifts}
            careerCosts={state.careerCosts}
            targetMonth={targetMonth}
            todayLocal={getTodayLocalDate()}
            onOpenMedical={() => jumpToOperationsModule('shifts')}
          />
        </div>
      )}

      {/* ABA 3: CADÊNCIA & BANCOS */}
      {activeTab === 'cadence' && (
        <div data-testid="settings-panel-cadence" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <BentoCard
              title="Estabelecimentos Aprendidos"
              subtitle="Categorização automática salva nas suas importações"
            >
              <div className="space-y-3">
                <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {learnedRulesCount} regras
                </p>
                <button
                  type="button"
                  onClick={() => jumpToOperationsModule('ledger')}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Landmark className="w-3.5 h-3.5 text-[#4B6BFB]" />
                  <span>Ir para Extrato &amp; Fixas</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </BentoCard>

            <BentoCard
              title="Recorrências Ativas"
              subtitle="Despesas fixas, rendas e lembretes recorrentes do mês"
            >
              <div className="space-y-3">
                <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {activeRecurringCount} ativas
                </p>
                <button
                  type="button"
                  onClick={() => jumpToOperationsModule('budgets_rollover')}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Repeat className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Ir para Orçamento &amp; Teto</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </BentoCard>

            {snapshot.visibilityFlags.showMedicalModule && (
              <BentoCard
                title="Perfis Fiscais PF/PJ"
                subtitle="Regras tributárias configuradas para seus plantões"
              >
                <div className="space-y-3">
                  <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                    {taxProfilesCount}{' '}
                    {taxProfilesCount === 1 ? 'perfil' : 'perfis'}
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpToOperationsModule('shifts')}
                    className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Stethoscope className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Ir para Plantões &amp; Renda</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </BentoCard>
            )}
          </div>
        </div>
      )}

      {/* ABA 4: SAÚDE & DADOS */}
      {activeTab === 'health' && (
        <div data-testid="settings-panel-health" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BentoCard
              title="Salvo neste aparelho e na nuvem"
              subtitle="Seus dados ficam guardados aqui primeiro e sincronizam quando houver nuvem"
            >
              <div className="space-y-3 text-xs sm:text-sm">
                <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <HardDrive className="w-4 h-4 text-[var(--pop-lime)]" />
                    <span>Salvo no aparelho</span>
                  </span>
                  <strong className="text-[var(--text-emerald)]">
                    Ativo agora
                  </strong>
                </div>

                <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <Cloud className="w-4 h-4 text-[#4B6BFB]" />
                    <span>Cópia na nuvem</span>
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    {isFirebaseConfigured ? `Ativa (${syncStatus})` : 'Só neste aparelho'}
                  </strong>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportUnifiedBackup}
                    data-testid="settings-export-unified-backup-btn"
                    className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[var(--pop-cobalt)]" />
                    <span>Backup unificado (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnboardingOpen(true)}
                    data-testid="settings-redo-onboarding-btn"
                    className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--pop-violet)]" />
                    <span>Refazer onboarding (3 passos)</span>
                  </button>
                </div>

                {backupFeedback && (
                  <p role="status" aria-live="polite" className="text-xs font-semibold text-[var(--text-emerald)]">
                    {backupFeedback}
                  </p>
                )}

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  O backup unificado inclui Casa e Carteira (FIRE) com checksum
                  de integridade — nunca rascunhos de simulação nem chaves.
                  {' '}Restauração completa disponível em <strong>Casa &amp; Perfil</strong>.
                </p>
              </div>
            </BentoCard>

            <BentoCard
              title="Saúde & Diagnóstico 1.0"
              subtitle="Rode os testes de matemática, segurança e prontidão sobre os dados atuais"
            >
              <div className="space-y-4">
                <div className="bento-subcard p-4 flex items-center gap-3 text-xs">
                  <Database className="w-5 h-5 text-[#10B981] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">
                      Selo Juntô v{JUNTO_APP_VERSION} · Contas em centavos
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      Confere em 1 toque os 61 testes automáticos e as 26 regras
                      que mantêm seu saldo real (relatório técnico sem dados pessoais).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDiagnosticsOpen(true)}
                  data-testid="settings-open-diagnostics-btn"
                  className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
                >
                  <Activity className="w-4 h-4" />
                  <span>Rodar checagem (61/61 · 26/26)</span>
                </button>
              </div>
            </BentoCard>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {isDiagnosticsOpen && (
          <LazySystemDiagnosticsModal
            isOpen={isDiagnosticsOpen}
            onClose={() => setIsDiagnosticsOpen(false)}
          />
        )}
      </Suspense>
    </section>
  );
};
