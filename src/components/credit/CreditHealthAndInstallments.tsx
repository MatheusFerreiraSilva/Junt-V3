import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import { calculateInstallmentAnticipation } from '../../domain/creditDebitEngine';
import { formatMonthKeyShort } from '../../domain/creditMedicalHelpers';
import type {
  ActiveInstallmentCarnet,
  Cents,
  CreditCard,
  CreditHealthScoreResult,
  Household,
} from '../../types/finance';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface CreditHealthAndInstallmentsProps {
  creditScore: CreditHealthScoreResult;
  activeCarnets: ActiveInstallmentCarnet[];
  creditCards: CreditCard[];
  household: Household;
  onAnticipateInstallment: (
    installmentId: string,
    count: number,
    discountCents: Cents,
  ) => void;
}

export const CreditHealthAndInstallments: React.FC<
  CreditHealthAndInstallmentsProps
> = ({
  creditScore,
  activeCarnets,
  creditCards,
  household,
  onAnticipateInstallment,
}) => {
  const [anticipatingId, setAnticipatingId] = useState<string | null>(null);
  const [anticipateCount, setAnticipateCount] = useState(1);
  const [rawDiscount, setRawDiscount] = useState('0,00');

  const cardNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const card of creditCards) {
      map.set(card.id, card.name);
    }
    return map;
  }, [creditCards]);

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(household),
    [household],
  );

  const scopeBadgeLabel = (scope: ActiveInstallmentCarnet['purchase']['scope']) => {
    if (scope === 'couple') return 'Casal';
    if (scope === 'partnerA') return partnerA?.name ?? 'Titular';
    return partnerB?.name ?? 'Parceiro B';
  };

  const scoreToneColor =
    creditScore.score >= 80
      ? 'text-[var(--text-emerald)]'
      : creditScore.score >= 60
        ? 'text-[var(--text-marigold)]'
        : 'text-[var(--pop-coral)]';

  const openAnticipatePanel = (carnet: ActiveInstallmentCarnet) => {
    setAnticipatingId(carnet.purchase.id);
    setAnticipateCount(1);
    setRawDiscount('0,00');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Score de Uso Inteligente (0–100) + Alerta Condicional de Fragmentação */}
      <BentoCard
        title="Score de Uso Inteligente"
        subtitle="Saúde do cartão em tempo real"
        className="lg:col-span-5 space-y-4"
        rightAction={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-1 text-xs font-bold ${scoreToneColor}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{creditScore.gradeLabel}</span>
          </span>
        }
      >
        <div className="flex items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="credit-health-score"
              className={`font-editorial text-4xl sm:text-5xl font-bold tabular-nums ${scoreToneColor}`}
            >
              {creditScore.score}
            </span>
            <span className="text-sm font-semibold text-[var(--text-secondary)] tabular-nums">
              / 100
            </span>
          </div>
        </div>

        {/* 4 Pilares do Score */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bento-subcard px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">Teto parcelas</span>
            <strong className="tabular-nums text-[var(--text-primary)]">
              {creditScore.pillars.capRespectPts}/40
            </strong>
          </div>
          <div className="bento-subcard px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">À vista vs. Parc.</span>
            <strong className="tabular-nums text-[var(--text-primary)]">
              {creditScore.pillars.spotVsInstallmentPts}/25
            </strong>
          </div>
          <div className="bento-subcard px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">Antifragmentação</span>
            <strong className="tabular-nums text-[var(--text-primary)]">
              {creditScore.pillars.antiFragmentationPts}/20
            </strong>
          </div>
          <div className="bento-subcard px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">Folga de limite</span>
            <strong className="tabular-nums text-[var(--text-primary)]">
              {creditScore.pillars.limitHeadroomPts}/15
            </strong>
          </div>
        </div>

        {/* Regra Arquitetural Unificada: Alerta Condicional apenas se >= 3 micro-parcelas < R$ 150 */}
        {creditScore.showFragmentationAlert && (
          <div className="rounded-2xl border border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/12 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-marigold)]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Radar de Fragmentação ativo ({creditScore.fragmentedCount}{' '}
                micro-parcelas)
              </span>
            </div>
            <p className="text-xs text-[var(--text-primary)] leading-relaxed">
              Parcelamentos pequenos abaixo de R$ 150,00 estão gerando{' '}
              <strong className="tabular-nums">
                {formatBRL(creditScore.fragmentationMonthlyNoiseCents)}/mês
              </strong>{' '}
              de ruído fixo na fatura.
            </p>
          </div>
        )}

        {/* Dicas Práticas */}
        <ul className="space-y-1.5 pt-1">
          {creditScore.tips.map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-xs text-[var(--text-secondary)] leading-relaxed"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </BentoCard>

      {/* Lista de Carnês Ativos & Antecipação Inline */}
      <BentoCard
        title="Carnês & Parcelamentos Ativos"
        subtitle="Ocorrência única em memória · Antecipe parcelas futuras com desconto"
        className="lg:col-span-7 space-y-4"
        rightAction={
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
            <Layers className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>{activeCarnets.length} ativo(s)</span>
          </span>
        }
      >
        {activeCarnets.length === 0 ? (
          <div className="bento-subcard p-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Nenhum carnê de parcelamento ativo nesta visão.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Compras parceladas registradas no Simulador VPL ou no Omni-Input
              aparecem aqui automaticamente.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {activeCarnets.map((carnet) => {
              const { purchase } = carnet;
              const isAnticipating = anticipatingId === purchase.id;
              const totalCount = Math.max(1, purchase.installmentCount);
              const doneOrCurrent =
                carnet.currentInstallmentNumber ??
                Math.max(1, totalCount - carnet.remainingInstallments);
              const progressPct = Math.min(
                100,
                Math.round((doneOrCurrent / totalCount) * 100),
              );

              const discountCents = parseBRLInput(rawDiscount);
              const anticipationPreview = isAnticipating
                ? calculateInstallmentAnticipation({
                    purchase,
                    installmentsToAnticipate: anticipateCount,
                    discountAmountCents: discountCents,
                  })
                : null;

              return (
                <li
                  key={purchase.id}
                  className="bento-subcard p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {purchase.description}
                        </p>
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          · {scopeBadgeLabel(purchase.scope)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span>
                          {cardNameMap.get(purchase.creditCardId) ?? 'Cartão'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Parcela{' '}
                          {carnet.currentInstallmentNumber ?? 'Futura'}/
                          {purchase.installmentCount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Início {formatMonthKeyShort(purchase.firstInstallmentMonth)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                          {formatBRL(carnet.nextSliceCents)}/mês
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Restam {carnet.remainingInstallments}x{' '}
                          ({formatBRL(carnet.remainingBalanceCents)})
                        </p>
                      </div>

                      {!isAnticipating && (
                        <button
                          type="button"
                          onClick={() => openAnticipatePanel(carnet)}
                          className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--pop-lime)] cursor-pointer whitespace-nowrap"
                        >
                          <FastForward className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
                          <span>Antecipar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Barra de progresso do carnê */}
                  <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--bg-surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--pop-cobalt)] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Painel Compacto Inline de Antecipação */}
                  {isAnticipating && anticipationPreview && (
                    <div className="rounded-2xl border border-[var(--pop-cobalt)]/40 bg-[var(--bg-surface)] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Simular antecipação de parcelas finais
                        </span>
                        <button
                          type="button"
                          onClick={() => setAnticipatingId(null)}
                          aria-label="Fechar painel de antecipação"
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor={`ant-count-${purchase.id}`}
                            className="text-[11px] font-semibold text-[var(--text-secondary)]"
                          >
                            Quantidade de parcelas (1–
                            {carnet.remainingInstallments})
                          </label>
                          <input
                            id={`ant-count-${purchase.id}`}
                            type="number"
                            min={1}
                            max={carnet.remainingInstallments}
                            value={anticipateCount}
                            onChange={(e) =>
                              setAnticipateCount(
                                Math.max(
                                  1,
                                  Math.min(
                                    carnet.remainingInstallments,
                                    Number.parseInt(e.target.value, 10) || 1,
                                  ),
                                ),
                              )
                            }
                            className="w-full h-9 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`ant-discount-${purchase.id}`}
                            className="text-[11px] font-semibold text-[var(--text-secondary)]"
                          >
                            Desconto do banco (R$)
                          </label>
                          <input
                            id={`ant-discount-${purchase.id}`}
                            type="text"
                            inputMode="decimal"
                            value={rawDiscount}
                            onChange={(e) => setRawDiscount(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[var(--border-subtle)]">
                        <div className="space-y-0.5 tabular-nums">
                          <p className="text-[var(--text-secondary)]">
                            Bruto: {formatBRL(anticipationPreview.grossAnticipatedCents)} ·
                            Desconto: {formatBRL(anticipationPreview.discountAmountCents)}
                          </p>
                          <p className="font-bold text-[var(--text-emerald)]">
                            Total líquido hoje:{' '}
                            {formatBRL(anticipationPreview.netToPayTodayCents)} ·
                            Restam {anticipationPreview.newRemainingInstallments}x
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onAnticipateInstallment(
                              purchase.id,
                              anticipationPreview.anticipatedCount,
                              anticipationPreview.discountAmountCents,
                            );
                            setAnticipatingId(null);
                          }}
                          className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Confirmar Antecipação
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </BentoCard>
    </div>
  );
};
