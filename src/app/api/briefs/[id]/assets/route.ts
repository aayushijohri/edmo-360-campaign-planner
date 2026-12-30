import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { replaceAssetsSafely } from "@/lib/campaigns/persistence-service";
import { createGenerationService } from "@/lib/generation/generation-service";
import {
  AppError,
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import type { Asset, Campaign, EventBrief } from "@/lib/types/domain";
import { validateAsset } from "@/lib/validation/asset-validation-service";
import {
  canGenerateAssets,
  evaluateLaunchEligibility,
  getRequiredAssetIds,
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

    const [{ data: assets, error }, { data: campaigns }] = await Promise.all([
      supabase
        .from("assets")
        .select("*")
        .eq("event_brief_id", id)
        .order("created_at", { ascending: true }),
      supabase.from("campaigns").select("*").eq("event_brief_id", id),
    ]);

    if (error) {
      throw new AppError(error.message, 500, "DATABASE_ERROR");
    }

    const typedAssets = (assets ?? []) as Asset[];
    const typedCampaigns = (campaigns ?? []) as Campaign[];
    const requiredAssetIds = getRequiredAssetIds(typedCampaigns, typedAssets);
    const eligibility = evaluateLaunchEligibility(
      brief as EventBrief,
      typedCampaigns,
      typedAssets
    );

    return NextResponse.json(
      {
        brief,
        assets: typedAssets,
        campaigns: typedCampaigns,
        requiredAssetIds,
        eligibility,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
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

    // Hard server-side gate: cannot generate assets before plan approval
    if (!canGenerateAssets(brief.status)) {
      throw new ConflictError(
        "Campaign plan must be approved before generating marketing assets."
      );
    }

    if (brief.status === "launched") {
      throw new ConflictError("Cannot regenerate all assets after campaign launch.");
    }

    const { data: campaigns, error: campError } = await supabase
      .from("campaigns")
      .select("*")
      .eq("event_brief_id", id)
      .eq("is_selected", true);

    if (campError || !campaigns || campaigns.length === 0) {
      throw new ConflictError("No selected campaigns found for this event brief.");
    }

    const generator = createGenerationService();
    const typedBrief = brief as EventBrief;
    const selectedCampaigns = campaigns as Campaign[];

    const newRows: Array<Record<string, unknown>> = [];
    const actualProviders = new Set<string>();
    let fallbackUsed = false;
    const fallbackReasons: string[] = [];

    // 1. Channel-specific ads for each approved/selected campaign
    for (const campaign of selectedCampaigns) {
      const ad = await generator.generateAdCopy({
        brief: typedBrief,
        channel: campaign.channel,
        targetAudience: campaign.target_audience,
      });
      actualProviders.add(ad.provider);
      if (ad.fallbackUsed) {
        fallbackUsed = true;
        if (ad.fallbackReason) fallbackReasons.push(ad.fallbackReason);
      }
      const validation = validateAsset({
        asset_type: "advertisement",
        channel: campaign.channel,
        title: ad.title,
        content: ad.content,
        structured_content: ad.structured_content,
      });
      newRows.push({
        event_brief_id: id,
        campaign_id: campaign.id,
        asset_type: "advertisement",
        channel: campaign.channel,
        title: ad.title,
        content: ad.content,
        structured_content: ad.structured_content,
        status: validation.valid ? "draft" : "needs_revision",
        validation_result: validation,
        generated_by: ad.provider,
      });
    }

    // 2. Landing page
    const lp = await generator.generateLandingPage({ brief: typedBrief });
    actualProviders.add(lp.provider);
    if (lp.fallbackUsed) {
      fallbackUsed = true;
      if (lp.fallbackReason) fallbackReasons.push(lp.fallbackReason);
    }
    const lpValidation = validateAsset({
      asset_type: "landing_page",
      channel: null,
      title: lp.title,
      content: lp.content,
      structured_content: lp.structured_content,
    });
    newRows.push({
      event_brief_id: id,
      campaign_id: null,
      asset_type: "landing_page",
      channel: null,
      title: lp.title,
      content: lp.content,
      structured_content: lp.structured_content,
      status: lpValidation.valid ? "draft" : "needs_revision",
      validation_result: lpValidation,
      generated_by: lp.provider,
    });

    // 3. Registration form
    const form = await generator.generateRegistrationForm({ brief: typedBrief });
    actualProviders.add(form.provider);
    if (form.fallbackUsed) {
      fallbackUsed = true;
      if (form.fallbackReason) fallbackReasons.push(form.fallbackReason);
    }
    const formValidation = validateAsset({
      asset_type: "registration_form",
      channel: null,
      title: form.title,
      content: form.content,
      structured_content: form.structured_content,
    });
    newRows.push({
      event_brief_id: id,
      campaign_id: null,
      asset_type: "registration_form",
      channel: null,
      title: form.title,
      content: form.content,
      structured_content: form.structured_content,
      status: formValidation.valid ? "draft" : "needs_revision",
      validation_result: formValidation,
      generated_by: form.provider,
    });

    const providerUsed =
      actualProviders.size === 1
        ? Array.from(actualProviders)[0]
        : "mixed";

    const { assets: inserted, mode: persistenceMode } =
      await replaceAssetsSafely(supabase, {
        briefId: id,
        userId: user.id,
        previousStatus: brief.status,
        rows: newRows,
        metadata: {
          provider_configured: generator.getActiveProviderName(),
          provider_used: providerUsed,
          fallback_used: fallbackUsed,
        },
      });

    const { data: updatedBrief } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .single();

    return NextResponse.json(
      {
        brief: updatedBrief ?? brief,
        assets: inserted,
        providerConfigured: generator.getActiveProviderName(),
        providerUsed,
        fallbackUsed,
        fallbackReasons: Array.from(new Set(fallbackReasons)),
        persistenceMode,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
