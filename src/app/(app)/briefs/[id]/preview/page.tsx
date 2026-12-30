"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Loader2,
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  CheckCircle2,
  Monitor,
  Smartphone,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Asset,
  EventBrief,
  LandingPageContent,
  RegistrationFormContent,
} from "@/lib/types/domain";
import { formatDate } from "@/lib/utils";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/form-controls";

export default function LandingPagePreviewRoute() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  useEffect(() => {
    let active = true;
    fetch(`/api/briefs/${params.id}/assets`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load preview.");
        return json;
      })
      .then((json) => {
        if (!active) return;
        setBrief(json.brief);
        setAssets(json.assets ?? []);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Error loading preview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  if (loading || !brief) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Loading landing page preview...
      </div>
    );
  }

  const lpAsset = assets.find((a) => a.asset_type === "landing_page");
  const formAsset = assets.find((a) => a.asset_type === "registration_form");
  const lp = lpAsset?.structured_content as LandingPageContent | undefined;
  const form = formAsset?.structured_content as RegistrationFormContent | undefined;

  const slug = brief.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Campaign Workflow / 04</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Landing page preview
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Review the public experience and check what prospective students see before they register.
          </p>
        </div>
        {lp && (
          <div className="inline-flex items-center rounded-lg border border-ivory-border bg-ivory-subtle p-1 gap-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewport === "desktop"
                  ? "bg-navy text-white"
                  : "text-muted-foreground hover:text-navy"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewport === "mobile"
                  ? "bg-navy text-white"
                  : "text-muted-foreground hover:text-navy"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </button>
          </div>
        )}
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="preview"
      />

      {!lp ? (
        <Card>
          <CardContent className="py-14 text-center space-y-3">
            <h2 className="font-serif text-2xl text-navy">
              Landing page not generated yet
            </h2>
            <p className="text-sm text-muted-foreground">
              Generate assets in the Asset Studio to preview the public event page and registration form.
            </p>
            <Button onClick={() => router.push(`/briefs/${brief.id}/assets`)}>
              Open Asset Studio
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div
          className={`rounded-2xl border border-ivory-border bg-white overflow-hidden shadow-sm transition-all mx-auto ${
            viewport === "mobile" ? "max-w-[410px]" : "w-full"
          }`}
        >
          {/* Browser Chrome Header */}
          <div className="h-11 bg-ivory-subtle border-b border-ivory-border px-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="h-2.5 w-2.5 rounded-full bg-burgundy/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-navy/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-navy/30" />
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              connected.example.edu/events/{slug}
            </p>
            <Badge variant="burgundy" className="shrink-0">
              Public preview
            </Badge>
          </div>

          {/* University Mini Header */}
          <div className="px-6 sm:px-8 py-4 border-b border-ivory-border/70 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-navy">
                {lp.institutionName}
              </p>
              <p className="font-serif text-base text-navy">{lp.programName}</p>
            </div>
            <p className="text-xs text-muted-foreground hidden sm:block">
              Study with us / Events
            </p>
          </div>

          {/* Refined Deep Navy Hero Banner with subtle Coral accent */}
          <div
            className={`grid bg-gradient-to-br from-[#081221] via-[#0F2342] to-[#163661] text-white ${
              viewport === "mobile" ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12"
            }`}
          >
            <div className={viewport === "mobile" ? "p-6 space-y-4" : "lg:col-span-7 p-8 sm:p-10 space-y-4"}>
              <p className="eyebrow text-teal-200 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-coral shrink-0" />
                {lp.institutionName} / {brief.event_type}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal leading-tight text-white">
                {lp.heroTitle}
              </h2>
              <p className="text-sm text-blue-100/95">
                {formatDate(brief.event_date)} · {lp.eventTime}
              </p>
              <p className="text-xs text-blue-100/80">{lp.targetAudience}</p>
              <div className="pt-2">
                <a
                  href="#registration-preview"
                  className="inline-flex items-center gap-2 rounded-md bg-gold px-5 py-2.5 text-xs font-semibold text-navy hover:bg-gold-hover transition-colors"
                >
                  {lp.ctaText} ↓
                </a>
              </div>
            </div>
            <div
              className={`bg-gradient-to-br from-[#091220] via-[#0F2442] to-[#0D6E6E] p-8 flex flex-col justify-between min-h-[200px] border-t lg:border-t-0 lg:border-l border-white/10 ${
                viewport === "mobile" ? "" : "lg:col-span-5"
              }`}
            >
              <div className="h-10 w-10 rounded-lg bg-white/10 border border-gold/40 flex items-center justify-center">
                <GraduationCap className="h-5 w-5 text-gold" />
              </div>
              <div className="space-y-1.5">
                <p className="eyebrow text-gold/90">Live Event Overview</p>
                <p className="font-serif text-xl text-white leading-snug">
                  {lp.heroSubtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Body Split: Editorial Copy + Benefits + Agenda + FAQ | Full Registration Form */}
          <div
            className={`p-6 grid gap-8 items-start ${
              viewport === "mobile"
                ? "grid-cols-1"
                : "sm:p-10 grid-cols-1 lg:grid-cols-12"
            }`}
          >
            <div className={viewport === "mobile" ? "space-y-7" : "lg:col-span-7 space-y-7"}>
              <div className="space-y-2.5">
                <h3 className="font-serif text-[28px] text-navy leading-tight">
                  Explore {lp.programName}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {lp.introduction}
                </p>
              </div>

              {/* Key Benefits / Takeaways */}
              {(lp.benefits ?? []).length > 0 && (
                <div className="rounded-xl bg-ivory border border-ivory-border p-5 space-y-3">
                  <p className="eyebrow text-burgundy">Why Attend</p>
                  <h4 className="font-serif text-xl text-navy">Key event benefits</h4>
                  <ul className="space-y-2 text-sm text-slate-700">
                    {(lp.benefits ?? []).map((benefit, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-teal-accent shrink-0 mt-0.5" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Session Agenda */}
              <div className="space-y-3">
                <p className="eyebrow text-burgundy">Schedule</p>
                <h4 className="font-serif text-xl text-navy">Session agenda</h4>
                <div className="divide-y divide-ivory-border border-t border-b border-ivory-border">
                  {(lp.agenda ?? []).map((item, i) => (
                    <div key={i} className="py-3 flex items-baseline gap-6 text-sm">
                      <span className="font-mono text-xs font-semibold text-burgundy shrink-0 w-24">
                        {item.time}
                      </span>
                      <span className="text-navy">{item.topic}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Event Q&A / Admissions FAQ Callout */}
              <div className="rounded-xl border border-ivory-border bg-ivory-subtle/70 p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-navy font-semibold text-sm">
                  <HelpCircle className="h-4 w-4 text-burgundy" />
                  Frequently Asked Questions
                </div>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    <strong className="text-navy">Who should attend?</strong>{" "}
                    {lp.targetAudience}
                  </p>
                  <p>
                    <strong className="text-navy">When does it take place?</strong>{" "}
                    {formatDate(brief.event_date)} at {lp.eventTime}.
                  </p>
                  <p>
                    <strong className="text-navy">Will there be live Q&amp;A?</strong>{" "}
                    Yes — submit your question in the registration form or ask faculty and advisors during the session.
                  </p>
                </div>
              </div>
            </div>

            <div
              id="registration-preview"
              className={`rounded-xl bg-ivory border border-ivory-border p-6 space-y-4 ${
                viewport === "mobile" ? "" : "lg:col-span-5"
              }`}
            >
              <div>
                <h3 className="font-serif text-2xl text-navy">
                  {form?.formTitle ?? `Register for ${brief.title}`}
                </h3>
                {form?.formDescription && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {form.formDescription}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {(form?.fields ?? []).length > 0 ? (
                  (form?.fields ?? []).map((field) => {
                    if (field.type === "checkbox") {
                      return (
                        <label
                          key={field.name}
                          className="flex items-start gap-2.5 text-[11px] text-navy/85 bg-white border border-ivory-border rounded-md p-3"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(field.defaultChecked)}
                            readOnly
                            className="mt-0.5 h-3.5 w-3.5 rounded accent-burgundy shrink-0"
                          />
                          <span>
                            {field.label}
                            {field.required && (
                              <span className="text-burgundy ml-0.5">*</span>
                            )}
                            {field.isEmailConsent && (
                              <Badge
                                variant={
                                  field.defaultChecked ? "destructive" : "success"
                                }
                                className="ml-2 text-[9px]"
                              >
                                {field.defaultChecked
                                  ? "Invalid: Preselected"
                                  : "Unchecked by default"}
                              </Badge>
                            )}
                          </span>
                        </label>
                      );
                    }

                    return (
                      <div key={field.name} className="space-y-1">
                        <Label className="text-[11px]">
                          {field.label}
                          {field.required && (
                            <span className="text-burgundy ml-0.5">*</span>
                          )}
                        </Label>
                        {field.type === "textarea" ? (
                          <Textarea
                            readOnly
                            rows={2}
                            placeholder={field.placeholder}
                            className="bg-white text-xs"
                          />
                        ) : field.type === "select" ? (
                          <select
                            disabled
                            className="flex h-9 w-full rounded-md border border-ivory-border bg-white px-3 text-xs text-navy"
                          >
                            {(field.options ?? []).map((opt) => (
                              <option key={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : (
                          <Input
                            readOnly
                            type={field.type}
                            placeholder={field.placeholder}
                            className="h-9 bg-white text-xs"
                          />
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No registration form fields generated yet.
                  </p>
                )}

                <p className="text-[10px] text-muted-foreground">
                  {form?.privacyNote ??
                    "We'll use your email to send event details. You can unsubscribe at any time."}
                </p>

                <Button type="button" className="w-full" size="sm">
                  {form?.submitLabel ?? "Register for the event"}
                </Button>
              </div>
            </div>
          </div>

          {/* Landing Page Footer Note */}
          <div className="px-6 sm:px-10 py-4 bg-ivory-subtle border-t border-ivory-border text-xs text-muted-foreground flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{lp.footerNote}</span>
            <span className="text-[11px] font-medium text-navy/70 shrink-0">
              {lp.institutionName} · Simulated Preview
            </span>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      <div className="pt-4 border-t border-ivory-border flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          onClick={() => router.push(`/briefs/${brief.id}/assets`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button onClick={() => router.push(`/briefs/${brief.id}/compliance`)}>
          Check compliance
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
