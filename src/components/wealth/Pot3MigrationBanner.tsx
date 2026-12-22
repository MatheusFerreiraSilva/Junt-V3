import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Info, Scale } from 'lucide-react';
import {
  applyPot3ToFireMigrationChoice,
  type ApplyPot3MigrationChoiceResult,
  type Pot3ToFireMigrationPlan,
} from '../../domain/freedomFireBridge';
import { buildMigrationChoiceCards } from '../../domain/freedomFireViewHelpers';
import type { Cents, ISODate, ProfileMode } from '../../types/finance';
import type {
  FireAssetPillar,
  Pot3FireMigrationResolution,
} from '../../types/fire';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface Pot3MigrationBannerProps {
  migrationPlan: Pot3ToFireMigrationPlan;
  portfolio: { pillars: readonly FireAssetPillar[] };
  profileMode?: ProfileMode;
  todayLocal: ISODate;
  onApplyChoice: (result: ApplyPot3MigrationChoiceResult) => void;
  onOpenDistributedContribution?: (amountCents: Cents, note?: string) => void;
}

export const Pot3MigrationBanner: React.FC<Pot3MigrationBannerProps> = ({
  migrationPlan,
  portfolio,
  profileMode = 'couple_standard',
  todayLocal,
  onApplyChoice,
  onOpenDistributedContribution,
}) => {
  const view = useMemo(
    () => buildMigrationChoiceCards(migrationPlan, profileMode),
    [migrationPlan, profileMode],
  );
  const [confirmingResolution, setConfirmingResolution] =
    useState<Pot3FireMigrationResolution | null>(null);

  if (!view.shouldShowBanner) return null;

  const selectedOption =
    view.options.find((opt) => opt.resolution === confirmingResolution) ?? null;

  const handleConfirm = () => {
    if (!selectedOption) return;
    const result = applyPot3ToFireMigrationChoice({
      record: migrationPlan.record,
      resolution: selectedOption.resolution,
      portfolio: { pillars: [...portfolio.pillars] },
      todayLocal,
    });
    onApplyChoice(result);
    setConfirmingResolution(null);

    if (
      selectedOption.resolution === 'distribute_by_target_weights' &&
      selectedOption.amountToHandleCents > 0 &&
      onOpenDistributedContribution
    ) {
      onOpenDistributedContribution(
        selectedOption.amountToHandleCents,
        'Valor trazido de Liberdade para a Carteira FIRE',
      );
    }
  };

  return (
    <BentoCard
      data-testid="pot3-migration-banner"
      className="border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/[0.06] space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-marigold)]">
            <Scale className="w-4 h-4 shrink-0" />
            <span>Conferir diferença · Liberdade</span>
          </div>
          <h3 className="font-editorial text-lg sm:text-xl font-bold text-[var(--text-primary)]">
            {view.headline}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {view.summaryText}
          </p>
        </div>
      </div>

      {/* Comparação lado a lado sem dupla contagem */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="bento-subcard p-3 space-y-0.5">
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Valor antigo guardado
          </span>
          <p className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatBRL(view.legacyBackupCents)}
          </p>
        </div>

        <div className="bento-subcard p-3 space-y-0.5 border-[#10B981]/30">
          <span className="text-[11px] font-semibold text-[#047857] dark:text-[#34D399]">
            Carteira FIRE atual
          </span>
          <p className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatBRL(view.fireValueCents)}
          </p>
        </div>

        <div className="bento-subcard p-3 space-y-0.5">
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Diferença a organizar
          </span>
          <p className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-marigold)]">
            {formatBRL(view.absGapCents)}
          </p>
        </div>
      </div>

      {/* Prévia da divisão quando existir sugestão */}
      {selectedOption?.resolution === 'distribute_by_target_weights' &&
        view.suggestedAllocations.length > 0 && (
          <div className="bento-subcard p-3 space-y-2 border-[var(--pop-emerald)]/35">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Divisão sugerida pelos percentuais da Carteira FIRE
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {view.suggestedAllocations.map((alloc) => (
                <div
                  key={alloc.pillarId}
                  className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-2"
                >
                  <span className="font-bold text-[var(--text-primary)]">
                    {alloc.ticker}
                  </span>
                  <p className="font-extrabold tabular-nums text-[var(--text-primary)] mt-0.5">
                    {formatBRL(alloc.amountCents)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Confirmação explícita ou lista de escolhas */}
      {selectedOption ? (
        <div
          data-testid="pot3-migration-confirm-box"
          className="bento-subcard p-3.5 border-[var(--border-strong)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              {selectedOption.title}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {selectedOption.confirmationPrompt}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingResolution(null)}
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              data-testid="pot3-migration-confirm-btn"
              className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Confirmar escolha</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-2.5 ${
            view.options.length === 3 ? 'lg:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          {view.options.map((opt) => (
            <button
              key={opt.resolution}
              type="button"
              data-testid={`pot3-migration-option-${opt.resolution}`}
              onClick={() => setConfirmingResolution(opt.resolution)}
              className={`min-h-[56px] p-3 rounded-2xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                opt.recommended
                  ? 'bg-[var(--bg-surface)] border-[var(--border-strong)] hover:border-[var(--pop-lime)]'
                  : 'bg-[var(--bg-surface-elevated)]/65 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {opt.title}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                  {opt.description}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
            </button>
          ))}
        </div>
      )}

      <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0" />
        <span>{view.safetyNote}</span>
      </p>
    </BentoCard>
  );
};
