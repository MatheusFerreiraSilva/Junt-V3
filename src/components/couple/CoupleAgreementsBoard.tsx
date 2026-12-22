import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Handshake, Pencil, Plus, X } from 'lucide-react';
import type { CoupleAgreement, Member } from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';

export interface CoupleAgreementsBoardProps {
  agreements: CoupleAgreement[];
  members: Member[];
  currentAuthorUid: string;
  isFamilyPool?: boolean;
  isSolo?: boolean;
  onSaveAgreement: (
    agreement: Omit<
      CoupleAgreement,
      'id' | 'householdId' | 'updatedAt' | 'history'
    > & { id?: string },
  ) => void;
}

const RULE_TYPE_LABELS: Record<CoupleAgreement['ruleType'], string> = {
  installment_cap: 'Teto de Parcelas',
  unilateral_spend: 'Gasto Unilateral',
  split_rule: 'Organização antiga',
  custom: 'Combinado da Casa',
};

export const CoupleAgreementsBoard: React.FC<CoupleAgreementsBoardProps> = ({
  agreements,
  members,
  currentAuthorUid,
  isFamilyPool = true,
  isSolo = false,
  onSaveAgreement,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editValueLabel, setEditValueLabel] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const [expandedHistoryIds, setExpandedHistoryIds] = useState<
    Record<string, boolean>
  >({});

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newValueLabel, setNewValueLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newRuleType, setNewRuleType] =
    useState<CoupleAgreement['ruleType']>('custom');

  const resolveMemberName = (uid: string): string =>
    members.find((m) => m.uid === uid)?.name ?? uid;

  const startEditing = (agr: CoupleAgreement) => {
    setEditingId(agr.id);
    setEditTitle(agr.title);
    setEditValueLabel(agr.valueLabel);
    setEditDescription(agr.description);
  };

  const handleSaveEdit = (agr: CoupleAgreement) => {
    if (!editTitle.trim() || !editValueLabel.trim()) return;
    onSaveAgreement({
      id: agr.id,
      title: editTitle.trim(),
      description: editDescription.trim() || agr.description,
      ruleType: agr.ruleType,
      valueLabel: editValueLabel.trim(),
      updatedByUid: currentAuthorUid,
    });
    setEditingId(null);
  };

  const handleCreateAgreement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newValueLabel.trim()) return;
    onSaveAgreement({
      title: newTitle.trim(),
      description:
        newDescription.trim() || 'Combinado registrado em acordo mútuo.',
      ruleType: newRuleType,
      valueLabel: newValueLabel.trim(),
      updatedByUid: currentAuthorUid,
    });
    setNewTitle('');
    setNewValueLabel('');
    setNewDescription('');
    setNewRuleType('custom');
    setIsNewOpen(false);
  };

  const toggleHistory = (id: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <BentoCard
      title={isSolo ? 'Metas & Travas Pessoais' : 'Combinados da Casa'}
      subtitle="Acordos transparentes com registro automático de revisões"
      rightAction={
        <button
          type="button"
          onClick={() => setIsNewOpen((prev) => !prev)}
          className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer whitespace-nowrap"
        >
          {isNewOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{isNewOpen ? 'Fechar' : 'Novo Combinado'}</span>
        </button>
      }
    >
      <div className="space-y-3">
        {isNewOpen && (
          <form
            onSubmit={handleCreateAgreement}
            className="bento-subcard p-4 space-y-3 border-[var(--border-strong)]"
          >
            <p className="text-xs font-bold text-[var(--text-primary)]">
              {isSolo ? 'Novo Combinado Pessoal' : 'Novo Combinado da Casa'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Título (ex.: Delivery semanal)"
                required
                className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={newValueLabel}
                onChange={(e) => setNewValueLabel(e.target.value)}
                placeholder="Regra/Valor (ex.: R$ 400/mês)"
                required
                className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)] tabular-nums"
              />
              <select
                value={newRuleType}
                onChange={(e) =>
                  setNewRuleType(
                    e.target.value as CoupleAgreement['ruleType'],
                  )
                }
                aria-label="Tipo de combinado"
                className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="custom">Combinado Livre</option>
                <option value="installment_cap">Teto de Parcelas</option>
                {!isSolo && (
                  <option value="unilateral_spend">Gasto Unilateral</option>
                )}
                {!isFamilyPool && !isSolo && (
                  <option value="split_rule">Modo antigo (divisão)</option>
                )}
              </select>
            </div>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Descrição empática do acordo..."
              className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Criar Combinado</span>
              </button>
            </div>
          </form>
        )}

        {agreements.length === 0 ? (
          <div className="bento-subcard p-5 text-center space-y-2">
            <Handshake className="w-6 h-6 mx-auto text-[var(--text-secondary)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Nenhum combinado registrado ainda
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Adicione acordos sobre teto de cartão, compras individuais ou metas em conjunto.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {agreements.map((agr) => {
              const isEditing = editingId === agr.id;
              const isHistoryOpen = Boolean(expandedHistoryIds[agr.id]);

              return (
                <li
                  key={agr.id}
                  data-testid={`agreement-item-${agr.id}`}
                  className="bento-subcard p-4 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Título do combinado"
                          className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                        />
                        <input
                          type="text"
                          value={editValueLabel}
                          onChange={(e) => setEditValueLabel(e.target.value)}
                          aria-label="Valor ou regra do combinado"
                          className="min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] tabular-nums"
                        />
                      </div>
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        aria-label="Descrição do combinado"
                        className="w-full min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(agr)}
                          className="min-h-[36px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar Revisão</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                              {RULE_TYPE_LABELS[agr.ruleType]}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              · Atualizado por {resolveMemberName(agr.updatedByUid)}
                            </span>
                          </div>
                          <p className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                            {agr.title}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {agr.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                            {agr.valueLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditing(agr)}
                            aria-label={`Editar combinado ${agr.title}`}
                            className="min-h-[36px] min-w-[36px] px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 hover:border-[var(--border-strong)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        </div>
                      </div>

                      {agr.history.length > 0 && (
                        <div className="pt-2 border-t border-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() => toggleHistory(agr.id)}
                            aria-expanded={isHistoryOpen}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer tabular-nums"
                          >
                            {isHistoryOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                            <span>
                              Ver histórico de revisões ({agr.history.length})
                            </span>
                          </button>

                          {isHistoryOpen && (
                            <ul className="mt-2.5 space-y-1.5 pl-3 border-l-2 border-[var(--border-subtle)]">
                              {agr.history.map((entry, idx) => (
                                <li
                                  key={`${agr.id}-hist-${idx}`}
                                  className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5 tabular-nums"
                                >
                                  <span className="line-through opacity-75">
                                    {entry.previousValue}
                                  </span>
                                  <span>→</span>
                                  <strong className="text-[var(--text-primary)]">
                                    {entry.newValue}
                                  </strong>
                                  <span>
                                    · por {resolveMemberName(entry.changedByUid)} em{' '}
                                    {new Date(entry.changedAt).toLocaleDateString(
                                      'pt-BR',
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BentoCard>
  );
};
