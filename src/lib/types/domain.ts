export type UserRole = "marketing_user" | "admissions_advisor";

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export type EventBriefStatus =
  | "draft"
  | "recommendations_ready"
  | "plan_approved"
  | "assets_in_review"
  | "ready_to_launch"
  | "launched";

export type ChannelKey =
  | "meta_ads"
  | "linkedin_ads"
  | "google_search"
  | "retargeting"
  | "email_marketing"
  | "organic_marketing";

export type CampaignStatus = "proposed" | "selected" | "approved" | "launched";

export type AssetType = "advertisement" | "landing_page" | "registration_form";

export type AssetStatus = "draft" | "needs_revision" | "approved";

export type GenerationProviderName = "template" | "groq";

export type AssetGeneratedBy = GenerationProviderName | "manual";

export type EventBriefModality = "online" | "in_person" | "hybrid";

export interface EventBrief {
  id: string;
  user_id: string;
  institution_name: string;
  event_type: string;
  event_modality?: EventBriefModality;
  program: string;
  title: string;
  event_date: string; // YYYY-MM-DD
  event_time: string; // e.g. "6:00 PM"
  audience: string;
  registration_goal: number;
  paid_budget: number;
  status: EventBriefStatus;
  created_at: string;
  updated_at: string;
}

export interface Campaign {
  id: string;
  event_brief_id: string;
  channel: ChannelKey;
  target_audience: string;
  recommendation_reason: string;
  budget: number;
  cost_per_registration: number;
  estimated_registrations: number | null;
  is_selected: boolean;
  is_paid: boolean;
  status: CampaignStatus;
  created_at: string;
  updated_at: string;
}

export interface ValidationIssue {
  code: string;
  message: string;
  field?: string;
  excerpt?: string;
  actual?: number;
  limit?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}

export interface GoogleAdContent {
  headline: string;
  headline2?: string;
  description: string;
  description2?: string;
  callToAction: string;
  displayUrl?: string;
}

export interface SocialAdContent {
  primaryText: string;
  headline: string;
  description: string;
  callToAction: string;
}

export interface EmailAdContent {
  subject: string;
  previewText: string;
  body: string;
  callToAction: string;
}

export interface LandingPageContent {
  heroTitle: string;
  heroSubtitle: string;
  institutionName: string;
  programName: string;
  eventDate: string;
  eventTime: string;
  targetAudience: string;
  introduction: string;
  benefits: string[];
  agenda: { time: string; topic: string }[];
  ctaText: string;
  footerNote: string;
}

export interface RegistrationFormField {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "select" | "textarea" | "checkbox";
  required: boolean;
  placeholder?: string;
  options?: string[];
  defaultChecked?: boolean;
  isEmailConsent?: boolean;
}

export interface RegistrationFormContent {
  formTitle: string;
  formDescription: string;
  submitLabel: string;
  fields: RegistrationFormField[];
  privacyNote: string;
}

export type StructuredAssetContent =
  | GoogleAdContent
  | SocialAdContent
  | EmailAdContent
  | LandingPageContent
  | RegistrationFormContent;

export interface Asset {
  id: string;
  event_brief_id: string;
  campaign_id: string | null;
  asset_type: AssetType;
  channel: ChannelKey | null;
  title: string;
  content: string;
  structured_content: StructuredAssetContent;
  status: AssetStatus;
  validation_result: ValidationResult;
  generated_by: AssetGeneratedBy;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampaignLaunch {
  id: string;
  event_brief_id: string;
  status: "simulated_live" | "failed";
  selected_campaigns_snapshot: Array<{
    id: string;
    channel: ChannelKey;
    channel_label: string;
    budget: number;
    estimated_registrations: number | null;
    simulated_campaign_id: string;
    simulated_status: string;
  }>;
  assets_snapshot: Array<{
    id: string;
    title: string;
    asset_type: AssetType;
    channel: ChannelKey | null;
    status: AssetStatus;
  }>;
  total_budget: number;
  estimated_registrations: number;
  launched_by: string;
  launched_at: string;
  created_at: string;
}

export type AuditEntityType =
  | "event_brief"
  | "campaign"
  | "campaign_plan"
  | "asset"
  | "campaign_launch";

export interface AuditLog {
  id: string;
  user_id: string;
  event_brief_id: string | null;
  entity_type: AuditEntityType;
  entity_id: string | null;
  action: string;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  created_at: string;
  user?: Pick<AppUser, "id" | "name" | "email" | "role">;
}

export const CHANNEL_META: Record<
  ChannelKey,
  { label: string; shortLabel: string; isPaid: boolean; description: string }
> = {
  meta_ads: {
    label: "Meta Ads",
    shortLabel: "Meta",
    isPaid: true,
    description: "Paid social reach across Facebook and Instagram feeds.",
  },
  google_search: {
    label: "Google Search",
    shortLabel: "Google",
    isPaid: true,
    description: "High-intent search ads capturing active program researchers.",
  },
  linkedin_ads: {
    label: "LinkedIn Ads",
    shortLabel: "LinkedIn",
    isPaid: true,
    description: "Targeted B2B/career placements for working professionals.",
  },
  retargeting: {
    label: "Retargeting",
    shortLabel: "Retargeting",
    isPaid: true,
    description: "Follow-up display and social ads for prior site visitors.",
  },
  email_marketing: {
    label: "Email Marketing",
    shortLabel: "Email",
    isPaid: true,
    description: "Dedicated nurture send to opted-in inquiry lists.",
  },
  organic_marketing: {
    label: "Organic Marketing",
    shortLabel: "Organic",
    isPaid: false,
    description: "Zero-spend campus, alumni, and social community posts.",
  },
};

export const WORKFLOW_STAGES: Array<{
  key: EventBriefStatus;
  label: string;
  description: string;
}> = [
  { key: "draft", label: "Brief Created", description: "Event brief saved" },
  {
    key: "recommendations_ready",
    label: "Recommendations",
    description: "Channels proposed",
  },
  {
    key: "plan_approved",
    label: "Plan Approved",
    description: "Budget & channels locked",
  },
  {
    key: "assets_in_review",
    label: "Assets In Review",
    description: "Copy & pages generated",
  },
  {
    key: "ready_to_launch",
    label: "Ready to Launch",
    description: "All assets approved",
  },
  { key: "launched", label: "Launched", description: "Simulated go-live" },
];
