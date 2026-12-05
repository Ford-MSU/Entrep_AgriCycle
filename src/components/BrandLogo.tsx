interface BrandLogoProps {
  variant?: 'full' | 'compact' | 'icon';
  surface?: 'light' | 'dark';
  showSubtitle?: boolean;
  className?: string;
}

/**
 * Displays the exact AgriCycle logo emblem (/assets/aistudio/image_5fed0d53.png)
 * cleanly framed beside the "AgriCycle" wordmark with "Biomass Information System"
 * positioned directly beneath "AgriCycle".
 */
function ExactEmblem({
  surface,
  sizeClass,
}: {
  surface: 'light' | 'dark';
  sizeClass: string;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${sizeClass} ${
        surface === 'dark' ? 'bg-white p-0.5 shadow-xs' : 'bg-white'
      }`}
    >
      <svg
        viewBox="424 52 690 660"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full select-none"
        role="img"
        aria-label="AgriCycle emblem"
      >
        <image
          href="/assets/aistudio/image_5fed0d53.png"
          x="0"
          y="0"
          width="1536"
          height="1024"
          preserveAspectRatio="xMidYMid meet"
        />
      </svg>
    </span>
  );
}

export function BrandLogo({
  variant = 'full',
  surface = 'light',
  showSubtitle = true,
  className = '',
}: BrandLogoProps) {
  if (variant === 'icon') {
    return (
      <span className={`inline-flex items-center justify-center ${className}`} aria-label="AgriCycle">
        <ExactEmblem surface={surface} sizeClass="w-10 h-10" />
      </span>
    );
  }

  const agriTextColor = surface === 'dark' ? 'text-white' : 'text-[#0B4F30]';
  const cycleTextColor = surface === 'dark' ? 'text-[#84C99E]' : 'text-[#4DB814]';
  const subtitleColor = surface === 'dark' ? 'text-[#C6D8CE]' : 'text-[#69756F]';

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
        <ExactEmblem surface={surface} sizeClass="w-10 h-10" />
        <div className="leading-none">
          <span className="text-[20px] tracking-tight block leading-none">
            <span className={`font-bold ${agriTextColor}`}>Agri</span>
            <span className={`font-bold ${cycleTextColor}`}>Cycle</span>
          </span>
          {showSubtitle && (
            <span className={`text-[10.5px] font-semibold block mt-1 tracking-normal ${subtitleColor}`}>
              Biomass Information System
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-3.5 select-none ${className}`}>
      <ExactEmblem surface={surface} sizeClass="w-16 h-16" />
      <div className="leading-none">
        <span className="text-[28px] sm:text-[32px] tracking-tight block leading-none">
          <span className={`font-bold ${agriTextColor}`}>Agri</span>
          <span className={`font-bold ${cycleTextColor}`}>Cycle</span>
        </span>
        {showSubtitle && (
          <span className={`text-[12px] sm:text-[13px] font-semibold block mt-1.5 ${subtitleColor}`}>
            Biomass Information System
          </span>
        )}
      </div>
    </div>
  );
}
