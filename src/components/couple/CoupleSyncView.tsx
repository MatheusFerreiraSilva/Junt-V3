import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cloud,
  CloudOff,
  Coffee,
  Download,
  HeartHandshake,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  getTodayLocalDate,
  markBackupExported,
} from '../../domain/backupReminderHelpers';
import { isFamilyPoolMode } from '../../domain/familyPoolHelpers';
import type { FamilyPoolMonthFlowSummary } from '../../domain/familyPoolViewHelpers';
import type { FireAutoSyncDisplayMeta } from '../../domain/fireAutoSyncController';
import type {
  BankAccount,
  Household,
  ISODate,
  MonthKey,
  PartnerEqualizationResult,
  Transaction,
} from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';
import { CopilotWhatsAppCard } from './CopilotWhatsAppCard';
import { PartnerEqualizationCard } from './PartnerEqualizationCard';

export interface CoupleSyncViewProps {
  household: Household;
  accounts: BankAccount[];
  equalization: PartnerEqualizationResult;
  copilotWhatsAppText: string;
  briefWhatsAppText?: string;
  referenceDate: ISODate;
  targetMonth: MonthKey;
  showCoupleFeatures: boolean;
  onRegisterSettlement: (
    tx: Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'>,
  ) => void;
  onOpenSettings: () => void;
  onOpenClosingRitual?: () => void;
  monthlySummary?: FamilyPoolMonthFlowSummary;
  onSwitchToFamilyPool?: () => void;
}

const SYNC_TONE_CLASSES: Record<FireAutoSyncDisplayMeta['tone'], string> = {
  neutral:
    'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
  emerald:
    'bg-[#10B981]/14 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
  cobalt:
    'bg-[#4B6BFB]/12 border-[#4B6BFB]/35 text-[#2D4AE0] dark:text-[#93C5FD]',
  amber:
    'bg-[#F9C846]/18 border-[#F59E0B]/40 text-[#92400E] dark:text-[#FCD34D]',
  coral:
    'bg-[#F15B4C]/12 border-[#F15B4C]/35 text-[#B91C1C] dark:text-[#FCA5A5]',
};

