import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors";
import { getConfiguredProviderName } from "@/lib/generation/generation-service";

export async function GET() {
  try {
    const { supabase, user } = await requireMarketingUser();

    const [
      { data: briefs },
      { data: assets },
      { data: launches },
      { data: recentLogs },
    ] = await Promise.all([
      supabase
        .from("event_briefs")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("assets")
        .select("id, status, event_brief_id, asset_type, event_briefs!inner(user_id)")
        .eq("event_briefs.user_id", user.id),
      supabase
        .from("campaign_launches")
        .select("id, total_budget, estimated_registrations, launched_at, event_briefs!inner(user_id)")
        .eq("event_briefs.user_id", user.id),
      supabase
        .from("audit_logs")
        .select("id, action, entity_type, entity_id, event_brief_id, created_at, metadata")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const briefList = briefs ?? [];
    const assetList = assets ?? [];
    const launchList = launches ?? [];

    const totalBudget = briefList.reduce(
      (sum, b) => sum + Number(b.paid_budget ?? 0),
      0
    );

    return NextResponse.json(
      {
        metrics: {
          totalBriefs: briefList.length,
          campaignsInProgress: briefList.filter((b) =>
            ["draft", "recommendations_ready", "plan_approved", "assets_in_review"].includes(
              b.status
            )
          ).length,
          awaitingApproval: briefList.filter((b) =>
            ["recommendations_ready", "assets_in_review"].includes(b.status)
          ).length,
          approvedAssets: assetList.filter((a) => a.status === "approved").length,
          totalAssets: assetList.length,
          launchedCampaigns: launchList.length,
          totalPlannedBudget: totalBudget,
        },
        briefs: briefList.slice(0, 6),
        recentLogs: recentLogs ?? [],
        generationProvider: getConfiguredProviderName(),
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
