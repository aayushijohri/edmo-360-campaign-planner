import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import { AppError, ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { eventBriefInputSchema } from "@/lib/validation/schemas";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { supabase, user } = await requireMarketingUser();

    const { data, error } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !data) {
      throw new NotFoundError("Event brief not found.");
    }

    return NextResponse.json({ brief: data }, { status: 200 });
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

    const { data: existing, error: fetchError } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) {
      throw new NotFoundError("Event brief not found.");
    }

    if (existing.status === "launched") {
      throw new ConflictError("Cannot edit an event brief after launch.");
    }

    const body = await request.json().catch(() => null);
    const parsed = eventBriefInputSchema.partial().parse(body);

    // Determine whether material planning assumptions changed
    const materialFields: Array<keyof typeof parsed> = [
      "event_type",
      "event_modality",
      "program",
      "title",
      "event_date",
      "event_time",
      "audience",
      "registration_goal",
      "paid_budget",
    ];
    const changedMaterialFields = materialFields.filter((key) => {
      const nextVal = parsed[key];
      if (nextVal === undefined) return false;
      return String(nextVal) !== String(existing[key]);
    });

    const hadApprovals = [
      "plan_approved",
      "assets_in_review",
      "ready_to_launch",
    ].includes(existing.status);
    const shouldInvalidate = changedMaterialFields.length > 0 && hadApprovals;
    const nextStatus = shouldInvalidate ? "recommendations_ready" : existing.status;

    const updatePayload = {
      ...(parsed.institution_name !== undefined
        ? { institution_name: parsed.institution_name }
        : {}),
      ...(parsed.event_type !== undefined
        ? { event_type: parsed.event_type }
        : {}),
      ...(parsed.program !== undefined ? { program: parsed.program } : {}),
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.event_date !== undefined
        ? { event_date: parsed.event_date }
        : {}),
      ...(parsed.event_time !== undefined
        ? { event_time: parsed.event_time }
        : {}),
      ...(parsed.audience !== undefined ? { audience: parsed.audience } : {}),
      ...(parsed.registration_goal !== undefined
        ? { registration_goal: parsed.registration_goal }
        : {}),
      ...(parsed.paid_budget !== undefined
        ? { paid_budget: parsed.paid_budget }
        : {}),
      ...(shouldInvalidate ? { status: nextStatus } : {}),
    };

    let { data, error } = await supabase
      .from("event_briefs")
      .update({
        ...updatePayload,
        ...(parsed.event_modality !== undefined
          ? { event_modality: parsed.event_modality }
          : {}),
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    // Backward-compatibility if 0004_add_event_modality.sql has not been applied yet
    if (error && (error.code === "42703" || error.code === "PGRST204" || error.message.includes("event_modality"))) {
      const retry = await supabase
        .from("event_briefs")
        .update(updatePayload)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("*")
        .single();
      data = retry.data
        ? {
            ...retry.data,
            ...(parsed.event_modality !== undefined
              ? { event_modality: parsed.event_modality }
              : {}),
          }
        : null;
      error = retry.error;
    }

    if (error || !data) {
      throw new AppError(
        error?.message ?? "Failed to update event brief.",
        500,
        "DATABASE_ERROR"
      );
    }

    // Invalidate downstream approved campaigns and assets when material brief details change
    if (shouldInvalidate) {
      await Promise.all([
        supabase
          .from("campaigns")
          .update({ status: "selected" })
          .eq("event_brief_id", id)
          .eq("is_selected", true),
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

    await recordAuditLog(supabase, {
      userId: user.id,
      eventBriefId: data.id,
      entityType: "event_brief",
      entityId: data.id,
      action: shouldInvalidate
        ? "event_brief.edited_approvals_invalidated"
        : "event_brief.edited",
      previousValue: {
        title: existing.title,
        program: existing.program,
        event_date: existing.event_date,
        paid_budget: existing.paid_budget,
        registration_goal: existing.registration_goal,
        status: existing.status,
      },
      newValue: {
        title: data.title,
        program: data.program,
        event_date: data.event_date,
        paid_budget: data.paid_budget,
        registration_goal: data.registration_goal,
        status: data.status,
      },
      metadata: {
        changed_fields: changedMaterialFields,
        approvals_invalidated: shouldInvalidate,
      },
    });

    return NextResponse.json(
      { brief: data, approvalsInvalidated: shouldInvalidate },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
