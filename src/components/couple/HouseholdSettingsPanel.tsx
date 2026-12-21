import React, { Suspense, lazy, useRef, useState } from 'react';
import {
  Activity,
  CreditCard as CreditCardIcon,
  Download,
  FileSpreadsheet,
  Landmark,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SeedScenarioKey } from '../../data/seedHouseholdData';
import {
  getTodayLocalDate,
  markBackupExported,
} from '../../domain/backupReminderHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { computeSyncedIncomeWeights } from '../../domain/wealthCoupleHelpers';
import {
  clearAllLocalStorage,
  exportSnapshotAsJSON,
  parseImportedSnapshotJSON,
} from '../../services/storagePersistence';
import type {
  BankAccount,
  CreditCard,
  DomainSnapshotInput,
  ExperienceTier,
  HouseholdSettings,
  MonthKey,
  ProfileMode,
  SplitRuleMode,
} from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

const LazySystemDiagnosticsModal = lazy(() =>
  import('../shared/SystemDiagnosticsModal').then((m) => ({
    default: m.SystemDiagnosticsModal,
  })),
);

export interface HouseholdSettingsPanelProps {
  state: DomainSnapshotInput;
  scenarioKey: SeedScenarioKey;
  showCoupleFeatures: boolean;
  targetMonth: MonthKey;
  onSwitchProfileMode: (mode: ProfileMode) => void;
  onSwitchExperienceTier: (tier: ExperienceTier) => void;
  onUpdateSettings: (patch: Partial<HouseholdSettings>) => void;
  onUpdatePartnerIncomeWeights: (partnerAWeight: number) => void;
  onAddBankAccount: (
    input: Omit<BankAccount, 'id' | 'currentBalanceCents'>,
  ) => void;
  onAddCreditCard: (input: Omit<CreditCard, 'id'>) => void;
  onSwitchScenario: (scenario: SeedScenarioKey) => void;
  onResetScenario: () => void;
  onImportSnapshot: (imported: DomainSnapshotInput) => void;
  onOpenOnboarding?: () => void;
  onOpenImport?: () => void;
}

const PROFILE_MODES: Array<{
  id: ProfileMode;
  label: string;
  hint: string;
}> = [
  {
    id: 'couple_standard',
    label: 'Casal Padrão',
    hint: 'Rateio bilateral, combinados e metas juntos',
  },
  {
    id: 'medical_shift',
    label: 'Médico Plantonista',
    hint: 'Plantões, cofre de impostos e quebra de carreira',
  },
  {
    id: 'college_mode',
    label: 'Modo Faculdade',
    hint: 'Mesada, divisão de república e ritmo semanal',
  },
  {
    id: 'individual_solo',
    label: 'Individual Solo',
    hint: 'Foco solo, oculta fluxos de parceiro B',
  },
];

const SPLIT_MODES: Array<{ id: SplitRuleMode; label: string }> = [
  { id: '50_50', label: '50 / 50' },
  { id: 'proportional', label: 'Proporcional à Renda' },
  { id: 'custom_category', label: 'Por Categoria' },
];

const SCENARIO_BUTTONS: Array<{ id: SeedScenarioKey; label: string }> = [
  { id: 'medical_shift', label: 'Casal Médico' },
  { id: 'couple_standard', label: 'Casal Padrão' },
  { id: 'college_mode', label: 'Faculdade' },
  { id: 'clean_slate', label: 'Conta Limpa' },
];

