"use client";

import Link from "next/link";
import { Calendar, Target, DollarSign, Users, Clock } from "lucide-react";
import type { EventBrief } from "@/lib/types/domain";
import { computeDaysUntilEvent } from "@/lib/campaigns/recommendation-engine";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";

interface BriefContextStripProps {
  brief: EventBrief;
}

export function BriefContextStrip({ brief }: BriefContextStripProps) {
  const daysLeft = computeDaysUntilEvent(brief.event_date);

  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              {brief.institution_name}
            </span>
            <span className="text-muted-foreground text-xs">·</span>
            <span className="text-xs font-medium text-muted-foreground">
              {brief.program} ({brief.event_type})
            </span>
            <StatusBadge status={brief.status} />
          </div>
          <Link
            href={`/briefs/${brief.id}`}
            className="block text-lg font-semibold tracking-tight text-foreground hover:text-primary transition-colors truncate"
          >
            {brief.title}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs shrink-0 border-t lg:border-t-0 lg:border-l border-border pt-2.5 lg:pt-0 lg:pl-5">
          <div className="flex items-center gap-1.5 text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-medium">{formatDate(brief.event_date)}</span>
            <span className="text-muted-foreground">{brief.event_time}</span>
          </div>
          {daysLeft !== null && (
            <Badge
              variant={
                daysLeft < 0
                  ? "destructive"
                  : daysLeft <= 14
                    ? "warning"
                    : "outline"
              }
              className="text-[11px]"
            >
              <Clock className="h-3 w-3" />
              {daysLeft < 0
                ? `${Math.abs(daysLeft)}d past`
                : daysLeft === 0
                  ? "Today"
                  : `${daysLeft}d lead time`}
            </Badge>
          )}
          <div className="flex items-center gap-1.5 text-slate-700">
            <Target className="h-3.5 w-3.5 text-muted-foreground" />
            <span>
              Goal: <strong>{formatNumber(brief.registration_goal)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700">
            <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
            <span>
              Budget: <strong>{formatCurrency(Number(brief.paid_budget))}</strong>
            </span>
          </div>
        </div>
      </div>
      <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Users className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          <strong className="text-slate-600 font-medium">Audience:</strong>{" "}
          {brief.audience}
        </span>
      </div>
    </div>
  );
}
