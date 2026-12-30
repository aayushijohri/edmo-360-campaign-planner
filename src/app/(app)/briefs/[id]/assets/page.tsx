"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  RefreshCw,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Lock,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CHANNEL_META,
  type Asset,
  type EventBrief,
  type SocialAdContent,
  type EmailAdContent,
  type RegistrationFormField,
} from "@/lib/types/domain";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { CreativePreview } from "@/components/creative-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/form-controls";
import { GOOGLE_ADS_LIMITS } from "@/lib/validation/google-ads-validator";
import { canGenerateAssets } from "@/lib/workflow/state-machine";
import { cn } from "@/lib/utils";

function assetLabel(asset: Asset): string {
  if (asset.channel) return CHANNEL_META[asset.channel].label.toUpperCase();
  return asset.asset_type === "landing_page"
    ? "LANDING PAGE"
    : "REGISTRATION FORM";
}

function assetShortName(asset: Asset): string {
  if (asset.asset_type === "landing_page") return "Event landing page";
  if (asset.asset_type === "registration_form") return "Registration form";
  switch (asset.channel) {
    case "google_search":
      return "Responsive search ad";
    case "meta_ads":
      return "Event social carousel";
    case "linkedin_ads":
      return "Program spotlight";
    case "retargeting":
      return "Event reminder ad";
    case "organic_marketing":
      return "Event announcement";
    case "email_marketing":
      return "Save the date";
    default:
      return asset.title;
  }
}

function statusText(asset: Asset): { label: string; cls: string } {
  const hasErrors = (asset.validation_result?.errors?.length ?? 0) > 0;
  if (hasErrors || asset.status === "needs_revision") {
    return { label: "Needs edit", cls: "text-burgundy font-medium" };
  }
  if (asset.status === "approved") {
    return { label: "Approved", cls: "text-teal-accent font-medium" };
  }
  return { label: "In review", cls: "text-burgundy/80 font-medium" };
}

function LiveCounter({ value, max }: { value: string; max: number }) {
  const len = value.trim().length;
  const over = len > max;
  return (
    <span
      className={cn(
        "text-[11px] font-medium tabular-nums",
        over ? "text-burgundy font-semibold" : "text-muted-foreground"
      )}
    >
      {len} / {max}
    </span>
  );
}

