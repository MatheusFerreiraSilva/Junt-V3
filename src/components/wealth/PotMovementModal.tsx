import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, ShieldAlert, X } from 'lucide-react';
import { validatePotMovementForm } from '../../domain/wealthCoupleHelpers';
import type {
  BankAccount,
  Cents,
  ExperienceTier,
  ISODate,
  Pot,
  PotMovement,
  PotMovementType,
} from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { useFinanceData } from '../../context/FinanceContext';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';

export interface PotMovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  pots: Pot[];
  accounts: BankAccount[];
  experienceTier: ExperienceTier;
  referenceDate: ISODate;
  initialPotId?: string;
  initialType?: PotMovementType;
  initialAmountCents?: Cents;
  isShieldFloorBreached: boolean;
  onRecordMovement: (input: Omit<PotMovement, 'id' | 'monthKey'>) => void;
}

const MOVEMENT_TABS: Array<{
  type: PotMovementType;
  label: string;
  advancedOnly?: boolean;
}> = [
  { type: 'contribution', label: 'Aporte' },
  { type: 'redemption', label: 'Resgate' },
  { type: 'internal_pot_transfer', label: 'Entre Potes' },
  { type: 'mark_to_market', label: 'Atualizar Rendimento' },
];

export const PotMovementModal: React.FC<PotMovementModalProps> = ({
  isOpen,
  onClose,
  pots,
  accounts,
  experienceTier,
  referenceDate,
  initialPotId,
  initialType = 'contribution',
  initialAmountCents,
  isShieldFloorBreached,
  onRecordMovement,
}) => {
  const { snapshot } = useFinanceData();
  const { emitEvent } = useDopamineStage();
  const operationalAccounts = useMemo(() => {
    const nonVault = accounts.filter((a) => !a.isVaultAccount);
    return nonVault.length > 0 ? nonVault : accounts;
  }, [accounts]);

  const [movementType, setMovementType] =
    useState<PotMovementType>(initialType);
  const [potId, setPotId] = useState<string>(
    initialPotId ?? pots[0]?.id ?? '',
  );
  const [targetPotId, setTargetPotId] = useState<string>(pots[1]?.id ?? '');
  const [rawAmount, setRawAmount] = useState<string>('');
  const [markSign, setMarkSign] = useState<'positive' | 'negative'>('positive');
  const [linkedAccountId, setLinkedAccountId] = useState<string>(
    operationalAccounts[0]?.id ?? '',
  );
  const [date, setDate] = useState<ISODate>(referenceDate);
  const [justification, setJustification] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setMovementType(initialType);
    const resolvedPotId = initialPotId ?? pots[0]?.id ?? '';
    setPotId(resolvedPotId);
    const otherPot = pots.find((p) => p.id !== resolvedPotId);
    setTargetPotId(otherPot?.id ?? '');
    setRawAmount(
      initialAmountCents && initialAmountCents > 0
        ? (initialAmountCents / 100).toFixed(2).replace('.', ',')
        : '',
    );
    setMarkSign('positive');
    setLinkedAccountId(operationalAccounts[0]?.id ?? '');
    setDate(referenceDate);
    setJustification('');
  }, [
    isOpen,
    initialPotId,
    initialType,
    initialAmountCents,
    pots,
    operationalAccounts,
    referenceDate,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [isOpen, onClose]);

  if (!isOpen || pots.length === 0) return null;

  const selectedPot = pots.find((p) => p.id === potId) ?? pots[0];
  const parsedUnsignedCents = Math.abs(parseBRLInput(rawAmount));
  const effectiveAmountCents: Cents =
    movementType === 'mark_to_market' && markSign === 'negative'
      ? -parsedUnsignedCents
      : parsedUnsignedCents;

  const validation = validatePotMovementForm({
    type: movementType,
    potId: selectedPot.id,
    potPillar: selectedPot.pillar,
    targetPotId,
    amountCents: effectiveAmountCents,
    sourceBalanceCents: selectedPot.balanceCents,
    justification,
  });

  const showShieldPriorityTip =
    isShieldFloorBreached &&
    movementType === 'contribution' &&
    selectedPot.pillar !== 'shield_p1';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) return;

    onRecordMovement({
      potId: selectedPot.id,
      targetPotId:
        movementType === 'internal_pot_transfer' ? targetPotId : undefined,
      type: movementType,
      amountCents: effectiveAmountCents,
      date: date || referenceDate,
      justification: justification.trim() || undefined,
      linkedAccountId:
        movementType === 'contribution' || movementType === 'redemption'
          ? linkedAccountId || undefined
          : undefined,
    });
    if (movementType === 'contribution' && effectiveAmountCents > 0) {
      if (selectedPot.pillar === 'shield_p1') {
        const monthlyCost =
          snapshot.wealth.shieldStatus.essentialMonthlyBaseCents;
        const prevMonths =
          monthlyCost > 0 ? selectedPot.balanceCents / monthlyCost : 0;
        const nextMonths =
          monthlyCost > 0
            ? (selectedPot.balanceCents + effectiveAmountCents) / monthlyCost
            : 0;
        const crossed = [12, 6, 3, 1].find(
          (m) => prevMonths < m && nextMonths >= m,
        );
        if (crossed) {
          emitEvent('SHIELD_MONTHS_UNLOCKED', {
            milestoneKey: `shield_${crossed}m`,
            amountCents: selectedPot.balanceCents + effectiveAmountCents,
            label: `Escudo em ${crossed} ${crossed === 1 ? 'mês' : 'meses'}`,
            referenceDate,
          });
        } else {
          emitEvent('QUICK_LOG_ADDED', {
            amountCents: effectiveAmountCents,
            label: `Aporte no Escudo`,
            referenceDate,
          });
        }
      } else {
        emitEvent('QUICK_LOG_ADDED', {
          amountCents: effectiveAmountCents,
          label: selectedPot.name,
          referenceDate,
        });
      }
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pot-movement-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              id="pot-movement-modal-title"
              className="font-editorial text-xl font-bold text-[var(--text-primary)]"
            >
              Movimentar pote
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Transferências entre conta e potes preservam a soma zero no seu mês
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de movimentação de potes"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Seletor de Operação */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
          {MOVEMENT_TABS.map((tab) => {
            const active = movementType === tab.type;
            return (
              <button
                key={tab.type}
                type="button"
                aria-pressed={active}
                onClick={() => setMovementType(tab.type)}
                className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Pote Origem / Alvo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              {movementType === 'internal_pot_transfer'
                ? 'Pote de origem'
                : 'Pote selecionado'}
            </span>
            <select
              value={selectedPot.id}
              onChange={(e) => {
                const nextId = e.target.value;
                setPotId(nextId);
                if (nextId === targetPotId) {
                  const other = pots.find((p) => p.id !== nextId);
                  setTargetPotId(other?.id ?? '');
                }
              }}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {pots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatBRL(p.balanceCents)})
                </option>
              ))}
            </select>
          </label>

          {movementType === 'internal_pot_transfer' ? (
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Pote de destino
              </span>
              <select
                value={targetPotId}
                onChange={(e) => setTargetPotId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {pots
                  .filter((p) => p.id !== selectedPot.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatBRL(p.balanceCents)})
                    </option>
                  ))}
              </select>
            </label>
          ) : movementType === 'mark_to_market' ? (
            <div className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Sentido da variação
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMarkSign('positive')}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    markSign === 'positive'
                      ? 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)] text-[var(--text-emerald)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  + Rendimento
                </button>
                <button
                  type="button"
                  onClick={() => setMarkSign('negative')}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    markSign === 'negative'
                      ? 'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)] text-[var(--pop-coral)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  - Variação neg.
                </button>
              </div>
            </div>
          ) : (
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Conta vinculada (opcional)
              </span>
              <select
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="">Sem vínculo com conta</option>
                {operationalAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatBRL(acc.currentBalanceCents)})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Valor & Data */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              {movementType === 'mark_to_market'
                ? 'Variação de rendimento (R$)'
                : 'Valor (R$)'}
            </span>
            <input
              id="pot-movement-amount"
              type="text"
              inputMode="decimal"
              required
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              placeholder="Ex.: 1.500,00"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Data
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
            />
          </label>
        </div>

        {/* Alerta Educativo se Escudo < 3 meses e aporte em Pote 2/3 */}
        {showShieldPriorityTip && (
          <div className="rounded-2xl border border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/10 p-3 flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
            <AlertTriangle className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
            <span>
              Seu Escudo está abaixo de 3 meses. Considere direcionar parte
              deste valor para o <strong>Pote 1 (Escudo)</strong> primeiro.
            </span>
          </div>
        )}

        {/* Justificativa (obrigatória para resgate do Pote 1 Escudo) */}
        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-[var(--text-secondary)]">
            {movementType === 'redemption' && selectedPot.pillar === 'shield_p1'
              ? 'Justificativa obrigatória do resgate no Escudo (mín. 5 caracteres)'
              : 'Observação / Justificativa (opcional)'}
          </span>
          <input
            id="pot-movement-justification"
            type="text"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder={
              movementType === 'redemption' &&
              selectedPot.pillar === 'shield_p1'
                ? 'Ex.: Emergência clínica ou reparo urgente'
                : 'Ex.: Aporte mensal programado'
            }
            className="w-full min-h-[40px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
          />
        </label>

        {movementType === 'mark_to_market' && (
          <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--pop-cobalt)] shrink-0" />
            <span>
              Atualizar rendimento ajusta o saldo de mercado sem alterar o
              capital próprio aportado
              {experienceTier === 'essential' ? '.' : ' (Lei #7).'}
            </span>
          </p>
        )}

        {!validation.valid && rawAmount.trim() !== '' && (
          <div className="rounded-xl border border-[var(--pop-coral)]/40 bg-[var(--pop-coral)]/10 px-3 py-2 flex items-center gap-2 text-xs text-[var(--text-coral)]">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{validation.reason}</span>
          </div>
        )}

        {movementType === 'redemption' &&
          selectedPot.pillar === 'shield_p1' &&
          rawAmount.trim() === '' && (
            <p className="text-[11px] text-[var(--text-marigold)]">
              Proteção do Escudo: todo resgate no Pote 1 exige motivo
              registrado.
            </p>
          )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!validation.valid}
            className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 disabled:opacity-45 cursor-pointer"
          >
            Confirmar Movimentação
          </button>
        </div>
      </form>
    </div>
  );
};
