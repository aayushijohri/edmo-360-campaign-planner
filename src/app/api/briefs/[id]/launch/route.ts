import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { calculateBudgetSummary } from "@/lib/campaigns/budget-calculator";
import { launchCampaignSafely } from "@/lib/campaigns/persistence-service";
import {
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import {
  CHANNEL_META,
  type Asset,
  type Campaign,
  type EventBrief,
} from "@/lib/types/domain";
import {
  evaluateLaunchEligibility,
  getRequiredAssets,
} from "@/lib/workflow/state-machine";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { supabase, user } = await requireMarketingUser();

    const { data: brief, error: briefError } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (briefError || !brief) {
      throw new NotFoundError("Event brief not found.");
    }

    const [{ data: campaigns }, { data: assets }, { data: existingLaunch }] =
      await Promise.all([
        supabase.from("campaigns").select("*").eq("event_brief_id", id),
        supabase.from("assets").select("*").eq("event_brief_id", id),
        supabase
          .from("campaign_launches")
          .select("*")
          .eq("event_brief_id", id)
          .maybeSingle(),
      ]);

    const typedCampaigns = (campaigns ?? []) as Campaign[];
    const typedAssets = (assets ?? []) as Asset[];

    const eligibility = evaluateLaunchEligibility(
      brief as EventBrief,
      typedCampaigns,
      typedAssets
    );

    const summary = calculateBudgetSummary(
      typedCampaigns,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );

    return NextResponse.json(
      {
        brief,
        eligibility,
        summary,
        campaigns: typedCampaigns.filter((c) => c.is_selected),
        assets: typedAssets,
        launch: existingLaunch ?? null,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { supabase, user } = await requireMarketingUser();

    const body = await request.json().catch(() => ({}));
    if (body?.confirmed !== true) {
      throw new ConflictError("Explicit launch confirmation is required.");
    }

    const { data: brief, error: briefError } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (briefError || !brief) {
      throw new NotFoundError("Event brief not found.");
    }

    const [{ data: campaigns }, { data: assets }] = await Promise.all([
      supabase.from("campaigns").select("*").eq("event_brief_id", id),
      supabase.from("assets").select("*").eq("event_brief_id", id),
    ]);

    const typedCampaigns = (campaigns ?? []) as Campaign[];
    const typedAssets = (assets ?? []) as Asset[];

    // Strict server-side launch gate: never trusts client booleans
    const eligibility = evaluateLaunchEligibility(
      brief as EventBrief,
      typedCampaigns,
      typedAssets
    );

    if (!eligibility.eligible) {
      throw new ConflictError(
        eligibility.reasons[0] ?? "Campaign is not eligible for launch.",
        { eligibility }
      );
    }

    const selected = typedCampaigns.filter((c) => c.is_selected);
    const summary = calculateBudgetSummary(
      typedCampaigns,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );

    const shortId = id.slice(0, 6).toUpperCase();
    const campaignsSnapshot = selected.map((c) => ({
      id: c.id,
      channel: c.channel,
      channel_label: CHANNEL_META[c.channel].label,
      budget: Number(c.budget),
      estimated_registrations: c.estimated_registrations,
      simulated_campaign_id: `SIM-${shortId}-${c.channel.slice(0, 4).toUpperCase()}`,
      simulated_status: "LIVE (SIMULATED)",
    }));

    const requiredAssets = getRequiredAssets(typedCampaigns, typedAssets);
    const assetsSnapshot = requiredAssets.map((a) => ({
      id: a.id,
      title: a.title,
      asset_type: a.asset_type,
      channel: a.channel,
      status: a.status,
    }));

    const { launch, mode: persistenceMode } = await launchCampaignSafely(
      supabase,
      {
        briefId: id,
        userId: user.id,
        previousStatus: brief.status,
        selectedCampaignIds: selected.map((c) => c.id),
        campaignsSnapshot,
        assetsSnapshot,
        totalBudget: summary.selectedPaidBudget,
        estimatedRegistrations: summary.estimatedRegistrations,
        metadata: {
          simulated_campaign_ids: campaignsSnapshot.map(
            (c) => c.simulated_campaign_id
          ),
          approved_assets_count: eligibility.details.approvedAssetCount,
          required_assets_count: eligibility.details.requiredAssetCount,
        },
      }
    );

    return NextResponse.json(
      { launch, simulated: true, persistenceMode },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
