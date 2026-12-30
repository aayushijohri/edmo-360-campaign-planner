"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Sparkles,
  AlertTriangle,
  Loader2,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  CHANNEL_META,
  type Campaign,
  type ChannelKey,
  type EventBrief,
} from "@/lib/types/domain";
import {
  calculateBudgetSummary,
  calculateChannelContributions,
  calculateEstimatedRegistrations,
} from "@/lib/campaigns/budget-calculator";
import {
  analyzeCampaignPlan,
  type CampaignPlanAnalysis,
} from "@/lib/campaigns/recommendation-engine";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { BriefContextStrip } from "@/components/brief-context-strip";
import { CampaignCharts } from "@/components/campaign-charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form-controls";

const CHANNEL_COLORS: Record<ChannelKey, string> = {
  meta_ads: "#2563EB",
  linkedin_ads: "#0B1526",
  google_search: "#0D9488",
  retargeting: "#7C3AED",
  organic_marketing: "#06B6D4",
  email_marketing: "#F43F5E",
};

const FIT_SHORT_LABEL: Record<ChannelKey, string> = {
  meta_ads: "Broad reach",
  linkedin_ads: "Early-career",
  google_search: "High intent",
  retargeting: "Warm audience",
  organic_marketing: "Campus followers",
  email_marketing: "Opted-in CRM",
};

