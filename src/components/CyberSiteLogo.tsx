interface CyberSiteLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function CyberSiteLogo({ size = 'md', showTagline = false }: CyberSiteLogoProps) {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 44 : 36;
  const wordmarkSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="cybersite-navy" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <linearGradient id="cybersite-edge" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="10"
          fill="url(#cybersite-navy)"
          stroke="url(#cybersite-edge)"
          strokeWidth="1.5"
        />
        <path
          d="M20 9L29.5 14.5V25.5L20 31L10.5 25.5V14.5L20 9Z"
          stroke="#93C5FD"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M20 14.5L25 17.4V23.1L20 26L15 23.1V17.4L20 14.5Z"
          fill="#3B82F6"
          fillOpacity="0.28"
          stroke="#F8FAFC"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M20 9V14.5M29.5 14.5L25 17.4M10.5 14.5L15 17.4"
          stroke="#60A5FA"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0">
        <span
          className={`block font-display font-bold tracking-tight text-slate-50 whitespace-nowrap ${wordmarkSize}`}
        >
          CyberSite
        </span>
        {showTagline && (
          <span className="block text-xs text-slate-400 whitespace-nowrap">
            Your Personal Digital Storage
          </span>
        )}
      </div>
    </div>
  );
}
