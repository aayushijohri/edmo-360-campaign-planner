"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import type { Asset, EventBrief, GoogleAdContent } from "@/lib/types/domain";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface CheckRow {
  id: string;
  severity: "BLOCKER" | "WARNING" | "PASS";
  title: string;
  detail: string;
  assetId?: string;
  actionLabel?: string;
}

export default function ComplianceRoute() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/briefs/${params.id}/assets`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load checks.");
        return json;
      })
      .then((json) => {
        if (!active) return;
        setBrief(json.brief);
        setAssets(json.assets ?? []);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Error loading compliance.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  const rows = useMemo<CheckRow[]>(() => {
    const list: CheckRow[] = [];
    const googleAd = assets.find((a) => a.channel === "google_search");
    const formAsset = assets.find((a) => a.asset_type === "registration_form");

    // 1. Collect all real server validation errors (blockers)
    for (const asset of assets) {
      for (const err of asset.validation_result?.errors ?? []) {
        list.push({
          id: `${asset.id}-${err.code}-${err.field ?? "f"}`,
          severity: "BLOCKER",
          title:
            err.code === "GOOGLE_HEADLINE_TOO_LONG"
              ? "Google Ads headline limit"
              : err.code === "GOOGLE_DESCRIPTION_TOO_LONG"
                ? "Google Ads description limit"
                : err.code === "PROHIBITED_ADMISSION_PROMISE"
                  ? "Prohibited admission guarantees"
                  : err.code === "PROHIBITED_OUTCOME_PROMISE"
                    ? "Prohibited outcome claims"
                    : err.code.includes("CONSENT")
                      ? "Registration email consent"
                      : err.code,
          detail: err.message,
          assetId: asset.id,
          actionLabel:
            asset.asset_type === "registration_form" ? "Edit form" : "Edit ad",
        });
      }
    }

    // 2. Near-limit warnings on Google Search description (80-90 chars)
    if (googleAd) {
      const g = googleAd.structured_content as GoogleAdContent;
      const d1 = (g.description ?? "").trim().length;
      if (d1 >= 80 && d1 <= 90) {
        list.push({
          id: "warn-google-desc",
          severity: "WARNING",
          title: "Google Ads description limit",
          detail: `Description 1 is ${d1} / 90 characters. It passes, but leaves little room for edits.`,
          assetId: googleAd.id,
          actionLabel: "View copy",
        });
      }
      const hasHeadlineErr = (googleAd.validation_result?.errors ?? []).some((e) =>
        e.code.includes("GOOGLE_HEADLINE")
      );
      if (!hasHeadlineErr) {
        list.push({
          id: "pass-google-headline",
          severity: "PASS",
          title: "Google Ads headline limit",
          detail: `Headline 1 is ${(g.headline ?? "").trim().length} / 30 characters.`,
          assetId: googleAd.id,
          actionLabel: "View copy",
        });
      }
    }

    // 3. Consent pass check
    if (
      formAsset &&
      !(formAsset.validation_result?.errors ?? []).some((e) =>
        e.code.includes("CONSENT")
      )
    ) {
      list.push({
        id: "pass-consent",
        severity: "PASS",
        title: "Registration email consent",
        detail: "Current form includes a separate, required, unchecked marketing opt-in.",
        assetId: formAsset.id,
        actionLabel: "View form",
      });
    }

    // 4. Prohibited claims pass check
    const hasClaimErr = assets.some((a) =>
      (a.validation_result?.errors ?? []).some((e) => e.code.includes("PROHIBITED"))
    );
    if (assets.length > 0 && !hasClaimErr) {
      list.push({
        id: "pass-claims",
        severity: "PASS",
        title: "Admission & outcome claims",
        detail: "No guaranteed admission, employment, salary or academic outcomes detected.",
      });
    }

    return list;
  }, [assets]);

  if (loading || !brief) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Running compliance review...
      </div>
    );
  }

  const blockerCount = rows.filter((r) => r.severity === "BLOCKER").length;
  const warningCount = rows.filter((r) => r.severity === "WARNING").length;
  const passCount = rows.filter((r) => r.severity === "PASS").length;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-burgundy">Campaign Workflow / 05</p>
        <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
          Compliance
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Review server-side checks for ad copy limits, prohibited claims and registration privacy before launch.
        </p>
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="compliance"
      />

      {/* 3 Status KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`rounded-xl border p-6 space-y-2 ${
            blockerCount > 0
              ? "bg-burgundy-soft border-burgundy-border"
              : "bg-ivory-card border-ivory-border"
          }`}
        >
          <p className="eyebrow text-burgundy">Blocking Errors</p>
          <p className="font-serif text-[36px] leading-none text-burgundy tabular-nums">
            {blockerCount}
          </p>
          <p className="text-xs text-muted-foreground">
            {blockerCount === 0
              ? "No launch blockers remaining"
              : "Resolve before approving launch"}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-2">
            <p className="eyebrow text-gold-ink">Warnings</p>
            <p className="font-serif text-[36px] leading-none text-burgundy tabular-nums">
              {warningCount}
            </p>
            <p className="text-xs text-muted-foreground">
              Recommended copy refinement
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-2">
            <p className="eyebrow text-teal-accent">Passed Checks</p>
            <p className="font-serif text-[36px] leading-none text-teal-accent tabular-nums">
              {passCount}
            </p>
            <p className="text-xs text-muted-foreground">
              Required rules satisfied
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Validation Results List */}
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-serif text-[26px] text-navy">Validation results</h2>
            <Badge variant="burgundy">Server-verified</Badge>
          </div>

          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Generate campaign assets first to run compliance checks.
            </p>
          ) : (
            <div className="divide-y divide-ivory-border">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <Badge
                      variant={
                        row.severity === "BLOCKER"
                          ? "burgundy"
                          : row.severity === "WARNING"
                            ? "warning"
                            : "success"
                      }
                      className="shrink-0 w-[74px] justify-center font-bold text-[10px]"
                    >
                      {row.severity}
                    </Badge>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy">{row.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                        {row.detail}
                      </p>
                    </div>
                  </div>
                  {row.assetId && row.actionLabel && (
                    <Button variant="secondary" size="sm" asChild className="shrink-0">
                      <Link href={`/briefs/${brief.id}/assets?asset=${row.assetId}`}>
                        {row.actionLabel}
                      </Link>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Warm Resolution Note */}
      <div className="rounded-xl bg-ivory-subtle border border-ivory-border px-6 py-4 space-y-1">
        <p className="eyebrow text-burgundy">Server Enforcement</p>
        <p className="text-xs text-navy/85">
          Every check above is enforced independently on the backend before an asset can be approved or a campaign can launch.
        </p>
      </div>

      {/* Footer Navigation */}
      <div className="pt-4 border-t border-ivory-border flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          onClick={() => router.push(`/briefs/${brief.id}/preview`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to page preview
        </Button>
        <Button onClick={() => router.push(`/briefs/${brief.id}/launch`)}>
          Continue to final review
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
