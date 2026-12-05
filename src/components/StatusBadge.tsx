import {
  CheckCircle2,
  Clock,
  FileCheck2,
  MessageSquare,
  Send,
  XCircle,
  MinusCircle,
  AlertCircle,
  FileEdit,
} from 'lucide-react';
import type {
  AccountStatus,
  InquiryStatus,
  QuotationStatus,
  RecordStatus,
  ReportRequestStatus,
  ServiceCoordinationStatus,
} from '../types/agricycle';

type AnyStatus =
  | AccountStatus
  | RecordStatus
  | InquiryStatus
  | QuotationStatus
  | ReportRequestStatus
  | ServiceCoordinationStatus;

const STATUS_STYLES: Record<
  AnyStatus,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: 'check' | 'send' | 'clock' | 'msg' | 'x' | 'minus' | 'file' | 'alert' | 'draft';
  }
> = {
  ACTIVE: {
    label: 'Active',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  INACTIVE: {
    label: 'Inactive',
    bg: 'bg-[#EFECE5]',
    text: 'text-[#69756F]',
    border: 'border-[#E0DBD0]',
    icon: 'minus',
  },
  DRAFT: {
    label: 'Draft',
    bg: 'bg-[#EFECE5]',
    text: 'text-[#69756F]',
    border: 'border-[#E0DBD0]',
    icon: 'draft',
  },
  VALIDATED: {
    label: 'Verified',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  ACCEPTED: {
    label: 'Accepted',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  COMPLETED: {
    label: 'Completed',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  READY: {
    label: 'Ready for Release',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'file',
  },
  READY_FOR_RELEASE: {
    label: 'Ready for Release',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'file',
  },
  RELEASED: {
    label: 'Released',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  SUBMITTED: {
    label: 'Submitted',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: 'send',
  },
  SENT: {
    label: 'Quotation Sent',
    bg: 'bg-[#FFF3EE]',
    text: 'text-[#C84C22]',
    border: 'border-[#F6CCBD]',
    icon: 'send',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    icon: 'alert',
  },
  RESPONDED: {
    label: 'Responded',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: 'msg',
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: 'clock',
  },
  AWAITING_BUYER_APPROVAL: {
    label: 'Awaiting Buyer Approval',
    bg: 'bg-[#FFF3EE]',
    text: 'text-[#C84C22]',
    border: 'border-[#F6CCBD]',
    icon: 'clock',
  },
  CONFIRMED: {
    label: 'Confirmed',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#C6DDD0]',
    icon: 'check',
  },
  SCHEDULED: {
    label: 'Scheduled',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: 'clock',
  },
  FOR_COORDINATION: {
    label: 'Awaiting Buyer Approval',
    bg: 'bg-[#FFF3EE]',
    text: 'text-[#C84C22]',
    border: 'border-[#F6CCBD]',
    icon: 'clock',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    icon: 'clock',
  },
  READY_FOR_PICKUP_OR_DELIVERY: {
    label: 'Ready for Pickup or Delivery',
    bg: 'bg-[#EAF2EC]',
    text: 'text-[#203B34]',
    border: 'border-[#3F805B]/40',
    icon: 'check',
  },
  NEEDS_CLARIFICATION: {
    label: 'Under Review',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: 'clock',
  },
  QUOTED: {
    label: 'Awaiting Customer Approval',
    bg: 'bg-[#FFF3EE]',
    text: 'text-[#C84C22]',
    border: 'border-[#F6CCBD]',
    icon: 'clock',
  },
  IN_PREPARATION: {
    label: 'In Preparation',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    icon: 'clock',
  },
  RETURNED: {
    label: 'Returned',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    icon: 'alert',
  },
  DECLINED: {
    label: 'Declined',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    icon: 'x',
  },
  REJECTED: {
    label: 'Rejected',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    icon: 'x',
  },
  CANCELLED: {
    label: 'Cancelled',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    icon: 'x',
  },
  WITHDRAWN: {
    label: 'Withdrawn',
    bg: 'bg-gray-100',
    text: 'text-gray-600',
    border: 'border-gray-200',
    icon: 'minus',
  },
  CLOSED: {
    label: 'Closed',
    bg: 'bg-gray-100',
    text: 'text-gray-600',
    border: 'border-gray-200',
    icon: 'minus',
  },
  STALE: {
    label: 'Stale',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    icon: 'alert',
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    bg: 'bg-gray-100',
    text: 'text-gray-600',
    border: 'border-gray-200',
    icon: 'minus',
  },
};

interface StatusBadgeProps {
  status: AnyStatus;
  rawLabel?: boolean;
}

export function StatusBadge({ status, rawLabel = false }: StatusBadgeProps) {
  const cfg = STATUS_STYLES[status] ?? {
    label: status,
    bg: 'bg-gray-100',
    text: 'text-gray-700',
    border: 'border-gray-200',
    icon: 'clock' as const,
  };

  const Icon =
    cfg.icon === 'check'
      ? CheckCircle2
      : cfg.icon === 'send'
        ? Send
        : cfg.icon === 'msg'
          ? MessageSquare
          : cfg.icon === 'x'
            ? XCircle
            : cfg.icon === 'minus'
              ? MinusCircle
              : cfg.icon === 'file'
                ? FileCheck2
                : cfg.icon === 'alert'
                  ? AlertCircle
                  : cfg.icon === 'draft'
                    ? FileEdit
                    : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{rawLabel ? status : cfg.label}</span>
    </span>
  );
}
