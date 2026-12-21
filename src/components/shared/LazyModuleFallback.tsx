import React from 'react';
import { buildLiveAnnouncement } from '../../domain/perfAndA11yHelpers';

export interface LazyModuleFallbackProps {
  variant?: 'screen' | 'modal';
  label?: string;
}

export const LazyModuleFallback: React.FC<LazyModuleFallbackProps> = ({
  variant = 'screen',
  label = 'painel',
}) => {
  const announcement = buildLiveAnnouncement({
    action: 'loading',
    contextLabel: label,
  });

  if (variant === 'modal') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="lazy-fallback-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      >
        <span className="sr-only">{announcement}</span>
        <div className="w-full max-w-sm rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-2xl space-y-3">
          <div className="h-4 w-28 rounded-full bg-[var(--bg-surface-elevated)] animate-pulse motion-reduce:animate-none" />
          <div className="h-3 w-full rounded-full bg-[var(--bg-surface-elevated)] animate-pulse motion-reduce:animate-none" />
          <div className="h-10 w-full rounded-2xl bg-[var(--bg-surface-elevated)] animate-pulse motion-reduce:animate-none" />
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {announcement}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="lazy-fallback-screen"
      className="space-y-4 py-1"
    >
      <span className="sr-only">{announcement}</span>
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
        <div className="h-4 w-72 max-w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="h-36 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
        <div className="h-36 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
      </div>
      <div className="h-44 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
    </div>
  );
};
