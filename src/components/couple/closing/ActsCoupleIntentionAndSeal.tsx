import React, { useState } from 'react';
import {
  Award,
  Check,
  Copy,
  HeartHandshake,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import {
  COFFEE_INTENTION_MAX_CHARS,
  formatMonthKeyHuman,
  type CoffeeRitualCoupleAction,
  type CoffeeRitualDraft,
} from '../../../domain/coffeeRitualHelpers';
import type { BudgetElasticityMode } from '../../../types/finance';
import { formatBRL } from '../../../utils/currency';
import { JuntoMascot } from '../../shared/JuntoMascot';

export interface ActsCoupleIntentionAndSealProps {
  actIndex: 3 | 4 | 5 | 6;
  draft: CoffeeRitualDraft;
  isFamilyPool?: boolean;
  coupleAction: CoffeeRitualCoupleAction;
  onChangeCoupleAction: (action: CoffeeRitualCoupleAction) => void;
  elasticityMode: BudgetElasticityMode;
  onChangeElasticityMode: (mode: BudgetElasticityMode) => void;
  intentionNote: string;
  onChangeIntentionNote: (val: string) => void;
  isSealed: boolean;
  wasPreviewRun: boolean;
  onSealNow: () => void;
  whatsAppText: string;
  onFinish: () => void;
}

const ELASTICITY_OPTIONS: Array<{
  mode: BudgetElasticityMode;
  label: string;
  desc: string;
}> = [
  {
    mode: 'wealth_acceleration',
    label: 'Foco em guardar',
    desc: 'Prioriza Escudo e metas primeiro',
  },
  {
    mode: 'balanced_50_50',
    label: 'Equilíbrio 50/50',
    desc: 'Metade futuro, metade respiro no mês',
  },
  {
    mode: 'defensive_compression',
    label: 'Modo fôlego',
    desc: 'Protege o caixa com leveza e zero pressão',
  },
];

export const ActsCoupleIntentionAndSeal: React.FC<
  ActsCoupleIntentionAndSealProps
> = ({
  actIndex,
  draft,
  isFamilyPool = true,
  coupleAction,
  onChangeCoupleAction,
  elasticityMode,
  onChangeElasticityMode,
  intentionNote,
  onChangeIntentionNote,
  isSealed,
  wasPreviewRun,
  onSealNow,
  whatsAppText,
  onFinish,
}) => {
  const [copied, setCopied] = useState(false);
  const { preview, availability } = draft;
  const closedLabel = formatMonthKeyHuman(availability.closedMonthKey);
  const targetLabel = formatMonthKeyHuman(availability.targetMonthKey);
  const eqAmount =
    preview.act2_CoupleAndCarryover.equalization.settlementAmountCents;

  const handleCopyWhatsApp = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(whatsAppText);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      setCopied(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Ritual do Café · ${closedLabel} → ${targetLabel}`,
          text: whatsAppText,
        });
        return;
      } catch {
        // Fallback silencioso para copiar
      }
    }
    await handleCopyWhatsApp();
  };

  if (actIndex === 3) {
    const showLegacySettlement = !isFamilyPool && draft.isCoupleMode;
    return (
      <section
        data-testid="coffee-act-4"
        className="space-y-4 junto-focus-pull-enter"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-marigold)]">
            {!draft.isCoupleMode
              ? 'Ato 4 · Fechamento do Mês'
              : showLegacySettlement
                ? 'Ato 4 · Modo Antigo'
                : 'Ato 4 · Resultado da Família'}
          </p>
          <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            {!draft.isCoupleMode
              ? 'Tudo sob seu cuidado'
              : !showLegacySettlement
                ? 'Dinheiro da Família · Sem acerto entre vocês'
                : draft.isCoupleAlreadyEven
                  ? 'Tudo certinho entre vocês'
                  : 'Ajuste sugerido no modo antigo'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {!draft.isCoupleMode
              ? 'Todas as suas contas somam em um caixa único — pronto para seguir.'
              : !showLegacySettlement
                ? `Em ${closedLabel}, tudo somou no caixa único da casa. Agora é só olhar o resultado juntos.`
                : draft.isCoupleAlreadyEven
                  ? 'As despesas conjuntas deste mês fecharam em equilíbrio (R$ 0,00).'
                  : 'Escolha se preferem registrar essa transferência agora ou deixar para o próximo mês.'}
          </p>
        </div>

        {!showLegacySettlement ? (
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                <HeartHandshake className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {draft.isCoupleMode
                    ? 'Caixa consolidado da casa'
                    : 'Caixa consolidado do mês'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {draft.isCoupleMode
                    ? 'Sem acerto entre vocês · contas separadas apenas por banco'
                    : 'Resumo limpo de entradas, saídas e sobra do mês'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-center">
              <div className="rounded-xl bg-[var(--bg-surface)] p-2.5">
                <span className="block text-[10px] text-[var(--text-secondary)]">
                  Entradas
                </span>
                <span className="text-xs sm:text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(preview.act1_Wrapped.realInflowsCents)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface)] p-2.5">
                <span className="block text-[10px] text-[var(--text-secondary)]">
                  Saídas
                </span>
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {formatBRL(preview.act1_Wrapped.realOutflowsCents)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface)] p-2.5">
                <span className="block text-[10px] text-[var(--text-secondary)]">
                  Saldo reunido
                </span>
                <span
                  className={`text-xs sm:text-sm font-bold tabular-nums ${
                    preview.act1_Wrapped.netSavedCents >= 0
                      ? 'text-[var(--text-emerald)]'
                      : 'text-[var(--text-coral)]'
                  }`}
                >
                  {formatBRL(preview.act1_Wrapped.netSavedCents)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-2xl bg-[var(--pop-violet)]/15 text-[var(--pop-violet)] flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              {draft.isCoupleAlreadyEven ? (
                <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  Sem diferença pendente: R$ 0,00
                </p>
              ) : (
                <>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Diferença do modo antigo em {closedLabel}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {draft.couplePayerName} → {draft.coupleReceiverName}:{' '}
                    {formatBRL(eqAmount)}
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {showLegacySettlement && !draft.isCoupleAlreadyEven && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-pressed={coupleAction === 'mark_settled'}
              onClick={() => onChangeCoupleAction('mark_settled')}
              data-testid="coffee-couple-settle-btn"
              className={`min-h-[54px] p-3.5 rounded-2xl border text-left cursor-pointer ${
                coupleAction === 'mark_settled'
                  ? 'border-[var(--pop-lime)] bg-[var(--pop-lime)]/12'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <span className="block text-xs font-bold text-[var(--text-primary)]">
                Marcar transferência feita
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                {availability.mode === 'preview'
                  ? 'Só na prévia (sem lançar)'
                  : 'Registra ao carimbar a temporada'}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={coupleAction === 'carry_to_next_month'}
              onClick={() => onChangeCoupleAction('carry_to_next_month')}
              data-testid="coffee-couple-carry-btn"
              className={`min-h-[54px] p-3.5 rounded-2xl border text-left cursor-pointer ${
                coupleAction === 'carry_to_next_month'
                  ? 'border-[var(--pop-lime)] bg-[var(--pop-lime)]/12'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <span className="block text-xs font-bold text-[var(--text-primary)]">
                Deixar pro próximo mês
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Zero lançamento automático agora
              </span>
            </button>
          </div>
        )}
      </section>
    );
  }

  if (actIndex === 4) {
    return (
      <section
        data-testid="coffee-act-5"
        className="space-y-4 junto-focus-pull-enter"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-marigold)]">
            Ato 5 · Intenção do Novo Mês
          </p>
          <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            Qual o clima de {targetLabel}?
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Escolha o ritmo e, se quiser, deixe uma frase curta pra guiar o mês.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {ELASTICITY_OPTIONS.map((opt) => {
            const active = elasticityMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeElasticityMode(opt.mode)}
                data-testid={`coffee-elasticity-${opt.mode}`}
                className={`min-h-[50px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                  active
                    ? 'border-[var(--pop-lime)] bg-[var(--pop-lime)]/12'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]'
                }`}
              >
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                    {opt.label}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {opt.desc}
                  </span>
                </div>
                {active && <Check className="w-4 h-4 text-[var(--text-emerald)] shrink-0" />}
              </button>
            );
          })}
        </div>

        <label className="block space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[var(--text-primary)]">
              Intenção do mês (opcional)
            </span>
            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              {intentionNote.length}/{COFFEE_INTENTION_MAX_CHARS}
            </span>
          </div>
          <textarea
            rows={2}
            maxLength={COFFEE_INTENTION_MAX_CHARS}
            value={intentionNote}
            onChange={(e) => onChangeIntentionNote(e.target.value)}
            data-testid="coffee-intention-input"
            placeholder="Ex.: Segurar delivery na semana e comemorar nosso aniversário."
            className="w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] resize-none"
          />
        </label>
      </section>
    );
  }

  if (actIndex === 5) {
    const isPreview = availability.mode === 'preview';
    const isAlreadyClosed = availability.mode === 'already_closed';
    return (
      <section
        data-testid="coffee-act-6"
        className="space-y-4 junto-focus-pull-enter"
      >
        <div className="flex flex-col items-center text-center space-y-3 py-2">
          <div className={isSealed || wasPreviewRun ? 'junto-seal-pop' : ''}>
            <JuntoMascot
              mood={isSealed || wasPreviewRun ? 'amber_focus' : 'lime_cheer'}
              size="md"
              animate
            />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F9C846]/18 border border-[#F9C846]/45 text-[11px] font-bold text-[var(--text-marigold)]">
            <Award className="w-3.5 h-3.5" />
            <span>
              {isSealed || isAlreadyClosed
                ? 'Temporada carimbada'
                : wasPreviewRun
                  ? 'Ensaio concluído'
                  : 'Ato 6 · Carimbar a Temporada'}
            </span>
          </div>
          <h2 className="font-editorial text-2xl font-bold text-[var(--text-primary)]">
            {isSealed
              ? `${closedLabel} fechado com paz`
              : isAlreadyClosed
                ? `${targetLabel} já tem selo ✓`
                : isPreview
                  ? `Testar fechamento de ${closedLabel}`
                  : `Carimbar ${closedLabel} → ${targetLabel}`}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
            {isPreview
              ? 'Como hoje estamos fora dos dias 25–5, este passo é só um ensaio: seus saldos e meses fechados continuam intactos.'
              : isAlreadyClosed
                ? 'Este ciclo já está selado sem duplicar nenhuma movimentação.'
                : 'Ao carimbar, o mês fica salvo no histórico e você recebe a carta pronta pro WhatsApp.'}
          </p>
        </div>

        <div className="flex flex-col items-center gap-2">
          {!isSealed && !wasPreviewRun && (
            <button
              type="button"
              onClick={onSealNow}
              data-testid="coffee-seal-btn"
              className="min-h-[46px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isPreview
                  ? 'Testar fechamento (sem salvar)'
                  : isAlreadyClosed
                    ? 'Ver carta da temporada'
                    : 'Carimbar a Temporada'}
              </span>
            </button>
          )}
          {(isSealed || wasPreviewRun || isAlreadyClosed) && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[var(--text-emerald)]">
              <Award className="w-3.5 h-3.5" />
              <span>Salvo na Sala de Cinema</span>
            </span>
          )}
        </div>
      </section>
    );
  }

  // Ato 7 — Carta do Café pro WhatsApp
  return (
    <section
      data-testid="coffee-act-7"
      className="space-y-4 junto-focus-pull-enter"
    >
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-marigold)]">
          Ato 7 · Carta do Café
        </p>
        <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
          Pronta pra mandar no WhatsApp
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Resumo leve em texto puro — zero planilha, zero termo técnico.
        </p>
      </div>

      <pre
        data-testid="coffee-whatsapp-letter"
        className="whitespace-pre-wrap font-ui text-xs leading-relaxed text-[var(--text-primary)] rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] p-4"
      >
        {whatsAppText}
      </pre>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopyWhatsApp}
          data-testid="coffee-copy-whatsapp-btn"
          className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copiado!' : 'Copiar carta'}</span>
        </button>

        <button
          type="button"
          onClick={handleShareWhatsApp}
          data-testid="coffee-share-whatsapp-btn"
          className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 text-[var(--text-emerald)]" />
          <span>Compartilhar</span>
        </button>

        <button
          type="button"
          onClick={onFinish}
          className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer ml-auto"
        >
          Concluir
        </button>
      </div>
    </section>
  );
};
