import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type AgriButtonVariant = 'primary' | 'deep' | 'secondary' | 'destructive' | 'ghost';
export type AgriButtonSize = 'sm' | 'md' | 'lg';

interface AgriButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AgriButtonVariant;
  size?: AgriButtonSize;
  icon?: ReactNode;
}

const VARIANT_CLASSES: Record<AgriButtonVariant, string> = {
  primary:
    'bg-[#3F805B] hover:bg-[#33694A] text-white border border-transparent shadow-xs',
  deep:
    'bg-[#203B34] hover:bg-[#172C27] text-white border border-transparent shadow-xs',
  secondary:
    'bg-white hover:bg-[#F7F5EF] text-[#26352F] border border-[#E8E4DC]',
  destructive:
    'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200',
  ghost:
    'bg-transparent hover:bg-[#EAF2EC]/70 text-[#26352F] border border-transparent',
};

const SIZE_CLASSES: Record<AgriButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-xl gap-1.5',
  md: 'h-11 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-5 text-sm rounded-xl gap-2',
};

export function AgriButton({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: AgriButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3F805B]/40 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
