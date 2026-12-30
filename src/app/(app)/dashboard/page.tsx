"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Plus, ArrowRight, RefreshCw, AlertCircle, Sparkles } from "lucide-react";
import type { EventBrief, AuditLog } from "@/lib/types/domain";
import { formatCurrency, formatDate, formatDateTime, formatNumber, humanizeAction } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";

interface OverviewData {
  metrics: {
    totalBriefs: number;
    campaignsInProgress: number;
    awaitingApproval: number;
    approvedAssets: number;
    totalAssets: number;
    launchedCampaigns: number;
    totalPlannedBudget: number;
  };
  briefs: EventBrief[];
  recentLogs: AuditLog[];
  generationProvider: string;
}

function getNextHref(brief: EventBrief): string {
  switch (brief.status) {
    case "draft":
    case "recommendations_ready":
      return `/briefs/${brief.id}/recommendations`;
    case "plan_approved":
    case "assets_in_review":
      return `/briefs/${brief.id}/assets`;
    case "ready_to_launch":
    case "launched":
      return `/briefs/${brief.id}/launch`;
  }
}

export default function DashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/overview");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load dashboard.");
      setData(json as OverviewData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const activeBrief = useMemo(
    () =>
      data?.briefs.find((b) => b.status !== "launched") ??
      data?.briefs[0] ??
      null,
    [data]
  );

  // Real portfolio data from persisted briefs (no synthetic S-curve)
  const portfolioChartData = useMemo(() => {
    return (data?.briefs ?? []).slice(0, 5).map((b) => ({
      name: b.title.length > 14 ? `${b.title.slice(0, 14)}…` : b.title,
      goal: Number(b.registration_goal ?? 0),
    }));
  }, [data]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-80 rounded-lg bg-ivory-subtle" />
        <div className="h-48 rounded-2xl bg-navy/90" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl border border-ivory-border bg-ivory-card" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="border-burgundy-border bg-burgundy-soft/50">
        <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-burgundy flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error ?? "Unable to load dashboard."}
          </p>
          <Button variant="outline" size="sm" onClick={fetchOverview}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { metrics, briefs, recentLogs } = data;
  const totalGoal = briefs.reduce((s, b) => s + Number(b.registration_goal ?? 0), 0);
  const pendingAssets = Math.max(0, metrics.totalAssets - metrics.approvedAssets);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Enrollment Marketing / Workspace</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Campaign dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Plan, approve and track university campaigns in one place.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Badge variant="outline" className="hidden sm:inline-flex">
            <Sparkles className="h-3 w-3 text-burgundy" />
            Generator: {data.generationProvider === "groq" ? "Groq (GPT-OSS 120B)" : "Offline Template"}
          </Badge>
          <Button asChild size="default" className="shrink-0">
            <Link href="/briefs/new">
              <Plus className="h-4 w-4" />
              Create campaign
            </Link>
          </Button>
        </div>
      </div>

      {/* Midnight Navy Hero Card — In Focus */}
      {activeBrief ? (
        <div className="rounded-2xl bg-navy text-white p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-sm">
          <div className="lg:col-span-7 space-y-3 min-w-0">
            <p className="eyebrow text-gold">01 / In Focus</p>
            <h2 className="font-serif text-3xl sm:text-[34px] leading-tight font-normal text-white truncate">
              {activeBrief.title}
            </h2>
            <p className="text-sm text-slate-300">
              {formatDate(activeBrief.event_date)} · {activeBrief.institution_name} ·{" "}
              {activeBrief.program}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Button variant="gold" asChild>
                <Link href={getNextHref(activeBrief)}>
                  Continue planning
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <span className="rounded-full bg-navy-muted/90 border border-white/10 px-3 py-1 text-xs text-slate-200">
                {activeBrief.status === "launched"
                  ? "Simulated live"
                  : activeBrief.status === "draft"
                    ? "Draft"
                    : "In planning"}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="eyebrow text-gold/90">Portfolio Registration Goals</span>
              <span className="font-sans text-xs font-medium text-slate-300 tabular-nums">
                {formatNumber(totalGoal)} total
              </span>
            </div>
            <div className="h-28 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={portfolioChartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#CBD5E1" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip
                    formatter={(v: number) => [formatNumber(v), "Registration goal"]}
                    contentStyle={{
                      backgroundColor: "#13233D",
                      border: "1px solid #263E63",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "#fff",
                    }}
                  />
                  <Bar dataKey="goal" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-navy text-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="eyebrow text-gold">01 / Get Started</p>
            <h2 className="font-serif text-3xl font-normal">
              Create your first university campaign
            </h2>
            <p className="text-sm text-slate-300">
              Start with an event brief to generate tailored channel recommendations and compliant creative drafts.
            </p>
          </div>
          <Button variant="gold" asChild className="shrink-0">
            <Link href="/briefs/new">
              Create campaign
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {/* 4 KPI Cards with Honest Metric Labels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-muted-foreground">Campaigns</p>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0">ACTUAL</Badge>
            </div>
            <p className="font-serif text-[34px] leading-none text-navy tabular-nums">
              {metrics.totalBriefs}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.launchedCampaigns} simulated · {metrics.campaignsInProgress} active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-burgundy">Total Budget</p>
              <Badge variant="secondary" className="text-[9px] px-1.5 py-0">PLANNED</Badge>
            </div>
            <p className="font-serif text-[34px] leading-none text-burgundy tabular-nums">
              {formatCurrency(metrics.totalPlannedBudget)}
            </p>
            <p className="text-xs text-muted-foreground">Across all campaigns</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-teal-accent">Registration Goal</p>
              <Badge variant="success" className="text-[9px] px-1.5 py-0">FORECAST</Badge>
            </div>
            <p className="font-serif text-[34px] leading-none text-teal-accent tabular-nums">
              {formatNumber(totalGoal)}
            </p>
            <p className="text-xs text-muted-foreground">Portfolio target</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-burgundy">Pending Approvals</p>
              <Badge variant={pendingAssets > 0 ? "warning" : "outline"} className="text-[9px] px-1.5 py-0">
                ACTION
              </Badge>
            </div>
            <p className="font-serif text-[34px] leading-none text-burgundy tabular-nums">
              {pendingAssets}
            </p>
            <p className="text-xs text-muted-foreground">
              {metrics.approvedAssets}/{metrics.totalAssets} assets approved
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Split: Campaigns Table + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-8">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-2xl text-navy">Campaigns</h3>
              <Badge variant="burgundy">
                {metrics.totalBriefs > briefs.length
                  ? `${briefs.length} of ${metrics.totalBriefs} campaigns`
                  : `${metrics.totalBriefs} campaigns`}
              </Badge>
            </div>

            {briefs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No campaigns created yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-ivory-border text-[11px] font-medium text-muted-foreground">
                    <tr>
                      <th className="text-left pb-3 font-medium">Campaign</th>
                      <th className="text-left pb-3 font-medium">Status</th>
                      <th className="text-right pb-3 font-medium">Budget</th>
                      <th className="text-right pb-3 font-medium">Goal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-border/80">
                    {briefs.map((brief) => (
                      <tr key={brief.id} className="hover:bg-ivory-subtle/40 transition-colors">
                        <td className="py-3.5 pr-4">
                          <Link
                            href={getNextHref(brief)}
                            className="font-semibold text-navy hover:text-burgundy transition-colors"
                          >
                            {brief.title}
                          </Link>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {formatDate(brief.event_date)} · {brief.program}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <StatusBadge status={brief.status} />
                        </td>
                        <td className="py-3.5 text-right font-semibold text-navy tabular-nums">
                          {formatCurrency(Number(brief.paid_budget))}
                        </td>
                        <td className="py-3.5 text-right text-navy tabular-nums">
                          {formatNumber(brief.registration_goal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardContent className="p-6 space-y-4">
            <h3 className="font-serif text-2xl text-navy">Recent activity</h3>
            {recentLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Edits, approvals and launches will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-ivory-border/80">
                {recentLogs.slice(0, 4).map((log) => (
                  <li key={log.id} className="py-3 flex items-start gap-2.5 text-xs">
                    <span
                      className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                        log.action.includes("blocked") || log.action.includes("invalidated")
                          ? "bg-burgundy"
                          : log.action.includes("approved") || log.action.includes("launched")
                            ? "bg-teal-accent"
                            : "bg-navy"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-navy truncate">
                        {humanizeAction(log.action)}
                      </p>
                      <p className="text-muted-foreground mt-0.5">
                        {formatDateTime(log.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="secondary" size="sm" asChild className="w-full">
              <Link href="/audit-logs">
                View activity history
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
