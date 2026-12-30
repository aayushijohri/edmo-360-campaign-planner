"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, ArrowRight, Check, RefreshCw } from "lucide-react";
import type { AuditLog, CampaignLaunch, EventBrief } from "@/lib/types/domain";
import { formatDateTime, humanizeAction } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form-controls";

interface LaunchRow extends CampaignLaunch {
  event_brief?: {
    id: string;
    title: string;
    program: string;
    institution_name: string;
  };
}

function actionBadgeVariant(
  action: string
): "burgundy" | "warning" | "success" | "outline" {
  const a = action.toLowerCase();
  if (a.includes("blocked") || a.includes("failed") || a.includes("denied")) {
    return "burgundy";
  }
  if (a.includes("invalidated")) {
    return "warning";
  }
  if (a.includes("approved") || a.includes("launched")) {
    return "success";
  }
  return "outline";
}

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "string") return val.replace(/_/g, " ");
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "number") return String(val);
  return JSON.stringify(val);
}

function AuditSummary({ log }: { log: AuditLog }) {
  const prev = (log.previous_value ?? {}) as Record<string, unknown>;
  const next = (log.new_value ?? {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)])).filter(
    (k) => {
      if (k === "updated_at" || k === "created_at" || k === "id") return false;
      return JSON.stringify(prev[k]) !== JSON.stringify(next[k]);
    }
  );

  if (keys.length === 0) {
    return (
      <span className="text-muted-foreground">
        {summarizeChange(log)}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.slice(0, 4).map((key) => {
        const before = prev[key];
        const after = next[key];
        const hasBefore = before !== undefined && before !== null;
        return (
          <span
            key={key}
            className="inline-flex items-center gap-1 rounded-md border border-ivory-border bg-ivory-subtle/80 px-2 py-0.5 text-[11px] text-navy"
          >
            <span className="font-medium text-muted-foreground">
              {key.replace(/_/g, " ")}:
            </span>
            {hasBefore && (
              <>
                <span className="line-through text-burgundy/80">
                  {formatDiffValue(before)}
                </span>
                <span className="text-muted-foreground">→</span>
              </>
            )}
            <span className="font-medium text-teal-accent">
              {formatDiffValue(after)}
            </span>
          </span>
        );
      })}
      {keys.length > 4 && (
        <span className="text-[10px] text-muted-foreground self-center">
          +{keys.length - 4} more
        </span>
      )}
    </div>
  );
}

