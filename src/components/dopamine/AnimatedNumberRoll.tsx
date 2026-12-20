import React, { useEffect, useRef, useState } from 'react';
import { interpolateIntegerCents } from '../../domain/dopamineMotionHelpers';
import type { Cents } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

export interface AnimatedNumberRollProps {
  valueCents: Cents;
  format?: (cents: Cents) => string;
  className?: string;
  durationMs?: number;
  disabled?: boolean;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hodômetro inteiro de precisão (V2-21) em `.tabular-nums`.
 * Rola suavemente centavos inteiros via `requestAnimationFrame` sem nunca piscar `-R$ 0,00`.
 */
export const AnimatedNumberRoll: React.FC<AnimatedNumberRollProps> = ({
  valueCents,
  format = formatBRL,
  className = '',
  durationMs = 420,
  disabled = false,
}) => {
  const safeTarget =
    typeof valueCents === 'number' && Number.isFinite(valueCents)
      ? Math.round(valueCents)
      : 0;
  const normalizedTarget = Object.is(safeTarget, -0) ? 0 : safeTarget;

  const [displayCents, setDisplayCents] = useState<Cents>(normalizedTarget);
  const currentRef = useRef<Cents>(normalizedTarget);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const fromCents = currentRef.current;
    const toCents = normalizedTarget;

    if (fromCents === toCents) return;

    const shouldInstant =
      disabled ||
      durationMs <= 0 ||
      getPrefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function';

    if (shouldInstant) {
      currentRef.current = toCents;
      setDisplayCents(toCents);
      return;
    }

    const startMs = performance.now();
    const safeDuration = Math.max(220, Math.min(800, durationMs));

    const tick = (nowMs: number) => {
      const progress = Math.min(1, (nowMs - startMs) / safeDuration);
      const next = interpolateIntegerCents(fromCents, toCents, progress, false);
      currentRef.current = next;
      setDisplayCents(next);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [disabled, durationMs, normalizedTarget]);

  return (
    <span className={`tabular-nums ${className}`}>{format(displayCents)}</span>
  );
};
