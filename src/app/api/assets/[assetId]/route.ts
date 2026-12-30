import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import {
  AppError,
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import {
  serializeAdContent,
  serializeLandingPage,
  serializeRegistrationForm,
} from "@/lib/generation/template-provider";
import type {
  Asset,
  EmailAdContent,
  GoogleAdContent,
  LandingPageContent,
  RegistrationFormContent,
  SocialAdContent,
} from "@/lib/types/domain";
import { validateAsset } from "@/lib/validation/asset-validation-service";
import { parseStructuredAssetContent } from "@/lib/validation/asset-content-schemas";
import { assetUpdateSchema } from "@/lib/validation/schemas";

async function loadOwnedAsset(
  supabase: Awaited<ReturnType<typeof requireMarketingUser>>["supabase"],
  userId: string,
  assetId: string
): Promise<{ asset: Asset; briefStatus: string }> {
  const { data: asset, error } = await supabase
    .from("assets")
    .select("*")
    .eq("id", assetId)
    .single();

  if (error || !asset) {
    throw new NotFoundError("Asset not found.");
  }

  const { data: brief, error: briefError } = await supabase
    .from("event_briefs")
    .select("id, user_id, status")
    .eq("id", asset.event_brief_id)
    .eq("user_id", userId)
    .single();

  if (briefError || !brief) {
    throw new NotFoundError("Asset not found.");
  }

  return { asset: asset as Asset, briefStatus: brief.status };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  try {
    const { assetId } = await context.params;
    const { supabase, user } = await requireMarketingUser();
    const { asset } = await loadOwnedAsset(supabase, user.id, assetId);
    return NextResponse.json({ asset }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  try {
    const { assetId } = await context.params;
    const { supabase, user } = await requireMarketingUser();
    const { asset: existing, briefStatus } = await loadOwnedAsset(
      supabase,
      user.id,
      assetId
    );

    if (briefStatus === "launched") {
      throw new ConflictError("Cannot edit assets after campaign launch.");
    }

    const body = await request.json().catch(() => null);
    const parsed = assetUpdateSchema.parse(body);

    const nextTitle = parsed.title ?? existing.title;
    const nextStructured =
      parsed.structured_content !== undefined
        ? (parseStructuredAssetContent(
            existing.asset_type,
            existing.channel,
            parsed.structured_content
          ) as unknown as Record<string, unknown>)
        : (existing.structured_content as unknown as Record<string, unknown>);

    // Always re-derive canonical text content from structured_content when updated
    // so text content and previewed structured fields never desync.
    let nextContent = existing.content;
    if (parsed.structured_content !== undefined) {
      if (existing.asset_type === "advertisement" && existing.channel) {
        nextContent = serializeAdContent(
          existing.channel,
          nextStructured as unknown as GoogleAdContent | SocialAdContent | EmailAdContent
        );
      } else if (existing.asset_type === "landing_page") {
        nextContent = serializeLandingPage(
          nextStructured as unknown as LandingPageContent
        );
      } else if (existing.asset_type === "registration_form") {
        nextContent = serializeRegistrationForm(
          nextStructured as unknown as RegistrationFormContent
        );
      }
    } else if (parsed.content !== undefined) {
      nextContent = parsed.content;
    }

    const validation = validateAsset({
      asset_type: existing.asset_type,
      channel: existing.channel,
      title: nextTitle,
      content: nextContent,
      structured_content: nextStructured,
    });

    // Editing resets an approved asset back to draft/needs_revision so it must be re-approved
    const nextStatus = validation.valid ? "draft" : "needs_revision";

    const { data: updated, error: updateError } = await supabase
      .from("assets")
      .update({
        title: nextTitle,
        content: nextContent,
        structured_content: nextStructured,
        status: nextStatus,
        validation_result: validation,
        approved_by: null,
        approved_at: null,
      })
      .eq("id", assetId)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new AppError(
        updateError?.message ?? "Failed to update asset.",
        500,
        "DATABASE_ERROR"
      );
    }

    // If brief was ready_to_launch, move it back to assets_in_review
    if (briefStatus === "ready_to_launch") {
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
      action: "asset.edited",
      previousValue: {
        title: existing.title,
        status: existing.status,
      },
      newValue: {
        title: updated.title,
        status: updated.status,
        validation_valid: validation.valid,
        validation_errors: validation.errors.length,
      },
      metadata: {
        asset_type: existing.asset_type,
        channel: existing.channel,
      },
    });

    return NextResponse.json({ asset: updated, validation }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
