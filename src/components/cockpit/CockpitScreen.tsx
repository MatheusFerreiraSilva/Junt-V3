import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Coffee,
  CreditCard,
  Gauge,
  GraduationCap,
  ListOrdered,
  Plus,
  Sparkles,
  Stethoscope,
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
import {
  buildCockpitFreedomPillText,
  buildFreedomScreenViewModel,
} from '../../domain/fireFreedomViewHelpers';
import { JUNTO_APP_VERSION } from '../../domain/releaseReadinessHelpers';
import { buildUnifiedLocalBackupBundle } from '../../domain/syncAndSecurityHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { exportSnapshotAsJSON } from '../../services/storagePersistence';
import type { SubModuleId, SuperTabId } from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { BackupReminderBanner } from '../ui/BackupReminderBanner';
import type { FlowSubTab } from '../flow/FlowHubScreen';
import { AllowanceMiniCard } from './AllowanceMiniCard';
import { FixedCommitmentsView } from './FixedCommitmentsView';
import { PacingDetailView } from './PacingDetailView';
import { SafeToSpendDetailView } from './SafeToSpendDetailView';
import { SafeToSpendHeroCard } from './SafeToSpendHeroCard';
import { UpcomingDaysCard } from './UpcomingDaysCard';

export interface CockpitScreenProps {
  subModule?: SubModuleId;
  onNavigateSubModule?: (superTab: SuperTabId, subModule: SubModuleId) => void;
  onNavigateFlow: (tab?: FlowSubTab) => void;
  onNavigateCredit: () => void;
}