function summarizeChange(log: AuditLog): string {
  const prev = log.previous_value ?? {};
  const next = log.new_value ?? {};
  if (prev.status && next.status && prev.status !== next.status) {
    return `${String(prev.status).replace(/_/g, " ")} → ${String(next.status).replace(/_/g, " ")}`;
  }
  if (next.title) return String(next.title);
  if (next.channel) return String(next.channel).replace(/_/g, " ");
  if (next.asset_count) return `Generated ${next.asset_count} assets`;
  if (next.channel_count) return `Proposed ${next.channel_count} channels`;
  return log.entity_type.replace(/_/g, " ");
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [launches, setLaunches] = useState<LaunchRow[]>([]);
  const [briefs, setBriefs] = useState<EventBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState("all");
  const [briefFilter, setBriefFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (actionFilter !== "all") qs.set("action", actionFilter);
      if (briefFilter !== "all") qs.set("event_brief_id", briefFilter);
      if (dateFrom) qs.set("date_from", dateFrom);
      if (dateTo) qs.set("date_to", dateTo);

      const [logsRes, launchesRes, briefsRes] = await Promise.all([
        fetch(`/api/audit-logs?${qs.toString()}`),
        fetch("/api/launches"),
        fetch("/api/briefs"),
      ]);

      const [logsJson, launchesJson, briefsJson] = await Promise.all([
        logsRes.json(),
        launchesRes.json(),
        briefsRes.json(),
      ]);
      setLogs(logsJson.logs ?? []);
      setLaunches(launchesJson.launches ?? []);
      setBriefs(briefsJson.briefs ?? []);
    } finally {
      setLoading(false);
    }
  }, [actionFilter, briefFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const latestLaunch = launches[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Campaign Operations / Launch History</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Launch &amp; activity history
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Trace the campaign from brief to simulated launch, including edits and approvals.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={loadData}
          disabled={loading}
          className="self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Latest Simulated Launch Navy Hero Banner */}
      {latestLaunch && (
        <div className="rounded-2xl bg-navy text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="eyebrow text-gold flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5" />
              Simulated Launch Complete
            </p>
            <h2 className="font-serif text-3xl font-normal text-white">
              {latestLaunch.event_brief?.title ?? "Campaign Launch"}
            </h2>
            <p className="text-xs text-slate-300">
              Run {latestLaunch.id.slice(0, 8).toUpperCase()} ·{" "}
              {formatDateTime(latestLaunch.launched_at)} · No live delivery
            </p>
          </div>
          <Button variant="gold" asChild className="shrink-0">
            <Link href="/dashboard">
              Return to dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {/* Middle 2-Column: Manifest + Timeline */}
      {latestLaunch && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-8">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-[26px] text-navy">
                  Launched asset manifest
                </h2>
                <Badge variant="burgundy">
                  {latestLaunch.selected_campaigns_snapshot.length} simulated
                </Badge>
              </div>
              <div className="divide-y divide-ivory-border">
                {latestLaunch.selected_campaigns_snapshot.map((c) => (
                  <div
                    key={c.id}
                    className="py-3.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-5 min-w-0">
                      <span className="font-semibold text-navy w-36 shrink-0">
                        {c.channel_label}
                      </span>
                      <span className="text-xs text-muted-foreground font-mono truncate">
                        {c.simulated_campaign_id}
                      </span>
                    </div>
                    <Badge variant="success">Simulated</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardContent className="p-6 space-y-4">
              <h2 className="font-serif text-[26px] text-navy">Campaign timeline</h2>
              <ul className="divide-y divide-ivory-border">
                {logs.slice(0, 4).map((log) => (
                  <li key={log.id} className="py-3 space-y-1">
                    <p className="eyebrow text-burgundy">
                      {formatDateTime(log.created_at).split(",")[1]?.trim() ?? ""} ·{" "}
                      {humanizeAction(log.action)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {log.user?.name ?? "Marketing User"} — {summarizeChange(log)}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Audit Records Table */}
      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h2 className="font-serif text-[26px] text-navy">Audit records</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                id="action-filter"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-9 rounded-md border border-ivory-border bg-ivory-card px-2.5 text-xs text-navy"
              >
                <option value="all">All actions</option>
                <option value="created">Created</option>
                <option value="edited">Edited</option>
                <option value="regenerated">Regenerated</option>
                <option value="invalidated">Invalidated</option>
                <option value="approved">Approved</option>
                <option value="approval_blocked">Blocked</option>
                <option value="launched">Launched</option>
              </select>
              <select
                id="brief-filter"
                value={briefFilter}
                onChange={(e) => setBriefFilter(e.target.value)}
                className="h-9 rounded-md border border-ivory-border bg-ivory-card px-2.5 text-xs text-navy"
              >
                <option value="all">All campaigns</option>
                {briefs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
              Loading audit trail...
            </div>
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No audit records match your filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-ivory-border text-[11px] text-muted-foreground">
                  <tr>
                    <th className="text-left pb-3 pr-4 font-medium">Timestamp</th>
                    <th className="text-left pb-3 pr-4 font-medium">User</th>
                    <th className="text-left pb-3 pr-4 font-medium">Action</th>
                    <th className="text-left pb-3 pr-4 font-medium">Entity</th>
                    <th className="text-left pb-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-border/80">
                  {logs.map((log) => (
                    <tr key={log.id} className="text-xs align-top">
                      <td className="py-3.5 pr-4 font-mono text-muted-foreground whitespace-nowrap">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="py-3.5 pr-4 text-navy whitespace-nowrap">
                        {log.user?.name ?? "Marketing User"}
                      </td>
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <Badge variant={actionBadgeVariant(log.action)}>
                          {humanizeAction(log.action)}
                        </Badge>
                      </td>
                      <td className="py-3.5 pr-4 whitespace-nowrap text-muted-foreground capitalize">
                        {log.entity_type.replace(/_/g, " ")}
                      </td>
                      <td className="py-3.5">
                        <AuditSummary log={log} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
