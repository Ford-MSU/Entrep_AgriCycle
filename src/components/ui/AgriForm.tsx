import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface AgriFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function AgriField({
  label,
  htmlFor,
  required,
  optional,
  hint,
  error,
  children,
}: AgriFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="block text-[13.5px] font-medium text-[#26352F]">
          {label}
          {required && <span className="text-red-600 ml-0.5">*</span>}
        </label>
        {optional && <span className="text-[12px] text-[#87918B]">Optional</span>}
      </div>
      {children}
      {error ? (
        <p className="text-[12px] text-red-700 font-medium">{error}</p>
      ) : hint ? (
        <p className="text-[12px] text-[#69756F]">{hint}</p>
      ) : null}
    </div>
  );
}

const INPUT_BASE =
  'w-full rounded-xl border border-[#E8E4DC] bg-white text-[14px] text-[#26352F] placeholder:text-[#87918B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B] disabled:bg-[#F7F5EF] disabled:text-[#69756F]';

export function AgriInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT_BASE} h-11 px-3.5 ${className}`} {...props} />;
}

export function AgriSelect({
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${INPUT_BASE} h-11 px-3.5 ${className}`} {...props}>
      {children}
    </select>
  );
}

export function AgriTextarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${INPUT_BASE} p-3.5 ${className}`} {...props} />;
}
