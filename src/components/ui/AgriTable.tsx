import type { ReactNode } from 'react';

interface AgriTableProps {
  children: ReactNode;
  emptyState?: ReactNode;
  isEmpty?: boolean;
}

export function AgriTable({ children, emptyState, isEmpty }: AgriTableProps) {
  if (isEmpty && emptyState) {
    return <div className="p-8 text-center text-sm text-[#69756F]">{emptyState}</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-[14px]">{children}</table>
    </div>
  );
}

export function AgriTableHeader({ children }: { children: ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-[#E8E4DC] bg-[#F7F5EF]/80 text-[12px] font-semibold text-[#69756F]">
        {children}
      </tr>
    </thead>
  );
}

export function AgriTableHeadCell({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <th className={`py-3.5 px-4 whitespace-nowrap ${className}`}>{children}</th>;
}

export function AgriTableBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-[#E8E4DC]">{children}</tbody>;
}

export function AgriTableRow({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <tr className={`hover:bg-[#F7F5EF]/65 transition-colors ${className}`}>{children}</tr>
  );
}

export function AgriTableCell({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <td className={`py-3.5 px-4 text-[#26352F] ${className}`}>{children}</td>;
}
