import { describe, expect, it } from "vitest";
import { assertRole } from "@/lib/auth/session";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import {
  calculateBudgetSummary,
  calculateEstimatedRegistrations,
} from "@/lib/campaigns/budget-calculator";
import { generateRecommendations } from "@/lib/campaigns/recommendation-engine";
import { evaluateLaunchEligibility } from "@/lib/workflow/state-machine";
import { eventBriefInputSchema } from "@/lib/validation/schemas";
import type { Asset, Campaign, EventBrief } from "@/lib/types/domain";

const SAMPLE_BRIEF: EventBrief = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  institution_name: "Connected University",
  event_type: "Webinar",
  program: "Online MBA",
  title: "Discover Your Future in Business",
  event_date: "2027-01-14",
  event_time: "6:00 PM",
  audience: "Working professionals interested in pursuing an MBA.",
  registration_goal: 500,
  paid_budget: 4000,
  status: "ready_to_launch",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

function makeCampaign(overrides: Partial<Campaign>): Campaign {
  return {
    id: crypto.randomUUID(),
    event_brief_id: SAMPLE_BRIEF.id,
    channel: "meta_ads",
    target_audience: "Working professionals",
    recommendation_reason: "Strong reach",
    budget: 1200,
    cost_per_registration: 12,
    estimated_registrations: 100,
    is_selected: true,
    is_paid: true,
    status: "approved",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeApprovedAssets(campaigns: Campaign[]): Asset[] {
  const ads: Asset[] = campaigns.map((c) => ({
    id: crypto.randomUUID(),
    event_brief_id: SAMPLE_BRIEF.id,
    campaign_id: c.id,
    asset_type: "advertisement",
    channel: c.channel,
    title: `Ad for ${c.channel}`,
    content: "Valid copy",
    structured_content:
      c.channel === "google_search"
        ? {
            headline: "Online MBA Webinar",
            description: "Join Connected University on Jan 14. Register free.",
            callToAction: "Register",
          }
        : c.channel === "email_marketing"
          ? {
              subject: "Join us",
              previewText: "Live webinar",
              body: "Learn more about our Online MBA.",
              callToAction: "RSVP",
            }
          : {
              primaryText: "Explore our Online MBA webinar.",
              headline: "Discover Your Future",
              description: "Live Q&A session.",
              callToAction: "Register Now",
            },
    status: "approved",
    validation_result: { valid: true, errors: [] },
    generated_by: "template",
    approved_by: SAMPLE_BRIEF.user_id,
    approved_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));

  const landingPage: Asset = {
    id: crypto.randomUUID(),
    event_brief_id: SAMPLE_BRIEF.id,
    campaign_id: null,
    asset_type: "landing_page",
    channel: null,
    title: "Landing Page",
    content: "Event details",
    structured_content: {
      heroTitle: SAMPLE_BRIEF.title,
      heroSubtitle: "Explore Online MBA",
      institutionName: "Connected University",
      programName: "Online MBA",
      eventDate: "Jan 14, 2027",
      eventTime: "6:00 PM",
      targetAudience: SAMPLE_BRIEF.audience,
      introduction: "Join us live.",
      benefits: ["Faculty Q&A", "Curriculum overview"],
      agenda: [
        { time: "0:00", topic: "Welcome" },
        { time: "0:30", topic: "Q&A" },
      ],
      ctaText: "Register",
      footerNote: "Demo",
    },
    status: "approved",
    validation_result: { valid: true, errors: [] },
    generated_by: "template",
    approved_by: SAMPLE_BRIEF.user_id,
    approved_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const form: Asset = {
    id: crypto.randomUUID(),
    event_brief_id: SAMPLE_BRIEF.id,
    campaign_id: null,
    asset_type: "registration_form",
    channel: null,
    title: "Registration Form",
    content: "Form config",
    structured_content: {
      formTitle: "Register",
      formDescription: "Complete the form",
      submitLabel: "Submit",
      privacyNote: "Opt out anytime",
      fields: [
        { name: "first_name", label: "First Name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        {
          name: "email_consent",
          label:
            "I agree to receive email communications about this event and related program information.",
          type: "checkbox",
          required: true,
          defaultChecked: false,
          isEmailConsent: true,
        },
      ],
    },
    status: "approved",
    validation_result: { valid: true, errors: [] },
    generated_by: "template",
    approved_by: SAMPLE_BRIEF.user_id,
    approved_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return [...ads, landingPage, form];
}

describe("Role-Based Access Control (RBAC)", () => {
  it("blocks an Admissions Advisor from accessing planner endpoints (403)", () => {
    expect(() =>
      assertRole({ id: "u1", role: "admissions_advisor" }, ["marketing_user"])
    ).toThrow(ForbiddenError);
  });

  it("blocks an unauthenticated user from accessing planner functionality (401)", () => {
    expect(() => assertRole(null, ["marketing_user"])).toThrow(UnauthorizedError);
  });

  it("allows a Marketing User to access planner functionality", () => {
    expect(() =>
      assertRole({ id: "u2", role: "marketing_user" }, ["marketing_user"])
    ).not.toThrow();
  });
});

describe("Campaign Launch Eligibility Gate", () => {
  it("blocks launch when at least one required asset is still pending", () => {
    const campaigns = [
      makeCampaign({ channel: "meta_ads" }),
      makeCampaign({ channel: "google_search", budget: 1000, cost_per_registration: 20, estimated_registrations: 50 }),
    ];
    const assets = makeApprovedAssets(campaigns);
    assets[0].status = "draft";

    const result = evaluateLaunchEligibility(SAMPLE_BRIEF, campaigns, assets);
    expect(result.eligible).toBe(false);
    expect(result.details.pendingAssets).toHaveLength(1);
  });

  it("blocks launch when a required asset (registration form) is missing", () => {
    const campaigns = [makeCampaign({ channel: "meta_ads" })];
    const assets = makeApprovedAssets(campaigns).filter(
      (a) => a.asset_type !== "registration_form"
    );

    const result = evaluateLaunchEligibility(SAMPLE_BRIEF, campaigns, assets);
    expect(result.eligible).toBe(false);
    expect(result.details.missingAssetDescriptions.length).toBeGreaterThan(0);
  });

  it("allows launch when all required assets are approved and pass validation", () => {
    const campaigns = [
      makeCampaign({ channel: "meta_ads" }),
      makeCampaign({ channel: "google_search", budget: 1000, cost_per_registration: 20, estimated_registrations: 50 }),
    ];
    const assets = makeApprovedAssets(campaigns);

    const result = evaluateLaunchEligibility(SAMPLE_BRIEF, campaigns, assets);
    expect(result.eligible).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  it("excludes unselected channel assets from required approvals and does not block launch", () => {
    const selectedCampaigns = [
      makeCampaign({ channel: "meta_ads", is_selected: true }),
      makeCampaign({
        channel: "google_search",
        budget: 1000,
        cost_per_registration: 20,
        estimated_registrations: 50,
        is_selected: true,
      }),
    ];
    const unselectedCampaign = makeCampaign({
      channel: "linkedin_ads",
      budget: 0,
      cost_per_registration: 25,
      estimated_registrations: 0,
      is_selected: false,
    });
    const allCampaigns = [...selectedCampaigns, unselectedCampaign];
    const assets = makeApprovedAssets(allCampaigns);

    // Leave the unselected LinkedIn ad as unapproved draft
    const unselectedAsset = assets.find((a) => a.channel === "linkedin_ads")!;
    unselectedAsset.status = "draft";

    const result = evaluateLaunchEligibility(SAMPLE_BRIEF, allCampaigns, assets);
    expect(result.eligible).toBe(true);
    expect(result.details.requiredAssetCount).toBe(4); // 2 selected ads + LP + Form
    expect(result.details.approvedAssetCount).toBe(4);
    expect(result.details.pendingAssets).toHaveLength(0);
  });
});

describe("Budget Calculations & Recommendation Engine", () => {
  it("never divides by zero for organic marketing", () => {
    expect(calculateEstimatedRegistrations(0, 0, false)).toBeNull();
    expect(calculateEstimatedRegistrations(1200, 12, true)).toBe(100);
  });

  it("detects budget overrun accurately", () => {
    const summary = calculateBudgetSummary(
      [
        makeCampaign({ budget: 3000, cost_per_registration: 15, estimated_registrations: 200 }),
        makeCampaign({ budget: 2000, cost_per_registration: 20, estimated_registrations: 100 }),
      ],
      4000,
      500
    );
    expect(summary.isOverBudget).toBe(true);
    expect(summary.budgetOverrun).toBe(1000);
    expect(summary.budgetRemaining).toBe(0);
  });

  it("generates 4-6 tailored recommendations for the Online MBA brief with exact paid budget allocation", () => {
    const recs = generateRecommendations(SAMPLE_BRIEF, new Date("2026-12-30"));
    expect(recs.length).toBeGreaterThanOrEqual(4);
    expect(recs.length).toBeLessThanOrEqual(6);
    const paidSum = recs
      .filter((r) => r.is_paid && r.is_selected)
      .reduce((sum, r) => sum + r.budget, 0);
    expect(paidSum).toBe(SAMPLE_BRIEF.paid_budget);
    const linkedin = recs.find((r) => r.channel === "linkedin_ads");
    expect(linkedin).toBeDefined();
    expect(linkedin!.suitability_score).toBeGreaterThan(70);
  });

  it("rejects negative budgets and invalid registration goals via Zod", () => {
    const parsed = eventBriefInputSchema.safeParse({
      institution_name: "Connected University",
      event_type: "Webinar",
      program: "Online MBA",
      title: "Bad Brief",
      event_date: "2027-01-14",
      event_time: "6:00 PM",
      audience: "Working professionals looking for flexibility.",
      registration_goal: -10,
      paid_budget: -500,
    });
    expect(parsed.success).toBe(false);
  });
});
