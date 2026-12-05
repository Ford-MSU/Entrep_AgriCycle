import type { ReactNode } from 'react';

interface AgriCardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'md' | 'lg';
}

export function AgriCard({ children, className = '', padding = 'md' }: AgriCardProps) {
  const padClass = padding === 'none' ? '' : padding === 'lg' ? 'p-6 sm:p-7' : 'p-5 sm:p-6';

  return (
    <div
      className={`bg-white border border-[#E8E4DC] rounded-[22px] agri-card-shadow ${padClass} ${className}`}
    >
      {children}
    </div>
  );
}

interface AgriCardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function AgriCardHeader({ title, subtitle, action }: AgriCardHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E8E4DC]">
      <div>
        <h2 className="font-display text-[18px] sm:text-[20px] font-semibold text-[#26352F] leading-snug">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-[#69756F] mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

interface AgriStatCardProps {
  label: string;
  value: string | number;
  supporting?: string;
  icon?: ReactNode;
  tone?: 'default' | 'green' | 'accent';
}

export function AgriStatCard({
  label,
  value,
  supporting,
  icon,
  tone = 'default',
}: AgriStatCardProps) {
  const iconBg =
    tone === 'accent'
      ? 'bg-[#FFF1EC] text-[#F36B3F]'
      : tone === 'green'
        ? 'bg-[#EAF2EC] text-[#3F805B]'
        : 'bg-[#F7F5EF] text-[#203B34]';

  return (
    <div className="bg-white border border-[#E8E4DC] rounded-[22px] p-5 sm:p-6 agri-card-shadow flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-[#69756F] leading-snug">{label}</span>
        {icon && (
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <div>
        <p className="font-display text-[30px] sm:text-[34px] font-bold text-[#26352F] leading-tight tabular-nums">
          {value}
        </p>
        {supporting && <p className="text-[12.5px] text-[#87918B] mt-1">{supporting}</p>}
      </div>
    </div>
  );
}
