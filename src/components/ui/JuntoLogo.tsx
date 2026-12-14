import React from 'react';

export interface JuntoLogoProps {
  size?: 'sm' | 'md' | 'lg';
  iconOnly?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, text: 'text-lg', gap: 'gap-2' },
  md: { icon: 34, text: 'text-xl', gap: 'gap-2.5' },
  lg: { icon: 42, text: 'text-2xl', gap: 'gap-3' },
} as const;

export const JuntoLogo: React.FC<JuntoLogoProps> = ({
  size = 'md',
  iconOnly = false,
  className = '',
}) => {
  const { icon, text, gap } = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex items-center ${gap} select-none whitespace-nowrap shrink-0 ${className}`}
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Forma esquerda (Acid Lime) */}
        <path
          d="M5 17C5 10.9249 9.92487 6 16 6H19C22.866 6 26 9.13401 26 13V23C26 29.0751 21.0751 34 15 34H14C9.02944 34 5 29.9706 5 25V17Z"
          fill="#D2F865"
        />
        {/* Forma direita (Bubblegum Pink) entrelaçada */}
        <path
          d="M14 17C14 10.9249 18.9249 6 25 6H26C30.9706 6 35 10.0294 35 15V23C35 29.0751 30.0751 34 24 34H21C17.134 34 14 30.866 14 27V17Z"
          fill="#F472B6"
          fillOpacity="0.92"
        />
        {/* Núcleo de união (contraste escuro nítido) */}
        <path
          d="M14 17C14 13.6863 16.6863 11 20 11C23.3137 11 26 13.6863 26 17V23C26 26.3137 23.3137 29 20 29C16.6863 29 14 26.3137 14 23V17Z"
          fill="#141518"
        />
        {/* Ponto luminoso de equilíbrio */}
        <circle cx="20" cy="20" r="3.2" fill="#D2F865" />
      </svg>

      {!iconOnly && (
        <span
          className={`font-editorial font-bold tracking-tight text-[var(--text-primary)] ${text}`}
        >
          Juntô
        </span>
      )}
    </span>
  );
};
