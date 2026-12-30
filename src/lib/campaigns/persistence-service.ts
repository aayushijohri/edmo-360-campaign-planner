import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAuditLog } from "@/lib/audit/audit-service";
import { AppError, ConflictError } from "@/lib/errors";
import type { Asset, Campaign, CampaignLaunch } from "@/lib/types/domain";

function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42883" ||
    error.code === "PGRST202" ||
    Boolean(error.message?.includes("Could not find the function"))
  );
}

/**
 * Safely replaces campaign recommendations for a brief without deleting
 * existing rows before replacements succeed.
 * Uses the atomic Postgres RPC when migration 0002 is installed; otherwise
 * falls back to safe upsert-first + stale-channel cleanup.
 */
export async function replaceCampaignsSafely(
  supabase: SupabaseClient,
  params: {
    briefId: string;
    userId: string;
    previousStatus: string;
    nextStatus: string;
    rows: Array<Record<string, unknown>>;
    metadata: Record<string, unknown>;
  }
): Promise<{ campaigns: Campaign[]; mode: "atomic_rpc" | "safe_upsert" }> {
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "replace_event_campaigns",
    {
      p_brief_id: params.briefId,
      p_campaigns: params.rows,
      p_previous_status: params.previousStatus,
      p_next_status: params.nextStatus,
      p_audit_metadata: params.metadata,
    }
  );

  if (!rpcError && Array.isArray(rpcData)) {
    return { campaigns: rpcData as Campaign[], mode: "atomic_rpc" };
  }

  if (rpcError && !isMissingRpcError(rpcError)) {
    throw new AppError(rpcError.message, 500, "DATABASE_ERROR");
  }

  // Safe non-destructive fallback: upsert replacements FIRST so existing rows
  // are never wiped out if the write fails.
  const { data: upserted, error: upsertError } = await supabase
    .from("campaigns")
    .upsert(params.rows, { onConflict: "event_brief_id,channel" })
    .select("*");

  if (upsertError || !upserted) {
    throw new AppError(
      upsertError?.message ?? "Failed to save campaign recommendations.",
      500,
      "DATABASE_ERROR"
    );
  }

  // Only remove stale channels NOT in the newly persisted set
  const newChannels = new Set(upserted.map((c) => c.channel));
  const { data: allForBrief } = await supabase
    .from("campaigns")
    .select("id, channel")
    .eq("event_brief_id", params.briefId);

  const staleIds = (allForBrief ?? [])
    .filter((row) => !newChannels.has(row.channel))
    .map((row) => row.id);

  if (staleIds.length > 0) {
    await supabase.from("campaigns").delete().in("id", staleIds);
  }

  await supabase
    .from("event_briefs")
    .update({ status: params.nextStatus })
    .eq("id", params.briefId)
    .eq("user_id", params.userId);

  await recordAuditLog(supabase, {
    userId: params.userId,
    eventBriefId: params.briefId,
    entityType: "campaign_plan",
    entityId: params.briefId,
    action: "campaign_plan.recommendations_generated",
    previousValue: { status: params.previousStatus },
    newValue: { status: params.nextStatus, channel_count: upserted.length },
    metadata: params.metadata,
  });

  return { campaigns: upserted as Campaign[], mode: "safe_upsert" };
}

/**
 * Safely replaces generated assets for a brief without deleting existing
 * records before new inserts succeed.
 */
export async function replaceAssetsSafely(
  supabase: SupabaseClient,
  params: {
    briefId: string;
    userId: string;
    previousStatus: string;
    rows: Array<Record<string, unknown>>;
    metadata: Record<string, unknown>;
  }
): Promise<{ assets: Asset[]; mode: "atomic_rpc" | "insert_then_cleanup" }> {
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "replace_event_assets",
    {
      p_brief_id: params.briefId,
      p_assets: params.rows,
      p_previous_status: params.previousStatus,
      p_audit_metadata: params.metadata,
    }
  );

  if (!rpcError && Array.isArray(rpcData)) {
    return { assets: rpcData as Asset[], mode: "atomic_rpc" };
  }

  if (rpcError && !isMissingRpcError(rpcError)) {
    throw new AppError(rpcError.message, 500, "DATABASE_ERROR");
  }

  // Snapshot existing asset IDs before inserting new ones
  const { data: existingRows } = await supabase
    .from("assets")
    .select("id")
    .eq("event_brief_id", params.briefId);
  const previousIds = (existingRows ?? []).map((r) => r.id);

  // Insert NEW rows first — if this fails, old assets remain completely intact!
  const { data: inserted, error: insertError } = await supabase
    .from("assets")
    .insert(params.rows)
    .select("*");

  if (insertError || !inserted) {
    throw new AppError(
      insertError?.message ?? "Failed to persist generated assets.",
      500,
      "DATABASE_ERROR"
    );
  }

  // Delete previous asset IDs ONLY after the new batch succeeded
  if (previousIds.length > 0) {
    await supabase.from("assets").delete().in("id", previousIds);
  }

  await supabase
    .from("event_briefs")
    .update({ status: "assets_in_review" })
    .eq("id", params.briefId)
    .eq("user_id", params.userId);

  await recordAuditLog(supabase, {
    userId: params.userId,
    eventBriefId: params.briefId,
    entityType: "asset",
    entityId: params.briefId,
    action: "assets.generated",
    previousValue: { status: params.previousStatus },
    newValue: {
      status: "assets_in_review",
      asset_count: inserted.length,
    },
    metadata: {
      ...params.metadata,
      asset_ids: inserted.map((a) => a.id),
    },
  });

  return { assets: inserted as Asset[], mode: "insert_then_cleanup" };
}

