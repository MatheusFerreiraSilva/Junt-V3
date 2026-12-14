import React from 'react';
import type { MascotMood } from '../../types/finance';

export interface JuntoMascotProps {
  mood: MascotMood;
  size?: 'sm' | 'md' | 'lg';
  message?: string;
  headline?: string;
  className?: string;
}

const SIZE_MAP: Record<'sm' | 'md' | 'lg', number> = {
  sm: 44,
  md: 64,
  lg: 88,
};

const MOOD_ARIA_LABEL: Record<MascotMood, string> = {
  sun_cheerful: 'Mascote Juntô radiante: fluxo saudável',
  flower_wink: 'Mascote Juntô comemorando meta atingida',
  cloud_calm: 'Mascote Juntô sereno: ritmo equilibrado',
  mountain_sweating: 'Mascote Juntô atento ao ritmo de gastos',
  coral_alert: 'Mascote Juntô em alerta preventivo de caixa ou limite',
};

const MascotGraphic: React.FC<{ mood: MascotMood; px: number }> = ({
  mood,
  px,
}) => {
  switch (mood) {
    case 'sun_cheerful':
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Raios em Acid Lime */}
          <rect x="29" y="3" width="6" height="10" rx="3" fill="#D2F865" />
          <rect x="29" y="51" width="6" height="10" rx="3" fill="#D2F865" />
          <rect x="3" y="29" width="10" height="6" rx="3" fill="#D2F865" />
          <rect x="51" y="29" width="10" height="6" rx="3" fill="#D2F865" />
          <rect
            x="11"
            y="11"
            width="6"
            height="10"
            rx="3"
            transform="rotate(-45 14 16)"
            fill="#D2F865"
          />
          <rect
            x="47"
            y="43"
            width="6"
            height="10"
            rx="3"
            transform="rotate(-45 50 48)"
            fill="#D2F865"
          />
          <rect
            x="47"
            y="11"
            width="6"
            height="10"
            rx="3"
            transform="rotate(45 50 16)"
            fill="#D2F865"
          />
          <rect
            x="11"
            y="43"
            width="6"
            height="10"
            rx="3"
            transform="rotate(45 14 48)"
            fill="#D2F865"
          />
          {/* Núcleo solar em Marigold */}
          <circle cx="32" cy="32" r="18" fill="#F9C846" />
          <circle cx="26" cy="29" r="2.6" fill="#141518" />
          <circle cx="38" cy="29" r="2.6" fill="#141518" />
          <path
            d="M25.5 36.5C27.2 39.5 29.6 40.5 32 40.5C34.4 40.5 36.8 39.5 38.5 36.5"
            stroke="#141518"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'flower_wink':
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Pétalas geométricas em Bubblegum Pink */}
          <circle cx="32" cy="14" r="10" fill="#F472B6" />
          <circle cx="32" cy="50" r="10" fill="#F472B6" />
          <circle cx="14" cy="32" r="10" fill="#F472B6" />
          <circle cx="50" cy="32" r="10" fill="#F472B6" />
          <circle cx="19" cy="19" r="9" fill="#F9A8D4" />
          <circle cx="45" cy="19" r="9" fill="#F9A8D4" />
          <circle cx="19" cy="45" r="9" fill="#F9A8D4" />
          <circle cx="45" cy="45" r="9" fill="#F9A8D4" />
          {/* Miolo em Acid Lime */}
          <circle cx="32" cy="32" r="14" fill="#D2F865" />
          {/* Olho esquerdo aberto + olho direito piscando */}
          <circle cx="26.5" cy="30" r="2.4" fill="#141518" />
          <path
            d="M35 30.5C36.5 28.5 39 28.5 40.5 30.5"
            stroke="#141518"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M26 36.5C28 39.2 30 40 32 40C34 40 36 39.2 38 36.5"
            stroke="#141518"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'cloud_calm':
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Nuvem geométrica Cobalt suave */}
          <path
            d="M18 46H47C52.5228 46 57 41.5228 57 36C57 30.7851 53.0085 26.5037 47.9173 26.0422C46.0209 18.5504 39.2421 13 31.1667 13C21.6858 13 14 20.6858 14 30.1667C14 30.5008 14.0095 30.8327 14.0283 31.162C9.52046 32.119 6.1333 36.1202 6.1333 40.9167C6.1333 43.7241 8.40919 46 11.2167 46H18Z"
            fill="#4B6BFB"
          />
          <path
            d="M19 43H46C49.866 43 53 39.866 53 36C53 32.3935 50.2738 29.4237 46.7689 29.0402C44.9114 22.6416 39.0033 18 32 18C23.7157 18 17 24.7157 17 33C17 33.4281 17.018 33.852 17.0532 34.271C13.6331 34.9609 11 37.9815 11 41.6C11 42.3732 11.6268 43 12.4 43H19Z"
            fill="#6C87FF"
          />
          <circle cx="27" cy="33" r="2.3" fill="#FFFFFF" />
          <circle cx="38" cy="33" r="2.3" fill="#FFFFFF" />
          <path
            d="M29 38.5H36"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'mountain_sweating':
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Montanha geométrica Marigold */}
          <path
            d="M30 9C31.3 6.8 34.7 6.8 36 9L57 46.5C58.3 48.8 56.6 51.6 54 51.6H12C9.4 51.6 7.7 48.8 9 46.5L30 9Z"
            fill="#F9C846"
          />
          {/* Cume contrastante */}
          <path
            d="M30 9C31.3 6.8 34.7 6.8 36 9L41.8 19.5L36.5 22L33 19L29.5 22L24.2 19.5L30 9Z"
            fill="#FFF7D6"
          />
          {/* Faixa esportiva Coral */}
          <rect x="21" y="25" width="24" height="4.5" rx="2.25" fill="#F15B4C" />
          {/* Olhos atentos */}
          <circle cx="27.5" cy="35.5" r="2.3" fill="#141518" />
          <circle cx="38.5" cy="35.5" r="2.3" fill="#141518" />
          <path
            d="M28.5 43C30.5 41.2 35.5 41.2 37.5 43"
            stroke="#141518"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Gota de suor Cobalt */}
          <path
            d="M52 21C52 21 56 26.2 56 29C56 31.2 54.2 33 52 33C49.8 33 48 31.2 48 29C48 26.2 52 21 52 21Z"
            fill="#4B6BFB"
          />
        </svg>
      );

    case 'coral_alert':
    default:
      return (
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          {/* Halo externo sutil */}
          <circle cx="32" cy="32" r="28" fill="#F15B4C" fillOpacity="0.18" />
          {/* Emblema squircle Coral */}
          <rect x="11" y="11" width="42" height="42" rx="16" fill="#F15B4C" />
          {/* Sobrancelhas e expressão alerta */}
          <path
            d="M21 25L27 28"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M43 25L37 28"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="25.5" cy="32" r="2.4" fill="#FFFFFF" />
          <circle cx="38.5" cy="32" r="2.4" fill="#FFFFFF" />
          <path
            d="M25.5 42C27.5 39 36.5 39 38.5 42"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

export const JuntoMascot: React.FC<JuntoMascotProps> = ({
  mood,
  size = 'md',
  message,
  headline,
  className = '',
}) => {
  const px = SIZE_MAP[size];
  const hasCopy = Boolean(headline || message);

  return (
    <div
      className={`inline-flex items-center gap-3 ${className}`}
      role="img"
      aria-label={
        hasCopy
          ? `${MOOD_ARIA_LABEL[mood]}. ${headline ?? ''} ${message ?? ''}`.trim()
          : MOOD_ARIA_LABEL[mood]
      }
    >
      <div className="shrink-0 flex items-center justify-center">
        <MascotGraphic mood={mood} px={px} />
      </div>

      {hasCopy && (
        <div className="min-w-0 space-y-0.5">
          {headline && (
            <p className="font-editorial text-sm sm:text-base font-bold text-[var(--text-primary)] leading-snug">
              {headline}
            </p>
          )}
          {message && (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
