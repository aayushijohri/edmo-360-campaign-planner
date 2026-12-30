import type { ChannelKey, EventBrief } from "@/lib/types/domain";
import { calculateEstimatedRegistrations } from "./budget-calculator";

export type AudienceSegment =
  | "professional_grad"
  | "undergraduate"
  | "certificate_upskill"
  | "alumni_community"
  | "international"
  | "general";

export type AcademicDiscipline =
  | "business_exec"
  | "stem_tech"
  | "healthcare_clinical"
  | "law_policy"
  | "arts_design"
  | "humanities_edu"
  | "general";

export type EventModality = "online" | "in_person" | "hybrid";

export type EventFormat =
  | "webinar"
  | "open_house_tour"
  | "panel_workshop"
  | "info_session"
  | "networking_dinner"
  | "general";

export type LeadTimeBucket = "urgent" | "standard" | "extended";

export type BudgetTier = "zero" | "low" | "medium" | "high";

export type FitLabel = "Primary" | "Strong" | "Supporting" | "Conditional";

export type EstimationModel =
  | "paid_cpr"
  | "warm_list_assumption"
  | "organic_unestimated";

export interface EventContextProfile {
  audienceSegment: AudienceSegment;
  discipline: AcademicDiscipline;
  modality: EventModality;
  eventFormat: EventFormat;
  institutionStyle: "online_global" | "research_campus" | "regional_community";
  daysUntilEvent: number | null;
  leadTimeBucket: LeadTimeBucket;
  budgetTier: BudgetTier;
  summary: string;
}

export interface ScoreFactor {
  label: string;
  points: number;
  maxPoints: number;
  note: string;
}

export interface ChannelSuitabilityInsight {
  channel: ChannelKey;
  score: number; // 0-100
  fitLabel: FitLabel;
  estimationModel: EstimationModel;
  assumptionText: string;
  factors: ScoreFactor[];
  recommendedReason: string;
}

export interface GeneratedCampaignRecommendation {
  channel: ChannelKey;
  target_audience: string;
  recommendation_reason: string;
  budget: number;
  cost_per_registration: number;
  estimated_registrations: number | null;
  is_selected: boolean;
  is_paid: boolean;
  suitability_score: number;
  fit_label: FitLabel;
  estimation_model: EstimationModel;
  assumption_text: string;
  score_factors: ScoreFactor[];
}

export interface CampaignPlanAnalysis {
  context: EventContextProfile;
  insightsByChannel: Partial<Record<ChannelKey, ChannelSuitabilityInsight>>;
  goalGapAdvice: string;
  disclaimer: string;
}

function normalize(text: string): string {
  return text.toLowerCase().trim();
}

