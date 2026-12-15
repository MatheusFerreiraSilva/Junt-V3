import React, { useMemo, useState } from 'react';
import { Check, Plus, Power, Trash2 } from 'lucide-react';
import { CAREER_COST_CATEGORY_LABEL } from '../../domain/creditMedicalHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type {
  CareerCost,
  CareerCostCategory,
  Household,
  MedicalCareerBreakEvenResult,
  ViewScope,
} from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface CareerBreakEvenCardProps {
  careerBreakEven: MedicalCareerBreakEvenResult;
  careerCosts: CareerCost[];
  household: Household;
  effectiveScope: ViewScope;
  onAddCareerCost: (input: Omit<CareerCost, 'id' | 'householdId'>) => void;
  onToggleCareerCost: (costId: string) => void;
  onDeleteCareerCost: (costId: string) => void;
}

const CATEGORY_OPTIONS: CareerCostCategory[] = [
  'crm_rqe',
  'insurance',
  'accounting',
  'postgrad',
  'equipment_transport',
];

export const CareerBreakEvenCard: React.FC<CareerBreakEvenCardProps> = ({
  careerBreakEven,
  careerCosts,
  household,
  effectiveScope,
  onAddCareerCost,
  onToggleCareerCost,
  onDeleteCareerCost,
}) => {
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(household),
    [household],
  );
  const doctorDefaultUid = partnerA?.uid ?? Object.keys(household.members)[0] ?? '';

  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CareerCostCategory>('crm_rqe');
  const [monthlyInput, setMonthlyInput] = useState('');
  const [doctorUid, setDoctorUid] = useState(doctorDefaultUid);

  const visibleCosts = useMemo(() => {
    return careerCosts.filter((cost) => {
      if (
        household.profileMode === 'individual_solo' ||
        effectiveScope === 'couple'
      ) {
        return true;
      }
      if (effectiveScope === 'partnerA') {
        return partnerA ? cost.doctorUid === partnerA.uid : true;
      }
      return partnerB ? cost.doctorUid === partnerB.uid : true;
    });
  }, [careerCosts, household.profileMode, effectiveScope, partnerA, partnerB]);

  const progressRatio = useMemo(() => {
    if (careerBreakEven.minimumShiftsPerMonth <= 0) {
      return careerBreakEven.completedOrPaidShiftsCount > 0 ? 1 : 0;
    }
    return Math.min(
      1,
      careerBreakEven.completedOrPaidShiftsCount /
        careerBreakEven.minimumShiftsPerMonth,
    );
  }, [
    careerBreakEven.completedOrPaidShiftsCount,
    careerBreakEven.minimumShiftsPerMonth,
  ]);

  const handleSubmitNewCost = (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyEquivalentCents = parseBRLInput(monthlyInput);
    if (!title.trim() || monthlyEquivalentCents <= 0) return;

    onAddCareerCost({
      title: title.trim(),
      category,
      monthlyEquivalentCents,
      doctorUid: doctorUid || doctorDefaultUid,
      isActive: true,
    });

    setTitle('');
    setMonthlyInput('');
    setIsAdding(false);
  };

  return (
    <BentoCard
      title="Break-Even de Custos da Carreira"
      subtitle="Quanto do seu mês paga CRM/RQE, seguro, contabilidade PJ, pós-graduação e transporte"
      rightAction={
        <button
          type="button"
          onClick={() => setIsAdding((prev) => !prev)}
          className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--pop-lime)] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAdding ? 'Cancelar' : 'Novo Custo'}</span>
        </button>
      }
    >
      {/* Hero do Break-Even */}
      <div className="bento-subcard p-4 space-y-3 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-snug">
              {careerBreakEven.totalMonthlyCareerCostCents > 0 ? (
                <>
                  Você precisa de{' '}
                  <span className="tabular-nums text-[var(--pop-cobalt)]">
                    {careerBreakEven.minimumShiftsPerMonth}
                  </span>{' '}
                  plantão(ões)/mês para pagar seus custos fixos de carreira (
                  <span className="tabular-nums">
                    {formatBRL(careerBreakEven.totalMonthlyCareerCostCents)}
                  </span>
                  /mês).
                </>
              ) : (
                'Nenhum custo estrutural de carreira ativo no momento.'
              )}
            </p>
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              Realizados/pagos no mês:{' '}
              <strong className="text-[var(--text-primary)]">
                {careerBreakEven.completedOrPaidShiftsCount}/
                {careerBreakEven.minimumShiftsPerMonth}
              </strong>{' '}
              · Overhead:{' '}
              <strong className="text-[var(--text-primary)]">
                {formatBRL(careerBreakEven.careerOverheadPerHourCents)}/h
              </strong>{' '}
              · Líquido médio/plantão:{' '}
              <strong className="text-[var(--text-primary)]">
                {formatBRL(careerBreakEven.averageNetPerShiftCents)}
              </strong>
            </p>
          </div>

          <span
            className={`px-3 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${
              careerBreakEven.isBreakEvenReached
                ? 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]'
                : 'bg-[var(--pop-cobalt)]/15 border-[var(--pop-cobalt)]/40 text-[var(--pop-cobalt)]'
            }`}
          >
            {careerBreakEven.isBreakEvenReached
              ? 'Break-even atingido'
              : 'Em cobertura'}
          </span>
        </div>

        <div className="w-full h-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className={`h-full transition-all ${
              careerBreakEven.isBreakEvenReached
                ? 'bg-[var(--pop-emerald)]'
                : 'bg-[var(--pop-cobalt)]'
            }`}
            style={{ width: `${Math.round(progressRatio * 100)}%` }}
          />
        </div>
      </div>

      {/* Formulário Inline para Novo Custo */}
      {isAdding && (
        <form
          onSubmit={handleSubmitNewCost}
          className="bento-subcard p-4 space-y-3 mb-4 border-[var(--pop-lime)]/40"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Descrição do custo
              </span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Anuidade CRM + RQE"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Equivalente mensal (R$)
              </span>
              <input
                type="text"
                required
                inputMode="decimal"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                placeholder="Ex.: 450,00"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Categoria
              </span>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as CareerCostCategory)
                }
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {CAREER_COST_CATEGORY_LABEL[cat]}
                  </option>
                ))}
              </select>
            </label>

            {partnerA && partnerB && (
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Profissional
                </span>
                <select
                  value={doctorUid}
                  onChange={(e) => setDoctorUid(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value={partnerA.uid}>{partnerA.name}</option>
                  <option value={partnerB.uid}>{partnerB.name}</option>
                </select>
              </label>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Adicionar Custo</span>
            </button>
          </div>
        </form>
      )}

      {/* Lista de Custos Estruturais */}
      {visibleCosts.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)]">
          Cadastre custos anuais ou mensais (rateados por mês) para saber seu
          ponto de equilíbrio real.
        </p>
      ) : (
        <ul className="space-y-2">
          {visibleCosts.map((cost) => (
            <li
              key={cost.id}
              className={`bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                !cost.isActive ? 'opacity-60' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {cost.title}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {CAREER_COST_CATEGORY_LABEL[cost.category]} ·{' '}
                  {cost.isActive ? 'Ativo no cálculo' : 'Pausado'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs sm:text-sm font-bold tabular-nums text-[var(--text-primary)]">
                  {formatBRL(cost.monthlyEquivalentCents)}/mês
                </span>

                <button
                  type="button"
                  onClick={() => onToggleCareerCost(cost.id)}
                  aria-label={
                    cost.isActive
                      ? `Pausar ${cost.title}`
                      : `Ativar ${cost.title}`
                  }
                  title={cost.isActive ? 'Pausar custo' : 'Reativar custo'}
                  className={`min-h-[34px] min-w-[34px] rounded-full border inline-flex items-center justify-center cursor-pointer ${
                    cost.isActive
                      ? 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteCareerCost(cost.id)}
                  aria-label={`Remover ${cost.title}`}
                  title="Remover custo"
                  className="min-h-[34px] min-w-[34px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--pop-coral)] hover:border-[var(--pop-coral)]/40 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </BentoCard>
  );
};
