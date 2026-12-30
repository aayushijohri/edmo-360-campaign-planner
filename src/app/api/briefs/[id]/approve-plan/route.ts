import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import { calculateBudgetSummary } from "@/lib/campaigns/budget-calculator";
import { AppError, ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import type { Campaign, EventBrief } from "@/lib/types/domain";
import { evaluateCampaignPlanApproval } from "@/lib/workflow/state-machine";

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

    const { data: campaigns, error: campError } = await supabase
      .from("campaigns")
      .select("*")
      .eq("event_brief_id", id);

    if (campError || !campaigns) {
      throw new AppError("Failed to load campaigns.", 500, "DATABASE_ERROR");
    }

    const check = evaluateCampaignPlanApproval(
      brief as EventBrief,
      campaigns as Campaign[]
    );

    if (!check.eligible) {
      throw new ConflictError(
        check.reasons[0] ?? "Campaign plan cannot be approved.",
        { reasons: check.reasons }
      );
    }

    const selectedIds = (campaigns as Campaign[])
      .filter((c) => c.is_selected)
      .map((c) => c.id);

    if (selectedIds.length > 0) {
      await supabase
        .from("campaigns")
        .update({ status: "approved" })
        .in("id", selectedIds);
    }

    const { data: updatedBrief, error: updateError } = await supabase
      .from("event_briefs")
      .update({ status: "plan_approved" })
      .eq("id", id)
      .select("*")
      .single();

    if (updateError || !updatedBrief) {
      throw new AppError("Failed to approve campaign plan.", 500, "DATABASE_ERROR");
    }

    const summary = calculateBudgetSummary(
      campaigns as Campaign[],
      Number(brief.paid_budget),
      Number(brief.registration_goal)
    );

    await recordAuditLog(supabase, {
      userId: user.id,
      eventBriefId: id,
      entityType: "campaign_plan",
      entityId: id,
      action: "campaign_plan.approved",
      previousValue: { status: brief.status },
      newValue: {
        status: "plan_approved",
        selected_paid_budget: summary.selectedPaidBudget,
        estimated_registrations: summary.estimatedRegistrations,
        selected_channels: (campaigns as Campaign[])
          .filter((c) => c.is_selected)
          .map((c) => c.channel),
      },
    });

    return NextResponse.json({ brief: updatedBrief, summary }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
