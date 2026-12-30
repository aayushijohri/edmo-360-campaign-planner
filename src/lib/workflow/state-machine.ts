import type {
  Asset,
  Campaign,
  EventBrief,
  EventBriefStatus,
} from "@/lib/types/domain";
import { validateAssetRecord } from "@/lib/validation/asset-validation-service";
import { calculateBudgetSummary } from "@/lib/campaigns/budget-calculator";

export interface EligibilityCheckResult {
  eligible: boolean;
  reasons: string[];
  details: {
    planApproved: boolean;
    selectedCampaignCount: number;
    requiredAssetCount: number;
    approvedAssetCount: number;
    pendingAssets: Array<{ id: string; title: string; status: string }>;
    invalidAssets: Array<{ id: string; title: string; errors: string[] }>;
    missingAssetDescriptions: string[];
    alreadyLaunched: boolean;
    isOverBudget: boolean;
  };
}

export function canGenerateAssets(status: EventBriefStatus): boolean {
  return [
    "plan_approved",
    "assets_in_review",
    "ready_to_launch",
    "launched",
  ].includes(status);
}

export function canApproveAssets(status: EventBriefStatus): boolean {
  return ["plan_approved", "assets_in_review", "ready_to_launch"].includes(
    status
  );
}

export function evaluateCampaignPlanApproval(
  brief: EventBrief,
  campaigns: Campaign[]
): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (brief.status === "launched") {
    reasons.push("This campaign has already been launched.");
    return { eligible: false, reasons };
  }

  const selected = campaigns.filter((c) => c.is_selected);
  if (selected.length === 0) {
    reasons.push("Select at least one campaign channel before approving.");
  }

  for (const c of selected) {
    if (!Number.isFinite(c.budget) || c.budget < 0) {
      reasons.push(`Channel ${c.channel} has an invalid budget.`);
    }
    if (!c.target_audience?.trim() || !c.recommendation_reason?.trim()) {
      reasons.push(
        `Channel ${c.channel} is missing target audience or recommendation rationale.`
      );
    }
  }

  const summary = calculateBudgetSummary(
    campaigns,
    brief.paid_budget,
    brief.registration_goal
  );

  if (summary.isOverBudget) {
    reasons.push(
      `Selected paid budget ($${summary.selectedPaidBudget.toLocaleString()}) exceeds the brief budget ($${summary.originalPaidBudget.toLocaleString()}) by $${summary.budgetOverrun.toLocaleString()}.`
    );
  }

  return { eligible: reasons.length === 0, reasons };
}

export function getRequiredAssets(
  campaigns: Campaign[],
  assets: Asset[]
): Asset[] {
  const selectedCampaigns = campaigns.filter((c) => c.is_selected);
  const requiredAssets: Asset[] = [];

  for (const campaign of selectedCampaigns) {
    const ad = assets.find(
      (a) =>
        a.asset_type === "advertisement" &&
        (a.campaign_id === campaign.id || a.channel === campaign.channel)
    );
    if (ad) requiredAssets.push(ad);
  }

  const landingPage = assets.find((a) => a.asset_type === "landing_page");
  if (landingPage) requiredAssets.push(landingPage);

  const registrationForm = assets.find((a) => a.asset_type === "registration_form");
  if (registrationForm) requiredAssets.push(registrationForm);

  return requiredAssets;
}

export function getRequiredAssetIds(
  campaigns: Campaign[],
  assets: Asset[]
): string[] {
  return getRequiredAssets(campaigns, assets).map((a) => a.id);
}

export function evaluateLaunchEligibility(
  brief: EventBrief,
  campaigns: Campaign[],
  assets: Asset[]
): EligibilityCheckResult {
  const reasons: string[] = [];
  const alreadyLaunched = brief.status === "launched";
  const planApproved = canGenerateAssets(brief.status);

  if (alreadyLaunched) {
    reasons.push("This campaign has already been launched.");
  }
  if (!planApproved) {
    reasons.push("Campaign plan must be approved before launching.");
  }

  const selectedCampaigns = campaigns.filter((c) => c.is_selected);
  if (selectedCampaigns.length === 0) {
    reasons.push("No campaign channels are selected.");
  }

  const summary = calculateBudgetSummary(
    campaigns,
    brief.paid_budget,
    brief.registration_goal
  );
  if (summary.isOverBudget) {
    reasons.push(
      `Selected paid budget exceeds event brief budget by $${summary.budgetOverrun.toLocaleString()}.`
    );
  }

  const missingAssetDescriptions: string[] = [];

  // Every selected channel must have an advertisement asset
  for (const campaign of selectedCampaigns) {
    const adAsset = assets.find(
      (a) =>
        a.asset_type === "advertisement" &&
        (a.campaign_id === campaign.id || a.channel === campaign.channel)
    );
    if (!adAsset) {
      missingAssetDescriptions.push(
        `Missing advertisement asset for channel: ${campaign.channel}`
      );
    }
  }

  // Must have one landing page
  const landingPage = assets.find((a) => a.asset_type === "landing_page");
  if (!landingPage) {
    missingAssetDescriptions.push("Missing event landing page asset.");
  }

  // Must have one registration form
  const registrationForm = assets.find(
    (a) => a.asset_type === "registration_form"
  );
  if (!registrationForm) {
    missingAssetDescriptions.push("Missing registration form asset.");
  }

  for (const msg of missingAssetDescriptions) {
    reasons.push(msg);
  }

  // Gather required assets via the single canonical helper: selected channel ads + landing page + registration form
  const requiredAssets = getRequiredAssets(campaigns, assets);

  const pendingAssets: Array<{ id: string; title: string; status: string }> = [];
  const invalidAssets: Array<{ id: string; title: string; errors: string[] }> = [];

  let approvedAssetCount = 0;
  for (const asset of requiredAssets) {
    const validation = validateAssetRecord(asset);
    if (!validation.valid) {
      invalidAssets.push({
        id: asset.id,
        title: asset.title,
        errors: validation.errors.map((e) => e.message),
      });
    }
    if (asset.status === "approved") {
      approvedAssetCount += 1;
    } else {
      pendingAssets.push({
        id: asset.id,
        title: asset.title,
        status: asset.status,
      });
    }
  }

  if (pendingAssets.length > 0) {
    reasons.push(
      `${pendingAssets.length} required asset(s) are not yet approved.`
    );
  }

  if (invalidAssets.length > 0) {
    reasons.push(
      `${invalidAssets.length} required asset(s) fail server validation checks.`
    );
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    details: {
      planApproved,
      selectedCampaignCount: selectedCampaigns.length,
      requiredAssetCount: selectedCampaigns.length + 2,
      approvedAssetCount,
      pendingAssets,
      invalidAssets,
      missingAssetDescriptions,
      alreadyLaunched,
      isOverBudget: summary.isOverBudget,
    },
  };
}
