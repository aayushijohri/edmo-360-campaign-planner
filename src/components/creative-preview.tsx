"use client";

import { useState } from "react";
import {
  CheckCircle2,
  GraduationCap,
  Globe,
  Mail,
  Monitor,
  Smartphone,
  ThumbsUp,
  MessageSquare,
  Share2,
  Sparkles,
} from "lucide-react";
import type {
  Asset,
  EmailAdContent,
  GoogleAdContent,
  LandingPageContent,
  RegistrationFormContent,
  SocialAdContent,
} from "@/lib/types/domain";
import { GOOGLE_ADS_LIMITS } from "@/lib/validation/google-ads-validator";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/form-controls";

export function CharCounter({
  label,
  value,
  max,
}: {
  label: string;
  value: string;
  max: number;
}) {
  const count = value.trim().length;
  const remaining = max - count;
  const invalid = count > max;
  return (
    <span
      className={`text-[11px] font-medium ${
        invalid
          ? "text-destructive"
          : remaining <= 5
            ? "text-amber-700"
            : "text-emerald-700"
      }`}
    >
      {label}: {count}/{max} (
      {invalid ? `${Math.abs(remaining)} over` : `${remaining} left`}) —{" "}
      {invalid ? "Invalid" : "Valid"}
    </span>
  );
}