export const CockpitScreen: React.FC<CockpitScreenProps> = ({
  subModule = 'overview',
  onNavigateSubModule,
  onNavigateFlow,
  onNavigateCredit,
}) => {
  const { state, snapshot, isFirebaseConfigured } = useFinanceData();
  const {
    targetMonth,
    openOmni,
    openSubModule,
    setClosingRitualOpen,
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
  } = useFinanceUI();
  const { toggleFixedBillStatus, switchScenario } = useFinanceActions();
  const {
    fireState,
    isFireEnabled,
    exportFirePortfolioJson,
    autoSyncEnabled,
    autoSyncStatus,
  } = useFirePortfolio();
  const isFireCloudSyncActive =
    autoSyncEnabled && autoSyncStatus === 'idle_synced';
  const { isCinemaActive } = useDopamineStage();

  const isAnyModalOrCinemaOpen =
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

  const handleDownloadCockpitBackup = () => {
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
    } catch {
      // Silencioso em caso de bloqueio de download
    }
  };

  const navigateSub = onNavigateSubModule ?? openSubModule;

  const cockpitFreedomPillText = useMemo(() => {
    if (!isFireEnabled || fireState.settings.showCockpitFreedomPill !== true) {
      return null;
    }
    return buildCockpitFreedomPillText(buildFreedomScreenViewModel(fireState));
  }, [fireState, isFireEnabled]);

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const {
    cockpit,
    visibilityFlags,
    medical,
    recurrences,
    cardCycles,
    closingEligibility,
  } = snapshot;
  const isSolo = state.household.profileMode === 'individual_solo';

  const greetingHeadline = useMemo(() => {
    if (isSolo) {
      return `Olá, ${partnerA?.name ?? 'Você'}`;
    }
    if (partnerA && partnerB) {
      return `Olá, ${partnerA.name} & ${partnerB.name}`;
    }
    return `Olá, ${partnerA?.name ?? state.household.name}`;
  }, [isSolo, partnerA, partnerB, state.household.name]);

  const hasMonthActivity = useMemo(() => {
    const hasTxInMonth = state.transactions.some(
      (tx) => tx.monthKey === targetMonth,
    );
    return (
      cockpit.safeToSpend.availableIncomeCents > 0 ||
      hasTxInMonth ||
      cockpit.fixedBillsSummary.totalCount > 0 ||
      state.installments.length > 0
    );
  }, [
    cockpit.fixedBillsSummary.totalCount,
    cockpit.safeToSpend.availableIncomeCents,
    state.installments.length,
    state.transactions,
    targetMonth,
  ]);

  const urgentTopCommitments = useMemo(() => {
    const rows: Array<{
      id: string;
      kindLabel: string;
      title: string;
      day: number;
      amountCents: number;
      statusLabel: string;
      billId?: string;
    }> = [];

    for (const item of cockpit.fixedBillsSummary.items) {
      if (item.status === 'paid') continue;
      rows.push({
        id: `bill_${item.bill.id}`,
        kindLabel: 'Fixa',
        title: item.bill.title,
        day: item.bill.dueDay,
        amountCents: item.effectiveAmountCents,
        statusLabel: item.status === 'reserved' ? 'Reservada' : 'Pendente',
        billId: item.bill.id,
      });
    }

    for (const occ of recurrences.pendingOccurrences) {
      const m = /^\d{4}-\d{2}-(\d{2})$/.exec(occ.expectedDate);
      const day = m ? Number.parseInt(m[1], 10) : 15;
      rows.push({
        id: `occ_${occ.occurrenceKey}`,
        kindLabel: occ.anomaly ? `Recorr. +${Math.round(occ.anomaly.deviationPercent)}%` : 'Recorrente',
        title: occ.title,
        day,
        amountCents: occ.amountCents,
        statusLabel: 'Prevista',
      });
    }

    for (const card of cardCycles.cards) {
      if (card.committedLimitCents <= 0) continue;
      rows.push({
        id: `card_${card.cardId}`,
        kindLabel: 'Fatura',
        title: card.cardName,
        day: card.dueDay,
        amountCents: card.committedLimitCents,
        statusLabel: `Dia ${card.dueDay}`,
      });
    }

    rows.sort((a, b) => a.day - b.day);
    return rows.slice(0, 4);
  }, [
    cardCycles.cards,
    cockpit.fixedBillsSummary.items,
    recurrences.pendingOccurrences,
  ]);

  if (subModule === 'safe_to_spend') {
    return <SafeToSpendDetailView />;
  }

  if (subModule === 'pacing') {
    return <PacingDetailView />;
  }

  if (subModule === 'fixed_commitments') {
    return <FixedCommitmentsView onNavigateFlow={onNavigateFlow} />;
  }

  const hasPendingShiftsSignal =
    visibilityFlags.showMedicalModule &&
    medical.shiftsSummary.pendingReceivableCount > 0;
  const hasAnomalySignal = recurrences.anomalies.length > 0;
  const hasClosingSignal = closingEligibility.isWindowOpen;
  const showSmartStrip =
    hasMonthActivity &&
    (hasPendingShiftsSignal || hasAnomalySignal || hasClosingSignal);

  const { foodPacing } = cockpit;
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(foodPacing.elapsedTimeRatio * 100)),
  );
  const usedPct = Math.min(
    100,
    Math.max(0, Math.round(foodPacing.budgetUsedRatio * 100)),
  );

  return (
    <div data-testid="cockpit-overview" className="space-y-5">
      {/* Saudação Editorial & Banner Contextual Faculdade */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            {greetingHeadline}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Visão essencial da competência{' '}
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {targetMonth}
            </span>
          </p>
        </div>

        {visibilityFlags.showCollegeBanner && (
          <div className="rounded-2xl border border-[var(--pop-cobalt)]/35 bg-[var(--pop-cobalt)]/10 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <GraduationCap className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
            <span>
              Modo Faculdade — foco em bolsa, rateio simples e metas do semestre
            </span>
          </div>
        )}
      </div>

      {/* Pílula opcional e silenciosa de Liberdade (V2-29, opt-in) */}
      {cockpitFreedomPillText && (
        <button
          type="button"
          data-testid="cockpit-freedom-pill"
          onClick={() => navigateSub('wealth', 'fire_freedom')}
          className="min-h-[36px] max-w-full px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors cursor-pointer tabular-nums"
        >
          <span className="truncate">{cockpitFreedomPillText}</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      )}

      {/* Estado Vazio (Clean Slate) */}
      {!hasMonthActivity ? (
        <BentoCard className="py-8 px-6 text-center space-y-5">
          <div className="flex justify-center">
            <JuntoMascot mood="cloud_calm" size="lg" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
              Seu painel está limpo e pronto para começar
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Registre sua primeira receita, saldo inicial ou conta fixa para o
              Juntô calcular automaticamente seu Livre Hoje com segurança.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openOmni('income')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Primeira receita</span>
            </button>
            <button
              type="button"
              onClick={() => switchScenario('couple_standard')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--pop-pink)]" />
              <span>Ver exemplo pronto</span>
            </button>
          </div>
        </BentoCard>
      ) : (
        <>
          {/* Bloco 1 (Topo Full-Width): Hero Livre para Gastar */}
          <SafeToSpendHeroCard
            safeToSpend={cockpit.safeToSpend}
            targetMonth={targetMonth}
            effectiveScope={cockpit.effectiveScope}
            partnerAName={partnerA?.name}
            partnerBName={partnerB?.name}
            onNavigateToFlow={() => onNavigateFlow('ledger')}
            onQuickExpense={() => openOmni('expense')}
            onOpenDetail={() => navigateSub('cockpit', 'safe_to_spend')}
          />

          {/* Lembrete discreto de backup apenas no iPhone/Safari após 7 dias sem cópia */}
          <BackupReminderBanner
            variant="cockpit"
            testId="cockpit-backup-reminder-banner"
            isCloudSyncActive={isFirebaseConfigured}
            isFireCloudSyncActive={isFireCloudSyncActive}
            isSandboxOrOnboarding={!hasMonthActivity || isOnboardingOpen}
            isModalOrCinemaOpen={isAnyModalOrCinemaOpen}
            onDownloadBackup={handleDownloadCockpitBackup}
          />

          {/* Faixa Contextual Inteligente (apenas com sinais reais) */}
          {showSmartStrip && (
            <div
              data-testid="cockpit-smart-strip"
              className="flex flex-wrap items-center gap-2.5"
            >
              {hasPendingShiftsSignal && (
                <button
                  type="button"
                  onClick={() => navigateSub('operations', 'shifts')}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#8B5CF6]/12 border border-[#8B5CF6]/35 text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[#8B5CF6] cursor-pointer"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span className="tabular-nums">
                    {medical.shiftsSummary.pendingReceivableCount} plantão(ões)
                    aguardando repasse ({formatBRL(medical.shiftsSummary.pendingNetCents)})
                  </span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}

              {hasAnomalySignal && (
                <button
                  type="button"
                  onClick={() => navigateSub('cockpit', 'fixed_commitments')}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#F15B4C]/12 border border-[#F15B4C]/35 text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[#F15B4C] cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--text-coral)]" />
                  <span className="tabular-nums">
                    {recurrences.anomalies.length} conta(s) recorrente(s) acima
                    de +20% da média
                  </span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}

              {hasClosingSignal && (
                <button
                  type="button"
                  onClick={() => setClosingRitualOpen(true)}
                  className="min-h-[38px] px-3.5 rounded-full bg-[#F9C846]/18 border border-[#F59E0B]/45 text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[#F59E0B] cursor-pointer"
                >
                  <Coffee className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
                  <span>Janela do Ritual do Café aberta</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Bloco Próximos dias (Protocolo 20 · V3-10) */}
          <UpcomingDaysCard
            onNavigateFlow={onNavigateFlow}
            onNavigateCredit={onNavigateCredit}
            onNavigateShifts={
              visibilityFlags.showMedicalModule
                ? () => navigateSub('operations', 'shifts')
                : undefined
            }
          />

          {/* Resumo opcional da Mesada do Mês (V3-12) */}
          <AllowanceMiniCard onOpenMesada={() => onNavigateFlow('ledger')} />

          {/* Resumo em 2 Colunas: Ritmo Diário + Contas Próximas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5">
              <BentoCard
                title="Ritmo Diário"
                subtitle="Velocidade de consumo variável"
                rightAction={
                  <button
                    type="button"
                    onClick={() => navigateSub('cockpit', 'pacing')}
                    data-testid="overview-open-pacing"
                    className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Abrir ritmo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                }
                className="h-full flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="bento-subcard p-3 flex items-start gap-3">
                    <Gauge className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                        {foodPacing.headline}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] leading-snug">
                        {foodPacing.humanMessage}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[var(--text-secondary)]">
                        Ciclo decorrido ({foodPacing.elapsedDays}/
                        {foodPacing.totalDaysInMonth}d)
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatPercent(foodPacing.elapsedTimeRatio * 100, 0)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--pop-cobalt)]"
                        style={{ width: `${elapsedPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs tabular-nums pt-1">
                      <span className="text-[var(--text-secondary)]">
                        Consumido ({formatBRL(foodPacing.totalSpentCents)})
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {foodPacing.noBudgetConfigured
                          ? 'Sem teto'
                          : formatPercent(foodPacing.budgetUsedRatio * 100, 0)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          foodPacing.status === 'critical'
                            ? 'bg-[var(--pop-coral)]'
                            : foodPacing.status === 'attention'
                              ? 'bg-[var(--pop-marigold)]'
                              : 'bg-[var(--pop-emerald)]'
                        }`}
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="bento-subcard px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    Média atual vs. cota sugerida
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">
                    {formatBRL(foodPacing.dailyAverageSpentCents)} /{' '}
                    {formatBRL(foodPacing.suggestedDailyQuotaCents)}
                  </span>
                </div>
              </BentoCard>
            </div>

            <div className="lg:col-span-7">
              <BentoCard
                title="Contas Próximas"
                subtitle="Top compromissos mais urgentes do ciclo"
                rightAction={
                  <button
                    type="button"
                    onClick={() => navigateSub('cockpit', 'fixed_commitments')}
                    data-testid="overview-open-commitments"
                    className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Ver todas</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                }
                className="h-full flex flex-col justify-between gap-4"
              >
                {urgentTopCommitments.length === 0 ? (
                  <div className="bento-subcard p-5 text-center space-y-2">
                    <CalendarClock className="w-5 h-5 text-[var(--text-emerald)] mx-auto" />
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Nenhuma conta ou fatura pendente nesta competência.
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Todas as contas fixas estão liquidadas ou protegidas.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {urgentTopCommitments.map((item) => (
                      <li
                        key={item.id}
                        className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                              {item.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)] shrink-0">
                              {item.kindLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                            Dia {item.day} · {formatBRL(item.amountCents)}
                          </p>
                        </div>

                        {item.billId ? (
                          <button
                            type="button"
                            onClick={() =>
                              toggleFixedBillStatus(item.billId!, targetMonth)
                            }
                            className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--pop-lime)] cursor-pointer shrink-0"
                          >
                            {item.statusLabel}
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                            {item.statusLabel}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    Fixas liquidadas: {cockpit.fixedBillsSummary.paidCount}/
                    {cockpit.fixedBillsSummary.totalCount}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">
                    Restante pendente:{' '}
                    {formatBRL(cockpit.fixedBillsSummary.pendingAmountCents)}
                  </span>
                </div>
              </BentoCard>
            </div>
          </div>
        </>
      )}

      {/* Rodapé discreto com atalhos de 1 clique */}
      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
        <span className="text-[var(--text-secondary)]">
          Atalhos rápidos do ciclo
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateFlow('ledger')}
            className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>Extrato Completo</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </button>

          <button
            type="button"
            onClick={onNavigateCredit}
            className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-[var(--pop-pink)]" />
            <span>Cartões &amp; Parcelas</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </button>
        </div>
      </footer>
    </div>
  );
};
