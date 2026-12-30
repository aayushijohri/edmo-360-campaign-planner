import { describe, expect, it } from "vitest";
import {
  analyzeCampaignPlan,
  classifyEventContext,
  generateRecommendations,
} from "@/lib/campaigns/recommendation-engine";
import {
  calculateBudgetSummary,
  calculateForecastRange,
} from "@/lib/campaigns/budget-calculator";
import type { EventBrief } from "@/lib/types/domain";

const REF_DATE = new Date("2026-12-30T00:00:00");

function makeBrief(overrides: Partial<EventBrief>): EventBrief {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    user_id: "22222222-2222-4222-8222-222222222222",
    institution_name: "Connected University",
    event_type: "Webinar",
    program: "Online MBA",
    title: "Discover Your Future in Business",
    event_date: "2027-01-29",
    event_time: "6:00 PM",
    audience: "Working professionals interested in pursuing an MBA.",
    registration_goal: 500,
    paid_budget: 4000,
    status: "draft",
    created_at: REF_DATE.toISOString(),
    updated_at: REF_DATE.toISOString(),
    ...overrides,
  };
}

describe("Explainable Recommendation Engine", () => {
  it("is deterministic for identical inputs and reference dates", () => {
    const brief = makeBrief({});
    const run1 = generateRecommendations(brief, REF_DATE);
    const run2 = generateRecommendations(brief, REF_DATE);
    expect(run1).toEqual(run2);
  });

  it("prioritizes LinkedIn strongly for Online MBA working professionals", () => {
    const brief = makeBrief({});
    const recs = generateRecommendations(brief, REF_DATE);
    const linkedin = recs.find((r) => r.channel === "linkedin_ads");
    expect(recs.length).toBe(6);
    expect(linkedin).toBeDefined();
    expect(linkedin!.suitability_score).toBeGreaterThanOrEqual(75);
    expect(linkedin!.score_factors.length).toBe(5);
  });

  it("adapts channel mix and drops LinkedIn for undergraduate open house events", () => {
    const undergrad = makeBrief({
      event_type: "Campus Tour",
      program: "B.S. Computer Science",
      title: "Spring Undergraduate Open House",
      audience: "High school seniors and parents exploring undergraduate degrees.",
      registration_goal: 150,
      paid_budget: 1500,
      event_date: "2027-03-20",
    });

    const ctx = classifyEventContext(undergrad, REF_DATE);
    expect(ctx.audienceSegment).toBe("undergraduate");
    expect(ctx.eventFormat).toBe("open_house_tour");

    const recs = generateRecommendations(undergrad, REF_DATE);
    expect(recs.length).toBe(5);
    expect(recs.some((r) => r.channel === "linkedin_ads")).toBe(false);

    const paidSum = recs
      .filter((r) => r.is_paid && r.is_selected)
      .reduce((sum, r) => sum + r.budget, 0);
    expect(paidSum).toBe(1500);
  });

  it("handles zero-budget events by selecting only organic marketing", () => {
    const zeroBudget = makeBrief({
      event_type: "Panel Discussion",
      program: "Healthcare Informatics Certificate",
      title: "Careers in Health Tech",
      audience: "Recent graduates and early-career clinicians.",
      registration_goal: 80,
      paid_budget: 0,
      event_date: "2027-01-05",
    });

    const recs = generateRecommendations(zeroBudget, REF_DATE);
    expect(recs.length).toBe(4);
    const selected = recs.filter((r) => r.is_selected);
    expect(selected.length).toBe(1);
    expect(selected[0].channel).toBe("organic_marketing");
    expect(selected[0].budget).toBe(0);
    expect(selected[0].estimated_registrations).toBeNull();
  });

  it("focuses low budgets (<$1000) into 4 channels and never exceeds budget", () => {
    const lowBudget = makeBrief({
      paid_budget: 600,
      registration_goal: 60,
      event_date: "2027-01-20",
    });

    const recs = generateRecommendations(lowBudget, REF_DATE);
    expect(recs.length).toBe(4);
    const paidSum = recs
      .filter((r) => r.is_paid && r.is_selected)
      .reduce((sum, r) => sum + r.budget, 0);
    expect(paidSum).toBeLessThanOrEqual(600);
    expect(paidSum).toBe(600);
  });

  it("responds to short lead times by flagging urgent pacing in rationale", () => {
    const urgent = makeBrief({
      event_date: "2027-01-06", // 7 days away from REF_DATE
    });
    const extended = makeBrief({
      event_date: "2027-04-15", // >45 days away
    });

    const urgentCtx = classifyEventContext(urgent, REF_DATE);
    const extendedCtx = classifyEventContext(extended, REF_DATE);
    expect(urgentCtx.leadTimeBucket).toBe("urgent");
    expect(extendedCtx.leadTimeBucket).toBe("extended");

    const urgentRecs = generateRecommendations(urgent, REF_DATE);
    const email = urgentRecs.find((r) => r.channel === "email_marketing");
    expect(email?.recommendation_reason).toContain("7 day(s) remain");
  });

  it("excludes organic marketing from paid spend and reports goal gap + range bands", () => {
    const brief = makeBrief({ paid_budget: 4000, registration_goal: 500 });
    const recs = generateRecommendations(brief, REF_DATE);
    const summary = calculateBudgetSummary(recs, 4000, 500);

    expect(summary.selectedPaidBudget).toBe(4000);
    expect(summary.budgetOverrun).toBe(0);
    expect(summary.hasOrganicWithoutEstimate).toBe(true);
    expect(summary.registrationRange.low).toBeLessThan(summary.estimatedRegistrations);
    expect(summary.registrationRange.high).toBeGreaterThan(summary.estimatedRegistrations);

    const analysis = analyzeCampaignPlan(
      brief,
      recs.map((r) => r.channel),
      summary.estimatedRegistrations,
      REF_DATE
    );
    expect(analysis.goalGapAdvice.length).toBeGreaterThan(10);
    expect(calculateForecastRange(100)).toEqual({ low: 85, expected: 100, high: 115 });
  });

  it("classifies contrasting disciplines, modalities, and institution styles accurately", () => {
    const onlineMba = makeBrief({
      institution_name: "Connected Global University",
      event_type: "Webinar",
      program: "Online MBA",
      title: "Accelerate Your Executive Career",
      audience: "Working professionals pursuing an executive MBA.",
      paid_budget: 4000,
    });
    const campusTour = makeBrief({
      institution_name: "Westbridge State University",
      event_type: "Campus Tour",
      program: "B.S. Mechanical Engineering",
      title: "Engineering Open House on Campus",
      audience: "High school seniors and parents visiting campus.",
      paid_budget: 3500,
    });
    const healthcareHybrid = makeBrief({
      institution_name: "Metro Regional Community College",
      event_type: "Hybrid Info Session",
      program: "MSN Nursing Practice",
      title: "Clinical Nursing Hybrid Briefing",
      audience: "Registered nurses and clinical healthcare professionals.",
      paid_budget: 3000,
    });
    const artsNight = makeBrief({
      institution_name: "Connected Conservatory",
      event_type: "In-Person Workshop",
      program: "MFA Graphic Design",
      title: "Portfolio Review Night in Studio",
      audience: "Creative graduates and artists preparing MFA portfolios.",
      paid_budget: 2500,
    });

    const mbaCtx = classifyEventContext(onlineMba, REF_DATE);
    const tourCtx = classifyEventContext(campusTour, REF_DATE);
    const healthCtx = classifyEventContext(healthcareHybrid, REF_DATE);
    const artsCtx = classifyEventContext(artsNight, REF_DATE);

    expect(mbaCtx.discipline).toBe("business_exec");
    expect(mbaCtx.modality).toBe("online");
    expect(mbaCtx.institutionStyle).toBe("online_global");

    expect(tourCtx.discipline).toBe("stem_tech");
    expect(tourCtx.modality).toBe("in_person");
    expect(tourCtx.audienceSegment).toBe("undergraduate");

    expect(healthCtx.discipline).toBe("healthcare_clinical");
    expect(healthCtx.modality).toBe("hybrid");

    expect(artsCtx.discipline).toBe("arts_design");
    expect(artsCtx.modality).toBe("in_person");
  });

  it("produces meaningfully different channel rankings and CPRs across contrasting briefs", () => {
    const onlineMba = makeBrief({
      institution_name: "Connected Global University",
      event_type: "Webinar",
      program: "Online MBA",
      title: "Discover Your Future in Business",
      audience: "Working professionals interested in pursuing an MBA.",
      paid_budget: 4000,
      event_date: "2027-02-15",
    });
    const artsOpenStudio = makeBrief({
      institution_name: "Riverfront School of Art",
      event_type: "In-Person Open House",
      program: "MFA Fine Arts & Design",
      title: "Spring Studio Portfolio Evening",
      audience: "High school seniors, parents, and local creative artists.",
      paid_budget: 4000,
      event_date: "2027-02-15",
    });

    const mbaRecs = generateRecommendations(onlineMba, REF_DATE);
    const artsRecs = generateRecommendations(artsOpenStudio, REF_DATE);

    const mbaByChannel = Object.fromEntries(mbaRecs.map((r) => [r.channel, r]));
    const artsByChannel = Object.fromEntries(artsRecs.map((r) => [r.channel, r]));

    // LinkedIn should score significantly higher for Online MBA than for an in-person art/undergrad studio
    if (artsByChannel.linkedin_ads) {
      expect(mbaByChannel.linkedin_ads.suitability_score).toBeGreaterThan(
        artsByChannel.linkedin_ads.suitability_score
      );
    } else {
      expect(mbaByChannel.linkedin_ads).toBeDefined();
    }

    // Meta Ads should score higher for visual Arts / creative open house than for Online MBA
    expect(artsByChannel.meta_ads.suitability_score).toBeGreaterThan(
      mbaByChannel.meta_ads.suitability_score
    );

    // Budget share should diverge meaningfully between the two scenarios
    expect(artsByChannel.meta_ads.budget).toBeGreaterThan(mbaByChannel.meta_ads.budget);

    // CPR assumptions should adapt by context rather than staying identical
    const mbaEmailCpr = mbaByChannel.email_marketing.cost_per_registration;
    const artsEmailCpr = artsByChannel.email_marketing.cost_per_registration;
    expect(mbaEmailCpr).not.toBe(artsEmailCpr);
    expect(mbaByChannel.meta_ads.cost_per_registration).not.toBe(
      artsByChannel.meta_ads.cost_per_registration
    );
  });

  it("produces valid paid allocations that exactly sum to budget across scenarios", () => {
    const lawDinner = makeBrief({
      event_type: "Networking Dinner",
      program: "Juris Doctor Law & Public Policy",
      title: "Executive Legal Policy Roundtable",
      audience: "Alumni and mid-career attorneys exploring public policy.",
      paid_budget: 2750,
      event_date: "2027-02-10",
    });
    const recs = generateRecommendations(lawDinner, REF_DATE);
    const paidSum = recs
      .filter((r) => r.is_paid && r.is_selected)
      .reduce((sum, r) => sum + r.budget, 0);
    expect(paidSum).toBe(2750);
  });

  it("classifies campus events as in-person and respects explicit event_modality", () => {
    const campusEventNoModality = makeBrief({
      institution_name: "IGDTUW",
      event_type: "Campus Event",
      program: "Engineering CSE & IT",
      title: "Annual AI & Robotics Campus Workshop",
      audience: "Undergraduate engineering students and tech enthusiasts.",
      paid_budget: 3000,
      event_date: "2027-02-10",
    });
    const inferredCtx = classifyEventContext(campusEventNoModality, REF_DATE);
    expect(inferredCtx.modality).toBe("in_person");

    // Explicit modality overrides text ambiguity
    const explicitHybrid = makeBrief({
      ...campusEventNoModality,
      event_modality: "hybrid",
    });
    expect(classifyEventContext(explicitHybrid, REF_DATE).modality).toBe("hybrid");

    const explicitInPerson = makeBrief({
      event_type: "Info Session",
      event_modality: "in_person",
      program: "B.Tech Computer Science",
      title: "Meet the Department",
      audience: "Prospective undergraduates and parents.",
      paid_budget: 2500,
      event_date: "2027-02-10",
    });
    const inPersonRecs = generateRecommendations(explicitInPerson, REF_DATE);
    expect(classifyEventContext(explicitInPerson, REF_DATE).modality).toBe("in_person");

    // Every channel rationale must be distinct (no repetitive shared prefix)
    const prefixes = inPersonRecs.map((r) => r.recommendation_reason.slice(0, 32));
    expect(new Set(prefixes).size).toBe(inPersonRecs.length);
  });

  it("produces meaningfully differentiated budget shares matching rationale text", () => {
    const mba = makeBrief({
      institution_name: "Connected University",
      event_type: "Webinar",
      event_modality: "online",
      program: "Online MBA",
      title: "Discover Your Future in Business",
      audience: "Working professionals interested in pursuing an MBA.",
      paid_budget: 4000,
      event_date: "2027-02-15",
    });
    const recs = generateRecommendations(mba, REF_DATE);
    const paid = recs.filter((r) => r.is_paid && r.is_selected);
    const paidSum = paid.reduce((s, r) => s + r.budget, 0);
    expect(paidSum).toBe(4000);

    const shares = paid
      .map((r) => Math.round((r.budget / paidSum) * 100))
      .sort((a, b) => b - a);
    // Avoid flat 24/23/20/18/15% distributions: top channel should command a clear lead
    expect(shares[0] - shares[shares.length - 1]).toBeGreaterThanOrEqual(15);

    // Every rationale citing "Allocated X% of paid spend" must match the real calculated share
    for (const r of paid) {
      const expectedPct = Math.round((r.budget / paidSum) * 100);
      expect(r.recommendation_reason).toContain(
        `Allocated ${expectedPct}% of paid spend`
      );
    }
  });
});
