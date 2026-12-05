"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/use-app-store";
import { TOKEN_STATUS_LABELS, VISIT_TYPE_LABELS } from "@/lib/i18n";
import type { TokenStatus, VisitType } from "@/hooks/queries/types";

const TOKEN_STATUS_STYLES: Record<TokenStatus, string> = {
  UPCOMING: "bg-sky-50 text-sky-700 border-sky-200",
  IN_ROOM: "bg-amber-50 text-amber-800 border-amber-300",
  CHECKED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ABSENT: "bg-orange-50 text-orange-700 border-orange-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
};

interface TokenStatusBadgeProps {
  status: TokenStatus;
  isNextInLine?: boolean;
  className?: string;
}

export function TokenStatusBadge({
  status,
  isNextInLine = false,
  className,
}: TokenStatusBadgeProps) {
  const locale = useAppStore((state) => state.locale);

  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 border font-medium",
        TOKEN_STATUS_STYLES[status],
        className,
      )}
    >
      {status === "UPCOMING" && isNextInLine && (
        <span className="relative flex size-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-sky-600" />
        </span>
      )}
      {status === "IN_ROOM" && (
        <span className="size-2 rounded-full bg-amber-500" />
      )}
      <span>{TOKEN_STATUS_LABELS[locale][status]}</span>
    </Badge>
  );
}

interface VisitTypeBadgeProps {
  visitType: VisitType;
  className?: string;
}

export function VisitTypeBadge({ visitType, className }: VisitTypeBadgeProps) {
  const locale = useAppStore((state) => state.locale);

  return (
    <Badge
      variant="secondary"
      className={cn(
        "text-[11px] font-medium",
        visitType === "NEW"
          ? "bg-violet-100 text-violet-800"
          : "bg-slate-100 text-slate-700",
        className,
      )}
    >
      {VISIT_TYPE_LABELS[locale][visitType]}
    </Badge>
  );
}
