"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, Loader2, ArrowLeft, ArrowRight, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  CHANNEL_META,
  type Asset,
  type Campaign,
  type CampaignLaunch,
  type EventBrief,
} from "@/lib/types/domain";
import type { BudgetSummary } from "@/lib/campaigns/budget-calculator";
import type { EligibilityCheckResult } from "@/lib/workflow/state-machine";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface LaunchPayload {
  brief: EventBrief;
  eligibility: EligibilityCheckResult;
  summary: BudgetSummary;
  campaigns: Campaign[];
  assets: Asset[];
  launch: CampaignLaunch | null;
}

export default function FinalReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<LaunchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [launching, setLaunching] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/launch`);
      const json = await res.json();
      if (!res.ok)
        throw new Error(json?.error?.message ?? "Failed to check launch eligibility.");
      setData(json as LaunchPayload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error loading launch review.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleConfirmLaunch() {
    setLaunching(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Campaign launch blocked by server.");
        await loadData();
        setConfirmOpen(false);
        return;
      }
      toast.success("Simulated launch recorded successfully.");
      setConfirmOpen(false);
      await loadData();
    } finally {
      setLaunching(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Verifying launch readiness...
      </div>
    );
  }

  const { brief, eligibility, summary, campaigns, assets, launch } = data;
  const approvedCount = eligibility.details.approvedAssetCount;
  const requiredCount = eligibility.details.requiredAssetCount;
  const optionalCount = Math.max(0, assets.length - requiredCount);
  const pendingAssetIds = new Set(eligibility.details.pendingAssets.map((p) => p.id));
  const pendingAssetsList = assets.filter((a) => pendingAssetIds.has(a.id));
  const remainingCount = pendingAssetsList.length;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-burgundy">Campaign Workflow / 06</p>
        <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
          Final review
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Confirm the approved campaign plan before running a simulated launch.
        </p>
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="review"
      />

      {launch ? (
        <div className="space-y-6">
          {/* Midnight Navy Launched Hero Banner */}
          <div className="rounded-2xl bg-navy text-white p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <p className="eyebrow text-gold flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                Simulated Launch Complete
              </p>
              <h2 className="font-serif text-3xl font-normal text-white">
                {brief.title}
              </h2>
              <p className="text-xs text-slate-300">
                Run {launch.id.slice(0, 8).toUpperCase()} ·{" "}
                {formatDateTime(launch.launched_at)} · No live delivery
              </p>
            </div>
            <Button variant="gold" onClick={() => router.push("/audit-logs")}>
              View activity history
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-2xl text-navy">
                  Launched asset manifest
                </h3>
                <Badge variant="burgundy">
                  {launch.selected_campaigns_snapshot.length} simulated
                </Badge>
              </div>
              <div className="divide-y divide-ivory-border">
                {launch.selected_campaigns_snapshot.map((c) => (
                  <div
                    key={c.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-semibold text-navy w-36 shrink-0">
                        {c.channel_label}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {c.simulated_campaign_id}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs font-medium text-navy tabular-nums">
                        {formatCurrency(c.budget)}
                      </span>
                      <Badge variant="success">Simulated</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          {/* Status Banner */}
          {eligibility.eligible ? (
            <div className="rounded-xl bg-teal-soft border border-teal-border px-5 py-3 text-xs font-medium text-teal-accent flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" />
              All blockers resolved: compliance verified and all {eligibility.details.approvedAssetCount} required assets approved.
            </div>
          ) : (
            <div
              role="alert"
              className="rounded-xl bg-coral-soft border border-coral-border px-5 py-4 text-xs text-coral-hover space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="font-semibold flex items-center gap-1.5 text-sm">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  Launch blocked —{" "}
                  {remainingCount > 0
                    ? `${remainingCount} required asset${remainingCount === 1 ? "" : "s"} awaiting approval`
                    : "server eligibility checks failed"}
                </p>
                <Badge variant="outline" className="border-coral-border text-coral-hover bg-white self-start sm:self-auto">
                  {eligibility.details.approvedAssetCount} approved · {remainingCount} remaining
                </Badge>
              </div>

              {eligibility.reasons.length > 0 && (
                <ul className="list-disc pl-5 space-y-0.5 text-slate-700">
                  {eligibility.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}

              {pendingAssetsList.length > 0 && (
                <div className="pt-2 border-t border-coral-border/70 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-coral-hover">
                    Pending Required Assets
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {pendingAssetsList.map((asset) => {
                      const errCount = asset.validation_result?.errors?.length ?? 0;
                      return (
                        <div
                          key={asset.id}
                          className="rounded-lg bg-white border border-ivory-border px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {asset.channel
                                ? CHANNEL_META[asset.channel].label
                                : asset.asset_type.replace(/_/g, " ")}
                            </p>
                            <p className="text-xs font-semibold text-navy truncate">
                              {asset.title}
                            </p>
                            <p className="text-[10px] text-coral-hover mt-0.5">
                              {errCount > 0
                                ? `${errCount} compliance blocker${errCount === 1 ? "" : "s"}`
                                : asset.status.replace(/_/g, " ")}
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="shrink-0 h-7 px-2.5 text-[11px]"
                            onClick={() =>
                              router.push(`/briefs/${brief.id}/assets?asset=${asset.id}`)
                            }
                          >
                            Review
                            <ArrowRight className="h-3 w-3" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3 Summary KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-6 space-y-2">
                <p className="eyebrow text-burgundy">Total Budget</p>
                <p className="font-serif text-[36px] leading-none text-burgundy tabular-nums">
                  {formatCurrency(summary.selectedPaidBudget)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Allocated across {campaigns.length} channels
                </p>
              </CardContent>
            </Card>

            <div className="rounded-xl bg-navy text-white p-6 space-y-2">
              <p className="eyebrow text-gold">Registration Forecast</p>
              <p className="font-serif text-[36px] leading-none text-white tabular-nums">
                {formatNumber(summary.estimatedRegistrations)} /{" "}
                {formatNumber(summary.registrationGoal)}
              </p>
              <p className="text-xs text-slate-300">
                {summary.goalCoveragePercent}% of target (estimate only)
              </p>
            </div>

            <Card>
              <CardContent className="p-6 space-y-2">
                <p className="eyebrow text-teal-accent">Required Assets Approved</p>
                <p className="font-serif text-[36px] leading-none text-teal-accent tabular-nums">
                  {approvedCount} of {requiredCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  {eligibility.eligible
                    ? "No launch blockers"
                    : `${eligibility.details.pendingAssets.length} pending approval`}
                  {optionalCount > 0 ? ` · ${optionalCount} optional excluded` : ""}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Bottom Split: Channel Plan Table + Burgundy Simulation Mode Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <Card className="lg:col-span-8">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-[26px] text-navy">
                    Approved channel plan
                  </h2>
                  <Badge variant="success">{approvedCount} approved</Badge>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-ivory-border text-[11px] text-muted-foreground">
                      <tr>
                        <th className="text-left pb-3 font-medium">Channel</th>
                        <th className="text-right pb-3 font-medium">Budget</th>
                        <th className="text-right pb-3 font-medium">Forecast</th>
                        <th className="text-right pb-3 font-medium">Approval</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ivory-border/80">
                      {campaigns.map((c) => {
                        const ad = assets.find(
                          (a) =>
                            a.asset_type === "advertisement" &&
                            (a.campaign_id === c.id || a.channel === c.channel)
                        );
                        return (
                          <tr key={c.id}>
                            <td className="py-3.5 font-semibold text-navy">
                              {CHANNEL_META[c.channel].label}
                            </td>
                            <td className="py-3.5 text-right text-navy tabular-nums">
                              {formatCurrency(Number(c.budget))}
                            </td>
                            <td className="py-3.5 text-right text-navy tabular-nums">
                              {c.estimated_registrations !== null
                                ? formatNumber(c.estimated_registrations)
                                : "—"}
                            </td>
                            <td className="py-3.5 text-right">
                              <StatusBadge status={ad?.status ?? "draft"} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-4 space-y-4">
              {/* Rich Burgundy Simulation Mode Panel */}
              <div className="rounded-xl bg-burgundy text-white p-6 space-y-4">
                <p className="eyebrow text-gold">Simulation Mode</p>
                <h3 className="font-serif text-[28px] leading-tight font-normal text-white">
                  Ready to simulate?
                </h3>
                <p className="text-xs text-blue-100/90 leading-relaxed">
                  The simulation will publish a test manifest and record an audit entry. No ads, emails or real spend will go live.
                </p>
                <Button
                  variant="gold"
                  className="w-full"
                  disabled={!eligibility.eligible}
                  onClick={() => setConfirmOpen(true)}
                >
                  {eligibility.eligible
                    ? "Confirm simulated launch"
                    : remainingCount > 0
                      ? `Launch locked (${remainingCount} pending)`
                      : "Launch locked"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                {!eligibility.eligible && (
                  <p className="text-[11px] text-blue-100/80 leading-snug">
                    Approve all required assets and clear server compliance checks to unlock simulated launch.
                  </p>
                )}
              </div>

              <Card>
                <CardContent className="p-5 space-y-2.5 text-xs text-navy">
                  <p className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-teal-accent" />
                    All required assets approved
                  </p>
                  <p className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-teal-accent" />
                    Google Ads copy within 30 / 90 limits
                  </p>
                  <p className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-teal-accent" />
                    No admission or outcome guarantees
                  </p>
                  <p className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-teal-accent" />
                    Unchecked registration consent verified
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}

      {/* Footer Navigation */}
      <div className="pt-4 border-t border-ivory-border">
        <Button
          variant="secondary"
          onClick={() => router.push(`/briefs/${brief.id}/compliance`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to compliance
        </Button>
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="bg-ivory-card border-ivory-border">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl text-navy font-normal">
              Confirm simulated launch
            </DialogTitle>
            <DialogDescription>
              Review the final manifest for <strong>{brief.title}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs rounded-lg bg-ivory-subtle border border-ivory-border p-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Channels</span>
              <span className="font-semibold text-navy">
                {campaigns.map((c) => CHANNEL_META[c.channel].shortLabel).join(", ")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total paid budget</span>
              <span className="font-semibold text-navy">
                {formatCurrency(summary.selectedPaidBudget)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Forecast registrations</span>
              <span className="font-semibold text-navy">
                {formatNumber(summary.estimatedRegistrations)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Approved assets</span>
              <span className="font-semibold text-teal-accent">
                {eligibility.details.approvedAssetCount}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmLaunch} disabled={launching}>
              {launching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Launching...
                </>
              ) : (
                "Confirm & launch"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
