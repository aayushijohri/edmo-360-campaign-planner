import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import {
  AppError,
  BadRequestError,
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import type { Asset, Campaign, EventBrief } from "@/lib/types/domain";
import { validateAssetRecord } from "@/lib/validation/asset-validation-service";
import {
  canApproveAssets,
  evaluateLaunchEligibility,
} from "@/lib/workflow/state-machine";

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

    if (!canApproveAssets(brief.status)) {
      throw new ConflictError(
        "Assets cannot be approved until the campaign plan is approved."
      );
    }

    // Re-run all mandatory server-side validation rules on the persisted asset
    const validation = validateAssetRecord(existing);

    if (!validation.valid) {
      await supabase
        .from("assets")
        .update({
          status: "needs_revision",
          validation_result: validation,
        })
        .eq("id", assetId);

      await recordAuditLog(supabase, {
        userId: user.id,
        eventBriefId: existing.event_brief_id,
        entityType: "asset",
        entityId: assetId,
        action: "asset.approval_blocked",
        previousValue: { status: existing.status },
        newValue: { status: "needs_revision", errors: validation.errors },
      });

      throw new BadRequestError(
        "Asset failed server validation checks and cannot be approved.",
        { validation }
      );
    }

    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await supabase
      .from("assets")
      .update({
        status: "approved",
        validation_result: validation,
        approved_by: user.id,
        approved_at: now,
      })
      .eq("id", assetId)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new AppError("Failed to approve asset.", 500, "DATABASE_ERROR");
    }

    // Re-evaluate launch eligibility using the exact same rules as /launch:
    // only selected campaigns' ads + landing page + registration form are required.
    // Unselected channel assets must NOT block ready_to_launch or launch.
    const [{ data: allCampaigns }, { data: allAssets }] = await Promise.all([
      supabase
        .from("campaigns")
        .select("*")
        .eq("event_brief_id", existing.event_brief_id),
      supabase
        .from("assets")
        .select("*")
        .eq("event_brief_id", existing.event_brief_id),
    ]);

    const eligibility = evaluateLaunchEligibility(
      brief as EventBrief,
      (allCampaigns ?? []) as Campaign[],
      (allAssets ?? []) as Asset[]
    );
    const allApproved = eligibility.eligible;

    if (allApproved) {
      await supabase
        .from("event_briefs")
        .update({ status: "ready_to_launch" })
        .eq("id", existing.event_brief_id);
    } else if (brief.status === "plan_approved") {
      await supabase
        .from("event_briefs")
        .update({ status: "assets_in_review" })
        .eq("id", existing.event_brief_id);
    }

    await recordAuditLog(supabase, {
      userId: user.id,
      eventBriefId: existing.event_brief_id,
      entityType: "asset",
      entityId: assetId,
      action: "asset.approved",
      previousValue: { status: existing.status },
      newValue: { status: "approved", approved_at: now },
      metadata: {
        asset_type: existing.asset_type,
        channel: existing.channel,
      },
    });

    return NextResponse.json(
      { asset: updated, validation, allApproved },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