export const HouseholdSettingsPanel: React.FC<HouseholdSettingsPanelProps> = ({
  state,
  scenarioKey,
  showCoupleFeatures,
  targetMonth,
  onSwitchProfileMode,
  onSwitchExperienceTier,
  onUpdateSettings,
  onUpdatePartnerIncomeWeights,
  onAddBankAccount,
  onAddCreditCard,
  onSwitchScenario,
  onResetScenario,
  onImportSnapshot,
  onOpenOnboarding,
  onOpenImport,
}) => {
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const partnerAPercent = Math.round((partnerA?.incomeWeight ?? 0.5) * 100);
  const syncedWeights = computeSyncedIncomeWeights(partnerAPercent);

  const [alertInput, setAlertInput] = useState(
    (state.household.settings.unilateralSpendAlertCents / 100).toFixed(2).replace('.', ','),
  );
  const [closingDayInput, setClosingDayInput] = useState(
    String(state.household.settings.cycleClosingDay),
  );
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  const [showNewAccountForm, setShowNewAccountForm] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [accountInst, setAccountInst] = useState('');
  const [accountBalanceInput, setAccountBalanceInput] = useState('0,00');

  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardLimitInput, setCardLimitInput] = useState('5000,00');
  const [cardClosingDay, setCardClosingDay] = useState('8');
  const [cardDueDay, setCardDueDay] = useState('15');
  const [cardDigits, setCardDigits] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMessage, setBackupMessage] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handleSaveCoupleRules = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAlert = parseBRLInput(alertInput);
    const parsedClosing = Math.min(
      28,
      Math.max(1, Math.trunc(Number(closingDayInput) || 1)),
    );
    onUpdateSettings({
      unilateralSpendAlertCents: parsedAlert >= 0 ? parsedAlert : 0,
      cycleClosingDay: parsedClosing,
    });
    setSettingsFeedback('Regras de fechamento e alerta salvas.');
    window.setTimeout(() => setSettingsFeedback(null), 2500);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim()) return;
    onAddBankAccount({
      name: accountName.trim(),
      institution: accountInst.trim() || 'Banco',
      ownerUid: partnerA?.uid ?? 'joint',
      initialBalanceCents: parseBRLInput(accountBalanceInput),
      color: '#4B6BFB',
    });
    setAccountName('');
    setAccountInst('');
    setAccountBalanceInput('0,00');
    setShowNewAccountForm(false);
  };

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) return;
    onAddCreditCard({
      name: cardName.trim(),
      lastFourDigits: cardDigits.replace(/\D/g, '').slice(0, 4) || undefined,
      ownerUid: partnerA?.uid ?? 'joint',
      limitCents: Math.max(10000, parseBRLInput(cardLimitInput)),
      closingDay: Math.min(28, Math.max(1, Math.trunc(Number(cardClosingDay) || 8))),
      dueDay: Math.min(28, Math.max(1, Math.trunc(Number(cardDueDay) || 15))),
      color: '#9B72FF',
    });
    setCardName('');
    setCardDigits('');
    setShowNewCardForm(false);
  };

  const handleExportJSON = () => {
    if (typeof window === 'undefined') return;
    const json = exportSnapshotAsJSON(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `junto-backup-${targetMonth}.json`;
    link.click();
    URL.revokeObjectURL(url);
    markBackupExported(getTodayLocalDate());
    setBackupMessage({
      tone: 'ok',
      text: `Backup exportado com sucesso (junto-backup-${targetMonth}.json).`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedSnapshotJSON(text);
      onImportSnapshot(parsed);
      setBackupMessage({
        tone: 'ok',
        text: 'Backup restaurado com segurança.',
      });
    } catch (err) {
      setBackupMessage({
        tone: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível validar o arquivo JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleClearStorage = () => {
    clearAllLocalStorage();
    onResetScenario();
    setBackupMessage({
      tone: 'ok',
      text: 'Cache local limpo e dados demo restaurados.',
    });
  };

  return (
    <div className="space-y-5">
      {/* Perfil, Experiência & Regras do Espaço */}
      <BentoCard
        title="Perfil de Uso & Preferências do Espaço"
        subtitle="Adapta os módulos visíveis, nível de profundidade e regras de rateio"
        rightAction={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenOnboarding && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                data-testid="open-onboarding-settings"
                className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-105"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Iniciar Tour &amp; Configurar Perfil</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{state.household.name}</span>
            </span>
          </div>
        }
      >
        <div className="space-y-6">
          {/* 1. Seletor de ProfileMode */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Modo do Perfil
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {PROFILE_MODES.map((mode) => {
                const active = state.household.profileMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onSwitchProfileMode(mode.id)}
                    aria-pressed={active}
                    data-testid={`profile-mode-${mode.id}`}
                    className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-sm'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold">{mode.label}</p>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        active
                          ? 'text-[#141518]/80'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {mode.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ExperienceTier */}
          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Nível de Experiência (Progressive Disclosure)
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Essencial mantém apenas o dia a dia enxuto; Avançado libera Simulador VPL e Marcação a Mercado.
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => onSwitchExperienceTier('essential')}
                aria-pressed={state.household.experienceTier === 'essential'}
                className={`min-h-[36px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                  state.household.experienceTier === 'essential'
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Essencial
              </button>
              <button
                type="button"
                onClick={() => onSwitchExperienceTier('advanced')}
                aria-pressed={state.household.experienceTier === 'advanced'}
                className={`min-h-[36px] px-4 rounded-full text-xs font-bold cursor-pointer ${
                  state.household.experienceTier === 'advanced'
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Avançado
              </button>
            </div>
          </div>

          {/* 3. Regras de Rateio & Pesos de Renda (Casal) */}
          {showCoupleFeatures && (
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Regra de Rateio das Despesas Compartilhadas
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Recalcula a equalização do mês imediatamente sem alterar lançamentos passados.
                  </p>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1.5">
                  {SPLIT_MODES.map((m) => {
                    const active = state.household.settings.splitRuleMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateSettings({ splitRuleMode: m.id })}
                        aria-pressed={active}
                        data-testid={`split-mode-${m.id}`}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                          active
                            ? 'bg-[var(--pop-cobalt)] text-white border-[var(--pop-cobalt)]'
                            : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {state.household.settings.splitRuleMode === 'proportional' && (
                <div className="bento-subcard p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
                    <span className="text-[var(--text-primary)]">
                      {partnerA?.name ?? 'Parceiro A'}: {syncedWeights.partnerAPercent}%
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      Soma garantida 100%
                    </span>
                    <span className="text-[var(--text-primary)]">
                      {partnerB?.name ?? 'Parceiro B'}: {syncedWeights.partnerBPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    step={5}
                    value={syncedWeights.partnerAPercent}
                    onChange={(e) => {
                      const next = computeSyncedIncomeWeights(
                        Number(e.target.value),
                      );
                      onUpdatePartnerIncomeWeights(next.partnerAWeight);
                    }}
                    aria-label="Peso de renda do Parceiro A para rateio proporcional"
                    data-testid="partner-income-weight-slider"
                    className="w-full accent-[var(--pop-lime)] cursor-pointer"
                  />
                </div>
              )}

              <form
                onSubmit={handleSaveCoupleRules}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Alerta gasto unilateral (R$)
                  </span>
                  <input
                    type="text"
                    value={alertInput}
                    onChange={(e) => setAlertInput(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Dia de fechamento do ciclo (1–28)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={closingDayInput}
                    onChange={(e) => setClosingDayInput(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  {settingsFeedback ?? 'Salvar Regras'}
                </button>
              </form>
            </div>
          )}
        </div>
      </BentoCard>

      {/* Contas Bancárias & Cartões de Crédito */}
      <BentoCard
        title="Contas & Cartões do Espaço"
        subtitle="Saldos operacionais, reservas e dias de fechamento de fatura"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Contas */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[var(--pop-cobalt)]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Contas ({state.accounts.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewAccountForm((p) => !p)}
                className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova Conta</span>
              </button>
            </div>

            {showNewAccountForm && (
              <form
                onSubmit={handleCreateAccount}
                className="bento-subcard p-3.5 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Nome (ex.: Nubank Casal)"
                    required
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={accountInst}
                    onChange={(e) => setAccountInst(e.target.value)}
                    placeholder="Banco (ex.: Nubank)"
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={accountBalanceInput}
                    onChange={(e) => setAccountBalanceInput(e.target.value)}
                    placeholder="Saldo (R$)"
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewAccountForm(false)}
                    className="min-h-[34px] px-3 rounded-full text-xs text-[var(--text-secondary)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[34px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
                  >
                    Adicionar Conta
                  </button>
                </div>
              </form>
            )}

            <ul className="space-y-2">
              {state.accounts.map((acc) => (
                <li
                  key={acc.id}
                  className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                      {acc.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {acc.institution}
                      {acc.isVaultAccount ? ' · Cofre Protegido' : ''}
                    </p>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                    {formatBRL(acc.currentBalanceCents)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Cartões */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCardIcon className="w-4 h-4 text-[var(--pop-violet)]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Cartões ({state.creditCards.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCardForm((p) => !p)}
                className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Cartão</span>
              </button>
            </div>

            {showNewCardForm && (
              <form
                onSubmit={handleCreateCard}
                className="bento-subcard p-3.5 space-y-2.5"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Nome do cartão"
                    required
                    className="col-span-2 min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={cardLimitInput}
                    onChange={(e) => setCardLimitInput(e.target.value)}
                    placeholder="Limite (R$)"
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
                  />
                  <input
                    type="text"
                    value={cardDigits}
                    onChange={(e) => setCardDigits(e.target.value)}
                    placeholder="4 dígitos"
                    maxLength={4}
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={cardClosingDay}
                    onChange={(e) => setCardClosingDay(e.target.value)}
                    aria-label="Dia de fechamento do cartão"
                    placeholder="Fecha dia"
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={cardDueDay}
                    onChange={(e) => setCardDueDay(e.target.value)}
                    aria-label="Dia de vencimento do cartão"
                    placeholder="Vence dia"
                    className="min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCardForm(false)}
                    className="min-h-[34px] px-3 rounded-full text-xs text-[var(--text-secondary)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[34px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
                  >
                    Adicionar Cartão
                  </button>
                </div>
              </form>
            )}

            <ul className="space-y-2">
              {state.creditCards.map((card) => (
                <li
                  key={card.id}
                  className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                      {card.name}
                      {card.lastFourDigits ? ` · •••• ${card.lastFourDigits}` : ''}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                    </p>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                    {formatBRL(card.limitCents)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </BentoCard>

      {/* Cenários de Demonstração & Backup Local-First */}
      <BentoCard
        title="Cenários Demo & Backup Portátil (Local-First)"
        subtitle="Seus dados ficam salvos localmente e podem ser exportados ou restaurados a qualquer momento"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Alternar Cenário Auditado
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {SCENARIO_BUTTONS.map((sc) => {
                const active = scenarioKey === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSwitchScenario(sc.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                      active
                        ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2.5">
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                data-testid="open-statement-import-settings"
                className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Importar Extrato (CSV/OFX)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportJSON}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--border-strong)] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Backup (.json)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-label="Selecionar arquivo JSON de backup"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--border-strong)] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={onResetScenario}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--border-strong)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restaurar Cenário</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDiagnosticsOpen(true)}
              data-testid="open-system-diagnostics"
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--border-strong)] cursor-pointer"
            >
              <Activity className="w-4 h-4 text-[var(--text-emerald)]" />
              <span>Diagnóstico &amp; Testes de Integridade</span>
            </button>

            <button
              type="button"
              onClick={handleClearStorage}
              className="min-h-[44px] px-4 rounded-full bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/40 text-xs font-bold text-[var(--text-coral)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Limpar LocalStorage</span>
            </button>
          </div>

          {backupMessage && (
            <p
              className={`text-xs font-semibold ${
                backupMessage.tone === 'ok'
                  ? 'text-[var(--text-emerald)]'
                  : 'text-[var(--text-coral)]'
              }`}
            >
              {backupMessage.text}
            </p>
          )}
        </div>
      </BentoCard>

      <Suspense fallback={null}>
        {isDiagnosticsOpen && (
          <LazySystemDiagnosticsModal
            isOpen={isDiagnosticsOpen}
            onClose={() => setIsDiagnosticsOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
};
