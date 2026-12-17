import React from 'react';

export type BentoCardVariant =
  | 'default'
  | 'elevated'
  | 'lime'
  | 'coral'
  | 'cobalt';

export type BentoHeroGlow = 'none' | 'lime' | 'cobalt' | 'emerald' | 'coral';

export interface BentoCardProps {
  variant?: BentoCardVariant;
  heroGlow?: BentoHeroGlow;
  title?: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  'data-testid'?: string;
}

const VARIANT_CLASSES: Record<BentoCardVariant, string> = {
  default:
    'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]',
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

const HERO_GLOW_BACKGROUNDS: Record<Exclude<BentoHeroGlow, 'none'>, string> = {
  lime: 'radial-gradient(420px circle at 12% 0%, rgba(210, 248, 101, 0.13), transparent 62%)',
  cobalt:
    'radial-gradient(420px circle at 12% 0%, rgba(75, 107, 251, 0.14), transparent 62%)',
  emerald:
    'radial-gradient(420px circle at 12% 0%, rgba(16, 185, 129, 0.14), transparent 62%)',
  coral:
    'radial-gradient(420px circle at 12% 0%, rgba(241, 91, 76, 0.15), transparent 62%)',
};

export const BentoCard: React.FC<BentoCardProps> = ({
  variant = 'default',
  heroGlow = 'none',
  title,
  subtitle,
  rightAction,
  children,
  className = '',
  'data-testid': testId,
}) => {
  const hasHeader = Boolean(title || subtitle || rightAction);
  const hasGlow = heroGlow !== 'none';

  return (
    <section
      data-testid={testId}
      className={`relative overflow-hidden rounded-3xl border p-5 sm:p-6 transition-colors bento-card-zenith ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {hasGlow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-3xl"
          style={{ backgroundImage: HERO_GLOW_BACKGROUNDS[heroGlow] }}
        />
      )}

      <div className="relative z-[1]">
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
            {rightAction && (
              <div className="shrink-0 max-w-full">{rightAction}</div>
            )}
          </div>
        )}

        {children}
      </div>
    </section>
  );
};