export function CreativePreview({ asset }: { asset: Asset }) {
  const [lpViewport, setLpViewport] = useState<"desktop" | "mobile">("desktop");

  // 1. Google Search SERP Preview
  if (asset.asset_type === "advertisement" && asset.channel === "google_search") {
    const g = asset.structured_content as GoogleAdContent;
    return (
      <div className="space-y-3 max-w-2xl">
        <div className="rounded-lg border border-border bg-white p-5 shadow-sm space-y-1.5">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-foreground">Sponsored</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-emerald-700 font-medium truncate">
              https://{g.displayUrl ?? "connected.example.edu"}
            </span>
          </div>
          <p className="text-lg font-medium text-blue-700 leading-snug hover:underline cursor-default">
            {g.headline}
            {g.headline2 ? ` | ${g.headline2}` : ""}
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">{g.description}</p>
          {g.description2 && (
            <p className="text-sm text-slate-600 leading-relaxed">{g.description2}</p>
          )}
          <div className="pt-2 flex flex-wrap gap-2">
            <span className="text-xs text-blue-700 font-medium border border-blue-100 bg-blue-50/50 rounded-full px-2.5 py-0.5">
              {g.callToAction}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-1">
          <CharCounter label="Headline" value={g.headline ?? ""} max={GOOGLE_ADS_LIMITS.headline} />
          {g.headline2 && (
            <CharCounter label="Headline 2" value={g.headline2} max={GOOGLE_ADS_LIMITS.headline} />
          )}
          <CharCounter label="Description" value={g.description ?? ""} max={GOOGLE_ADS_LIMITS.description} />
          {g.description2 && (
            <CharCounter label="Description 2" value={g.description2} max={GOOGLE_ADS_LIMITS.description} />
          )}
        </div>
      </div>
    );
  }

  // 2. Email Client Preview
  if (asset.asset_type === "advertisement" && asset.channel === "email_marketing") {
    const e = asset.structured_content as EmailAdContent;
    return (
      <div className="rounded-lg border border-border bg-white overflow-hidden shadow-sm max-w-2xl">
        <div className="bg-slate-50 border-b border-border px-4 py-3 space-y-1 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Mail className="h-3.5 w-3.5" />
            <span>
              <strong className="text-foreground">From:</strong> Connected University
              &lt;admissions@connected.example.edu&gt;
            </span>
          </div>
          <p className="text-sm font-semibold text-foreground">{e.subject}</p>
          <p className="text-muted-foreground">{e.previewText}</p>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
            {e.body}
          </p>
          <div>
            <span className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
              {e.callToAction}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 3. Meta Ads Feed Preview
  if (asset.asset_type === "advertisement" && asset.channel === "meta_ads") {
    const s = asset.structured_content as SocialAdContent;
    return (
      <div className="rounded-lg border border-border bg-white overflow-hidden shadow-sm max-w-md">
        <div className="p-3.5 flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
            <GraduationCap className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-sm font-semibold leading-none">Connected University</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Sponsored · Feed</p>
          </div>
        </div>
        <p className="px-3.5 pb-3 text-sm text-slate-800 leading-relaxed">
          {s.primaryText}
        </p>
        <div className="h-36 bg-slate-900 text-white px-5 flex flex-col justify-center gap-1.5 border-y border-border">
          <span className="text-[10px] uppercase tracking-widest text-blue-300 font-semibold">
            Creative Visual Placeholder
          </span>
          <p className="text-base font-semibold leading-tight">{s.headline}</p>
          <p className="text-xs text-slate-300">{s.description}</p>
        </div>
        <div className="px-3.5 py-2.5 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase text-muted-foreground">connected.example.edu</p>
            <p className="text-xs font-semibold truncate">{s.headline}</p>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-md bg-slate-200 text-slate-900 px-3 py-1.5 text-xs font-semibold">
            {s.callToAction}
          </span>
        </div>
      </div>
    );
  }

  // 4. LinkedIn Sponsored Post Preview
  if (asset.asset_type === "advertisement" && asset.channel === "linkedin_ads") {
    const s = asset.structured_content as SocialAdContent;
    return (
      <div className="rounded-lg border border-border bg-white overflow-hidden shadow-sm max-w-lg">
        <div className="p-3.5 flex items-center gap-2.5 border-b border-border/50">
          <div className="h-10 w-10 rounded-md bg-sky-700 text-white flex items-center justify-center">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold leading-none">Connected University</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Higher Education · Promoted
            </p>
          </div>
        </div>
        <p className="p-3.5 text-sm text-slate-800 leading-relaxed">{s.primaryText}</p>
        <div className="mx-3.5 mb-3.5 rounded-md border border-border bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{s.headline}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{s.description}</p>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-full border border-sky-700 text-sky-700 px-3.5 py-1 text-xs font-semibold">
            {s.callToAction}
          </span>
        </div>
      </div>
    );
  }

  // 5. Retargeting Banner Preview
  if (asset.asset_type === "advertisement" && asset.channel === "retargeting") {
    const s = asset.structured_content as SocialAdContent;
    return (
      <div className="rounded-lg border border-primary/30 bg-slate-900 text-white p-5 max-w-xl shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <Badge variant="outline" className="border-slate-600 text-slate-200 text-[10px]">
            Retargeting Reminder Unit
          </Badge>
          <Sparkles className="h-4 w-4 text-blue-300" />
        </div>
        <p className="text-base font-semibold">{s.headline}</p>
        <p className="text-xs text-slate-300 leading-relaxed">{s.primaryText}</p>
        <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
          <span className="text-[11px] text-slate-400">{s.description}</span>
          <span className="inline-flex items-center rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-white">
            {s.callToAction}
          </span>
        </div>
      </div>
    );
  }

  // 6. Organic Community Post Preview
  if (asset.asset_type === "advertisement" && asset.channel === "organic_marketing") {
    const s = asset.structured_content as SocialAdContent;
    return (
      <div className="rounded-lg border border-border bg-white overflow-hidden shadow-sm max-w-lg">
        <div className="p-3.5 flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-emerald-700 text-white flex items-center justify-center">
            <Globe className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold leading-none">Connected University Community</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Organic Post · Zero Spend</p>
          </div>
        </div>
        <div className="px-3.5 pb-3 space-y-1.5">
          <p className="text-sm text-slate-800 leading-relaxed">{s.primaryText}</p>
          <p className="text-xs font-medium text-foreground">{s.headline}</p>
        </div>
        <div className="px-3.5 py-2 border-t border-border bg-slate-50 flex items-center gap-5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> Like</span>
          <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" /> Comment</span>
          <span className="inline-flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> Share</span>
        </div>
      </div>
    );
  }

  // 7. Landing Page Desktop / Mobile Preview
  if (asset.asset_type === "landing_page") {
    const lp = asset.structured_content as LandingPageContent;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLpViewport("desktop")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border ${
              lpViewport === "desktop"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:bg-secondary"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setLpViewport("mobile")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border ${
              lpViewport === "mobile"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:bg-secondary"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mobile
          </button>
        </div>

        <div
          className={`rounded-xl border border-ivory-border overflow-hidden bg-white shadow-sm transition-all ${
            lpViewport === "mobile" ? "max-w-[300px] mx-auto" : "w-full"
          }`}
        >
          {/* Compact Mini Browser Bar */}
          <div className="flex items-center gap-1.5 px-3 py-2 bg-ivory-subtle border-b border-ivory-border">
            <span className="h-2 w-2 rounded-full bg-coral/70" />
            <span className="h-2 w-2 rounded-full bg-teal-accent/70" />
            <span className="h-2 w-2 rounded-full bg-navy/25" />
            <span className="ml-2 text-[10px] text-muted-foreground truncate">
              connected.example.edu/events
            </span>
          </div>

          {/* Balanced Deep Navy Hero */}
          <div className="bg-gradient-to-br from-[#0B1526] via-[#13294B] to-[#1A3F73] text-white p-4 space-y-2.5">
            <p className="text-[10px] uppercase tracking-[0.12em] text-teal-200 font-semibold truncate">
              {lp.institutionName} · {lp.programName}
            </p>
            <h3
              className={
                lpViewport === "mobile"
                  ? "text-base font-semibold leading-snug"
                  : "text-lg font-semibold leading-snug tracking-tight"
              }
            >
              {lp.heroTitle}
            </h3>
            <p className="text-xs text-slate-200/90 leading-relaxed line-clamp-2">
              {lp.heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-300 pt-0.5">
              <span>{lp.eventDate}</span>
              <span>·</span>
              <span>{lp.eventTime}</span>
            </div>
            <div className="pt-1">
              <span className="inline-flex items-center rounded-md bg-teal-accent px-3 py-1.5 text-[11px] font-semibold text-white">
                {lp.ctaText}
              </span>
            </div>
          </div>

          {/* Clean Stacked Summary Sections */}
          <div className="p-4 space-y-4">
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-burgundy">
                Overview
              </p>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                {lp.introduction}
              </p>
            </div>

            {(lp.benefits ?? []).length > 0 && (
              <div className="space-y-2 pt-3 border-t border-ivory-border">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-burgundy">
                  Highlights
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {(lp.benefits ?? []).slice(0, 3).map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-accent shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{b}</span>
                    </li>
                  ))}
                  {(lp.benefits ?? []).length > 3 && (
                    <li className="text-[10px] text-muted-foreground pl-5">
                      +{(lp.benefits ?? []).length - 3} more in full page preview
                    </li>
                  )}
                </ul>
              </div>
            )}

            {(lp.agenda ?? []).length > 0 && (
              <div className="space-y-2 pt-3 border-t border-ivory-border">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-burgundy">
                  Agenda Snapshot
                </p>
                <div className="space-y-1.5">
                  {(lp.agenda ?? []).slice(0, 3).map((item, i) => (
                    <div key={i} className="text-[11px] flex items-baseline gap-2.5">
                      <span className="font-mono text-[10px] text-burgundy font-medium shrink-0">
                        {item.time}
                      </span>
                      <span className="text-navy truncate">{item.topic}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 bg-ivory-subtle border-t border-ivory-border text-[10px] text-muted-foreground truncate">
            {lp.footerNote}
          </div>
        </div>
      </div>
    );
  }

  // 8. Registration Form Preview
  const form = asset.structured_content as RegistrationFormContent;
  return (
    <div className="rounded-lg border border-border bg-white p-5 sm:p-6 max-w-xl shadow-sm space-y-4">
      <div>
        <h3 className="text-base font-semibold text-foreground">{form.formTitle}</h3>
        <p className="text-xs text-muted-foreground mt-1">{form.formDescription}</p>
      </div>
      <div className="space-y-3">
        {(form.fields ?? []).map((field) => (
          <div key={field.name} className="space-y-1">
            {field.type === "checkbox" ? (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 border border-border rounded-md p-3">
                <input
                  type="checkbox"
                  checked={Boolean(field.defaultChecked)}
                  readOnly
                  className="mt-0.5 h-4 w-4 rounded border-input"
                />
                <span>
                  {field.label}
                  {field.required && <span className="text-destructive ml-0.5">*</span>}
                  {field.isEmailConsent && (
                    <Badge
                      variant={field.defaultChecked ? "destructive" : "success"}
                      className="ml-2 text-[10px]"
                    >
                      {field.defaultChecked
                        ? "Invalid: Preselected"
                        : "Email Consent (Unchecked)"}
                    </Badge>
                  )}
                </span>
              </label>
            ) : (
              <>
                <Label className="text-xs">
                  {field.label}
                  {field.required && <span className="text-destructive ml-0.5">*</span>}
                </Label>
                {field.type === "textarea" ? (
                  <Textarea
                    readOnly
                    rows={2}
                    placeholder={field.placeholder}
                    className="bg-slate-50/70"
                  />
                ) : field.type === "select" ? (
                  <select
                    disabled
                    className="flex h-9 w-full rounded-md border border-input bg-slate-50/70 px-3 text-sm"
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
                    className="bg-slate-50/70"
                  />
                )}
              </>
            )}
          </div>
        ))}
      </div>
      <div>
        <span className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground">
          {form.submitLabel}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">{form.privacyNote}</p>
    </div>
  );
}
