import Link from "next/link";
import type { EventBriefStatus } from "@/lib/types/domain";
import { cn } from "@/lib/utils";

export type WorkflowTab =
  | "brief"
  | "channels"
  | "assets"
  | "preview"
  | "compliance"
  | "review";

interface WorkflowStepperProps {
  briefId: string;
  currentStatus: EventBriefStatus;
  activeTab: WorkflowTab;
}

export function WorkflowStepper({
  briefId,
  activeTab,
}: WorkflowStepperProps) {
  const tabs: Array<{ key: WorkflowTab; num: string; label: string; href: string }> = [
    { key: "brief", num: "01", label: "Brief", href: `/briefs/${briefId}` },
    { key: "channels", num: "02", label: "Channels", href: `/briefs/${briefId}/recommendations` },
    { key: "assets", num: "03", label: "Assets", href: `/briefs/${briefId}/assets` },
    { key: "preview", num: "04", label: "Page preview", href: `/briefs/${briefId}/preview` },
    { key: "compliance", num: "05", label: "Compliance", href: `/briefs/${briefId}/compliance` },
    { key: "review", num: "06", label: "Review", href: `/briefs/${briefId}/launch` },
  ];

  return (
    <div className="rounded-xl bg-ivory-subtle border border-ivory-border p-1 overflow-x-auto">
      <div className="flex items-center min-w-[620px] justify-between gap-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              className={cn(
                "flex-1 flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs transition-colors whitespace-nowrap",
                active
                  ? "bg-navy text-white shadow-sm"
                  : "text-muted-foreground hover:text-navy hover:bg-ivory-card/60"
              )}
            >
              <span
                className={cn(
                  "text-[10px] font-bold tracking-wider",
                  active ? "text-gold" : "text-burgundy/80"
                )}
              >
                {tab.num}
              </span>
              <span className={cn(active ? "font-semibold" : "font-medium")}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
