import type { Campaign, ChannelKey } from "@/lib/types/domain";

export interface ForecastRange {
  low: number;
  expected: number;
  high: number;
}

export interface BudgetSummary {
  originalPaidBudget: number;
  selectedPaidBudget: number;
  selectedTotalBudget: number;
  budgetRemaining: number;
  budgetOverrun: number;
  isOverBudget: boolean;
  utilizationPercent: number;
  estimatedRegistrations: number;
  registrationRange: ForecastRange;
  registrationGoal: number;
  goalGap: number; // positive = shortfall, negative = surplus
  goalCoveragePercent: number;
  selectedCount: number;
  totalCount: number;
  hasOrganicWithoutEstimate: boolean;
  achievabilityLabel: "on_track" | "tight" | "shortfall" | "no_paid_budget";
}

export interface ChannelContribution {
  channel: ChannelKey;
  budgetSharePercent: number;
  registrationSharePercent: number;
  range: ForecastRange | null;
}

/**
 * Calculates estimated registrations for a single campaign.
 * Paid channels divide budget by cost_per_registration.
 * Organic channels (cost_per_registration <= 0) never divide by zero and return null.
 */
export function calculateEstimatedRegistrations(
  budget: number,
  costPerRegistration: number,
  isPaid: boolean
): number | null {
  if (!isPaid || !Number.isFinite(costPerRegistration) || costPerRegistration <= 0) {
    return null;
  }
  if (!Number.isFinite(budget) || budget <= 0) {
    return 0;
  }
  return Math.round(budget / costPerRegistration);
}

/**
 * Computes a conservative/expected/optimistic forecast band (±15%) to avoid
 * presenting illustrative estimates as exact guaranteed outcomes.
 */
export function calculateForecastRange(expected: number): ForecastRange {
  const safe = Number.isFinite(expected) ? Math.max(0, Math.round(expected)) : 0;
  if (safe === 0) return { low: 0, expected: 0, high: 0 };
  return {
    low: Math.max(0, Math.floor(safe * 0.85)),
    expected: safe,
    high: Math.ceil(safe * 1.15),
  };
}

export function calculateBudgetSummary(
  campaigns: Array<
    Pick<
      Campaign,
      "budget" | "cost_per_registration" | "is_selected" | "is_paid" | "estimated_registrations"
    >
  >,
  originalPaidBudget: number,
  registrationGoal: number
): BudgetSummary {
  const safeOriginal = Number.isFinite(originalPaidBudget)
    ? Math.max(0, originalPaidBudget)
    : 0;
  const safeGoal = Number.isFinite(registrationGoal)
    ? Math.max(1, registrationGoal)
    : 1;

  const selected = campaigns.filter((c) => c.is_selected);

  const selectedPaidBudget = selected
    .filter((c) => c.is_paid)
    .reduce((sum, c) => sum + (Number.isFinite(c.budget) ? Math.max(0, c.budget) : 0), 0);

  const selectedTotalBudget = selected.reduce(
    (sum, c) => sum + (Number.isFinite(c.budget) ? Math.max(0, c.budget) : 0),
    0
  );

  const estimatedRegistrations = selected.reduce((sum, c) => {
    const est =
      c.estimated_registrations !== null && c.estimated_registrations !== undefined
        ? c.estimated_registrations
        : calculateEstimatedRegistrations(
            c.budget,
            c.cost_per_registration,
            c.is_paid
          );
    return sum + (est !== null && Number.isFinite(est) ? est : 0);
  }, 0);

  const diff = safeOriginal - selectedPaidBudget;
  const isOverBudget = selectedPaidBudget > safeOriginal;
  const budgetRemaining = isOverBudget ? 0 : Math.round(diff * 100) / 100;
  const budgetOverrun = isOverBudget
    ? Math.round((selectedPaidBudget - safeOriginal) * 100) / 100
    : 0;

  const utilizationPercent =
    safeOriginal > 0
      ? Math.round((selectedPaidBudget / safeOriginal) * 100)
      : selectedPaidBudget > 0
        ? 100
        : 0;

  const goalCoveragePercent = Math.round((estimatedRegistrations / safeGoal) * 100);
  const goalGap = safeGoal - estimatedRegistrations;

  const hasOrganicWithoutEstimate = selected.some(
    (c) => !c.is_paid && c.estimated_registrations === null
  );

  let achievabilityLabel: BudgetSummary["achievabilityLabel"];
  if (safeOriginal === 0 && selectedPaidBudget === 0) {
    achievabilityLabel = "no_paid_budget";
  } else if (goalCoveragePercent >= 95) {
    achievabilityLabel = "on_track";
  } else if (goalCoveragePercent >= 70) {
    achievabilityLabel = "tight";
  } else {
    achievabilityLabel = "shortfall";
  }

  return {
    originalPaidBudget: safeOriginal,
    selectedPaidBudget: Math.round(selectedPaidBudget * 100) / 100,
    selectedTotalBudget: Math.round(selectedTotalBudget * 100) / 100,
    budgetRemaining,
    budgetOverrun,
    isOverBudget,
    utilizationPercent,
    estimatedRegistrations,
    registrationRange: calculateForecastRange(estimatedRegistrations),
    registrationGoal: safeGoal,
    goalGap,
    goalCoveragePercent,
    selectedCount: selected.length,
    totalCount: campaigns.length,
    hasOrganicWithoutEstimate,
    achievabilityLabel,
  };
}

export function calculateChannelContributions(
  campaigns: Array<
    Pick<
      Campaign,
      "channel" | "budget" | "cost_per_registration" | "is_selected" | "is_paid" | "estimated_registrations"
    >
  >
): Record<string, ChannelContribution> {
  const selected = campaigns.filter((c) => c.is_selected);
  const totalBudget = selected
    .filter((c) => c.is_paid)
    .reduce((sum, c) => sum + Math.max(0, Number(c.budget) || 0), 0);
  const totalRegs = selected.reduce((sum, c) => {
    const est =
      c.estimated_registrations !== null && c.estimated_registrations !== undefined
        ? c.estimated_registrations
        : calculateEstimatedRegistrations(c.budget, c.cost_per_registration, c.is_paid);
    return sum + (est !== null && Number.isFinite(est) ? est : 0);
  }, 0);

  const map: Record<string, ChannelContribution> = {};
  for (const c of campaigns) {
    const est =
      c.estimated_registrations !== null && c.estimated_registrations !== undefined
        ? c.estimated_registrations
        : calculateEstimatedRegistrations(c.budget, c.cost_per_registration, c.is_paid);

    map[c.channel] = {
      channel: c.channel,
      budgetSharePercent:
        c.is_selected && c.is_paid && totalBudget > 0
          ? Math.round((Math.max(0, Number(c.budget) || 0) / totalBudget) * 100)
          : 0,
      registrationSharePercent:
        c.is_selected && est !== null && totalRegs > 0
          ? Math.round((est / totalRegs) * 100)
          : 0,
      range: est !== null ? calculateForecastRange(est) : null,
    };
  }
  return map;
}
