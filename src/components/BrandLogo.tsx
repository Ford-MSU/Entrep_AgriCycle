interface BrandLogoProps {
  variant?: 'full' | 'compact' | 'icon';
  surface?: 'light' | 'dark';
  showSubtitle?: boolean;
  className?: string;
}

const BASE_URL = import.meta.env.BASE_URL || '/';
const BRAND_ICON_SRC = `${BASE_URL}assets/branding/AgriCycle_App_Icon_512x512.png`;

function BrandEmblem({
  surface,
  sizeClass,
}: {
  surface: 'light' | 'dark';
  sizeClass: string;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${sizeClass} ${
        surface === 'dark' ? 'bg-white p-1 shadow-xs' : 'bg-white'
      }`}
    >
      <img
        src={BRAND_ICON_SRC}
        alt="AgriCycle emblem"
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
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
        <BrandEmblem surface={surface} sizeClass="w-10 h-10" />
      </span>
    );
  }

  const agriTextColor = surface === 'dark' ? 'text-white' : 'text-[#006B45]';
  const cycleTextColor = surface === 'dark' ? 'text-[#70C000]' : 'text-[#48A818]';
  const subtitleColor = surface === 'dark' ? 'text-[#C6D8CE]' : 'text-[#69756F]';

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
        <BrandEmblem surface={surface} sizeClass="w-10 h-10" />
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
      <BrandEmblem surface={surface} sizeClass="w-16 h-16" />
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
