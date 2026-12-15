import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  Check,
  Compass,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import { formatDateShortPtBr } from '../../domain/creditMedicalHelpers';
import { computeShieldTankMetrics } from '../../domain/wealthCoupleHelpers';
import type {
  DreamGoal,
  ISODate,
  Pot,
  PotMovementType,
  ShieldStatusResult,
} from '../../types/finance';
import { formatBRL, formatPercent, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface ThreePotsGridProps {
  pots: Pot[];
  shieldStatus: ShieldStatusResult;
  referenceDate: ISODate;
  onOpenPotModal: (potId: string, type: PotMovementType) => void;
  onAddDreamGoal: (dream: Omit<DreamGoal, 'id'>) => void;
  onAllocateToDreamGoal: (dreamId: string, amountCents: number) => void;
}

export const ThreePotsGrid: React.FC<ThreePotsGridProps> = ({
  pots,
  shieldStatus,
  referenceDate,
  onOpenPotModal,
  onAddDreamGoal,
  onAllocateToDreamGoal,
}) => {
  const pot1 = pots.find((p) => p.pillar === 'shield_p1');
  const pot2 = pots.find((p) => p.pillar === 'dreams_p2');
  const pot3 = pots.find((p) => p.pillar === 'freedom_p3');

  const tank = useMemo(
    () => computeShieldTankMetrics(shieldStatus),
    [shieldStatus],
  );

  const [isAddingDream, setIsAddingDream] = useState(false);
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamTargetRaw, setDreamTargetRaw] = useState('');
  const [dreamDate, setDreamDate] = useState<ISODate>('2027-12-15');

  const [allocatingDreamId, setAllocatingDreamId] = useState<string | null>(
    null,
  );
  const [allocAmountRaw, setAllocAmountRaw] = useState('500,00');

  const handleCreateDream = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmountCents = parseBRLInput(dreamTargetRaw);
    if (!dreamTitle.trim() || targetAmountCents <= 0) return;
    onAddDreamGoal({
      title: dreamTitle.trim(),
      targetAmountCents,
      allocatedAmountCents: 0,
      targetDate: dreamDate || referenceDate,
    });
    setDreamTitle('');
    setDreamTargetRaw('');
    setIsAddingDream(false);
  };

  const handleConfirmAllocate = (dreamId: string) => {
    const amountCents = parseBRLInput(allocAmountRaw);
    if (amountCents <= 0) return;
    onAllocateToDreamGoal(dreamId, amountCents);
    setAllocatingDreamId(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
      {/* POTE 1 — Escudo & Tranquilidade */}
      {pot1 && (
        <BentoCard className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--pop-cobalt)]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Pote 1 · Escudo</span>
                </span>
                <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                  {pot1.name}
                </h3>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full border text-xs font-bold tabular-nums ${
                  shieldStatus.isShieldFloorBreached
                    ? 'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)]/40 text-[var(--pop-coral)]'
                    : 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]'
                }`}
              >
                {formatPercent(shieldStatus.shieldProgressPercent, 0)} da meta
              </span>
            </div>

            <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatBRL(pot1.balanceCents)}
            </p>

            <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  shieldStatus.isShieldFloorBreached
                    ? 'bg-[var(--pop-coral)]'
                    : 'bg-[var(--pop-emerald)]'
                }`}
                style={{
                  width: `${Math.min(100, shieldStatus.shieldProgressPercent)}%`,
                }}
              />
            </div>

            <p className="text-xs text-[var(--text-secondary)] tabular-nums leading-relaxed">
              {shieldStatus.isShieldFloorBreached
                ? `Abaixo do piso de 3 meses (${formatBRL(shieldStatus.essentialMonthlyBaseCents * 3)}). Priorize este pote.`
                : `Piso de 3 meses protegido. Meta total: ${formatBRL(shieldStatus.shieldTargetCents)}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onOpenPotModal(pot1.id, 'contribution')}
              className="flex-1 min-h-[40px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Aportar</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPotModal(pot1.id, 'redemption')}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-coral)]/50 cursor-pointer"
            >
              <ArrowDownCircle className="w-3.5 h-3.5" />
              <span>Resgatar</span>
            </button>
          </div>
        </BentoCard>
      )}

      {/* POTE 2 — Sonhos & Projetos */}
      {pot2 && (
        <BentoCard className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--pop-violet)]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Pote 2 · Sonhos</span>
                </span>
                <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                  {pot2.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsAddingDream((prev) => !prev)}
                className="min-h-[32px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 hover:border-[var(--pop-violet)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingDream ? 'Fechar' : 'Novo Sonho'}</span>
              </button>
            </div>

            <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatBRL(pot2.balanceCents)}
            </p>

            {shieldStatus.isShieldFloorBreached && (
              <div className="rounded-xl border border-[var(--pop-marigold)]/40 bg-[var(--pop-marigold)]/10 px-3 py-2 flex items-center gap-2 text-[11px] text-[var(--text-primary)]">
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--text-marigold)] shrink-0" />
                <span>Escudo &lt; 3 meses: avance sonhos com cautela.</span>
              </div>
            )}

            {isAddingDream && (
              <form
                onSubmit={handleCreateDream}
                className="bento-subcard p-3 space-y-2.5 border-[var(--pop-violet)]/40"
              >
                <input
                  type="text"
                  required
                  value={dreamTitle}
                  onChange={(e) => setDreamTitle(e.target.value)}
                  placeholder="Título do sonho (ex.: Viagem Japão)"
                  className="w-full min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={dreamTargetRaw}
                    onChange={(e) => setDreamTargetRaw(e.target.value)}
                    placeholder="Meta R$ (ex.: 15.000,00)"
                    className="w-full min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                  />
                  <input
                    type="date"
                    required
                    value={dreamDate}
                    onChange={(e) => setDreamDate(e.target.value)}
                    className="w-full min-h-[36px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[36px] rounded-full bg-[var(--pop-violet)] text-white text-xs font-bold cursor-pointer"
                >
                  Salvar Sonho
                </button>
              </form>
            )}

            {shieldStatus.dreamProjections.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Nenhum sonho cadastrado ainda. Clique em &ldquo;Novo
                Sonho&rdquo; para planejar prazos e aporte mensal.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {shieldStatus.dreamProjections.map((dream) => {
                  const isAllocating = allocatingDreamId === dream.id;
                  return (
                    <li
                      key={dream.id}
                      className="bento-subcard p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                            {dream.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {formatBRL(dream.allocatedAmountCents)} /{' '}
                            {formatBRL(dream.targetAmountCents)} · Alvo{' '}
                            {formatDateShortPtBr(dream.targetDate)}
                          </p>
                        </div>
                        <span className="text-xs font-bold tabular-nums text-[var(--pop-violet)] shrink-0">
                          {formatPercent(dream.progressPercent, 0)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--pop-violet)]"
                          style={{ width: `${dream.progressPercent}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--text-secondary)] tabular-nums">
                          Aporte ideal:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {formatBRL(dream.requiredMonthlyContributionCents)}
                            /mês
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (isAllocating) {
                              setAllocatingDreamId(null);
                            } else {
                              setAllocatingDreamId(dream.id);
                              setAllocAmountRaw('500,00');
                            }
                          }}
                          className="min-h-[28px] px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--pop-violet)] cursor-pointer"
                        >
                          {isAllocating ? 'Fechar' : '+ Alocar no Sonho'}
                        </button>
                      </div>

                      {isAllocating && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Valor para alocar em ${dream.title}`}
                            value={allocAmountRaw}
                            onChange={(e) => setAllocAmountRaw(e.target.value)}
                            className="flex-1 min-h-[34px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmAllocate(dream.id)}
                            className="min-h-[34px] px-3 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Alocar</span>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onOpenPotModal(pot2.id, 'contribution')}
              className="flex-1 min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-violet)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aportar no Pote 2</span>
            </button>
          </div>
        </BentoCard>
      )}

      {/* POTE 3 — Liberdade Financeira */}
      {pot3 && (
        <BentoCard className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-emerald)]">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Pote 3 · Liberdade</span>
                </span>
                <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                  {pot3.name}
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]">
                {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')} meses
              </span>
            </div>

            <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatBRL(pot3.balanceCents)}
            </p>

            <p className="text-xs text-[var(--text-secondary)] tabular-nums leading-relaxed">
              Equivale a{' '}
              <strong className="text-[var(--text-primary)]">
                {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')} meses
              </strong>{' '}
              do seu custo essencial mensal (
              {formatBRL(shieldStatus.essentialMonthlyBaseCents)}/mês). Meta
              Fase 3: 24 meses.
            </p>

            {shieldStatus.isShieldFloorBreached && (
              <div className="rounded-xl border border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/10 p-3 flex items-start gap-2 text-xs text-[var(--text-primary)]">
                <AlertTriangle className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
                <span>
                  Educação Protocolo X: com Escudo abaixo de 3 meses, todo novo
                  aporte rende mais tranquilidade no Pote 1 antes do longo
                  prazo.
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onOpenPotModal(pot3.id, 'contribution')}
              className="flex-1 min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-emerald)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aportar</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPotModal(pot3.id, 'mark_to_market')}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Rendimento
            </button>
          </div>
        </BentoCard>
      )}
    </div>
  );
};
