import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cloud,
  CloudOff,
  Coffee,
  HeartHandshake,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  getFireCloudSyncStatusLabel,
  isFireCloudSyncAvailable,
  pullFirePortfolioSnapshot,
  pushFirePortfolioSnapshot,
  type FireCloudSyncStateLabel,
} from '../../services/fireCloudSyncAdapter';
import type {
  BankAccount,
  Household,
  ISODate,
  MonthKey,
  PartnerEqualizationResult,
  Transaction,
} from '../../types/finance';
import type { FirePortfolioState } from '../../types/fire';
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
}

const SYNC_BADGE_MAP: Record<
  FireCloudSyncStateLabel,
  { label: string; tone: string }
> = {
  local_only: {
    label: 'Somente local',
    tone: 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
  },
  offline_pending: {
    label: 'Offline · pendente',
    tone: 'bg-[#F9C846]/18 border-[#F59E0B]/40 text-[#92400E] dark:text-[#FCD34D]',
  },
  ready: {
    label: 'Pronto para sincronizar',
    tone: 'bg-[#4B6BFB]/12 border-[#4B6BFB]/35 text-[#2D4AE0] dark:text-[#93C5FD]',
  },
  synced: {
    label: 'Sincronizado',
    tone: 'bg-[#10B981]/14 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
  },
  conflict: {
    label: 'Escolha uma versão',
    tone: 'bg-[#F15B4C]/12 border-[#F15B4C]/35 text-[#B91C1C] dark:text-[#FCA5A5]',
  },
};

const FireCloudSyncStatusCard: React.FC<{ household: Household }> = ({ household }) => {
  const { fireState, importFirePortfolioJson, exportFirePortfolioJson } = useFirePortfolio();
  const [syncState, setSyncState] = useState<FireCloudSyncStateLabel>(() =>
    getFireCloudSyncStatusLabel(),
  );
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [conflictRemote, setConflictRemote] = useState<FirePortfolioState | null>(null);
  const [busy, setBusy] = useState(false);

  const cloudAvailable = isFireCloudSyncAvailable();
  const badge = SYNC_BADGE_MAP[syncState];
  const actorUid = Object.keys(household.members)[0] ?? 'owner';

  const handleSyncPush = async (forceOverwrite = false) => {
    setBusy(true);
    try {
      const res = await pushFirePortfolioSnapshot(
        household.id,
        actorUid,
        fireState,
        { forceOverwrite },
      );
      setSyncState(res.status);
      setSyncMessage(res.message);
      setConflictRemote(res.status === 'conflict' && res.remoteState ? res.remoteState : null);
    } finally {
      setBusy(false);
    }
  };

  const handleKeepLocal = async () => {
    setConflictRemote(null);
    await handleSyncPush(true);
  };

  const handleUseCloud = async () => {
    const candidate = conflictRemote;
    setBusy(true);
    try {
      const target =
        candidate ?? (await pullFirePortfolioSnapshot(household.id)).remoteState ?? null;
      if (!target) {
        setSyncMessage('Não foi possível validar a versão da nuvem.');
        return;
      }
      const wrapped = exportFirePortfolioJson();
      const envelope = JSON.parse(wrapped) as Record<string, unknown>;
      const importRes = importFirePortfolioJson(
        JSON.stringify({ ...envelope, payload: target }),
      );
      if (importRes.ok) {
        setConflictRemote(null);
        setSyncState('synced');
        setSyncMessage('Versão da nuvem aplicada com segurança.');
      } else {
        setSyncMessage(importRes.error);
      }
    } catch {
      setSyncMessage('Não foi possível aplicar a versão da nuvem.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="fire-cloud-sync-card"
      className="bento-subcard p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {cloudAvailable ? (
            <Cloud className="w-4 h-4 text-[#4B6BFB] shrink-0 mt-0.5" />
          ) : (
            <CloudOff className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">
              Sincronização opcional da Carteira (FIRE)
            </p>
            <p className="text-[var(--text-secondary)]">
              {cloudAvailable
                ? 'Envia apenas a carteira validada (nunca rascunhos de simulação nem chaves).'
                : 'Seus dados ficam seguros somente neste aparelho. A nuvem é 100% opcional.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            data-testid="fire-sync-status-badge"
            className={`px-3 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap ${badge.tone}`}
          >
            {badge.label}
          </span>
          {cloudAvailable && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncPush(false)}
              data-testid="fire-sync-now-btn"
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
          )}
        </div>
      </div>

      {syncMessage && (
        <p role="status" aria-live="polite" className="text-[11px] text-[var(--text-secondary)]">
          {syncMessage}
        </p>
      )}

      {conflictRemote && (
        <div
          role="alert"
          data-testid="fire-sync-conflict-banner"
          className="rounded-xl border border-[#F15B4C]/35 bg-[#F15B4C]/10 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
        >
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <AlertTriangle className="w-4 h-4 text-[var(--text-coral)] shrink-0" />
            <span>Duas versões diferentes encontradas — nada foi sobrescrito.</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleKeepLocal()}
              data-testid="fire-sync-keep-local-btn"
              className="min-h-[36px] px-3 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold cursor-pointer"
            >
              Manter local
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUseCloud()}
              data-testid="fire-sync-use-cloud-btn"
              className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold cursor-pointer"
            >
              Usar nuvem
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
}) => {
  if (!showCoupleFeatures) {
    return (
      <div data-testid="couple-sync-solo-view" className="space-y-4">
        <BentoCard
          title="Modo Individual Ativo"
          subtitle="No perfil individual solo, não existe acerto bilateral entre parceiros"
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
        <FireCloudSyncStatusCard household={household} />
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
      />

      <CopilotWhatsAppCard
        copilotWhatsAppText={copilotWhatsAppText}
        briefWhatsAppText={briefWhatsAppText}
        monthKey={targetMonth}
      />

      <FireCloudSyncStatusCard household={household} />

      {/* Nota de Paz + Atalho para Ajustes -> Casa & Perfil */}
      <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <HeartHandshake className="w-5 h-5 text-[var(--pop-violet)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">
              Mesada individual não entra no acerto do casal
            </p>
            <p className="text-[var(--text-secondary)]">
              Apenas lançamentos de escopo conjunto compõem o rateio acima. Para
              alterar pesos de renda ou regra 50/50, use Casa &amp; Perfil.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="couple-sync-open-settings-btn"
          className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Editar Pesos em Ajustes</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {onOpenClosingRitual && (
        <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3 border border-[#F9C846]/30 bg-[#F9C846]/6">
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
            className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Abrir Ritual</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
