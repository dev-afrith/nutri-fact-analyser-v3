import { useId } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  inverted?: boolean;
  className?: string;
}

export function BrandLogo({ size = 'md', inverted = false, className = '' }: BrandLogoProps) {
  const gradId = useId();
  const isSm = size === 'sm';
  const markSize = isSm ? 30 : 34;

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}
      aria-label="NutriFact Analyzer"
    >
      {/* Bespoke Pistachio Green Nutrition Intelligence Mark */}
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_0_12px_rgba(181,228,140,0.5)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D8F3B0" />
            <stop offset="50%" stopColor="#B5E48C" />
            <stop offset="100%" stopColor="#A3D977" />
          </linearGradient>
        </defs>
        {/* Rounded Squircle Base */}
        <rect x="1" y="1" width="34" height="34" rx="10" fill={`url(#${gradId})`} />
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="9.5"
          stroke="white"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        {/* Subtle Precision Macro Ring */}
        <circle
          cx="18"
          cy="18"
          r="11.5"
          stroke="white"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="19 5.5"
          strokeLinecap="round"
        />
        {/* Botanical Leaf Silhouette */}
        <path
          d="M24.2 11.4C18.4 11.1 13.5 14.3 12.2 19.8C11.7 21.8 12.1 23.6 12.5 24.4C13.3 24.7 15.1 25.1 17.1 24.6C22.4 23.2 25.2 18.1 24.7 12.2C24.7 11.7 24.5 11.4 24.2 11.4Z"
          fill="white"
        />
        {/* Clean Leaf Stem / Scan Pulse Vein */}
        <path
          d="M11.6 25.2L19.6 17.2"
          stroke="#14200D"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
        <path
          d="M16.2 20.6H19.4"
          stroke="#14200D"
          strokeWidth="1.55"
          strokeLinecap="round"
        />
        {/* Precision AI Node Dot */}
        <circle cx="25.5" cy="24.2" r="2.1" fill="#D8F3B0" />
      </svg>

      {/* Bespoke Typographic Wordmark Lockup */}
      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-[-0.03em] flex items-baseline ${
            isSm ? 'text-[16px]' : 'text-[18px]'
          }`}
        >
          <span className={inverted ? 'text-white' : 'text-[#18181B] dark:text-white'}>
            Nutri
          </span>
          <span className="bg-gradient-to-r from-[#2E5813] via-[#4A851C] to-[#2E5813] dark:from-[#D8F3B0] dark:via-[#B5E48C] dark:to-[#A3D977] bg-clip-text text-transparent">
            Fact
          </span>
        </span>
        <span
          className={`font-sans font-semibold uppercase tracking-[0.18em] mt-[2px] ${
            isSm ? 'text-[8.5px]' : 'text-[9px]'
          } ${inverted ? 'text-[#D8F3B0]' : 'text-[#71717A] dark:text-zinc-400'}`}
        >
          Analyzer
        </span>
      </span>
    </span>
  );
}
