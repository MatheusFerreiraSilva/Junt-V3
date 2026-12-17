import { useEffect, useRef, useState } from 'react';

export type PresencePhase = 'unmounted' | 'entering' | 'entered' | 'exiting';

export interface AnimatedPresenceState {
  shouldRender: boolean;
  phase: PresencePhase;
  isClosing: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hook de presença animada do Motion System Camada 1 do Juntô.
 * Mantém modais e drawers montados durante a transição de saída (`exiting`)
 * respeitando `prefers-reduced-motion` e limpando timers/RAFs pendentes.
 */
export function useAnimatedPresence(
  isOpen: boolean,
  exitDurationMs = 220,
): AnimatedPresenceState {
  const [shouldRender, setShouldRender] = useState<boolean>(isOpen);
  const [phase, setPhase] = useState<PresencePhase>(
    isOpen ? 'entering' : 'unmounted',
  );
  const hasMountedRef = useRef(false);

  useEffect(() => {
    let rafId: number | null = null;
    let timerId: number | null = null;

    const cleanup = () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    if (isOpen) {
      hasMountedRef.current = true;
      setShouldRender(true);
      setPhase('entering');

      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => {
          setPhase('entered');
        });
      } else {
        setPhase('entered');
      }

      return cleanup;
    }

    if (!hasMountedRef.current) {
      setShouldRender(false);
      setPhase('unmounted');
      return cleanup;
    }

    const effectiveDuration = prefersReducedMotion()
      ? 0
      : Math.max(0, exitDurationMs);

    if (effectiveDuration === 0 || typeof window === 'undefined') {
      setPhase('unmounted');
      setShouldRender(false);
      return cleanup;
    }

    setPhase('exiting');
    timerId = window.setTimeout(() => {
      setPhase('unmounted');
      setShouldRender(false);
    }, effectiveDuration);

    return cleanup;
  }, [isOpen, exitDurationMs]);

  return {
    shouldRender,
    phase,
    isClosing: phase === 'exiting',
  };
}
