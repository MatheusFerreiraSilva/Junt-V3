import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Hourglass,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getWishCoolingStatus } from '../../../domain/decisionArenaHelpers';
import type { Cents, WishQuarantineItem } from '../../../types/finance';
import { formatBRL, parseBRLInput } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../../shared/BentoCard';

export interface WishQuarantineBoardProps {
  items: WishQuarantineItem[];
  savedFromImpulseTotalCents: Cents;
  onAddQuickWish: (params: {
    title: string;
    amountCents: Cents;
    reasonNote?: string;
  }) => void;
  onAvoidWish: (wish: WishQuarantineItem) => void;
  onBuyWish: (wish: WishQuarantineItem) => void;
  onExtend48h: (wish: WishQuarantineItem) => void;
  onDiscardTestWish: (wish: WishQuarantineItem) => void;
  onSendSavedToShield: (amountCents: Cents, title: string) => void;
}

export const WishQuarantineBoard: React.FC<WishQuarantineBoardProps> = ({
  items,
  savedFromImpulseTotalCents,
  onAddQuickWish,
  onAvoidWish,
  onBuyWish,
  onExtend48h,
  onDiscardTestWish,
  onSendSavedToShield,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAmountRaw, setQuickAmountRaw] = useState('');
  const [recentVictory, setRecentVictory] = useState<{
    title: string;
    amountCents: Cents;
  } | null>(null);

  const nowISO = new Date().toISOString();

  const grouped = useMemo(() => {
    const ready: Array<{ item: WishQuarantineItem; info: ReturnType<typeof getWishCoolingStatus> }> = [];
    const cooling: Array<{ item: WishQuarantineItem; info: ReturnType<typeof getWishCoolingStatus> }> = [];
    const past: Array<{ item: WishQuarantineItem; info: ReturnType<typeof getWishCoolingStatus> }> = [];

    for (const item of items) {
      const info = getWishCoolingStatus(item, nowISO);
      if (info.derivedStatus === 'ready_to_decide') {
        ready.push({ item, info });
      } else if (info.derivedStatus === 'cooling') {
        cooling.push({ item, info });
      } else {
        past.push({ item, info });
      }
    }

    return { ready, cooling, past };
  }, [items, nowISO]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseBRLInput(quickAmountRaw);
    if (!quickTitle.trim() || cents <= 0) return;
    onAddQuickWish({
      title: quickTitle.trim(),
      amountCents: cents,
    });
    setQuickTitle('');
    setQuickAmountRaw('');
  };

  const handleAvoidClick = (wish: WishQuarantineItem) => {
    onAvoidWish(wish);
    setRecentVictory({ title: wish.title, amountCents: wish.amountCents });
  };

  return (
    <div data-testid="wish-quarantine-board" className="space-y-4">
      {/* Card de Orgulho: Protegido de impulsos */}
      <BentoCard
        heroGlow="emerald"
        title="Protegido de impulsos"
        subtitle="Soma de compras que você deixou pra lá — nunca mexe no seu saldo do banco"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p
            data-testid="quarantine-saved-total"
            className="font-editorial text-3xl sm:text-4xl font-bold tabular-nums text-[var(--text-emerald)]"
          >
            <AnimatedNumberRoll valueCents={savedFromImpulseTotalCents} />
          </p>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/14 text-[var(--text-emerald)] text-xs font-bold tabular-nums">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {(() => {
                const count = grouped.past.filter(
                  (p) => p.info.derivedStatus === 'avoided',
                ).length;
                return `${count} ${count === 1 ? 'vitória salva' : 'vitórias salvas'}`;
              })()}
            </span>
          </span>
        </div>

        {/* Banner Inline de Vitória Pós-"Deixar pra lá" */}
        {recentVictory && (
          <div
            data-testid="quarantine-victory-banner"
            className="mt-4 rounded-2xl border border-[#10B981]/45 bg-[#10B981]/12 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--text-emerald)]" />
                <span>
                  Você protegeu{' '}
                  <strong className="tabular-nums">
                    {formatBRL(recentVictory.amountCents)}
                  </strong>{' '}
                  ({recentVictory.title}).
                </span>
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Se quiser guardar de verdade no Escudo, o movimento é manual e opcional.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSendSavedToShield(
                    recentVictory.amountCents,
                    recentVictory.title,
                  );
                  setRecentVictory(null);
                }}
                data-testid="quarantine-send-to-shield-btn"
                className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Mandar pro Escudo
              </button>
              <button
                type="button"
                onClick={() => setRecentVictory(null)}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Só guardar a vitória
              </button>
            </div>
          </div>
        )}
      </BentoCard>

      {/* Adição rápida na Pausa de 48h */}
      <BentoCard
        title="Pausa de 48h"
        subtitle="Estacione uma vontade por dois dias antes de decidir se cabe bem no mês"
      >
        <form
          onSubmit={handleQuickSubmit}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
        >
          <input
            type="text"
            required
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Ex.: Tênis de corrida"
            data-testid="quarantine-quick-title"
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            required
            inputMode="decimal"
            value={quickAmountRaw}
            onChange={(e) => setQuickAmountRaw(e.target.value)}
            placeholder="Valor R$ (ex.: 680,00)"
            data-testid="quarantine-quick-amount"
            className="min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
          />
          <button
            type="submit"
            data-testid="quarantine-quick-submit"
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Pausar 48h</span>
          </button>
        </form>

        {items.length === 0 ? (
          <div className="bento-subcard p-6 mt-4 text-center space-y-1.5">
            <Clock className="w-6 h-6 mx-auto text-[var(--text-secondary)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Nada pausado por enquanto
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Quando bater vontade de comprar algo por impulso, deixe aqui por 48h.
            </p>
          </div>
        ) : (
          <div className="space-y-5 mt-4">
            {/* Prontos pra decidir */}
            {grouped.ready.length > 0 && (
              <section className="space-y-2.5" data-testid="quarantine-ready-section">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Prontos pra decidir ({grouped.ready.length})
                </h3>
                <ul className="space-y-2.5">
                  {grouped.ready.map(({ item }) => (
                    <li
                      key={item.id}
                      data-testid={`quarantine-item-${item.id}`}
                      className="bento-subcard p-4 border-[#4B6BFB]/40 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            {item.title} ·{' '}
                            <span className="tabular-nums">
                              {formatBRL(item.amountCents)}
                            </span>
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Passaram 48h. Ainda faz sentido levar hoje?
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#4B6BFB]/15 text-[#2D4AE0] dark:text-[#9CB0FF] text-[11px] font-bold">
                          Pronto pra decidir
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAvoidClick(item)}
                          data-testid={`quarantine-avoid-${item.id}`}
                          className="min-h-[38px] px-4 rounded-full bg-[#10B981]/18 border border-[#10B981]/40 text-xs font-bold text-[var(--text-emerald)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Deixar pra lá</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onBuyWish(item)}
                          data-testid={`quarantine-buy-${item.id}`}
                          className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Vou comprar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExtend48h(item)}
                          className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Hourglass className="w-3.5 h-3.5" />
                          <span>+48h</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDiscardTestWish(item)}
                          aria-label={`Descartar teste ${item.title}`}
                          title="Remover sem somar economia"
                          className="min-h-[38px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--pop-coral)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Descartar teste</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Esfriando agora */}
            {grouped.cooling.length > 0 && (
              <section className="space-y-2.5" data-testid="quarantine-cooling-section">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Esfriando agora ({grouped.cooling.length})
                </h3>
                <ul className="space-y-2.5">
                  {grouped.cooling.map(({ item, info }) => (
                    <li
                      key={item.id}
                      data-testid={`quarantine-item-${item.id}`}
                      className="bento-subcard p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            {item.title} ·{' '}
                            <span className="tabular-nums">
                              {formatBRL(item.amountCents)}
                            </span>
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {info.countdownLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAvoidClick(item)}
                            className="min-h-[34px] px-3 rounded-full bg-[#10B981]/14 text-[var(--text-emerald)] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Deixar pra lá</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDiscardTestWish(item)}
                            aria-label={`Remover ${item.title} sem contar economia`}
                            className="min-h-[34px] min-w-[34px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--pop-coral)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#F59E0B] transition-all duration-500"
                          style={{ width: `${info.progressPercent}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Histórico */}
            {grouped.past.length > 0 && (
              <section className="space-y-2" data-testid="quarantine-history-section">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Vitórias passadas &amp; histórico
                </h3>
                <ul className="space-y-2">
                  {grouped.past.map(({ item, info }) => (
                    <li
                      key={item.id}
                      data-testid={`quarantine-item-${item.id}`}
                      className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.title} ·{' '}
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {formatBRL(item.amountCents)}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            info.derivedStatus === 'avoided'
                              ? 'bg-[#10B981]/14 text-[var(--text-emerald)]'
                              : 'bg-slate-500/15 text-[var(--text-secondary)]'
                          }`}
                        >
                          {info.countdownLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDiscardTestWish(item)}
                          aria-label={`Remover ${item.title} do histórico`}
                          className="min-h-[30px] min-w-[30px] rounded-full text-[var(--text-secondary)] hover:text-[var(--pop-coral)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </BentoCard>
    </div>
  );
};