const FireCloudSyncStatusCard: React.FC = () => {
  const {
    autoSyncEnabled,
    setAutoSyncEnabled,
    autoSyncDisplay,
    lastFireSyncedAtLocal,
    fireSyncConflict,
    fireSyncBusy,
    isFireCloudConfigured,
    triggerManualFireSync,
    resolveFireSyncConflict,
    exportFirePortfolioJson,
  } = useFirePortfolio();
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const badgeTone = SYNC_TONE_CLASSES[autoSyncDisplay.tone];

  const handleExportBeforeConflict = () => {
    if (typeof window === 'undefined') return;
    try {
      const json = exportFirePortfolioJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const today = getTodayLocalDate();
      link.href = url;
      link.download = `junto-carteira-antes-da-escolha-${today}.json`;
      link.click();
      URL.revokeObjectURL(url);
      markBackupExported(today);
      void resolveFireSyncConflict('export_first');
      setDownloadNotice('Cópia salva neste aparelho. Agora escolha qual versão manter.');
    } catch {
      setDownloadNotice('Não foi possível baixar a cópia agora.');
    }
  };

  return (
    <div
      data-testid="fire-cloud-sync-card"
      className="bento-subcard p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {isFireCloudConfigured ? (
            <Cloud className="w-4 h-4 text-[#4B6BFB] shrink-0 mt-0.5" />
          ) : (
            <CloudOff className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 text-xs min-w-0">
            <p className="font-bold text-[var(--text-primary)]">
              Cópia na nuvem da Carteira de Longo Prazo
            </p>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              {autoSyncDisplay.description}
            </p>
            {lastFireSyncedAtLocal && (
              <p className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                Último envio bem-sucedido neste aparelho: {lastFireSyncedAtLocal}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            data-testid="fire-sync-status-badge"
            className={`px-3 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap ${badgeTone}`}
          >
            {autoSyncDisplay.label}
          </span>
          {isFireCloudConfigured && (
            <button
              type="button"
              disabled={fireSyncBusy}
              onClick={() => void triggerManualFireSync()}
              data-testid="fire-sync-now-btn"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fireSyncBusy ? 'animate-spin' : ''}`} />
              <span>Sincronizar agora</span>
            </button>
          )}
        </div>
      </div>

      {/* Interruptor opt-in suave (padrão desligado) */}
      <button
        type="button"
        role="switch"
        aria-checked={autoSyncEnabled}
        data-testid="fire-auto-sync-toggle"
        onClick={() => setAutoSyncEnabled(!autoSyncEnabled)}
        className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
      >
        <div className="min-w-0 space-y-0.5">
          <span className="block text-xs font-bold text-[var(--text-primary)]">
            Sincronizar Carteira FIRE automaticamente
          </span>
          <span className="block text-[11px] text-[var(--text-secondary)]">
            {isFireCloudConfigured
              ? 'Envia suas alterações após uma pequena pausa. Você continua no controle.'
              : 'Ative quando a nuvem estiver configurada. Hoje tudo fica só neste aparelho.'}
          </span>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap ${
            autoSyncEnabled
              ? 'bg-[var(--pop-lime)] text-[#141518]'
              : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          {autoSyncEnabled ? 'Ligado' : 'Desligado'}
        </span>
      </button>

      {downloadNotice && (
        <p role="status" aria-live="polite" className="text-[11px] font-semibold text-[var(--text-emerald)]">
          {downloadNotice}
        </p>
      )}

      {fireSyncConflict && (
        <div
          role="alert"
          data-testid="fire-sync-conflict-banner"
          className="rounded-xl border border-[#F15B4C]/35 bg-[#F15B4C]/10 p-3.5 space-y-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[var(--text-coral)] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-[var(--text-primary)]">
                Encontramos duas versões diferentes da sua carteira
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Nada foi substituído automaticamente. Você pode baixar uma cópia antes e decidir com calma qual versão manter.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={fireSyncBusy}
              onClick={handleExportBeforeConflict}
              data-testid="fire-sync-export-first-btn"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar cópia antes</span>
            </button>
            <button
              type="button"
              disabled={fireSyncBusy}
              onClick={() => void resolveFireSyncConflict('keep_local')}
              data-testid="fire-sync-keep-local-btn"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold cursor-pointer disabled:opacity-50"
            >
              Usar versão deste aparelho
            </button>
            <button
              type="button"
              disabled={fireSyncBusy}
              onClick={() => void resolveFireSyncConflict('use_remote')}
              data-testid="fire-sync-use-cloud-btn"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold cursor-pointer disabled:opacity-50"
            >
              Usar versão da nuvem
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const CoupleSyncView: React.FC<CoupleSyncViewProps> = ({
  household,
  accounts,
  equalization,
  copilotWhatsAppText,
  briefWhatsAppText,
  referenceDate,
  targetMonth,
  showCoupleFeatures,
  onRegisterSettlement,
  onOpenSettings,
  onOpenClosingRitual,
  monthlySummary,
  onSwitchToFamilyPool,
}) => {
  const isFamilyPool = isFamilyPoolMode(household);

  if (!showCoupleFeatures) {
    return (
      <div data-testid="couple-sync-solo-view" className="space-y-4">
        <BentoCard
          title="Modo Individual Ativo"
          subtitle="No perfil individual solo, todas as suas contas somam em um só lugar"
          rightAction={
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Ajustar Casa &amp; Perfil</span>
            </button>
          }
        >
          <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)]">
            <div className="bento-subcard p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-[var(--text-primary)]">
                  Foco 100% nas suas metas e decisões pessoais
                </p>
                <p>
                  Todas as despesas contam integralmente no seu ritmo e seus
                  combinados funcionam como metas pessoais. Se passar a dividir
                  contas com outra pessoa no futuro, basta alternar em Ajustes.
                </p>
              </div>
            </div>
          </div>
        </BentoCard>
        <FireCloudSyncStatusCard />
        {onOpenClosingRitual && (
          <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <Coffee className="w-5 h-5 text-[var(--text-marigold)] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[var(--text-primary)]">
                  Ritual do Café — fechar o mês com calma
                </p>
                <p className="text-[var(--text-secondary)]">
                  7 passos leves pra celebrar o que deu certo e começar o próximo ciclo leve.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenClosingRitual}
              data-testid="couple-sync-open-coffee-btn"
              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Abrir Ritual</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-testid="couple-sync-view" className="space-y-5">
      <PartnerEqualizationCard
        household={household}
        accounts={accounts}
        equalization={equalization}
        referenceDate={referenceDate}
        onRegisterSettlement={onRegisterSettlement}
        monthlyInflowsCents={monthlySummary?.inflowsCents}
        monthlyOutflowsCents={monthlySummary?.outflowsCents}
        monthlyContributedCents={monthlySummary?.contributedToPotsCents}
        onSwitchToFamilyPool={onSwitchToFamilyPool}
        onOpenSettings={onOpenSettings}
      />

      <CopilotWhatsAppCard
        copilotWhatsAppText={copilotWhatsAppText}
        briefWhatsAppText={briefWhatsAppText}
        monthKey={targetMonth}
        detailedLabel={
          isFamilyPool ? 'Resumo da família' : 'Com diferença do modo antigo'
        }
      />

      <FireCloudSyncStatusCard />

      {/* Nota de Paz + Atalho para Ajustes -> Casa & Perfil */}
      <div className="bento-subcard p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <HeartHandshake className="w-5 h-5 text-[var(--pop-violet)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">
              {isFamilyPool
                ? 'Dinheiro da Família ativo'
                : 'Modo antigo ativado'}
            </p>
            <p className="text-[var(--text-secondary)]">
              {isFamilyPool
                ? 'Todas as contas operacionais somam no caixa da casa — sem acerto entre vocês. Cada banco segue separado só para consulta.'
                : 'Você pode voltar ao Dinheiro da Família ou ajustar pesos deste modo antigo em Casa & Perfil.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="couple-sync-open-settings-btn"
          className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>
            {isFamilyPool ? 'Organização do dinheiro' : 'Editar em Ajustes'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {onOpenClosingRitual && (
        <div className="bento-subcard p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#F9C846]/30 bg-[#F9C846]/6">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-xl bg-[#F9C846]/20 text-[var(--text-marigold)] flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4" />
            </span>
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[var(--text-primary)]">
                Ritual do Café — fechamento em 7 atos
              </p>
              <p className="text-[var(--text-secondary)]">
                Janela oficial do dia 25 ao dia 5. Fora dela, você pode ensaiar no Modo Prévia sem alterar o mês real.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenClosingRitual}
            data-testid="couple-sync-open-coffee-btn"
            className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <span>Abrir Ritual</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
