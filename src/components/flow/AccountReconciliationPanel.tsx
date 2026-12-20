import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import type { ReconciliationReason } from '../../types/finance';
import { formatBRL, formatPercent, parseBRLInput, safeSub } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';

const REASON_OPTIONS: Array<{ value: ReconciliationReason; label: string }> = [
  {
    value: 'untracked_small_expenses',
    label: 'Pequenos gastos não lançados (PIX/dinheiro)',
  },
  { value: 'bank_fee_or_iof', label: 'Tarifa bancária, IOF ou juros' },
  { value: 'yield_or_refund', label: 'Rendimento automático ou estorno' },
  { value: 'manual_calibration', label: 'Calibração manual direta com o app' },
];

export const AccountReconciliationPanel: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    reconcilingAccountId,
    setReconcilingAccountId,
    setImportOpen,
    referenceDate,
  } = useFinanceUI();
  const { calibrateAccountRealBalance } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const { rolloverSummary } = snapshot;
  const {
    accountAudits,
    householdPrecisionIndexPercent,
    monthlyAbsoluteDriftCents,
    monthlyDriftRatioPercent,
    needsStatementImportAlert,
    alertMessage,
  } = rolloverSummary;

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () =>
      reconcilingAccountId ??
      state.accounts.find((a) => !a.isVaultAccount)?.id ??
      state.accounts[0]?.id ??
      '',
  );
  const [balanceInput, setBalanceInput] = useState<string>('');
  const [reason, setReason] = useState<ReconciliationReason>('manual_calibration');
  const [note, setNote] = useState<string>('');

  // Consome foco externo vindo do Hub ou Cockpit
  useEffect(() => {
    if (!reconcilingAccountId) return;
    const exists = state.accounts.some((a) => a.id === reconcilingAccountId);
    if (exists) {
      setSelectedAccountId(reconcilingAccountId);
    }
    setReconcilingAccountId(null);
  }, [reconcilingAccountId, setReconcilingAccountId, state.accounts]);

  const activeAccount = useMemo(
    () =>
      state.accounts.find((a) => a.id === selectedAccountId) ??
      state.accounts[0] ??
      null,
    [selectedAccountId, state.accounts],
  );

  useEffect(() => {
    if (activeAccount) {
      setBalanceInput(
        formatBRL(activeAccount.currentBalanceCents, { showSymbol: false }),
      );
    }
  }, [activeAccount?.id, activeAccount?.currentBalanceCents]);

  const hasValidInput = /[0-9]/.test(balanceInput);
  const parsedRealCents = hasValidInput ? parseBRLInput(balanceInput) : 0;
  const deltaCents =
    activeAccount && hasValidInput
      ? safeSub(parsedRealCents, activeAccount.currentBalanceCents)
      : 0;

  const canSubmit = Boolean(activeAccount && hasValidInput && deltaCents !== 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !canSubmit) return;
    calibrateAccountRealBalance({
      accountId: activeAccount.id,
      realReportedBalanceCents: parsedRealCents,
      reason,
      date: referenceDate,
      note: note.trim() || undefined,
    });
    emitEvent('BANK_RECONCILED', {
      entityId: activeAccount.id,
      label: activeAccount.name,
      referenceDate,
    });
    setNote('');
  };

  const recentAdjustments = useMemo(() => {
    return [...(state.reconciliationAdjustments ?? [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }, [state.reconciliationAdjustments]);

  const accountNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of state.accounts) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [state.accounts]);

  return (
    <div data-testid="account-reconciliation-panel" className="space-y-5">
      {/* Resumo de Precisão Contábil (90 dias) */}
      <BentoCard
        title="Saldo Real & Calibração Bancária em 1 Toque"
        subtitle="Iguala o saldo do app ao banco sem distorcer orçamentos por categoria (Lei Inviolável #17)"
        rightAction={
          <span
            className={`px-3 py-1 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 tabular-nums ${
              householdPrecisionIndexPercent >= 98
                ? 'bg-[#10B981]/15 border-[#10B981]/35 text-[var(--text-emerald)]'
                : 'bg-[#F9C846]/18 border-[#F59E0B]/40 text-[var(--text-marigold)]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              Precisão 90d: {formatPercent(householdPrecisionIndexPercent, 1)}
            </span>
          </span>
        }
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatPill
            label="Índice de Precisão (90d)"
            value={formatPercent(householdPrecisionIndexPercent, 1)}
            hint="Quanto mais perto de 100%, menos desvios"
            tone={householdPrecisionIndexPercent >= 98 ? 'emerald' : 'marigold'}
          />
          <StatPill
            label="Desvio Acumulado no Mês"
            value={formatBRL(monthlyAbsoluteDriftCents)}
            hint={`${formatPercent(monthlyDriftRatioPercent, 2)} da renda líquida`}
            tone={needsStatementImportAlert ? 'coral' : 'neutral'}
          />
          <StatPill
            label="Ajustes Auditados"
            value={`${recentAdjustments.length}`}
            hint="Histórico imutável de calibrações"
            tone="cobalt"
          />
        </div>

        {/* Alerta de Drift > 2% com atalho direto para Importação CSV/OFX */}
        {needsStatementImportAlert && (
          <div
            role="alert"
            className="rounded-2xl border border-[#F15B4C]/45 bg-[#F15B4C]/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-[var(--text-coral)] shrink-0 mt-0.5" />
              <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                {alertMessage ??
                  'Desvio de reconciliação acima de 2% da renda líquida. Importe o extrato CSV/OFX para localizar lançamentos não registrados.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Importar Extrato CSV/OFX</span>
            </button>
          </div>
        )}
      </BentoCard>

      {/* Seletor de Conta & Formulário de Calibração */}
      {state.accounts.length === 0 ? (
        <BentoCard className="py-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhuma conta bancária cadastrada neste espaço.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Adicione uma conta em Ajustes para acompanhar e calibrar o saldo
            real.
          </p>
        </BentoCard>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Cartões de Contas */}
          <div className="xl:col-span-5 space-y-2.5">
            {accountAudits.map((audit) => {
              const isSelected = activeAccount?.id === audit.accountId;
              return (
                <button
                  key={audit.accountId}
                  type="button"
                  onClick={() => setSelectedAccountId(audit.accountId)}
                  data-testid={`reconcile-account-card-${audit.accountId}`}
                  className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#10B981]/10 border-[#10B981]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {audit.accountName}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {audit.institution} · Precisão{' '}
                        {formatPercent(audit.precisionScorePercent, 1)}
                      </p>
                    </div>
                    <span className="text-base font-extrabold text-[var(--text-primary)] tabular-nums shrink-0">
                      {formatBRL(audit.currentBalanceCents)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Formulário Inline de Calibração Auditada */}
          {activeAccount && (
            <BentoCard
              className="xl:col-span-7"
              title={`Calibrar: ${activeAccount.name}`}
              subtitle="Lei #17: ajusta o saldo da conta e registra delta sem contaminar metas de categoria"
            >
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Saldo calculado no Juntô
                    </span>
                    <p className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                      {formatBRL(activeAccount.currentBalanceCents)}
                    </p>
                  </div>

                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Delta da calibração
                    </span>
                    <p
                      data-testid="reconcile-delta-preview"
                      className={`text-base font-bold tabular-nums ${
                        deltaCents > 0
                          ? 'text-[var(--text-emerald)]'
                          : deltaCents < 0
                            ? 'text-[var(--text-coral)]'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatBRL(deltaCents, { showSign: true })}
                    </p>
                  </div>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Saldo real observado no banco hoje (R$)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={balanceInput}
                    onChange={(e) => setBalanceInput(e.target.value)}
                    data-testid="reconcile-real-balance-input"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold text-[var(--text-primary)] tabular-nums"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Motivo da diferença
                  </span>
                  <select
                    value={reason}
                    onChange={(e) =>
                      setReason(e.target.value as ReconciliationReason)
                    }
                    data-testid="reconcile-reason-select"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Observação opcional
                  </span>
                  <input
                    type="text"
                    placeholder="Ex.: conferência no extrato do app"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {deltaCents === 0
                      ? 'Informe um saldo diferente do atual para registrar o ajuste.'
                      : 'Pronto para gravar ajuste auditável.'}
                  </span>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    data-testid="submit-reconcile-balance"
                    className={`min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                      canSubmit
                        ? 'bg-[var(--pop-lime)] text-[#141518] cursor-pointer hover:brightness-95'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Calibrar &amp; Auditar</span>
                  </button>
                </div>
              </form>
            </BentoCard>
          )}
        </div>
      )}

      {/* Histórico Auditável de Ajustes (Lei #17) */}
      <BentoCard
        title="Log de Ajustes Auditados"
        subtitle="Prova matemática: saldo anterior + delta = saldo real reportado"
        rightAction={<History className="w-4 h-4 text-[var(--text-secondary)]" />}
      >
        {recentAdjustments.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Nenhum ajuste de reconciliação registrado até o momento.
          </p>
        ) : (
          <ul className="space-y-2">
            {recentAdjustments.map((adj) => (
              <li
                key={adj.id}
                data-testid={`reconcile-log-${adj.id}`}
                className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {accountNameMap.get(adj.accountId) ?? adj.accountId} ·{' '}
                      <span className="tabular-nums">
                        {formatBRL(adj.previousComputedBalanceCents)} &rarr;{' '}
                        {formatBRL(adj.realReportedBalanceCents)}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {adj.date} ·{' '}
                      {REASON_OPTIONS.find((r) => r.value === adj.reason)
                        ?.label ?? adj.reason}
                      {adj.note ? ` · ${adj.note}` : ''}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-xs sm:text-sm font-extrabold tabular-nums shrink-0 ${
                    adj.deltaCents >= 0
                      ? 'text-[var(--text-emerald)]'
                      : 'text-[var(--text-coral)]'
                  }`}
                >
                  {formatBRL(adj.deltaCents, { showSign: true })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </BentoCard>
    </div>
  );
};
