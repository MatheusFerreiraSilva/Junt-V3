import React, { useEffect } from 'react';
import { Award, Film, Lock, Play, Sparkles, X } from 'lucide-react';
import {
  CINEMA_MILESTONE_CATALOG,
  type CinemaMilestoneId,
  type CinemaVaultState,
} from '../../../domain/cinemaVaultHelpers';
import { formatBRL } from '../../../utils/currency';
import { JuntoMascot } from '../../shared/JuntoMascot';

export interface CinemaRoomDrawerProps {
  isOpen: boolean;
  suspendEscape?: boolean;
  vault: CinemaVaultState;
  onClose: () => void;
  onReplayMilestone: (milestoneId: CinemaMilestoneId) => void;
  onPreviewRoom: () => void;
}

function formatUnlockDate(iso: string): string {
  if (!iso || iso.length < 10) return 'Neste aparelho';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso.slice(0, 10);
  return `${d}/${m}/${y}`;
}

/**
 * Sala de Cinema do Juntô — galeria de conquistas raras com replay seguro e prévia isolada.
 */
export const CinemaRoomDrawer: React.FC<CinemaRoomDrawerProps> = ({
  isOpen,
  suspendEscape = false,
  vault,
  onClose,
  onReplayMilestone,
  onPreviewRoom,
}) => {
  useEffect(() => {
    if (!isOpen || suspendEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [isOpen, onClose, suspendEscape]);

  if (!isOpen) return null;

  const unlockedCount = Object.keys(vault.unlocked).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cinema-room-title"
      data-testid="cinema-room-drawer"
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl flex flex-col">
        {/* Cabeçalho */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[var(--pop-violet)]/15 text-[var(--pop-violet)] flex items-center justify-center shrink-0">
                <Film className="w-4 h-4" />
              </span>
              <h2
                id="cinema-room-title"
                className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
              >
                Sala de Cinema do Juntô
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Conquistas raras desbloqueadas para rever sem pressa ·{' '}
              <strong className="text-[var(--text-primary)] tabular-nums">
                {unlockedCount} de {CINEMA_MILESTONE_CATALOG.length}
              </strong>{' '}
              · Salvo localmente neste aparelho.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Sala de Cinema"
            data-testid="cinema-room-close-btn"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de prévia honesta */}
        <div className="px-5 py-3 bg-[var(--bg-surface-elevated)]/65 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Quer experimentar a tela cheia agora?
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Prévia — não desbloqueia conquista real e nem muda seus marcos salvos.
            </p>
          </div>

          <button
            type="button"
            onClick={onPreviewRoom}
            data-testid="cinema-room-preview-btn"
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Prévia da Sala (Maj9)</span>
          </button>
        </div>

        {/* Lista de Marcos */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CINEMA_MILESTONE_CATALOG.map((item) => {
            const entry = vault.unlocked[item.id];
            const isUnlocked = Boolean(entry);

            return (
              <div
                key={item.id}
                data-testid={`cinema-card-${item.id}`}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  isUnlocked
                    ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] opacity-75'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold"
                      style={
                        isUnlocked
                          ? {
                              borderColor: `${item.accentHex}66`,
                              backgroundColor: `${item.accentHex}18`,
                              color: 'var(--text-primary)',
                            }
                          : undefined
                      }
                    >
                      {isUnlocked ? (
                        <Award className="w-3 h-3" style={{ color: item.accentHex }} />
                      ) : (
                        <Lock className="w-3 h-3 text-[var(--text-secondary)]" />
                      )}
                      <span>{item.badge}</span>
                    </span>

                    {isUnlocked ? (
                      <JuntoMascot mood={item.mascotMood} size="sm" animate={false} />
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Por conquistar
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                {isUnlocked && entry ? (
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <div className="text-[11px] text-[var(--text-secondary)] tabular-nums space-y-0.5">
                      <p>Desbloqueado em {formatUnlockDate(entry.unlockedAtISO)}</p>
                      <p>
                        Visto {Math.max(1, entry.seenCount)}×
                        {typeof entry.highlightValueCents === 'number'
                          ? ` · ${formatBRL(entry.highlightValueCents)}`
                          : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onReplayMilestone(item.id)}
                      data-testid={`cinema-replay-${item.id}`}
                      className="min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--pop-lime)] cursor-pointer shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Reassistir</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                    Quando acontecer na sua jornada real, aparece aqui com calma.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
