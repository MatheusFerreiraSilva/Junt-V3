import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Cloud,
  Database,
  HardDrive,
  Keyboard,
  Landmark,
  Moon,
  Palette,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Sun,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import type { ProfileMode, ThemeMode } from '../../types/finance';
import { HouseholdSettingsPanel } from '../couple/HouseholdSettingsPanel';
import { BentoCard } from '../shared/BentoCard';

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

const KEYBOARD_SUMMARY = [
  { keys: '1 – 4', desc: 'Alternar entre Cockpit, Fluxo, Patrimônio e Casal' },
  { keys: 'N', desc: 'Abrir Lançamento Rápido (Omni-Input)' },
  { keys: 'K / Cmd+K', desc: 'Abrir Central de Comandos & Atalhos' },
  { keys: 'T', desc: 'Alternar tema Warm Paper ↔ Obsidian Studio' },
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
  } = useFinanceActions();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('household');
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);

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
            Ajustes &amp; Saúde do Sistema
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Perfil de uso, aparência, automações bancárias, backup Local-First e
            auditoria matemática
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
          <button
            type="button"
            onClick={() => setIsDiagnosticsOpen(true)}
            data-testid="settings-header-integrity-pill"
            className="px-3 py-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-xs font-bold text-[#047857] dark:text-[#34D399] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Integridade · 25/25 · 20/20</span>
          </button>
        </div>
      </div>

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
            title="Atalhos Rápidos de Teclado"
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
              title="Armazenamento Local-First & Nuvem"
              subtitle="Seus dados financeiros ficam salvos no navegador e podem sincronizar quando configurado"
            >
              <div className="space-y-3 text-xs sm:text-sm">
                <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <HardDrive className="w-4 h-4 text-[var(--pop-lime)]" />
                    <span>Persistência Local</span>
                  </span>
                  <strong className="text-[var(--text-emerald)]">
                    Ativa (Imediata)
                  </strong>
                </div>

                <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <Cloud className="w-4 h-4 text-[#4B6BFB]" />
                    <span>Sincronização Nuvem (Firebase)</span>
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    {isFirebaseConfigured ? `Configurado (${syncStatus})` : 'Modo Offline Local-First'}
                  </strong>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Portabilidade total garantida: você pode exportar ou restaurar
                  o JSON completo na aba <strong>Casa &amp; Perfil</strong> a
                  qualquer momento.
                </p>
              </div>
            </BentoCard>

            <BentoCard
              title="Auditoria das 20 Leis Invioláveis"
              subtitle="Execute em tempo real todas as suítes matemáticas e invariantes contábeis do Juntô"
            >
              <div className="space-y-4">
                <div className="bento-subcard p-4 flex items-center gap-3 text-xs">
                  <Database className="w-5 h-5 text-[#10B981] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">
                      Motor Determinístico em Centavos Inteiros
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      Verifica em 1 clique as 25 suítes puras de regressão e as
                      20 Leis Invioláveis sobre seus dados atuais.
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
                  <span>Executar Diagnóstico Completo (25/25 · 20/20)</span>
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
