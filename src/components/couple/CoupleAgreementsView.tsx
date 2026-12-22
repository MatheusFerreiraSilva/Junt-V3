import React, { useMemo, useState } from 'react';
import { CheckCircle2, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import { evaluateAllowanceBurnGauge } from '../../domain/decisionEngine';
import { isFamilyPoolMode } from '../../domain/familyPoolHelpers';
import type {
  AllowanceCommitment,
  AllowanceFundingSource,
  CoupleAgreement,
  DomainSnapshotInput,
  Member,
  MonthKey,
} from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { CoupleAgreementsBoard } from './CoupleAgreementsBoard';

export interface CoupleAgreementsViewProps {
  state: DomainSnapshotInput;
  targetMonth: MonthKey;
  agreements: CoupleAgreement[];
  members: Member[];
  currentAuthorUid: string;
  activeAllowanceCommitments: AllowanceCommitment[];
  showCoupleFeatures: boolean;
  onSaveAgreement: (
    agreement: Omit<
      CoupleAgreement,
      'id' | 'householdId' | 'updatedAt' | 'history'
    > & { id?: string },
  ) => void;
}

const SOURCE_OPTIONS: Array<{ id: AllowanceFundingSource; label: string }> = [
  { id: 'couple_allowance_pool', label: 'Mesada conjunta' },
  { id: 'partner_a_allowance', label: 'Mesada Pessoa A' },
  { id: 'partner_b_allowance', label: 'Mesada Pessoa B' },
  { id: 'dreams_pot', label: 'Pote 2 · Sonhos' },
];

export const CoupleAgreementsView: React.FC<CoupleAgreementsViewProps> = ({
  state,
  targetMonth,
  agreements,
  members,
  currentAuthorUid,
  activeAllowanceCommitments,
  showCoupleFeatures,
  onSaveAgreement,
}) => {
  const availableSources = useMemo(
    () =>
      showCoupleFeatures
        ? SOURCE_OPTIONS
        : SOURCE_OPTIONS.filter(
            (s) =>
              s.id !== 'partner_b_allowance' &&
              s.id !== 'couple_allowance_pool',
          ),
    [showCoupleFeatures],
  );

  const [selectedSource, setSelectedSource] = useState<AllowanceFundingSource>(
    showCoupleFeatures ? 'couple_allowance_pool' : 'partner_a_allowance',
  );

  const gauge = useMemo(
    () =>
      evaluateAllowanceBurnGauge({
        state,
        targetMonth,
        fundingSource: selectedSource,
      }),
    [state, targetMonth, selectedSource],
  );

  const zoneMeta =
    gauge.zone === 'coral'
      ? {
          badge: 'Zona Coral (> 50%)',
          badgeClass:
            'bg-[#F15B4C]/15 border-[#F15B4C]/40 text-[#C93629] dark:text-[#F87171]',
          barClass: 'bg-[#F15B4C]',
          description:
            'Mais da metade da mesada já está carimbada em parcelas ativas. Evite novas compras longas.',
        }
      : gauge.zone === 'amber'
        ? {
            badge: 'Zona Âmbar (30%–50%)',
            badgeClass:
              'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#B45309] dark:text-[#F9C846]',
            barClass: 'bg-[#F59E0B]',
            description:
              'Comprometimento moderado. Prefira compras à vista ou entrada híbrida nos próximos meses.',
          }
        : {
            badge: 'Zona Esmeralda (0%–30%)',
            badgeClass:
              'bg-[#10B981]/15 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
            barClass: 'bg-[#10B981]',
            description:
              'Mesada leve e saudável: espaço folgado para lazer espontâneo sem aperto.',
          };

  return (
    <div data-testid="couple-agreements-view" className="space-y-5">
      {/* Termômetro da Mesada (Burn Gauge — Lei #19) */}
      <BentoCard
        title="Termômetro da Mesada · Compromissos Carimbados (Lei #19)"
        subtitle="Parcelas de compras pessoais que já consomem parte da liberdade mensal"
        rightAction={
          <span
            data-testid="burn-gauge-zone-badge"
            className={`px-3 py-1 rounded-full border text-xs font-bold ${zoneMeta.badgeClass}`}
          >
            {zoneMeta.badge}
          </span>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {availableSources.map((src) => {
              const active = selectedSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedSource(src.id)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bento-subcard p-3.5 space-y-0.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Orçamento Base da Fonte
              </span>
              <p className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {formatBRL(gauge.monthlyAllowanceBudgetCents)}
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-0.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Comprometido em Parcelas
              </span>
              <p
                data-testid="burn-gauge-committed-cents"
                className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]"
              >
                {formatBRL(gauge.totalCommittedCents)} (
                {formatPercent(gauge.burnPercent, 1)})
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-0.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Saldo Livre na Mesada
              </span>
              <p className="text-lg font-extrabold tabular-nums text-[var(--text-emerald)]">
                {formatBRL(gauge.remainingFreeAllowanceCents)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="relative h-4 w-full rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${zoneMeta.barClass}`}
                style={{ width: `${Math.min(100, gauge.burnPercent)}%` }}
              />
              {/* Marcadores 30% e 50% */}
              <div
                aria-hidden="true"
                title="Limite Zona Verde (30%)"
                className="absolute top-0 bottom-0 w-0.5 bg-[var(--text-secondary)]/40"
                style={{ left: '30%' }}
              />
              <div
                aria-hidden="true"
                title="Limite Zona Âmbar (50%)"
                className="absolute top-0 bottom-0 w-0.5 bg-[var(--pop-coral)]/70"
                style={{ left: '50%' }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[var(--text-marigold)] shrink-0" />
                <span>{zoneMeta.description}</span>
              </span>
              <span className="tabular-nums font-semibold">
                Verde 0–30% · Âmbar 30–50% · Coral &gt; 50%
              </span>
            </div>
          </div>

          {/* Lista dos Compromissos Ativos ou Estado Celebratório */}
          {activeAllowanceCommitments.length === 0 ? (
            <div
              data-testid="allowance-empty-celebration"
              className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4 flex items-center gap-3 text-xs sm:text-sm"
            >
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  Mesada 100% descomprometida neste mês!
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Nenhuma parcela carimbada está consumindo sua mesada ativa em{' '}
                  {targetMonth}.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
                <span>
                  Compromissos ativos carimbados ({activeAllowanceCommitments.length})
                </span>
              </p>
              <ul className="space-y-2">
                {activeAllowanceCommitments.map((item) => (
                  <li
                    key={item.id}
                    className="bento-subcard p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {item.remainingInstallments} de {item.totalInstallments}{' '}
                        parcelas restantes · até {item.endMonthKey}
                      </p>
                    </div>
                    <strong className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                      {formatBRL(item.monthlyInstallmentCents)}/mês
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </BentoCard>

      {/* Combinados da Casa / Metas Pessoais */}
      {showCoupleFeatures ? (
        <CoupleAgreementsBoard
          agreements={agreements}
          members={members}
          currentAuthorUid={currentAuthorUid}
          isFamilyPool={isFamilyPoolMode(state.household)}
          isSolo={false}
          onSaveAgreement={onSaveAgreement}
        />
      ) : (
        <BentoCard
          title="Combinados Pessoais"
          subtitle="Registre suas próprias travas de teto e regras de compra consciente"
        >
          <div className="bento-subcard p-4 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-5 h-5 text-[var(--text-emerald)] shrink-0" />
            <span>
              Teto de parcelas ativo:{' '}
              <strong className="text-[var(--text-primary)]">
                {state.household.settings.installmentCapPercent}% da renda líquida
              </strong>
              . Você pode editar esse limite em Ajustes → Casa &amp; Perfil.
            </span>
          </div>
          <div className="mt-3">
            <CoupleAgreementsBoard
              agreements={agreements}
              members={members}
              currentAuthorUid={currentAuthorUid}
              isFamilyPool={isFamilyPoolMode(state.household)}
              isSolo
              onSaveAgreement={onSaveAgreement}
            />
          </div>
        </BentoCard>
      )}
    </div>
  );
};
