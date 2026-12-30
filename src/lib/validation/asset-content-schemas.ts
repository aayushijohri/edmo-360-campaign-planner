import { z } from "zod";
import type { AssetType, ChannelKey } from "@/lib/types/domain";

export const googleAdContentSchema = z.object({
  headline: z.string().trim().min(1, "Google headline is required."),
  headline2: z.string().trim().optional(),
  description: z.string().trim().min(1, "Google description is required."),
  description2: z.string().trim().optional(),
  callToAction: z.string().trim().min(1, "Call to action is required."),
  displayUrl: z.string().trim().optional(),
});

export const socialAdContentSchema = z.object({
  primaryText: z.string().trim().min(1, "Primary text is required."),
  headline: z.string().trim().min(1, "Headline is required."),
  description: z.string().trim().min(1, "Description is required."),
  callToAction: z.string().trim().min(1, "Call to action is required."),
});

export const emailAdContentSchema = z.object({
  subject: z.string().trim().min(1, "Email subject is required."),
  previewText: z.string().trim().min(1, "Preview text is required."),
  body: z.string().trim().min(1, "Email body is required."),
  callToAction: z.string().trim().min(1, "Call to action is required."),
});

export const landingPageContentSchema = z.object({
  heroTitle: z.string().trim().min(1, "Hero title is required."),
  heroSubtitle: z.string().trim().min(1, "Hero subtitle is required."),
  institutionName: z.string().trim().min(1),
  programName: z.string().trim().min(1),
  eventDate: z.string().trim().min(1),
  eventTime: z.string().trim().min(1),
  targetAudience: z.string().trim().min(1),
  introduction: z.string().trim().min(1, "Introduction is required."),
  benefits: z.array(z.string().trim().min(1)).min(1),
  agenda: z.array(
    z.object({
      time: z.string().trim().min(1),
      topic: z.string().trim().min(1),
    })
  ),
  ctaText: z.string().trim().min(1, "CTA text is required."),
  footerNote: z.string().trim(),
});

export const registrationFormFieldSchema = z.object({
  name: z.string().trim().min(1),
  label: z.string().trim().min(1),
  type: z.enum(["text", "email", "tel", "select", "textarea", "checkbox"]),
  required: z.boolean(),
  placeholder: z.string().optional(),
  options: z.array(z.string()).optional(),
  defaultChecked: z.boolean().optional(),
  isEmailConsent: z.boolean().optional(),
});

export const registrationFormContentSchema = z.object({
  formTitle: z.string().trim().min(1, "Form title is required."),
  formDescription: z.string().trim().min(1, "Form description is required."),
  submitLabel: z.string().trim().min(1, "Submit button label is required."),
  fields: z.array(registrationFormFieldSchema).min(1),
  privacyNote: z.string().trim(),
});

/**
 * Validates structured_content strictly according to the asset's type & channel
 * so malformed objects cannot be persisted via PATCH /api/assets/[assetId].
 */
export function parseStructuredAssetContent(
  assetType: AssetType,
  channel: ChannelKey | null,
  raw: unknown
) {
  if (assetType === "advertisement") {
    if (channel === "google_search") return googleAdContentSchema.parse(raw);
    if (channel === "email_marketing") return emailAdContentSchema.parse(raw);
    return socialAdContentSchema.parse(raw);
  }
  if (assetType === "landing_page") {
    return landingPageContentSchema.parse(raw);
  }
  return registrationFormContentSchema.parse(raw);
}
