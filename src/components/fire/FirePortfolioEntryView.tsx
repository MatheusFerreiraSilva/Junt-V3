import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Info,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useFinanceData } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  computeCheckInZenStatus,
  computeOwnerFilteredPillarView,
} from '../../domain/firePortfolioViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { PortfolioPillarsGrid } from './portfolio/PortfolioPillarsGrid';
import { PortfolioSummaryHeader } from './portfolio/PortfolioSummaryHeader';
import { RecordContributionDrawer } from './portfolio/RecordContributionDrawer';
import { UpdateBalancesDrawer } from './portfolio/UpdateBalancesDrawer';

export interface FirePortfolioEntryViewProps {
  onOpenFreedom?: () => void;
}

const downloadFile = (body: string, name: string, type: string) => {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

const SEC_BTN =
  'min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--border-strong)] transition-colors';

export const FirePortfolioEntryView: React.FC<FirePortfolioEntryViewProps> = ({
  onOpenFreedom,
}) => {
  const { state } = useFinanceData();
  const {
    fireState,
    isFireEnabled,
    ownerFilter,
    setOwnerFilter,
    enableFirePortfolio,
    exportFirePortfolioJson,
    exportFirePortfolioCsv,
    importFirePortfolioJson,
    resetFirePortfolioToPreset,
  } = useFirePortfolio();

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [balancesOpen, setBalancesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const isSolo = state.household.profileMode === 'individual_solo';
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );
  const partnerALabel = partnerA?.name?.split(' ')[0] || 'Membro 1';
  const partnerBLabel = partnerB?.name?.split(' ')[0] || 'Membro 2';

  const view = useMemo(
    () => computeOwnerFilteredPillarView(fireState.pillars, ownerFilter),
    [fireState.pillars, ownerFilter],
  );

  const checkInStatus = useMemo(
    () => computeCheckInZenStatus(fireState.settings, new Date().toISOString()),
    [fireState.settings],
  );

  const recentContributions = useMemo(
    () => [...fireState.contributions].reverse().slice(0, 12),
    [fireState.contributions],
  );
  const snapshots = useMemo(
    () => [...fireState.annualSnapshots].sort((a, b) => b.year - a.year),
    [fireState.annualSnapshots],
  );

  const reviewedYear =
    fireState.pillars[0]?.taxRegime.taxNotesLastReviewedYear ?? 2026;

  const handleExport = (kind: 'json' | 'csv') => {
    downloadFile(
      kind === 'json' ? exportFirePortfolioJson() : exportFirePortfolioCsv(),
      `junto-carteira-fire-v1.${kind}`,
      kind === 'json' ? 'application/json' : 'text/csv',
    );
    setFeedback({
      ok: true,
      msg: kind === 'json' ? 'Backup JSON exportado.' : 'Planilha CSV exportada.',
    });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = importFirePortfolioJson(await file.text());
      setFeedback(
        res.ok
          ? { ok: true, msg: 'Backup importado com segurança.' }
          : { ok: false, msg: res.error },
      );
    } catch {
      setFeedback({ ok: false, msg: 'Falha ao ler arquivo selecionado.' });
    }
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetFirePortfolioToPreset();
    setConfirmReset(false);
    setFeedback({ ok: true, msg: 'Preset 45/25/15/15 restaurado em R$ 0,00.' });
  };

  return (
    <div data-testid="fire-portfolio-view" className="space-y-4">
      <PortfolioSummaryHeader
        view={view}
        partnerALabel={partnerALabel}
        partnerBLabel={partnerBLabel}
        isSolo={isSolo}
        ownerFilter={ownerFilter}
        onChangeOwnerFilter={setOwnerFilter}
        checkInStatus={checkInStatus}
        onOpenContribution={() => setContributionOpen(true)}
        onOpenUpdateBalances={() => setBalancesOpen(true)}
        onOpenFreedom={onOpenFreedom}
      />

      <PortfolioPillarsGrid
        rows={view.items}
        hasAnyBalance={view.hasAnyBalance}
        isFireEnabled={isFireEnabled}
        onEnableFire={enableFirePortfolio}
      />

      {/* Histórico recolhível de aportes e fotos anuais */}
      <BentoCard className="p-4 sm:p-5 space-y-3">
        <button
          type="button"
          onClick={() => setHistoryOpen((prev) => !prev)}
          data-testid="fire-history-toggle-btn"
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer min-h-[36px]"
        >
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Histórico da Carteira
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              {fireState.contributions.length} aporte(s) · {snapshots.length} foto(s) anual(is)
            </p>
          </div>
          {historyOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          )}
        </button>

        {historyOpen && (
          <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Aportes recentes
              </p>
              {recentContributions.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Nenhum aporte registrado ainda.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {recentContributions.map((rec) => (
                    <div
                      key={rec.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-bold text-[var(--text-primary)] tabular-nums">
                          {rec.date}
                          {rec.note ? ` · ${rec.note}` : ''}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {rec.lines
                            .filter((l) => l.amountCents > 0)
                            .map((l) => `${l.ticker} ${formatBRL(l.amountCents)}`)
                            .join(' · ')}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-extrabold text-[var(--text-primary)]">
                          {formatBRL(rec.totalAmountCents)}
                        </p>
                        {rec.residualTotalCents ? (
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Troco {formatBRL(rec.residualTotalCents)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Fotos anuais
              </p>
              {snapshots.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Nenhuma foto anual salva ainda. Marque a opção ao atualizar saldos.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      data-testid={`fire-snapshot-row-${snap.year}`}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <span className="font-bold text-[var(--text-primary)]">
                        {snap.year}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        Custo {formatBRL(snap.totalCostBasisCents)}
                      </span>
                      <span className="font-extrabold text-[var(--text-primary)]">
                        {formatBRL(snap.totalBalanceCents)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BentoCard>

      {/* Utilitários de backup & segurança recolhíveis */}
      <BentoCard className="p-4 sm:p-5 space-y-3">
        <button
          type="button"
          onClick={() => setBackupOpen((prev) => !prev)}
          data-testid="fire-backup-toggle-btn"
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer min-h-[36px]"
        >
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Backup & Segurança
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Armazenamento local isolado · regras fiscais {reviewedYear}
            </p>
          </div>
          {backupOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          )}
        </button>

        {(backupOpen || feedback !== null) && (
          <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleExport('json')}
                data-testid="fire-export-json-btn"
                className={SEC_BTN}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                data-testid="fire-export-csv-btn"
                className={SEC_BTN}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                data-testid="fire-import-json-btn"
                className={SEC_BTN}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar backup</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImport}
                className="hidden"
                data-testid="fire-import-file-input"
              />
              <button
                type="button"
                onClick={handleReset}
                data-testid="fire-reset-preset-btn"
                className={`min-h-[40px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                  confirmReset
                    ? 'bg-[#F15B4C] border-transparent text-white'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{confirmReset ? 'Confirmar reset' : 'Restaurar preset'}</span>
              </button>
              {confirmReset && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] px-3 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            {feedback && (
              <div
                role="status"
                data-testid="fire-backup-feedback"
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
                  feedback.ok
                    ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#047857] dark:text-[#34D399]'
                    : 'bg-[#F15B4C]/12 border-[#F15B4C]/30 text-[#B91C1C] dark:text-[#FCA5A5]'
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.msg}</span>
              </div>
            )}
          </div>
        )}
      </BentoCard>

      {/* Nota educativa sobre a próxima evolução + Rodapé CVM */}
      <p className="text-[11px] text-[var(--text-secondary)] px-1 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Em breve (V2-30): aporte inteligente Zero-IR e radar de desvio ±5 p.p. Preset educativo B3 (dez/2026: RV sem isenção R$ 20k · RF 15% na fonte). Não constitui recomendação (CVM).
        </span>
      </p>

      <RecordContributionDrawer
        isOpen={contributionOpen}
        onClose={() => setContributionOpen(false)}
        partnerALabel={partnerALabel}
        partnerBLabel={partnerBLabel}
        isSolo={isSolo}
        defaultOwnerScope={ownerFilter}
      />

      <UpdateBalancesDrawer
        isOpen={balancesOpen}
        onClose={() => setBalancesOpen(false)}
      />
    </div>
  );
};
