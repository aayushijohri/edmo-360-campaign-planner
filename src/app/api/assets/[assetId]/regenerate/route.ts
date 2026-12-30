import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import { createGenerationService } from "@/lib/generation/generation-service";
import {
  AppError,
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import type { Asset, EventBrief } from "@/lib/types/domain";
import { validateAsset } from "@/lib/validation/asset-validation-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  try {
    const { assetId } = await context.params;
    const { supabase, user } = await requireMarketingUser();

    const { data: asset, error: assetError } = await supabase
      .from("assets")
      .select("*")
      .eq("id", assetId)
      .single();

    if (assetError || !asset) {
      throw new NotFoundError("Asset not found.");
    }

    const existing = asset as Asset;

    const { data: brief, error: briefError } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", existing.event_brief_id)
      .eq("user_id", user.id)
      .single();

    if (briefError || !brief) {
      throw new NotFoundError("Event brief not found.");
    }

    if (brief.status === "launched") {
      throw new ConflictError("Cannot regenerate assets after campaign launch.");
    }

    const generator = createGenerationService();
    const typedBrief = brief as EventBrief;
    const variationSeed = Math.floor(Date.now() / 1000) % 2;

    let regeneratedTitle = existing.title;
    let regeneratedContent = existing.content;
    let regeneratedStructured: unknown = existing.structured_content;
    let providerUsed: string = "template";
    let fallbackUsed = false;
    let fallbackReason: string | undefined;

    if (existing.asset_type === "advertisement" && existing.channel) {
      let targetAudience = typedBrief.audience;
      if (existing.campaign_id) {
        const { data: camp } = await supabase
          .from("campaigns")
          .select("target_audience")
          .eq("id", existing.campaign_id)
          .single();
        if (camp?.target_audience) {
          targetAudience = camp.target_audience;
        }
      }
      const ad = await generator.generateAdCopy({
        brief: typedBrief,
        channel: existing.channel,
        targetAudience,
        variationSeed,
      });
      regeneratedTitle = ad.title;
      regeneratedContent = ad.content;
      regeneratedStructured = ad.structured_content;
      providerUsed = ad.provider;
      fallbackUsed = Boolean(ad.fallbackUsed);
      fallbackReason = ad.fallbackReason;
    } else if (existing.asset_type === "landing_page") {
      const lp = await generator.generateLandingPage({
        brief: typedBrief,
        variationSeed,
      });
      regeneratedTitle = lp.title;
      regeneratedContent = lp.content;
      regeneratedStructured = lp.structured_content;
      providerUsed = lp.provider;
      fallbackUsed = Boolean(lp.fallbackUsed);
      fallbackReason = lp.fallbackReason;
    } else if (existing.asset_type === "registration_form") {
      const form = await generator.generateRegistrationForm({
        brief: typedBrief,
        variationSeed,
      });
      regeneratedTitle = form.title;
      regeneratedContent = form.content;
      regeneratedStructured = form.structured_content;
      providerUsed = form.provider;
      fallbackUsed = Boolean(form.fallbackUsed);
      fallbackReason = form.fallbackReason;
    }

    const validation = validateAsset({
      asset_type: existing.asset_type,
      channel: existing.channel,
      title: regeneratedTitle,
      content: regeneratedContent,
      structured_content: regeneratedStructured,
    });

    const nextStatus = validation.valid ? "draft" : "needs_revision";

    const { data: updated, error: updateError } = await supabase
      .from("assets")
      .update({
        title: regeneratedTitle,
        content: regeneratedContent,
        structured_content: regeneratedStructured,
        status: nextStatus,
        validation_result: validation,
        generated_by: providerUsed,
        approved_by: null,
        approved_at: null,
      })
      .eq("id", assetId)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new AppError("Failed to save regenerated asset.", 500, "DATABASE_ERROR");
    }

    if (brief.status === "ready_to_launch") {
      await supabase
        .from("event_briefs")
        .update({ status: "assets_in_review" })
        .eq("id", brief.id);
    }

    await recordAuditLog(supabase, {
      userId: user.id,
      eventBriefId: existing.event_brief_id,
      entityType: "asset",
      entityId: assetId,
      action: "asset.regenerated",
      previousValue: { status: existing.status, generated_by: existing.generated_by },
      newValue: { status: updated.status, generated_by: providerUsed },
      metadata: {
        asset_type: existing.asset_type,
        channel: existing.channel,
      },
    });

    return NextResponse.json(
      {
        asset: updated,
        validation,
        providerConfigured: generator.getActiveProviderName(),
        providerUsed,
        fallbackUsed,
        ...(fallbackReason ? { fallbackReason } : {}),
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