export function computeDaysUntilEvent(
  eventDate: string,
  referenceDate: Date = new Date()
): number | null {
  if (!eventDate) return null;
  const target = new Date(`${eventDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

export function classifyEventContext(
  brief: Pick<
    EventBrief,
    "institution_name" | "event_type" | "event_modality" | "program" | "title" | "audience" | "event_date" | "paid_budget"
  >,
  referenceDate: Date = new Date()
): EventContextProfile {
  const combined = normalize(`${brief.program} ${brief.audience} ${brief.title}`);
  const typeText = normalize(`${brief.event_type} ${brief.title} ${brief.program}`);
  const instText = normalize(brief.institution_name ?? "");

  // 1. Academic discipline classification
  let discipline: AcademicDiscipline = "general";
  if (/\b(mba|business|finance|management|accounting|marketing|executive|economics|emba)\b/.test(combined)) {
    discipline = "business_exec";
  } else if (/\b(computer|data science|ai|artificial intelligence|cyber|engineering|robotics|analytics|software|stem|physics|math|informatics)\b/.test(combined)) {
    discipline = "stem_tech";
  } else if (/\b(nurs|rn|bsn|msn|health|medical|clinical|pharmacy|public health|mph|physician|md|therapy|dent)\b/.test(combined)) {
    discipline = "healthcare_clinical";
  } else if (/\b(law|jd|llm|legal|policy|mpa|governance|public affairs|paralegal)\b/.test(combined)) {
    discipline = "law_policy";
  } else if (/\b(art|design|mfa|bfa|architecture|music|film|media|theatre|creative|fashion|ux)\b/.test(combined)) {
    discipline = "arts_design";
  } else if (/\b(education|teaching|m\.ed|psychology|counseling|humanities|history|literature|sociology)\b/.test(combined)) {
    discipline = "humanities_edu";
  }

  // 2. Audience segment classification
  let audienceSegment: AudienceSegment = "general";
  if (/\b(international|global|overseas|abroad|f-1|visa|worldwide)\b/.test(combined)) {
    audienceSegment = "international";
  } else if (/\b(alumni|community|past graduate|former student|mentor)\b/.test(combined)) {
    audienceSegment = "alumni_community";
  } else if (
    /\b(undergrad|undergraduate|bachelor|b\.s\.|b\.a\.|bfa|high school|freshman|first-year|parent|parents|transfer|teen)\b/.test(
      combined
    )
  ) {
    audienceSegment = "undergraduate";
  } else if (
    /\b(mba|emba|executive|working professional|working professionals|manager|leadership|masters?|m\.s\.|mfa|mph|llm|jd|phd|doctoral|graduate|clinician|attorney|lawyer|engineer|practitioner)\b/.test(
      combined
    )
  ) {
    audienceSegment = "professional_grad";
  } else if (
    /\b(certificate|bootcamp|upskill|reskill|career switch|early-career|continuing ed|diploma|short course)\b/.test(
      combined
    )
  ) {
    audienceSegment = "certificate_upskill";
  }

  // 3. Modality classification (explicit brief.event_modality takes priority)
  let modality: EventModality = "online";
  if (
    brief.event_modality === "online" ||
    brief.event_modality === "in_person" ||
    brief.event_modality === "hybrid"
  ) {
    modality = brief.event_modality;
  } else {
    const hasHybrid = /\b(hybrid|hyflex|in-person and online|both virtual|simultaneous livestream)\b/.test(
      typeText
    );
    const hasInPerson = /\b(in-person|in person|on-campus|on campus|campus tour|campus event|campus workshop|open house|campus visit|preview day|dinner|reception|meetup|fair|audition|portfolio night|showcase|workshop|hackathon|seminar|symposium|lab)\b/.test(
      typeText
    );
    const hasOnline = /\b(webinar|virtual|online|livestream|zoom|remote|digital session)\b/.test(
      typeText
    );

    if (hasHybrid || (hasInPerson && hasOnline)) {
      modality = "hybrid";
    } else if (hasInPerson) {
      modality = "in_person";
    } else {
      modality = "online";
    }
  }

  // 4. Event format classification
  let eventFormat: EventFormat = "general";
  if (/\b(webinar|virtual|livestream|remote)\b/.test(typeText)) {
    eventFormat = "webinar";
  } else if (/\b(open house|campus tour|visit|preview day|portfolio night|showcase)\b/.test(typeText)) {
    eventFormat = "open_house_tour";
  } else if (/\b(dinner|reception|networking|roundtable|fireside|meetup)\b/.test(typeText)) {
    eventFormat = "networking_dinner";
  } else if (/\b(panel|workshop|seminar|bootcamp|symposium)\b/.test(typeText)) {
    eventFormat = "panel_workshop";
  } else if (/\b(info session|information session|q&a|admissions chat)\b/.test(typeText)) {
    eventFormat = "info_session";
  }

  // 5. Institution style framing
  let institutionStyle: EventContextProfile["institutionStyle"] = "research_campus";
  if (/\b(global|online|virtual|digital|world|open university|extension|connected)\b/.test(instText)) {
    institutionStyle = "online_global";
  } else if (/\b(community|regional|metro|city|civic|polytechnic|technical|local|college)\b/.test(instText)) {
    institutionStyle = "regional_community";
  }

  // 6. Lead time & budget tier
  const daysUntilEvent = computeDaysUntilEvent(brief.event_date, referenceDate);
  let leadTimeBucket: LeadTimeBucket = "standard";
  if (daysUntilEvent !== null && daysUntilEvent <= 14) {
    leadTimeBucket = "urgent";
  } else if (daysUntilEvent !== null && daysUntilEvent > 45) {
    leadTimeBucket = "extended";
  }

  const budget = Math.max(0, Number(brief.paid_budget) || 0);
  let budgetTier: BudgetTier = "medium";
  if (budget === 0) budgetTier = "zero";
  else if (budget < 1000) budgetTier = "low";
  else if (budget >= 3500) budgetTier = "high";

  const disciplineLabel: Record<AcademicDiscipline, string> = {
    business_exec: "Business & Exec",
    stem_tech: "STEM & Tech",
    healthcare_clinical: "Healthcare & Clinical",
    law_policy: "Law & Policy",
    arts_design: "Arts & Design",
    humanities_edu: "Humanities & Edu",
    general: "General Academics",
  };
  const modalityLabel: Record<EventModality, string> = {
    online: "Online",
    in_person: "In-person",
    hybrid: "Hybrid",
  };

  const leadLabel =
    daysUntilEvent === null
      ? "Flexible lead time"
      : daysUntilEvent < 0
        ? `Past date (${Math.abs(daysUntilEvent)}d ago)`
        : daysUntilEvent === 0
          ? "Today"
          : `${daysUntilEvent}d lead (${leadTimeBucket})`;

  return {
    audienceSegment,
    discipline,
    modality,
    eventFormat,
    institutionStyle,
    daysUntilEvent,
    leadTimeBucket,
    budgetTier,
    summary: `${modalityLabel[modality]} · ${disciplineLabel[discipline]} · ${leadLabel} · ${budgetTier.toUpperCase()} budget`,
  };
}

function toFitLabel(score: number): FitLabel {
  if (score >= 82) return "Primary";
  if (score >= 66) return "Strong";
  if (score >= 50) return "Supporting";
  return "Conditional";
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function estimatePlanningCpr(
  channel: ChannelKey,
  ctx: EventContextProfile
): { cpr: number; model: EstimationModel; assumption: string } {
  if (channel === "organic_marketing") {
    return {
      cpr: 0,
      model: "organic_unestimated",
      assumption:
        "Zero paid media spend. Organic registrations depend on follower reach and faculty/alumni sharing, so no paid CPR is assumed.",
    };
  }

  if (channel === "email_marketing") {
    let base = 5;
    if (ctx.modality === "in_person") base = 8;
    else if (ctx.modality === "hybrid") base = 6;
    if (ctx.audienceSegment === "international") base = 7;
    if (ctx.audienceSegment === "alumni_community") base = 4;
    return {
      cpr: base,
      model: "warm_list_assumption",
      assumption: `Assumes ~$${base}/registration equivalent cost for segmented email outreach to opted-in contacts (not cold ad bidding).`,
    };
  }

  const basePaid: Record<Exclude<ChannelKey, "organic_marketing" | "email_marketing">, number> = {
    meta_ads: 12,
    google_search: 20,
    linkedin_ads: 26,
    retargeting: 10,
  };

  let cpr = basePaid[channel];

  // Discipline competitiveness
  if (ctx.discipline === "business_exec" && channel === "google_search") cpr += 4;
  if (ctx.discipline === "law_policy" && channel === "google_search") cpr += 5;
  if (ctx.discipline === "healthcare_clinical" && channel === "linkedin_ads") cpr -= 2;
  if (ctx.discipline === "arts_design" && channel === "meta_ads") cpr -= 3;
  if (ctx.discipline === "stem_tech" && channel === "google_search") cpr += 2;

  // Audience adjustments
  if (ctx.audienceSegment === "undergraduate" && channel === "meta_ads") cpr -= 2;
  if (ctx.audienceSegment === "undergraduate" && channel === "linkedin_ads") cpr += 12;
  if (ctx.audienceSegment === "professional_grad" && channel === "linkedin_ads") cpr -= 3;
  if (ctx.audienceSegment === "international" && channel === "meta_ads") cpr -= 2;
  if (ctx.audienceSegment === "international" && channel === "google_search") cpr += 3;

  // Modality friction (in-person events require higher commitment than webinars)
  if (ctx.modality === "in_person") cpr += 4;
  if (ctx.modality === "hybrid") cpr += 2;
  if (ctx.modality === "online" && channel === "retargeting") cpr -= 1;

  // Lead-time urgency pressure
  if (ctx.leadTimeBucket === "urgent") cpr += 2;
  if (ctx.leadTimeBucket === "extended" && channel === "google_search") cpr -= 2;

  const finalCpr = Math.max(5, Math.round(cpr));
  return {
    cpr: finalCpr,
    model: "paid_cpr",
    assumption: `Illustrative planning assumption of ~$${finalCpr}/registration (${ctx.modality.replace("_", " ")} · ${ctx.discipline.replace("_", " ")} · ${ctx.leadTimeBucket} lead time).`,
  };
}

function scoreChannel(
  channel: ChannelKey,
  brief: EventBrief,
  ctx: EventContextProfile
): ChannelSuitabilityInsight {
  const { model, assumption } = estimatePlanningCpr(channel, ctx);

  let audiencePts = 18;
  let audienceNote = "General prospective student reach.";
  let formatPts = 12;
  let formatNote = "Adequate fit for this event format.";
  let intentPts = 10;
  let intentNote = "Moderate prospective student intent.";
  let leadPts = 9;
  let leadNote = "Standard campaign ramp-up.";
  let effPts = 6;
  let effNote = "Balanced cost efficiency.";

  switch (channel) {
    case "linkedin_ads": {
      if (ctx.audienceSegment === "professional_grad") audiencePts = 33;
      else if (ctx.audienceSegment === "certificate_upskill") audiencePts = 28;
      else if (ctx.audienceSegment === "international") audiencePts = 24;
      else if (ctx.audienceSegment === "alumni_community") audiencePts = 19;
      else if (ctx.audienceSegment === "undergraduate") audiencePts = 5;
      else audiencePts = 17;

      if (ctx.discipline === "business_exec" || ctx.discipline === "law_policy") audiencePts = Math.min(35, audiencePts + 2);
      if (ctx.discipline === "arts_design") audiencePts = Math.max(4, audiencePts - 6);
      if (ctx.discipline === "healthcare_clinical") audiencePts = Math.min(35, audiencePts + 1);

      audienceNote =
        ctx.audienceSegment === "undergraduate"
          ? "Minimal reach among high school applicants and parents."
          : `Strong targeting by role, industry, and degree for ${ctx.discipline.replace("_", " ")} prospects.`;

      formatPts =
        ctx.eventFormat === "networking_dinner" ? 19 :
        ctx.modality === "online" ? 17 :
        ctx.modality === "hybrid" ? 15 : 9;
      formatNote =
        ctx.eventFormat === "networking_dinner"
          ? "Ideal for curated executive and alumni in-person gatherings."
          : ctx.modality === "in_person"
            ? "Narrower geo-density for local campus events."
            : "Strong fit for virtual career-oriented sessions.";

      intentPts = ctx.discipline === "business_exec" || ctx.discipline === "law_policy" ? 17 : 13;
      intentNote = "High lead qualification and employer-sponsored relevance.";
      leadPts = ctx.leadTimeBucket === "urgent" ? 7 : ctx.leadTimeBucket === "extended" ? 14 : 11;
      leadNote = ctx.leadTimeBucket === "urgent" ? "Premium CPCs need more runway to optimize." : "Consistent B2B lead pacing.";
      effPts = ctx.budgetTier === "high" ? 9 : ctx.budgetTier === "medium" ? 6 : 2;
      effNote = ctx.budgetTier === "low" ? "High CPCs risk exhausting small budgets quickly." : "Best efficiency at mid-to-high budgets.";
      break;
    }

    case "google_search": {
      if (ctx.audienceSegment === "international") audiencePts = 33;
      else if (ctx.discipline === "law_policy" || ctx.discipline === "healthcare_clinical") audiencePts = 32;
      else if (ctx.discipline === "stem_tech" || ctx.discipline === "business_exec") audiencePts = 30;
      else if (ctx.audienceSegment === "alumni_community") audiencePts = 10;
      else if (ctx.discipline === "arts_design") audiencePts = 21;
      else audiencePts = 25;

      audienceNote =
        ctx.audienceSegment === "alumni_community"
          ? "Alumni rarely discover community panels via cold search."
          : `Captures high-intent searches for ${brief.program} admissions and events.`;

      formatPts =
        ctx.eventFormat === "info_session" || ctx.eventFormat === "webinar" ? 18 :
        ctx.modality === "hybrid" ? 16 :
        ctx.eventFormat === "open_house_tour" ? 13 :
        ctx.eventFormat === "networking_dinner" ? 8 : 14;
      formatNote =
        ctx.eventFormat === "networking_dinner"
          ? "Lower search volume for invite-only or networking formats."
          : "Strong capture when candidates compare programs and deadlines.";

      intentPts = ctx.audienceSegment === "alumni_community" ? 7 : ctx.institutionStyle === "online_global" ? 20 : 18;
      intentNote =
        ctx.institutionStyle === "online_global"
          ? "Core acquisition channel for online/global degree researchers."
          : "Explicit bottom-funnel query intent.";
      leadPts = ctx.leadTimeBucket === "extended" ? 15 : ctx.leadTimeBucket === "standard" ? 12 : 9;
      leadNote = "Benefits from sustained keyword learning over time.";
      effPts = ctx.budgetTier === "high" ? 9 : ctx.budgetTier === "medium" ? 7 : 3;
      effNote = ctx.budgetTier === "low" ? "Small budget limits non-brand keyword coverage." : "Scalable intent-based conversion.";
      break;
    }

    case "meta_ads": {
      if (ctx.discipline === "arts_design") audiencePts = 34;
      else if (ctx.audienceSegment === "undergraduate") audiencePts = 33;
      else if (ctx.audienceSegment === "international") audiencePts = 31;
      else if (ctx.discipline === "healthcare_clinical") audiencePts = 24;
      else if (ctx.discipline === "law_policy") audiencePts = 17;
      else if (ctx.audienceSegment === "alumni_community") audiencePts = 20;
      else audiencePts = 26;

      audienceNote =
        ctx.discipline === "arts_design"
          ? "Visual portfolio and studio showcases excel on Instagram/Facebook."
          : ctx.audienceSegment === "undergraduate"
            ? "Top discovery channel for high school students and parents."
            : "Broad lookalike and geo-targeted discovery reach.";

      formatPts =
        ctx.modality === "in_person" && ctx.eventFormat === "open_house_tour" ? 20 :
        ctx.modality === "hybrid" ? 17 :
        ctx.eventFormat === "networking_dinner" ? 11 : 15;
      formatNote =
        ctx.eventFormat === "open_house_tour"
          ? "Strong local radius targeting for campus open houses and tours."
          : "Visual storytelling drives upper-funnel RSVP volume.";

      intentPts = ctx.discipline === "arts_design" ? 15 : 11;
      intentNote = "Discovery-first traffic; strongest paired with retargeting.";
      leadPts = ctx.leadTimeBucket === "urgent" ? 14 : ctx.leadTimeBucket === "standard" ? 12 : 11;
      leadNote = "Fast impression ramp for time-sensitive promos.";
      effPts = ctx.budgetTier === "low" || ctx.budgetTier === "medium" ? 9 : 8;
      effNote = "Strong reach efficiency across small and mid budgets.";
      break;
    }

    case "retargeting": {
      if (ctx.institutionStyle === "online_global") audiencePts = 29;
      else if (ctx.budgetTier === "high") audiencePts = 26;
      else if (ctx.budgetTier === "low" || ctx.budgetTier === "zero") audiencePts = 12;
      else audiencePts = 20;

      if (ctx.eventFormat === "networking_dinner") audiencePts = Math.max(8, audiencePts - 8);
      if (ctx.audienceSegment === "alumni_community") audiencePts = Math.max(8, audiencePts - 8);

      audienceNote =
        ctx.budgetTier === "low"
          ? "Conditional: small paid reach may not populate a large remarketing pool."
          : ctx.institutionStyle === "online_global"
            ? "High website inquiry traffic creates a deep remarketing audience."
            : "Re-engages prior program-page visitors and incomplete registrants.";

      formatPts =
        ctx.modality === "online" ? 18 :
        ctx.modality === "hybrid" ? 15 : 12;
      formatNote =
        ctx.modality === "online"
          ? "One-click reminder ads convert well for virtual events."
          : "Best for last-week reminders to local page visitors.";

      intentPts = ctx.budgetTier === "low" ? 12 : 18;
      intentNote = "Warm site visitors with demonstrated program interest.";
      leadPts = ctx.leadTimeBucket === "urgent" ? 15 : ctx.leadTimeBucket === "standard" ? 11 : 8;
      leadNote = ctx.leadTimeBucket === "urgent" ? "Peak conversion lift inside the final 14 days." : "Primary role ramps up closer to event date.";
      effPts = ctx.budgetTier === "high" ? 9 : ctx.budgetTier === "medium" ? 7 : 4;
      effNote = "Efficient only once top-of-funnel traffic exists.";
      break;
    }

    case "email_marketing": {
      if (ctx.audienceSegment === "alumni_community") audiencePts = 35;
      else if (ctx.institutionStyle === "regional_community") audiencePts = 31;
      else if (ctx.audienceSegment === "international") audiencePts = 22;
      else if (ctx.audienceSegment === "undergraduate") audiencePts = 25;
      else audiencePts = 27;

      if (ctx.eventFormat === "networking_dinner") audiencePts = Math.min(35, audiencePts + 4);

      audienceNote =
        ctx.audienceSegment === "alumni_community"
          ? "Owned alumni CRM list is the highest-converting direct channel."
          : ctx.audienceSegment === "international"
            ? "Effective only for previously captured international inquiries."
            : "Direct reach to opted-in CRM leads and past attendees.";

      formatPts =
        ctx.eventFormat === "networking_dinner" ? 20 :
        ctx.modality === "in_person" ? 17 :
        ctx.modality === "online" ? 16 : 15;
      formatNote = "Calendar invites, reminders, and direct RSVP links perform reliably.";

      intentPts = ctx.audienceSegment === "alumni_community" ? 20 : 15;
      intentNote = "Warm audience with existing university familiarity.";
      leadPts = ctx.leadTimeBucket === "urgent" ? 15 : ctx.leadTimeBucket === "standard" ? 12 : 9;
      leadNote = ctx.leadTimeBucket === "urgent" ? "Fastest turnaround channel for tight deadlines." : "Supports steady reminder cadences.";
      effPts = 9;
      effNote = "Low incremental send cost relative to cold paid media.";
      break;
    }

    case "organic_marketing": {
      if (ctx.audienceSegment === "alumni_community") audiencePts = 34;
      else if (ctx.discipline === "arts_design") audiencePts = 32;
      else if (ctx.institutionStyle === "regional_community") audiencePts = 28;
      else if (ctx.audienceSegment === "international") audiencePts = 16;
      else if (ctx.discipline === "law_policy") audiencePts = 18;
      else audiencePts = 22;

      audienceNote =
        ctx.discipline === "arts_design"
          ? "Student portfolios, studio clips, and faculty shares thrive organically."
          : ctx.audienceSegment === "alumni_community"
            ? "Community peer sharing drives organic trust and referrals."
            : "Amplifies reach via faculty, student clubs, and university feeds.";

      formatPts =
        ctx.eventFormat === "open_house_tour" || ctx.eventFormat === "panel_workshop" ? 19 :
        ctx.modality === "in_person" ? 17 :
        ctx.modality === "hybrid" ? 15 : 12;
      formatNote =
        ctx.modality === "in_person"
          ? "Campus energy and photos translate naturally to organic posts."
          : "Supports credibility alongside paid acquisition.";

      intentPts = ctx.audienceSegment === "alumni_community" ? 16 : 10;
      intentNote = "Relationship-driven awareness rather than cold capture.";
      leadPts = ctx.leadTimeBucket === "extended" ? 15 : ctx.leadTimeBucket === "standard" ? 11 : 7;
      leadNote = ctx.leadTimeBucket === "urgent" ? "Limited compounding time with short notice." : "Compounds best across multi-week shares.";
      effPts = 10;
      effNote = "Zero paid media spend required.";
      break;
    }
  }

  const factors: ScoreFactor[] = [
    { label: "Audience & Discipline", points: audiencePts, maxPoints: 35, note: audienceNote },
    { label: "Modality & Format", points: formatPts, maxPoints: 20, note: formatNote },
    { label: "Buyer Intent", points: intentPts, maxPoints: 20, note: intentNote },
    { label: "Lead Time", points: leadPts, maxPoints: 15, note: leadNote },
    { label: "Budget Efficiency", points: effPts, maxPoints: 10, note: effNote },
  ];

  const score = clampScore(factors.reduce((sum, f) => sum + f.points, 0));
  const fitLabel = toFitLabel(score);

  const recommendedReason = buildChannelRationale(channel, brief, ctx, score);

  return {
    channel,
    score,
    fitLabel,
    estimationModel: model,
    assumptionText: assumption,
    factors,
    recommendedReason,
  };
}

function buildChannelRationale(
  channel: ChannelKey,
  brief: EventBrief,
  ctx: EventContextProfile,
  score: number
): string {
  const shortAudience = brief.audience.replace(/\.$/, "").trim();
  const urgentPhrase =
    ctx.leadTimeBucket === "urgent" && ctx.daysUntilEvent !== null && ctx.daysUntilEvent >= 0
      ? ` With ${ctx.daysUntilEvent} day(s) remaining, immediate delivery matters.`
      : "";
  const extendedPhrase =
    ctx.leadTimeBucket === "extended"
      ? " Longer runway leaves room for creative testing and pacing."
      : "";
  const modalityWord =
    ctx.modality === "in_person"
      ? "on-campus"
      : ctx.modality === "hybrid"
        ? "hybrid"
        : "virtual";

  switch (channel) {
    case "google_search":
      return `Captures high-intent prospective students actively searching for ${brief.program} options before they commit to an event. Ideal for converting ready-to-register queries into ${modalityWord} sign-ups (${score}/100 fit).${urgentPhrase}${extendedPhrase}`;

    case "meta_ads":
      return `Builds visual discovery and broad local/interest reach across Instagram and Facebook—especially effective for drawing ${shortAudience} into an ${modalityWord} ${brief.event_type.toLowerCase()} with engaging event creative (${score}/100 fit).${urgentPhrase}`;

    case "linkedin_ads":
      return ctx.audienceSegment === "undergraduate"
        ? `Secondary channel for ${brief.institution_name}: LinkedIn skews heavily toward working adults, so reserve spend here only for parents, counselors, or career-minded transfers rather than core high-school reach (${score}/100 fit).`
        : `Targets professionals by job title, industry, and seniority—directly aligning ${brief.program} career outcomes with ${shortAudience} without wasting impressions outside the decision-maker pool (${score}/100 fit).${extendedPhrase}`;

    case "retargeting":
      return `Re-engages warm visitors who already browsed ${brief.institution_name} pages or started registering for "${brief.title}" without finishing, lowering acquisition friction via reminder messaging (${score}/100 fit).${urgentPhrase}`;

    case "email_marketing":
      return ctx.leadTimeBucket === "urgent"
        ? `Fastest-converting lever on a tight clock: reaches opted-in CRM inquiries and past attendees for ${brief.program} within hours, outperforming cold ads when only ${ctx.daysUntilEvent ?? "a few"} day(s) remain (${score}/100 fit).`
        : `Nurtures opted-in ${brief.institution_name} inquiries and warm leads with direct save-the-date reminders and agenda highlights, keeping incremental cost low for ${modalityWord} attendance (${score}/100 fit).`;

    case "organic_marketing":
      return ctx.modality === "in_person"
        ? `Zero-spend community amplification through faculty, student clubs, and campus channels—turning on-campus energy and peer sharing into trusted referrals for ${brief.event_type.toLowerCase()} (${score}/100 fit).`
        : `Adds zero-spend credibility via ${brief.institution_name} social feeds, alumni shares, and faculty networks to reinforce paid campaigns without consuming media budget (${score}/100 fit).`;
  }
}

function audienceDescriptionFor(channel: ChannelKey, brief: EventBrief): string {
  const cleanAudience = brief.audience.replace(/\.$/, "");
  switch (channel) {
    case "meta_ads":
      return `${cleanAudience} — interest, behavioral, and lookalike segments across Instagram & Facebook.`;
    case "google_search":
      return `Active searchers comparing ${brief.program} programs and upcoming ${brief.event_type.toLowerCase()} dates.`;
    case "linkedin_ads":
      return `Career-focused professionals filtered by job title, seniority, and education level aligned with ${brief.program}.`;
    case "retargeting":
      return `Prior ${brief.institution_name} ${brief.program} page visitors and incomplete event registrants.`;
    case "email_marketing":
      return `Opted-in inquiry lists, CRM leads, and past attendees interested in ${brief.program}.`;
    case "organic_marketing":
      return `Alumni networks, faculty communities, student organizations, and ${brief.institution_name} followers.`;
  }
}

export function generateRecommendations(
  brief: EventBrief,
  referenceDate: Date = new Date()
): GeneratedCampaignRecommendation[] {
  const ctx = classifyEventContext(brief, referenceDate);
  const paidBudget = Math.max(0, Number(brief.paid_budget) || 0);

  const allChannels: ChannelKey[] = [
    "meta_ads",
    "google_search",
    "linkedin_ads",
    "retargeting",
    "email_marketing",
    "organic_marketing",
  ];

  const scored = allChannels
    .map((channel) => ({
      channel,
      insight: scoreChannel(channel, brief, ctx),
      cprInfo: estimatePlanningCpr(channel, ctx),
    }))
    .sort((a, b) => b.insight.score - a.insight.score);

  let chosen = scored;
  if (ctx.budgetTier === "zero") {
    const organic = scored.find((item) => item.channel === "organic_marketing");
    const others = scored
      .filter((item) => item.channel !== "organic_marketing")
      .slice(0, organic ? 3 : 4);
    chosen = organic ? [organic, ...others] : others;
  } else if (ctx.budgetTier === "low") {
    chosen = scored.slice(0, 4);
  } else if (ctx.audienceSegment === "undergraduate" && ctx.budgetTier !== "high") {
    chosen = scored.filter((item) => item.channel !== "linkedin_ads");
  } else if (ctx.audienceSegment === "alumni_community" && ctx.budgetTier !== "high") {
    chosen = scored.filter((item) => item.channel !== "google_search");
  } else if (ctx.budgetTier === "high" || brief.registration_goal >= 300) {
    chosen = scored.slice(0, 6);
  } else {
    chosen = scored.slice(0, 5);
  }

  if (chosen.length < 4) chosen = scored.slice(0, 4);
  if (chosen.length > 6) chosen = chosen.slice(0, 6);

  const isPaidChannel = (ch: ChannelKey) => ch !== "organic_marketing";
  const selectedForAllocation = chosen.map((item) => ({
    ...item,
    isPaid: isPaidChannel(item.channel),
    isSelected:
      ctx.budgetTier === "zero" ? item.channel === "organic_marketing" : true,
  }));

  const activePaid = selectedForAllocation.filter((x) => x.isPaid && x.isSelected);
  const minPaidScore =
    activePaid.length > 0
      ? Math.min(...activePaid.map((x) => x.insight.score))
      : 0;
  // Margin-over-baseline weighting amplifies genuine suitability gaps instead of
  // flattening every channel into near-equal 24/23/20/18/15% bands.
  const weightBaseline = Math.max(0, minPaidScore - 12);
  const paidWeight = (score: number) =>
    Math.pow(Math.max(4, score - weightBaseline), 2);
  const weightSum = activePaid.reduce(
    (sum, x) => sum + paidWeight(x.insight.score),
    0
  );

  const allocatedByChannel = new Map<ChannelKey, number>();
  let allocatedTotal = 0;

  if (paidBudget > 0 && activePaid.length > 0 && weightSum > 0) {
    for (const item of activePaid) {
      const share = paidWeight(item.insight.score) / weightSum;
      const raw = Math.floor((paidBudget * share) / 25) * 25;
      allocatedByChannel.set(item.channel, raw);
      allocatedTotal += raw;
    }

    const remainder = Math.round((paidBudget - allocatedTotal) * 100) / 100;
    if (remainder > 0) {
      const top = [...activePaid].sort(
        (a, b) => b.insight.score - a.insight.score
      )[0];
      allocatedByChannel.set(
        top.channel,
        (allocatedByChannel.get(top.channel) ?? 0) + remainder
      );
    }
  }

  return selectedForAllocation.map((item) => {
    const budget = item.isPaid ? allocatedByChannel.get(item.channel) ?? 0 : 0;
    const est =
      item.isSelected && item.isPaid
        ? calculateEstimatedRegistrations(budget, item.cprInfo.cpr, true)
        : item.isPaid
          ? 0
          : null;

    const sharePercent =
      paidBudget > 0 && item.isSelected && item.isPaid
        ? Math.round((budget / paidBudget) * 100)
        : 0;

    const allocationNote =
      ctx.budgetTier === "zero" && item.isPaid
        ? " Unselected because paid budget is $0 — enable if funding is approved."
        : item.isPaid && item.isSelected && paidBudget > 0
          ? ` Allocated ${sharePercent}% of paid spend ($${budget.toLocaleString()}) from its ${item.insight.score}/100 suitability score.`
          : !item.isPaid
            ? " Requires $0 paid spend and runs alongside paid channels."
            : "";

    return {
      channel: item.channel,
      target_audience: audienceDescriptionFor(item.channel, brief),
      recommendation_reason: `${item.insight.recommendedReason}${allocationNote}`,
      budget,
      cost_per_registration: item.cprInfo.cpr,
      estimated_registrations: est,
      is_selected: item.isSelected,
      is_paid: item.isPaid,
      suitability_score: item.insight.score,
      fit_label: item.insight.fitLabel,
      estimation_model: item.cprInfo.model,
      assumption_text: item.cprInfo.assumption,
      score_factors: item.insight.factors,
    };
  });
}

export function analyzeCampaignPlan(
  brief: EventBrief,
  channels: ChannelKey[],
  estimatedRegistrations: number,
  referenceDate: Date = new Date()
): CampaignPlanAnalysis {
  const context = classifyEventContext(brief, referenceDate);
  const insightsByChannel: Partial<Record<ChannelKey, ChannelSuitabilityInsight>> = {};

  for (const ch of channels) {
    insightsByChannel[ch] = scoreChannel(ch, brief, context);
  }

  const goal = Math.max(1, Number(brief.registration_goal) || 1);
  const paidBudget = Math.max(0, Number(brief.paid_budget) || 0);
  const gap = goal - estimatedRegistrations;

  let goalGapAdvice = "";
  if (paidBudget === 0) {
    goalGapAdvice =
      "Paid budget is $0. Reaching your registration goal relies entirely on organic reach, faculty/alumni sharing, and existing opted-in contacts.";
  } else if (gap <= 0) {
    goalGapAdvice = `Current paid allocation is forecast to meet or exceed the goal of ${goal.toLocaleString()} registrations (planning estimate, not guaranteed).`;
  } else {
    const pct = Math.round((estimatedRegistrations / goal) * 100);
    goalGapAdvice = `Forecast covers ${pct}% of your ${goal.toLocaleString()} goal (${gap.toLocaleString()} shortfall). Consider reallocating toward lower-CPR channels (Email, Retargeting, Meta), boosting organic distribution, or increasing paid budget.`;
  }

  return {
    context,
    insightsByChannel,
    goalGapAdvice,
    disclaimer:
      "All CPR values, scores, and registration ranges are transparent planning assumptions — not live ad-platform benchmarks or guaranteed outcomes.",
  };
}