export default function RecommendationsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [analysis, setAnalysis] = useState<CampaignPlanAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showFactors, setShowFactors] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/recommendations`);
      const json = await res.json();
      if (!res.ok)
        throw new Error(json?.error?.message ?? "Failed to load recommendations.");
      setBrief(json.brief);
      setCampaigns(json.campaigns ?? []);
      setAnalysis(json.analysis ?? null);
      setDirty(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Error loading recommendations."
      );
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = useMemo(() => {
    if (!brief) return null;
    return calculateBudgetSummary(
      campaigns,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );
  }, [brief, campaigns]);

  const liveAnalysis = useMemo(() => {
    if (!brief || !summary) return analysis;
    return analyzeCampaignPlan(
      brief,
      campaigns.map((c) => c.channel),
      summary.estimatedRegistrations
    );
  }, [brief, campaigns, summary, analysis]);

  const contributions = useMemo(
    () => calculateChannelContributions(campaigns),
    [campaigns]
  );

  const sortedCampaigns = useMemo(() => {
    return [...campaigns].sort((a, b) => {
      const scoreA = liveAnalysis?.insightsByChannel[a.channel]?.score ?? 0;
      const scoreB = liveAnalysis?.insightsByChannel[b.channel]?.score ?? 0;
      return scoreB - scoreA;
    });
  }, [campaigns, liveAnalysis]);

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/recommendations`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to generate recommendations.");
        return;
      }
      setBrief(json.brief);
      setCampaigns(json.campaigns ?? []);
      setAnalysis(json.analysis ?? null);
      setDirty(false);
      toast.success(`Generated ${json.campaigns.length} channel recommendations.`);
    } finally {
      setGenerating(false);
    }
  }

  function updateLocalCampaign(
    id: string,
    patch: { is_selected?: boolean; budget?: number }
  ) {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextSelected =
          patch.is_selected !== undefined ? patch.is_selected : c.is_selected;
        const nextBudget =
          patch.budget !== undefined && Number.isFinite(patch.budget)
            ? Math.max(0, patch.budget)
            : Number(c.budget);
        return {
          ...c,
          is_selected: nextSelected,
          budget: c.is_paid ? nextBudget : 0,
          estimated_registrations: calculateEstimatedRegistrations(
            c.is_paid ? nextBudget : 0,
            Number(c.cost_per_registration),
            c.is_paid
          ),
        };
      })
    );
    setDirty(true);
  }

  async function handleSaveChanges(): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/recommendations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaigns: campaigns.map((c) => ({
            id: c.id,
            is_selected: c.is_selected,
            budget: Number(c.budget),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to save budget changes.");
        return false;
      }
      setCampaigns(json.campaigns ?? []);
      setAnalysis(json.analysis ?? null);
      setDirty(false);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAndApprove() {
    if (dirty) {
      const ok = await handleSaveChanges();
      if (!ok) return;
    }
    setApproving(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/approve-plan`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Cannot approve campaign plan.");
        return;
      }
      setBrief(json.brief);
      toast.success("Channel plan approved. Opening Asset Studio.");
      router.push(`/briefs/${params.id}/assets`);
    } finally {
      setApproving(false);
    }
  }

  if (loading || !brief) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Loading channel recommendations...
      </div>
    );
  }

  const isLaunched = brief.status === "launched";
  const isPlanApproved = [
    "plan_approved",
    "assets_in_review",
    "ready_to_launch",
    "launched",
  ].includes(brief.status);

  const selectedCampaigns = campaigns.filter((c) => c.is_selected);
  const totalSelectedPaid = selectedCampaigns
    .filter((c) => c.is_paid)
    .reduce((sum, c) => sum + Number(c.budget), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Campaign Workflow / 02</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Channel recommendations
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Compare where to reach prospective students, then tune your budget mix before creating assets.
          </p>
        </div>
        {!isLaunched && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerate}
            disabled={generating}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-burgundy" />
            )}
            {campaigns.length > 0 ? "Regenerate mix" : "Generate recommendations"}
          </Button>
        )}
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="channels"
      />

      <BriefContextStrip brief={brief} />

      {campaigns.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-4">
            <Sparkles className="h-10 w-10 mx-auto text-burgundy" />
            <div>
              <h2 className="font-serif text-2xl text-navy">
                Generate your channel mix
              </h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                Scores all 6 acquisition channels against {brief.program}, target audience, event date, and budget ({formatCurrency(Number(brief.paid_budget))}).
              </p>
            </div>
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate recommendations
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 3 Summary KPI Cards */}
          {summary && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardContent className="p-6 space-y-2">
                  <p className="eyebrow text-burgundy">Allocated Budget</p>
                  <p
                    className={`font-serif text-[36px] leading-none tabular-nums ${
                      summary.isOverBudget ? "text-burgundy" : "text-burgundy"
                    }`}
                  >
                    {formatCurrency(summary.selectedPaidBudget)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatCurrency(summary.originalPaidBudget)} available
                    {summary.isOverBudget
                      ? ` · Over by ${formatCurrency(summary.budgetOverrun)}`
                      : summary.budgetRemaining > 0
                        ? ` · ${formatCurrency(summary.budgetRemaining)} unallocated`
                        : ""}
                  </p>
                </CardContent>
              </Card>

              <div className="rounded-xl bg-navy text-white p-6 space-y-2">
                <p className="eyebrow text-gold">Forecast</p>
                <p className="font-serif text-[36px] leading-none text-white tabular-nums">
                  {formatNumber(summary.estimatedRegistrations)}
                </p>
                <p className="text-xs text-slate-300">
                  Projected registrations ({formatNumber(summary.registrationRange.low)}–
                  {formatNumber(summary.registrationRange.high)} range)
                </p>
              </div>

              <Card>
                <CardContent className="p-6 space-y-2">
                  <p className="eyebrow text-teal-accent">Registration Target</p>
                  <p className="font-serif text-[36px] leading-none text-teal-accent tabular-nums">
                    {formatNumber(summary.registrationGoal)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {summary.goalCoveragePercent}% of target ·{" "}
                    {summary.goalGap > 0
                      ? `-${formatNumber(summary.goalGap)}`
                      : `+${formatNumber(Math.abs(summary.goalGap))}`}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {liveAnalysis?.context?.summary && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ivory-border bg-ivory-subtle px-3 py-1 font-medium text-navy">
                <Sparkles className="h-3 w-3 text-burgundy" />
                Model context: {liveAnalysis.context.summary}
              </span>
            </div>
          )}

          {summary?.isOverBudget && (
            <div
              role="alert"
              className="rounded-xl border border-burgundy-border bg-burgundy-soft px-4 py-3 flex items-center gap-2.5 text-sm text-burgundy"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Allocated paid spend exceeds the brief budget by{" "}
                <strong>{formatCurrency(summary.budgetOverrun)}</strong>. Reduce allocations before saving to Asset Studio.
              </span>
            </div>
          )}

          {liveAnalysis?.goalGapAdvice && !summary?.isOverBudget && (
            <div className="rounded-xl border border-ivory-border bg-ivory-card px-4 py-3 text-xs text-slate-700">
              <span className="font-semibold text-navy">Goal-gap guidance: </span>
              {liveAnalysis.goalGapAdvice}
            </div>
          )}

          {/* Editorial Recommended Mix Table */}
          <Card>
            <CardContent className="p-6 space-y-5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-serif text-[26px] leading-none text-navy">
                  Recommended mix
                </h2>
                <Badge variant="success">
                  {selectedCampaigns.length} channels selected
                </Badge>
              </div>

              {/* Segmented Horizontal Channel Allocation Bar */}
              <div className="h-2.5 w-full rounded-full bg-ivory-subtle overflow-hidden flex gap-1">
                {selectedCampaigns
                  .filter((c) => c.is_paid && Number(c.budget) > 0)
                  .map((c) => {
                    const pct =
                      totalSelectedPaid > 0
                        ? (Number(c.budget) / totalSelectedPaid) * 100
                        : 0;
                    return (
                      <div
                        key={c.id}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: CHANNEL_COLORS[c.channel],
                        }}
                        className="h-full rounded-full transition-all"
                        title={`${CHANNEL_META[c.channel].label}: ${formatCurrency(Number(c.budget))} (${Math.round(pct)}%)`}
                      />
                    );
                  })}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-ivory-border text-[11px] font-medium text-muted-foreground">
                    <tr>
                      <th className="text-left pb-3 pr-3 font-medium">Channel</th>
                      <th className="text-left pb-3 pr-3 font-medium">Audience fit</th>
                      <th className="text-left pb-3 pr-3 font-medium">Why this channel</th>
                      <th className="text-left pb-3 pr-3 font-medium">Budget · USD</th>
                      <th className="text-right pb-3 pr-3 font-medium">Est. cost / reg.</th>
                      <th className="text-right pb-3 font-medium">Projected reg.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-border/80">
                    {sortedCampaigns.map((camp) => {
                      const meta = CHANNEL_META[camp.channel];
                      const insight = liveAnalysis?.insightsByChannel[camp.channel];
                      const contrib = contributions[camp.channel];
                      return (
                        <tr
                          key={camp.id}
                          className={
                            camp.is_selected ? "" : "opacity-55 bg-ivory-subtle/30"
                          }
                        >
                          <td className="py-4 pr-3 whitespace-nowrap">
                            <label className="inline-flex items-center gap-2.5 cursor-pointer font-semibold text-navy">
                              <input
                                type="checkbox"
                                checked={camp.is_selected}
                                disabled={isLaunched}
                                onChange={(e) =>
                                  updateLocalCampaign(camp.id, {
                                    is_selected: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 rounded accent-burgundy"
                                aria-label={`Select ${meta.label}`}
                              />
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: CHANNEL_COLORS[camp.channel],
                                }}
                              />
                              {meta.label}
                            </label>
                          </td>
                          <td className="py-4 pr-3 whitespace-nowrap">
                            <span className="text-xs font-semibold text-teal-accent">
                              {FIT_SHORT_LABEL[camp.channel]}
                            </span>
                            {insight && (
                              <span className="block text-[10px] text-muted-foreground tabular-nums">
                                {insight.score}/100 fit
                              </span>
                            )}
                          </td>
                          <td className="py-4 pr-3 text-xs text-muted-foreground max-w-xs leading-relaxed">
                            {camp.recommendation_reason}
                          </td>
                          <td className="py-4 pr-3 w-[132px]">
                            {camp.is_paid ? (
                              <div className="space-y-1">
                                <Input
                                  type="number"
                                  min={0}
                                  step={25}
                                  disabled={isLaunched || !camp.is_selected}
                                  value={Number(camp.budget)}
                                  onChange={(e) =>
                                    updateLocalCampaign(camp.id, {
                                      budget: Number(e.target.value),
                                    })
                                  }
                                  aria-label={`${meta.label} budget`}
                                  className="h-9 bg-ivory-subtle border-ivory-border font-semibold text-navy tabular-nums"
                                />
                                {camp.is_selected && contrib && (
                                  <span className="block text-[10px] text-muted-foreground tabular-nums">
                                    {contrib.budgetSharePercent}% of paid spend
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="h-9 rounded-md bg-ivory-subtle border border-ivory-border px-3 flex items-center text-sm font-semibold text-navy">
                                $0
                              </div>
                            )}
                          </td>
                          <td className="py-4 pr-3 text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                            {camp.is_paid
                              ? formatCurrency(Number(camp.cost_per_registration))
                              : "—"}
                          </td>
                          <td className="py-4 text-right tabular-nums whitespace-nowrap">
                            <span className="font-semibold text-navy">
                              {camp.is_paid && camp.estimated_registrations !== null
                                ? formatNumber(camp.estimated_registrations)
                                : "—"}
                            </span>
                            {camp.is_paid && contrib?.range && (
                              <span className="block text-[10px] text-muted-foreground">
                                {formatNumber(contrib.range.low)}–{formatNumber(contrib.range.high)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Forecast reflects planning assumptions (±15% range) for paid and warm channels. Cost per registration is not applicable to organic reach.
                </span>
                <button
                  type="button"
                  onClick={() => setShowFactors((v) => !v)}
                  className="inline-flex items-center gap-1 font-medium text-burgundy hover:underline shrink-0"
                >
                  {showFactors ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Hide scoring rationale
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Show scoring rationale
                    </>
                  )}
                </button>
              </div>

              {showFactors && liveAnalysis && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-ivory-border">
                  {sortedCampaigns.map((camp) => {
                    const insight = liveAnalysis.insightsByChannel[camp.channel];
                    if (!insight) return null;
                    return (
                      <div
                        key={camp.id}
                        className="rounded-lg bg-ivory-subtle/70 border border-ivory-border p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-navy">
                            {CHANNEL_META[camp.channel].label}
                          </span>
                          <Badge variant="outline">
                            {insight.score}/100 · {insight.fitLabel}
                          </Badge>
                        </div>
                        <div className="space-y-1.5">
                          {insight.factors.map((f) => {
                            const pct =
                              f.maxPoints > 0
                                ? Math.round((f.points / f.maxPoints) * 100)
                                : 0;
                            return (
                              <div key={f.label} className="space-y-0.5 text-[11px]">
                                <div className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">{f.label}</span>
                                  <span className="font-mono text-navy shrink-0">
                                    {f.points}/{f.maxPoints}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-white overflow-hidden border border-ivory-border/60">
                                  <div
                                    className="h-full rounded-full bg-burgundy/80 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <CampaignCharts campaigns={campaigns} />

          {/* Footer Action Bar */}
          <div className="pt-4 border-t border-ivory-border flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="secondary"
              onClick={() => router.push(`/briefs/${brief.id}`)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {dirty && !isLaunched && (
                <Button
                  variant="secondary"
                  onClick={handleSaveChanges}
                  disabled={saving || approving}
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save changes"
                  )}
                </Button>
              )}

              {isPlanApproved && !dirty ? (
                <Button onClick={() => router.push(`/briefs/${brief.id}/assets`)}>
                  Open Asset Studio
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  onClick={handleSaveAndApprove}
                  disabled={
                    approving ||
                    saving ||
                    isLaunched ||
                    !summary ||
                    summary.selectedCount === 0 ||
                    summary.isOverBudget
                  }
                >
                  {approving || saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      Save &amp; open Asset Studio
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
