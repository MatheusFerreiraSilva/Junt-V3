import React from 'react';

export type AvatarShape = 'circle' | 'squircle' | 'flower' | 'hexagon';

export interface PartnerAvatarSpec {
  name: string;
  monogram: string;
  color: string;
  shape?: AvatarShape;
}

export interface PartnerMonogramProps extends PartnerAvatarSpec {
  size?: 'sm' | 'md' | 'lg';
  partnerB?: PartnerAvatarSpec;
  className?: string;
}

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 40,
  lg: 52,
};

const TEXT_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[10px]',
  md: 'text-xs',
  lg: 'text-sm',
};

const OVERLAP_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: '-ml-1.5',
  md: '-ml-2',
  lg: '-ml-2.5',
};

function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#141518';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#141518' : '#FFFFFF';
}

const SingleShapeAvatar: React.FC<{
  spec: PartnerAvatarSpec;
  px: number;
  textClass: string;
  hasCutoutBorder?: boolean;
}> = ({ spec, px, textClass, hasCutoutBorder = false }) => {
  const shape = spec.shape ?? 'squircle';
  const ink = getContrastInk(spec.color);
  const initials = spec.monogram.slice(0, 2).toUpperCase();

  const renderShapePath = () => {
    switch (shape) {
      case 'circle':
        return <circle cx="20" cy="20" r="18" fill={spec.color} />;
      case 'hexagon':
        return (
          <path
            d="M20 2.5L35 11.2V28.8L20 37.5L5 28.8V11.2L20 2.5Z"
            fill={spec.color}
            stroke={spec.color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        );
      case 'flower':
        return (
          <path
            d="M20 2C22.9 2 25.1 4.1 25.7 6.3C27.7 5.2 30.8 5.6 32.8 7.6C34.8 9.6 35.2 12.7 34.1 14.7C36.3 15.3 38 17.1 38 20C38 22.9 36.3 24.7 34.1 25.3C35.2 27.3 34.8 30.4 32.8 32.4C30.8 34.4 27.7 34.8 25.7 33.7C25.1 35.9 22.9 38 20 38C17.1 38 14.9 35.9 14.3 33.7C12.3 34.8 9.2 34.4 7.2 32.4C5.2 30.4 4.8 27.3 5.9 25.3C3.7 24.7 2 22.9 2 20C2 17.1 3.7 15.3 5.9 14.7C4.8 12.7 5.2 9.6 7.2 7.6C9.2 5.6 12.3 5.2 14.3 6.3C14.9 4.1 17.1 2 20 2Z"
            fill={spec.color}
          />
        );
      case 'squircle':
      default:
        return (
          <rect
            x="2"
            y="2"
            width="36"
            height="36"
            rx="12"
            fill={spec.color}
          />
        );
    }
  };

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 rounded-full ${
        hasCutoutBorder ? 'ring-2 ring-[var(--bg-canvas)]' : ''
      }`}
      style={{ width: px, height: px }}
      title={spec.name}
    >
      <svg
        viewBox="0 0 40 40"
        width={px}
        height={px}
        className="absolute inset-0"
        aria-hidden="true"
      >
        {renderShapePath()}
      </svg>
      <span
        className={`relative z-10 font-ui font-bold tracking-tight leading-none select-none ${textClass}`}
        style={{ color: ink }}
      >
        {initials}
      </span>
    </span>
  );
};

export const PartnerMonogram: React.FC<PartnerMonogramProps> = ({
  name,
  monogram,
  color,
  shape = 'squircle',
  size = 'md',
  partnerB,
  className = '',
}) => {
  const px = SIZE_PX[size];
  const textClass = TEXT_SIZE[size];
  const overlapClass = OVERLAP_CLASS[size];

  return (
    <span
      className={`inline-flex items-center shrink-0 ${className}`}
      aria-label={partnerB ? `${name} e ${partnerB.name}` : name}
    >
      <SingleShapeAvatar
        spec={{ name, monogram, color, shape }}
        px={px}
        textClass={textClass}
      />
      {partnerB && (
        <span className={`${overlapClass} inline-flex`}>
          <SingleShapeAvatar
            spec={partnerB}
            px={px}
            textClass={textClass}
            hasCutoutBorder
          />
        </span>
      )}
    </span>
  );
};
