import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { handleApiError, NotFoundError } from "@/lib/errors";
import type { Asset } from "@/lib/types/domain";
import { validateAssetRecord } from "@/lib/validation/asset-validation-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  try {
    const { assetId } = await context.params;
    const { supabase, user } = await requireMarketingUser();

    const { data: asset, error } = await supabase
      .from("assets")
      .select("*")
      .eq("id", assetId)
      .single();

    if (error || !asset) {
      throw new NotFoundError("Asset not found.");
    }

    const { data: brief } = await supabase
      .from("event_briefs")
      .select("id")
      .eq("id", asset.event_brief_id)
      .eq("user_id", user.id)
      .single();

    if (!brief) {
      throw new NotFoundError("Asset not found.");
    }

    const validation = validateAssetRecord(asset as Asset);
    return NextResponse.json({ validation }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