export default function AssetsStudioPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialAssetId = searchParams.get("asset");

  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [requiredAssetIds, setRequiredAssetIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assetFilter, setAssetFilter] = useState<
    "all" | "advertisement" | "landing_page" | "registration_form"
  >("all");
  const [draftTitle, setDraftTitle] = useState("");
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectAsset = useCallback((asset: Asset) => {
    setSelectedId(asset.id);
    setDraftTitle(asset.title);
    setDraft(
      structuredClone(asset.structured_content) as unknown as Record<string, unknown>
    );
  }, []);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/assets`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load assets.");
      const list = (json.assets ?? []) as Asset[];
      setBrief(json.brief);
      setAssets(list);
      setRequiredAssetIds(
        Array.isArray(json.requiredAssetIds)
          ? (json.requiredAssetIds as string[])
          : list.map((a) => a.id)
      );
      if (list.length > 0) {
        const preferred =
          list.find((a) => a.id === initialAssetId) ??
          list.find((a) => (a.validation_result?.errors?.length ?? 0) > 0) ??
          list.find((a) => a.channel === "google_search") ??
          list[0];
        selectAsset(preferred);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error loading assets.");
    } finally {
      setLoading(false);
    }
  }, [params.id, initialAssetId, selectAsset]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const activeAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) ?? null,
    [assets, selectedId]
  );

  const filteredAssets = useMemo(() => {
    if (assetFilter === "all") return assets;
    return assets.filter((a) => a.asset_type === assetFilter);
  }, [assets, assetFilter]);

  const requiredIdSet = useMemo(() => new Set(requiredAssetIds), [requiredAssetIds]);

  const approvedCount = useMemo(
    () => assets.filter((a) => requiredIdSet.has(a.id) && a.status === "approved").length,
    [assets, requiredIdSet]
  );

  const requiredCount = useMemo(
    () => assets.filter((a) => requiredIdSet.has(a.id)).length,
    [assets, requiredIdSet]
  );

  const socialSnippet = useMemo(() => {
    const s = assets.find(
      (a) => a.channel === "meta_ads" || a.channel === "linkedin_ads"
    );
    return (s?.structured_content as SocialAdContent | undefined)?.primaryText ?? null;
  }, [assets]);

  const emailSnippet = useMemo(() => {
    const e = assets.find((a) => a.channel === "email_marketing");
    return (e?.structured_content as EmailAdContent | undefined)?.subject ?? null;
  }, [assets]);

  async function handleGenerateAll() {
    setGenerating(true);
    try {
      const res = await fetch(`/api/briefs/${params.id}/assets`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to generate assets.");
        return;
      }
      const list = (json.assets ?? []) as Asset[];
      setBrief(json.brief);
      setAssets(list);
      setRequiredAssetIds(
        Array.isArray(json.requiredAssetIds)
          ? (json.requiredAssetIds as string[])
          : list.map((a) => a.id)
      );
      if (list.length > 0) selectAsset(list[0]);
      if (json.fallbackUsed) {
        toast.warning(
          `Generated ${list.length} assets using template fallback (Groq unavailable).`
        );
      } else {
        toast.success(
          `Generated ${list.length} marketing assets using ${json.providerUsed} provider.`
        );
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdits() {
    if (!activeAsset) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/assets/${activeAsset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle,
          structured_content: draft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to save edits.");
        return;
      }
      const updated = json.asset as Asset;
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      selectAsset(updated);
      if (json.validation?.valid) {
        toast.success("Edits saved. Asset passed compliance checks.");
      } else {
        toast.warning(
          `Saved with ${json.validation?.errors?.length ?? 1} validation blocker(s).`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate() {
    if (!activeAsset) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/assets/${activeAsset.id}/regenerate`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to regenerate asset.");
        return;
      }
      const updated = json.asset as Asset;
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      selectAsset(updated);
      toast.success(
        json.fallbackUsed
          ? "Regenerated using template fallback."
          : `Regenerated via ${json.providerUsed}.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!activeAsset) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/assets/${activeAsset.id}/approve`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(
          json?.error?.message ?? "Approval blocked by server compliance checks."
        );
        await loadAssets();
        return;
      }
      const updated = json.asset as Asset;
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      selectAsset(updated);
      if (json.allApproved) {
        setBrief((b) => (b ? { ...b, status: "ready_to_launch" } : b));
        toast.success("All campaign assets approved!");
      } else {
        toast.success("Asset approved.");
      }
    } finally {
      setBusy(false);
    }
  }

  function updateFormField(index: number, patch: Partial<RegistrationFormField>) {
    const fields = Array.isArray(draft.fields)
      ? ([...(draft.fields as RegistrationFormField[])])
      : [];
    if (!fields[index]) return;
    fields[index] = { ...fields[index], ...patch };
    setDraft((d) => ({ ...d, fields }));
  }

  if (loading || !brief) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Loading Asset Studio...
      </div>
    );
  }

  const unlocked = canGenerateAssets(brief.status);
  const isLaunched = brief.status === "launched";
  const validationErrors = activeAsset?.validation_result?.errors ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Campaign Workflow / 03</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Asset Studio
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Refine channel-specific copy, preview placements and approve the creative for launch.
          </p>
        </div>
        {unlocked && !isLaunched && assets.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerateAll}
            disabled={generating}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-burgundy" />
            )}
            Regenerate all
          </Button>
        )}
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="assets"
      />

      {!unlocked ? (
        <Card className="border-burgundy-border bg-burgundy-soft/40">
          <CardContent className="py-12 text-center space-y-3">
            <Lock className="h-9 w-9 mx-auto text-burgundy" />
            <h2 className="font-serif text-2xl text-navy">
              Approve your channel plan first
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Asset generation unlocks once your channel recommendations and budgets are saved and approved.
            </p>
            <Button onClick={() => router.push(`/briefs/${brief.id}/recommendations`)}>
              Go to Channel recommendations
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      ) : assets.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-4">
            <Sparkles className="h-10 w-10 mx-auto text-burgundy" />
            <h2 className="font-serif text-2xl text-navy">
              Generate campaign assets
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Create tailored ad copy for each approved channel, plus the event landing page and registration form.
            </p>
            <Button onClick={handleGenerateAll} disabled={generating}>
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate all assets
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Column: Asset Library */}
          <Card className="xl:col-span-3">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="eyebrow text-burgundy">Asset Library</p>
                  <h2 className="font-serif text-xl text-navy mt-1">
                    Campaign assets
                  </h2>
                </div>
                <Badge
                  variant={
                    requiredCount > 0 && approvedCount === requiredCount
                      ? "success"
                      : "outline"
                  }
                  className="text-[10px] shrink-0"
                >
                  {approvedCount} / {requiredCount} Required Approved
                </Badge>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1 pt-0.5">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "advertisement", label: "Ads" },
                    { key: "landing_page", label: "Landing Page" },
                    { key: "registration_form", label: "Form" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setAssetFilter(tab.key)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[10px] font-medium border transition-colors",
                      assetFilter === tab.key
                        ? "bg-navy text-white border-navy"
                        : "bg-ivory-subtle text-muted-foreground border-ivory-border hover:text-navy"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                {filteredAssets.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No assets match this filter.
                  </p>
                ) : (
                  filteredAssets.map((asset) => {
                    const active = asset.id === activeAsset?.id;
                    const st = statusText(asset);
                    const isRequired = requiredIdSet.has(asset.id);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => selectAsset(asset)}
                        className={cn(
                          "w-full text-left rounded-lg px-3.5 py-2.5 transition-colors border",
                          active
                            ? "bg-burgundy-soft border-burgundy-border"
                            : "bg-transparent border-transparent hover:bg-ivory-subtle"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-burgundy/90 truncate">
                            {assetLabel(asset)}
                          </p>
                          <span
                            className={cn(
                              "text-[9px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 shrink-0",
                              isRequired
                                ? "bg-ivory-subtle text-navy border border-ivory-border"
                                : "bg-transparent text-muted-foreground border border-dashed border-ivory-border"
                            )}
                          >
                            {isRequired ? "Required" : "Optional"}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-navy mt-0.5 truncate">
                          {assetShortName(asset)}
                        </p>
                        <p className={cn("text-[11px] mt-0.5", st.cls)}>
                          {st.label}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>

          {/* Center Column: Copy Editor */}
          {activeAsset && (
            <Card className="xl:col-span-5">
              <CardContent className="p-6 space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="eyebrow text-burgundy">
                      {assetLabel(activeAsset)} / Copy Editor
                    </p>
                    <span className="text-[10px] font-medium rounded-full bg-ivory-subtle border border-ivory-border px-2 py-0.5 text-muted-foreground">
                      {activeAsset.generated_by === "groq" ? "Groq AI" : "Template"}
                    </span>
                  </div>
                  <h2 className="font-serif text-[26px] leading-tight text-navy mt-1">
                    {assetShortName(activeAsset)}
                  </h2>
                </div>

                {/* Editable Asset Title */}
                <div className="space-y-1.5">
                  <Label htmlFor="asset-title-input">Asset title</Label>
                  <Input
                    id="asset-title-input"
                    disabled={isLaunched}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Enter asset title"
                  />
                </div>

                {/* Editor fields by asset type */}
                <div className="space-y-4">
                  {activeAsset.asset_type === "advertisement" &&
                    activeAsset.channel === "google_search" && (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <Label>Headline 1</Label>
                            <LiveCounter
                              value={String(draft.headline ?? "")}
                              max={GOOGLE_ADS_LIMITS.headline}
                            />
                          </div>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.headline ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, headline: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <Label>Headline 2</Label>
                            <LiveCounter
                              value={String(draft.headline2 ?? "")}
                              max={GOOGLE_ADS_LIMITS.headline}
                            />
                          </div>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.headline2 ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, headline2: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <Label>Description 1</Label>
                            <LiveCounter
                              value={String(draft.description ?? "")}
                              max={GOOGLE_ADS_LIMITS.description}
                            />
                          </div>
                          <Textarea
                            rows={2}
                            disabled={isLaunched}
                            value={String(draft.description ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, description: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <Label>Description 2</Label>
                            <LiveCounter
                              value={String(draft.description2 ?? "")}
                              max={GOOGLE_ADS_LIMITS.description}
                            />
                          </div>
                          <Textarea
                            rows={2}
                            disabled={isLaunched}
                            value={String(draft.description2 ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, description2: e.target.value }))
                            }
                          />
                        </div>
                      </>
                    )}

                  {activeAsset.asset_type === "advertisement" &&
                    activeAsset.channel === "email_marketing" && (
                      <>
                        <div className="space-y-1.5">
                          <Label>Subject line</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.subject ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, subject: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Preview text</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.previewText ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, previewText: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Email body</Label>
                          <Textarea
                            rows={6}
                            disabled={isLaunched}
                            value={String(draft.body ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, body: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Call to action</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.callToAction ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, callToAction: e.target.value }))
                            }
                          />
                        </div>
                      </>
                    )}

                  {activeAsset.asset_type === "advertisement" &&
                    activeAsset.channel !== "google_search" &&
                    activeAsset.channel !== "email_marketing" && (
                      <>
                        <div className="space-y-1.5">
                          <Label>Primary text</Label>
                          <Textarea
                            rows={4}
                            disabled={isLaunched}
                            value={String(draft.primaryText ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, primaryText: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Headline</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.headline ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, headline: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Description</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.description ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, description: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Call to action</Label>
                          <Input
                            disabled={isLaunched}
                            value={String(draft.callToAction ?? "")}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, callToAction: e.target.value }))
                            }
                          />
                        </div>
                      </>
                    )}

                  {activeAsset.asset_type === "landing_page" && (
                    <>
                      <div className="space-y-1.5">
                        <Label>Hero title</Label>
                        <Input
                          disabled={isLaunched}
                          value={String(draft.heroTitle ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, heroTitle: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Hero subtitle</Label>
                        <Input
                          disabled={isLaunched}
                          value={String(draft.heroSubtitle ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, heroSubtitle: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Introduction</Label>
                        <Textarea
                          rows={4}
                          disabled={isLaunched}
                          value={String(draft.introduction ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, introduction: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>CTA text</Label>
                        <Input
                          disabled={isLaunched}
                          value={String(draft.ctaText ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, ctaText: e.target.value }))
                          }
                        />
                      </div>
                    </>
                  )}

                  {activeAsset.asset_type === "registration_form" && (
                    <>
                      <div className="space-y-1.5">
                        <Label>Form title</Label>
                        <Input
                          disabled={isLaunched}
                          value={String(draft.formTitle ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, formTitle: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Form description</Label>
                        <Textarea
                          rows={2}
                          disabled={isLaunched}
                          value={String(draft.formDescription ?? "")}
                          onChange={(e) =>
                            setDraft((d) => ({
                              ...d,
                              formDescription: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Fields &amp; consent rules</Label>
                        <div className="divide-y divide-ivory-border rounded-lg border border-ivory-border bg-ivory-subtle/40">
                          {((draft.fields as RegistrationFormField[]) ?? []).map(
                            (f, idx) => (
                              <div
                                key={f.name}
                                className="p-2.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="truncate font-medium text-navy">
                                  {f.label}
                                </span>
                                <div className="flex items-center gap-2.5 shrink-0">
                                  {f.type === "checkbox" && (
                                    <label className="inline-flex items-center gap-1 text-[11px]">
                                      <input
                                        type="checkbox"
                                        disabled={isLaunched}
                                        checked={Boolean(f.defaultChecked)}
                                        onChange={(e) =>
                                          updateFormField(idx, {
                                            defaultChecked: e.target.checked,
                                          })
                                        }
                                        className="accent-burgundy"
                                      />
                                      Prechecked
                                    </label>
                                  )}
                                  <label className="inline-flex items-center gap-1 text-[11px]">
                                    <input
                                      type="checkbox"
                                      disabled={isLaunched}
                                      checked={f.required}
                                      onChange={(e) =>
                                        updateFormField(idx, {
                                          required: e.target.checked,
                                        })
                                      }
                                      className="accent-burgundy"
                                    />
                                    Req
                                  </label>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Inline Validation Blocker Box */}
                {validationErrors.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-lg border border-burgundy-border bg-burgundy-soft p-3.5 space-y-1 text-xs text-burgundy"
                  >
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {validationErrors.length} launch blocker
                      {validationErrors.length > 1 ? "s" : ""}
                    </p>
                    <ul className="space-y-0.5 pl-5 list-disc">
                      {validationErrors.map((err, i) => (
                        <li key={`${err.code}-${i}`}>{err.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!isLaunched && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={handleRegenerate}
                    >
                      <RefreshCw
                        className={cn("h-3.5 w-3.5", busy && "animate-spin")}
                      />
                      Regenerate
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={handleSaveEdits}
                    >
                      Save edits
                    </Button>
                    <Button
                      variant={
                        activeAsset.status === "approved"
                          ? "success"
                          : validationErrors.length > 0
                            ? "secondary"
                            : "default"
                      }
                      size="sm"
                      disabled={busy || activeAsset.status === "approved"}
                      onClick={handleApprove}
                    >
                      {activeAsset.status === "approved" ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approved
                        </>
                      ) : (
                        "Approve asset"
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Right Column: Midnight Navy Live Preview */}
          {activeAsset && (
            <div className="xl:col-span-4 rounded-xl bg-navy text-white p-6 space-y-5">
              <div>
                <p className="eyebrow text-gold">Live Preview</p>
                <h2 className="font-serif text-[26px] leading-tight font-normal text-white mt-1">
                  {activeAsset.channel === "google_search"
                    ? "Search placement"
                    : activeAsset.channel === "email_marketing"
                      ? "Inbox placement"
                      : activeAsset.asset_type === "landing_page"
                        ? "Page hero"
                        : activeAsset.asset_type === "registration_form"
                          ? "Form preview"
                          : "Social placement"}
                </h2>
              </div>

              {/* Authentic Channel-Specific Live Preview */}
              <div className="text-navy">
                <CreativePreview
                  asset={{
                    ...activeAsset,
                    title: draftTitle,
                    structured_content:
                      draft as unknown as Asset["structured_content"],
                  }}
                />
              </div>

              {/* Secondary Cross-Channel Context Snippets */}
              <div className="space-y-3 pt-1 border-t border-white/10 text-xs">
                {socialSnippet && (
                  <div>
                    <p className="eyebrow text-gold/80">Social Post</p>
                    <p className="text-slate-300 mt-1 line-clamp-2">{socialSnippet}</p>
                  </div>
                )}
                {emailSnippet && (
                  <div>
                    <p className="eyebrow text-gold/80">Email Subject</p>
                    <p className="text-slate-300 mt-1 truncate">{emailSnippet}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer Navigation */}
      <div className="pt-4 border-t border-ivory-border flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          onClick={() => router.push(`/briefs/${brief.id}/recommendations`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button onClick={() => router.push(`/briefs/${brief.id}/preview`)}>
          Preview registration page
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
