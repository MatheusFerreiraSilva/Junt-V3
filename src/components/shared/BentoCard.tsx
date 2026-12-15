import React from 'react';

export type BentoCardVariant =
  | 'default'
  | 'elevated'
  | 'lime'
  | 'coral'
  | 'cobalt';

export interface BentoCardProps {
  variant?: BentoCardVariant;
  title?: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BentoCardVariant, string> = {
  default:
    'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] shadow-[var(--card-shadow)]',
  elevated:
    'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]',
  lime: 'bg-[var(--pop-lime)] border-black/10 text-[#141518]',
  coral: 'bg-[var(--pop-coral)] border-white/15 text-white',
  cobalt: 'bg-[var(--pop-cobalt)] border-white/15 text-white',
};

const SUBTITLE_CLASSES: Record<BentoCardVariant, string> = {
  default: 'text-[var(--text-secondary)]',
  elevated: 'text-[var(--text-secondary)]',
  lime: 'text-[#141518]/75',
  coral: 'text-white/85',
  cobalt: 'text-white/85',
};

export const BentoCard: React.FC<BentoCardProps> = ({
  variant = 'default',
  title,
  subtitle,
  rightAction,
  children,
  className = '',
}) => {
  const hasHeader = Boolean(title || subtitle || rightAction);

  return (
    <section
      className={`rounded-3xl border p-5 sm:p-6 transition-colors ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0 space-y-0.5">
            {title && (
              <h2 className="font-editorial text-lg sm:text-xl font-bold leading-snug tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className={`text-xs sm:text-sm ${SUBTITLE_CLASSES[variant]}`}>
                {subtitle}
              </p>
            )}
          </div>
          {rightAction && <div className="shrink-0 max-w-full">{rightAction}</div>}
        </div>
      )}

      {children}
    </section>
  );
};
