import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import {
  calculateBudgetSummary,
  calculateEstimatedRegistrations,
} from "@/lib/campaigns/budget-calculator";
import {
  analyzeCampaignPlan,
  generateRecommendations,
} from "@/lib/campaigns/recommendation-engine";
import { replaceCampaignsSafely } from "@/lib/campaigns/persistence-service";
import {
  AppError,
  ConflictError,
  handleApiError,
  NotFoundError,
} from "@/lib/errors";
import type { Campaign, EventBrief } from "@/lib/types/domain";
import { campaignBatchUpdateSchema } from "@/lib/validation/schemas";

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

    const { data: campaigns, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("event_brief_id", id)
      .order("created_at", { ascending: true });

    if (error) {
      throw new AppError(error.message, 500, "DATABASE_ERROR");
    }

    const list = (campaigns ?? []) as Campaign[];
    const summary = calculateBudgetSummary(
      list,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );
    const analysis = analyzeCampaignPlan(
      brief as EventBrief,
      list.map((c) => c.channel),
      summary.estimatedRegistrations
    );

    return NextResponse.json(
      { brief, campaigns: list, summary, analysis },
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

    if (brief.status === "launched") {
      throw new ConflictError(
        "Cannot regenerate recommendations for a launched campaign."
      );
    }

    const generated = generateRecommendations(brief as EventBrief);
    const nextStatus = "recommendations_ready";

    const { campaigns: inserted, mode: persistenceMode } =
      await replaceCampaignsSafely(supabase, {
        briefId: id,
        userId: user.id,
        previousStatus: brief.status,
        nextStatus,
        rows: generated.map((rec) => ({
          event_brief_id: id,
          channel: rec.channel,
          target_audience: rec.target_audience,
          recommendation_reason: rec.recommendation_reason,
          budget: rec.budget,
          cost_per_registration: rec.cost_per_registration,
          estimated_registrations: rec.estimated_registrations,
          is_selected: rec.is_selected,
          is_paid: rec.is_paid,
          status: rec.is_selected ? "selected" : "proposed",
        })),
        metadata: {
          channels: generated.map((c) => c.channel),
          paid_budget: brief.paid_budget,
        },
      });

    const { data: updatedBrief } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .single();

    const summary = calculateBudgetSummary(
      inserted,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );
    const analysis = analyzeCampaignPlan(
      (updatedBrief ?? brief) as EventBrief,
      inserted.map((c) => c.channel),
      summary.estimatedRegistrations
    );

    return NextResponse.json(
      { brief: updatedBrief ?? brief, campaigns: inserted, summary, analysis, persistenceMode },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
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

    if (brief.status === "launched") {
      throw new ConflictError("Cannot modify budgets after campaign launch.");
    }

    const body = await request.json().catch(() => null);
    const parsed = campaignBatchUpdateSchema.parse(body);

    const { data: existingList, error: listError } = await supabase
      .from("campaigns")
      .select("*")
      .eq("event_brief_id", id);

    if (listError || !existingList) {
      throw new AppError("Failed to load campaigns.", 500, "DATABASE_ERROR");
    }

    const existingMap = new Map(existingList.map((c) => [c.id, c as Campaign]));

    for (const update of parsed.campaigns) {
      const current = existingMap.get(update.id);
      if (!current) {
        throw new NotFoundError(`Campaign ${update.id} not found for this brief.`);
      }

      const nextSelected =
        update.is_selected !== undefined ? update.is_selected : current.is_selected;
      const nextBudget = current.is_paid
        ? update.budget !== undefined
          ? update.budget
          : Number(current.budget)
        : 0;
      const nextEst = calculateEstimatedRegistrations(
        nextBudget,
        Number(current.cost_per_registration),
        current.is_paid
      );
      const nextStatus = nextSelected ? "selected" : "proposed";

      const { error: updateError } = await supabase
        .from("campaigns")
        .update({
          is_selected: nextSelected,
          budget: nextBudget,
          estimated_registrations: nextEst,
          status: nextStatus,
        })
        .eq("id", current.id)
        .eq("event_brief_id", id);

      if (updateError) {
        throw new AppError(updateError.message, 500, "DATABASE_ERROR");
      }

      await recordAuditLog(supabase, {
        userId: user.id,
        eventBriefId: id,
        entityType: "campaign",
        entityId: current.id,
        action: "campaign.edited",
        previousValue: {
          channel: current.channel,
          is_selected: current.is_selected,
          budget: current.budget,
        },
        newValue: {
          channel: current.channel,
          is_selected: nextSelected,
          budget: nextBudget,
          estimated_registrations: nextEst,
        },
      });
    }

    // If plan was previously approved and selections/budgets changed, invalidate downstream approvals
    if (["plan_approved", "assets_in_review", "ready_to_launch"].includes(brief.status)) {
      await Promise.all([
        supabase
          .from("event_briefs")
          .update({ status: "recommendations_ready" })
          .eq("id", id)
          .eq("user_id", user.id),
        supabase
          .from("assets")
          .update({
            status: "needs_revision",
            approved_by: null,
            approved_at: null,
          })
          .eq("event_brief_id", id)
          .eq("status", "approved"),
      ]);
    }

    const { data: refreshed } = await supabase
      .from("campaigns")
      .select("*")
      .eq("event_brief_id", id)
      .order("created_at", { ascending: true });

    const campaigns = (refreshed ?? []) as Campaign[];
    const summary = calculateBudgetSummary(
      campaigns,
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );
    const analysis = analyzeCampaignPlan(
      brief as EventBrief,
      campaigns.map((c) => c.channel),
      summary.estimatedRegistrations
    );

    return NextResponse.json({ campaigns, summary, analysis }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
