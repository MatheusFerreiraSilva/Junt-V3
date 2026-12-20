import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import {
  formatMonthKeyHuman,
  type CoffeeRitualDraft,
} from '../../../domain/coffeeRitualHelpers';
import type { CarryoverRoutingMode, ProfileMode } from '../../../types/finance';
import { formatBRL } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { JuntoMascot } from '../../shared/JuntoMascot';

export interface ActsOpeningAndReviewProps {
  actIndex: 0 | 1 | 2;
  draft: CoffeeRitualDraft;
  profileMode: ProfileMode;
  householdName: string;
  selectedRouting: CarryoverRoutingMode;
  onChangeRouting: (mode: CarryoverRoutingMode) => void;
}

const ROUTING_COPY: Record<
  CarryoverRoutingMode,
  { title: string; subtitle: string }
> = {
  keep_in_cash: {
    title: 'Manter livre no caixa',
    subtitle: 'Dá mais folga pro começo do novo mês',
  },
  route_to_wealth: {
    title: 'Guardar no Escudo e metas',
    subtitle: 'Transforma a sobra em tranquilidade',
  },
  split_50_50: {
    title: 'Dividir 50/50',
    subtitle: 'Metade livre no mês, metade pro Escudo',
  },
};

export const ActsOpeningAndReview: React.FC<ActsOpeningAndReviewProps> = ({
  actIndex,
  draft,
  profileMode,
  householdName,
  selectedRouting,
  onChangeRouting,
}) => {
  const [showCapFormula, setShowCapFormula] = useState(false);
  const { preview, availability } = draft;
  const closedLabel = formatMonthKeyHuman(availability.closedMonthKey);
  const targetLabel = formatMonthKeyHuman(availability.targetMonthKey);
  const isMedical = profileMode === 'medical_shift';

  if (actIndex === 0) {
    return (
      <section
        data-testid="coffee-act-1"
        className="space-y-5 junto-focus-pull-enter"
      >
        <div className="flex flex-col items-center text-center space-y-3 py-2">
          <JuntoMascot mood="cloud_calm" size="md" animate />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F9C846]/18 border border-[#F9C846]/40 text-[11px] font-bold text-[var(--text-marigold)]">
            <Coffee className="w-3.5 h-3.5" />
            <span>Ato 1 · Mesa Posta</span>
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight leading-tight">
            Bora fechar {closedLabel} com calma
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
            Um cafezinho de 2 minutos pra ver o que deu certo em{' '}
            <strong className="text-[var(--text-primary)]">{householdName}</strong>{' '}
            e preparar {targetLabel} sem culpa.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="bento-subcard p-3 space-y-1 text-center">
            <span className="text-[11px] text-[var(--text-secondary)] block">
              Entrou
            </span>
            <p className="text-xs sm:text-sm font-bold text-[var(--text-emerald)] tabular-nums">
              {formatBRL(preview.act1_Wrapped.realInflowsCents)}
            </p>
          </div>
          <div className="bento-subcard p-3 space-y-1 text-center">
            <span className="text-[11px] text-[var(--text-secondary)] block">
              Saiu
            </span>
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums">
              {formatBRL(preview.act1_Wrapped.realOutflowsCents)}
            </p>
          </div>
          <div className="bento-subcard p-3 space-y-1 text-center">
            <span className="text-[11px] text-[var(--text-secondary)] block">
              Saldo
            </span>
            <p
              className={`text-xs sm:text-sm font-bold tabular-nums ${
                preview.act1_Wrapped.netSavedCents >= 0
                  ? 'text-[var(--text-emerald)]'
                  : 'text-[var(--text-marigold)]'
              }`}
            >
              {formatBRL(preview.act1_Wrapped.netSavedCents)}
            </p>
          </div>
        </div>

        {isMedical && draft.pendingShiftsOutsideCashCount > 0 && (
          <div
            data-testid="coffee-pending-shifts-note"
            className="rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/10 p-3.5 flex items-start gap-2.5 text-xs"
          >
            <Stethoscope className="w-4 h-4 text-[var(--pop-violet)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-[var(--text-primary)]">
                {draft.pendingShiftsOutsideCashCount} plantão(ões) a receber fora do caixa
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Estimativa líquida de {formatBRL(draft.pendingShiftsOutsideCashCents)}{' '}
                — só entra no resumo quando o dinheiro cair de verdade.
              </p>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (actIndex === 1) {
    const netPositive = preview.act1_Wrapped.netSavedCents >= 0;
    return (
      <section
        data-testid="coffee-act-2"
        className="space-y-4 junto-focus-pull-enter"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-marigold)]">
            Ato 2 · O que Deu Paz
          </p>
          <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            As vitórias discretas de {closedLabel}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Todo mês tem coisa boa que passa batido. Olha o que segurou as pontas:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="bento-subcard p-3.5 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Contas em dia
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {draft.fixedBillsInGoodStanding} de {draft.fixedBillsTotal} contas fixas pagas ou separadas.
              </p>
            </div>
          </div>

          <div className="bento-subcard p-3.5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Ritmo dentro do combinado
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {draft.withinBudgetCount} categoria(s) no verde
                {draft.overBudgetCount > 0
                  ? ` · ${draft.overBudgetCount} pediu um pouco mais`
                  : ' · zero estouros'}
                .
              </p>
            </div>
          </div>

          <div className="bento-subcard p-3.5 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-[var(--text-marigold)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {draft.savedFromImpulseTotalCents > 0
                  ? 'Impulsos evitados (48h)'
                  : 'Escudo de emergência'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {draft.savedFromImpulseTotalCents > 0
                  ? `${formatBRL(draft.savedFromImpulseTotalCents)} protegidos antes de virar gasto.`
                  : `${preview.act1_Wrapped.shieldedMonths.toFixed(1).replace('.', ',')} meses de fôlego guardado.`}
              </p>
            </div>
          </div>

          <div className="bento-subcard p-3.5 flex items-start gap-3">
            <Coffee className="w-5 h-5 text-[var(--pop-violet)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Saldo do fechamento
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {netPositive
                  ? `Sobrou ${formatBRL(preview.act1_Wrapped.netSavedCents)} no caixa do mês.`
                  : `Fechou ${formatBRL(Math.abs(preview.act1_Wrapped.netSavedCents))} abaixo — sem drama, já recalibramos em ${targetLabel}.`}
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Ato 3 — Sobra pro Próximo Mês
  const rawCarryover = Math.max(0, preview.act2_CoupleAndCarryover.rawCarryoverCents);

  return (
    <section
      data-testid="coffee-act-3"
      className="space-y-4 junto-focus-pull-enter"
    >
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-marigold)]">
          Ato 3 · Sobra pro Próximo Mês
        </p>
        <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
          {rawCarryover > 0
            ? 'Pra onde vai a sobra?'
            : 'Mês fechou no limite certo'}
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          {rawCarryover > 0
            ? 'Escolha em 1 toque se a folga fica livre no caixa ou reforça o Escudo.'
            : `Não houve sobra pra carregar — ${targetLabel} começa zerado e leve.`}
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 text-center space-y-1">
        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
          Sobra real apurada em {closedLabel}
        </span>
        <div className="font-editorial text-3xl font-bold text-[var(--text-primary)] tabular-nums">
          <AnimatedNumberRoll
            valueCents={rawCarryover}
            format={(c) => formatBRL(c)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {preview.act2_CoupleAndCarryover.routingOptions.map((opt) => {
          const active = selectedRouting === opt.mode;
          const copy = ROUTING_COPY[opt.mode];
          return (
            <button
              key={opt.mode}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeRouting(opt.mode)}
              data-testid={`coffee-routing-${opt.mode}`}
              className={`min-h-[58px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--pop-lime)] bg-[var(--pop-lime)]/12'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  {copy.title}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {copy.subtitle}
                </p>
              </div>
              <div className="text-right shrink-0 text-[11px] tabular-nums space-y-0.5">
                <span className="block font-bold text-[var(--text-emerald)]">
                  Escudo: {formatBRL(opt.routedToWealthCents)}
                </span>
                <span className="block text-[var(--text-secondary)]">
                  Caixa: {formatBRL(opt.cashKeptCents)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowCapFormula((v) => !v)}
          aria-expanded={showCapFormula}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span>Teto de sobra: {draft.rolloverCapPercent}% (ver regra)</span>
          {showCapFormula ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
        {showCapFormula && (
          <p className="mt-1.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] p-2.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            O carregamento nunca ultrapassa {draft.rolloverCapPercent}% do teto
            configurado por mês, evitando inflar o orçamento seguinte com dinheiro
            que já precisa de destino.
          </p>
        )}
      </div>
    </section>
  );
};