/**
 * Executes a simulated campaign launch atomically via Postgres RPC when
 * available, or with explicit compensating rollback on fallback.
 */
export async function launchCampaignSafely(
  supabase: SupabaseClient,
  params: {
    briefId: string;
    userId: string;
    previousStatus: string;
    selectedCampaignIds: string[];
    campaignsSnapshot: Array<Record<string, unknown>>;
    assetsSnapshot: Array<Record<string, unknown>>;
    totalBudget: number;
    estimatedRegistrations: number;
    metadata: Record<string, unknown>;
  }
): Promise<{ launch: CampaignLaunch; mode: "atomic_rpc" | "compensated" }> {
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "launch_event_campaign",
    {
      p_brief_id: params.briefId,
      p_campaigns_snapshot: params.campaignsSnapshot,
      p_assets_snapshot: params.assetsSnapshot,
      p_total_budget: params.totalBudget,
      p_estimated_registrations: params.estimatedRegistrations,
      p_selected_campaign_ids: params.selectedCampaignIds,
      p_previous_status: params.previousStatus,
      p_metadata: params.metadata,
    }
  );

  if (!rpcError && rpcData) {
    return { launch: rpcData as CampaignLaunch, mode: "atomic_rpc" };
  }

  if (rpcError && !isMissingRpcError(rpcError)) {
    if (rpcError.code === "23505") {
      throw new ConflictError("This campaign has already been launched.");
    }
    throw new AppError(rpcError.message, 500, "DATABASE_ERROR");
  }

  // Fallback with compensating rollback if any downstream status update fails
  const now = new Date().toISOString();
  const { data: launch, error: launchError } = await supabase
    .from("campaign_launches")
    .insert({
      event_brief_id: params.briefId,
      status: "simulated_live",
      selected_campaigns_snapshot: params.campaignsSnapshot,
      assets_snapshot: params.assetsSnapshot,
      total_budget: params.totalBudget,
      estimated_registrations: params.estimatedRegistrations,
      launched_by: params.userId,
      launched_at: now,
    })
    .select("*")
    .single();

  if (launchError || !launch) {
    if (launchError?.code === "23505") {
      throw new ConflictError("This campaign has already been launched.");
    }
    throw new AppError(
      launchError?.message ?? "Failed to record campaign launch.",
      500,
      "DATABASE_ERROR"
    );
  }

  const { error: campErr } = await supabase
    .from("campaigns")
    .update({ status: "launched" })
    .in("id", params.selectedCampaignIds);

  const { error: briefErr } = await supabase
    .from("event_briefs")
    .update({ status: "launched" })
    .eq("id", params.briefId)
    .eq("user_id", params.userId);

  if (campErr || briefErr) {
    // Compensating rollback so launch record doesn't orphan in inconsistent state
    await supabase.from("campaign_launches").delete().eq("id", launch.id);
    if (campErr) {
      await supabase
        .from("campaigns")
        .update({ status: "approved" })
        .in("id", params.selectedCampaignIds);
    }
    throw new AppError(
      "Launch aborted and rolled back due to a database update failure.",
      500,
      "LAUNCH_ROLLED_BACK"
    );
  }

  await recordAuditLog(supabase, {
    userId: params.userId,
    eventBriefId: params.briefId,
    entityType: "campaign_launch",
    entityId: launch.id,
    action: "campaign.launched",
    previousValue: { status: params.previousStatus },
    newValue: {
      status: "launched",
      simulated: true,
      total_budget: params.totalBudget,
      estimated_registrations: params.estimatedRegistrations,
      channels: params.campaignsSnapshot.map((c) => c.channel),
    },
    metadata: params.metadata,
  });

  return { launch: launch as CampaignLaunch, mode: "compensated" };
}
