import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Info,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  assertZeroSensitiveTokens,
  buildAnonymousDiagnosticReport,
  evaluateReleaseReadinessChecks,
  JUNTO_APP_VERSION,
} from '../../domain/releaseReadinessHelpers';
import { runAllJuntoSelfTests } from '../../domain/runAllSelfTests';
import { auditSnapshotInvariants } from '../../domain/runtimeInvariantAudit';
import { isGeminiCloudAvailable } from '../../services/geminiAdvisorService';
import { SNAPSHOT_SCHEMA_VERSION } from '../../services/storagePersistence';
import { DopamineSimulationWorkbench } from './DopamineSimulationWorkbench';

export interface SystemDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function measureJuntoLocalStorageKB(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return '0,0';
  }
  try {
    let totalBytes = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith('junto_')) continue;
      const val = window.localStorage.getItem(key) ?? '';
      totalBytes += (key.length + val.length) * 2;
    }
    return (totalBytes / 1024).toFixed(1).replace('.', ',');
  } catch {
    return '0,0';
  }
}

export const SystemDiagnosticsModal: React.FC<SystemDiagnosticsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { state, snapshot, syncStatus, isFirebaseConfigured } = useFinanceData();
  const { resolvedTheme } = useFinanceUI();
  const { fireState } = useFirePortfolio();
  const [activeTab, setActiveTab] = useState<'integrity' | 'dopamine'>('integrity');
  const [runCounter, setRunCounter] = useState(0);
  const [showLawsList, setShowLawsList] = useState(false);
  const [showSuitesList, setShowSuitesList] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [isOpen, onClose]);

  const diagnostics = useMemo(() => {
    if (!isOpen) return null;
    const testsReport = runAllJuntoSelfTests();
    const lawsReport = auditSnapshotInvariants(state, snapshot, fireState);
    const storageKB = measureJuntoLocalStorageKB();
    const hasSwSupport =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const isOnline =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
    const storageAvailable =
      typeof window !== 'undefined' && Boolean(window.localStorage);
    const copilotMode = isGeminiCloudAvailable() ? 'cloud_gemini' : 'offline_local';

    const readiness = evaluateReleaseReadinessChecks({
      totalSuites: testsReport.totalSuites,
      passedSuites: testsReport.passedSuites,
      totalInvariants: lawsReport.totalLaws,
      passedInvariants: lawsReport.passedCount,
      hasSwSupport,
      isOnline,
      firebaseConfigured: isFirebaseConfigured,
      copilotMode,
      hasLocalBackupMeta: storageAvailable,
      storageAvailable,
      profileMode: state.household.profileMode,
    });

    const anonymousReport = buildAnonymousDiagnosticReport(readiness, {
      generatedAtIso: new Date().toISOString(),
      themeLabel:
        resolvedTheme === 'obsidian_dark' ? 'Obsidian Studio' : 'Warm Paper',
      hasSwSupport,
      isOnline,
      storageKB,
    });

    return {
      testsReport,
      lawsReport,
      storageKB,
      readiness,
      anonymousReport,
      runIndex: runCounter,
    };
  }, [fireState, isFirebaseConfigured, isOpen, resolvedTheme, runCounter, snapshot, state]);

  if (!isOpen || !diagnostics) return null;

  const { testsReport, lawsReport, storageKB, readiness, anonymousReport } = diagnostics;
  const allCertified = readiness.overallStatus === 'ready_1_0';

  const handleCopyAnonymousReport = async () => {
    const check = assertZeroSensitiveTokens(anonymousReport);
    if (!check.safe) {
      setCopyStatus('Bloqueado: padrão sensível detectado no resumo.');
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(anonymousReport);
      }
      setCopyStatus('Resumo técnico copiado (zero dados pessoais).');
    } catch {
      setCopyStatus('Não foi possível acessar a área de transferência.');
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-diagnostics-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full sm:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl bento-card-zenith">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="system-diagnostics-title"
                className="font-editorial text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate"
              >
                Selo Juntô v{JUNTO_APP_VERSION} &amp; Diagnóstico
              </h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {testsReport.passedSuites}/{testsReport.totalSuites} Suítes ·{' '}
                {lawsReport.passedCount}/{lawsReport.totalLaws} Leis Invioláveis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar diagnóstico do sistema"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Seletor de Aba: Integridade vs Dopamina */}
        <div className="px-5 sm:px-6 pt-3 pb-2 border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-pressed={activeTab === 'integrity'}
            onClick={() => setActiveTab('integrity')}
            data-testid="diagnostics-tab-integrity"
            className={`min-h-[38px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'integrity'
                ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Selo 1.0 &amp; Integridade</span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'dopamine'}
            onClick={() => setActiveTab('dopamine')}
            data-testid="diagnostics-tab-dopamine"
            className={`min-h-[38px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'dopamine'
                ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Dopamina</span>
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {activeTab === 'dopamine' ? (
            <DopamineSimulationWorkbench />
          ) : (
            <>
              {/* Selo Juntô 1.0 */}
              <div
                data-testid="diagnostics-release-seal"
                className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                  allCertified
                    ? 'border-[var(--pop-emerald)]/45 bg-[var(--pop-emerald)]/10'
                    : 'border-[var(--pop-coral)]/45 bg-[var(--pop-coral)]/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {allCertified ? (
                      <ShieldCheck className="w-6 h-6 text-[var(--text-emerald)] shrink-0" />
                    ) : (
                      <XCircle className="w-6 h-6 text-[var(--text-coral)] shrink-0" />
                    )}
                    <div>
                      <p className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                        {readiness.headline}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {lawsReport.passedCount}/{lawsReport.totalLaws} Leis Invioláveis ·{' '}
                        {testsReport.passedSuites}/{testsReport.totalSuites} Suítes ({testsReport.totalAssertions} asserções em {testsReport.durationMs} ms)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyAnonymousReport()}
                      data-testid="diagnostics-copy-anonymous-btn"
                      className="min-h-[40px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
                    >
                      {copyStatus?.includes('copiado') ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Copiar diagnóstico técnico (sem dados pessoais)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRunCounter((c) => c + 1)}
                      className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reexecutar</span>
                    </button>
                  </div>
                </div>

                {copyStatus && (
                  <p role="status" aria-live="polite" className="text-xs font-semibold text-[var(--text-emerald)]">
                    {copyStatus}
                  </p>
                )}
              </div>

              {/* Checklist Selo 1.0 */}
              <section className="space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Checklist de Prontidão Release 1.0
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {readiness.checks.map((item) => (
                    <li
                      key={item.id}
                      className="bento-subcard px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {item.detail}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap inline-flex items-center gap-1 shrink-0 ${
                          item.status === 'pass'
                            ? 'bg-[var(--pop-emerald)]/15 text-[var(--text-emerald)]'
                            : item.status === 'warn'
                              ? 'bg-[var(--pop-coral)]/15 text-[var(--text-coral)]'
                              : 'bg-[#4B6BFB]/12 text-[#2D4AE0] dark:text-[#93C5FD]'
                        }`}
                      >
                        {item.status === 'pass' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : item.status === 'warn' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Info className="w-3 h-3" />
                        )}
                        <span>
                          {item.status === 'pass'
                            ? 'OK'
                            : item.status === 'warn'
                              ? 'Atenção'
                              : 'Info'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Resumo de Armazenamento Local */}
              <section className="space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" />
                  <span>Saúde Local-First (este aparelho)</span>
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Armazenamento
                    </span>
                    <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      {storageKB} KB
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                      Schema v{SNAPSHOT_SCHEMA_VERSION}
                    </span>
                  </div>

                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Nuvem
                    </span>
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {isFirebaseConfigured ? syncStatus : 'Somente local'}
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                      {state.pots.length} potes ativos
                    </span>
                  </div>

                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Contas / Lançamentos
                    </span>
                    <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      {state.accounts.length} / {state.transactions.length}
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      Registros ativos
                    </span>
                  </div>

                  <div className="bento-subcard p-3 space-y-0.5">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Versão
                    </span>
                    <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      v{JUNTO_APP_VERSION}
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      Selo oficial
                    </span>
                  </div>
                </div>
              </section>

              {/* 26 Leis Invioláveis ao Vivo */}
              <section className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowLawsList((prev) => !prev)}
                  aria-expanded={showLawsList}
                  className="w-full min-h-[40px] flex items-center justify-between text-left text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>
                    Auditoria ao Vivo — {lawsReport.totalLaws} Leis Invioláveis ({lawsReport.passedCount}/{lawsReport.totalLaws})
                  </span>
                  {showLawsList ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showLawsList && (
                  <ul className="space-y-2">
                    {lawsReport.laws.map((law) => (
                      <li
                        key={law.lawNumber}
                        className="bento-subcard px-3.5 py-2.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                            {law.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums break-words">
                            {law.detail}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1 shrink-0 ${
                            law.passed
                              ? 'bg-[var(--pop-emerald)]/15 text-[var(--text-emerald)]'
                              : 'bg-[var(--pop-coral)]/15 text-[var(--text-coral)]'
                          }`}
                        >
                          {law.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{law.passed ? 'Íntegra' : 'Falha'}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* 46 Suítes de Regressão */}
              <section className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowSuitesList((prev) => !prev)}
                  aria-expanded={showSuitesList}
                  className="w-full min-h-[40px] flex items-center justify-between text-left text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>
                    Suítes de Regressão Determinística ({testsReport.passedSuites}/{testsReport.totalSuites})
                  </span>
                  {showSuitesList ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showSuitesList && (
                  <ul className="space-y-2">
                    {testsReport.suites.map((suite) => (
                      <li
                        key={suite.name}
                        className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                            {suite.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {suite.assertions} asserções verificadas
                            {suite.error ? ` · Erro: ${suite.error}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1 shrink-0 ${
                            suite.passed
                              ? 'bg-[var(--pop-emerald)]/15 text-[var(--text-emerald)]'
                              : 'bg-[var(--pop-coral)]/15 text-[var(--text-coral)]'
                          }`}
                        >
                          {suite.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{suite.passed ? 'Aprovada' : 'Falhou'}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[var(--text-secondary)]">
            Zero PII · Juntô v{JUNTO_APP_VERSION}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 cursor-pointer"
          >
            Fechar Diagnóstico
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
