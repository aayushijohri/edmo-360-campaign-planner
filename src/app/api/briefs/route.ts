import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit/audit-service";
import { AppError, handleApiError } from "@/lib/errors";
import { eventBriefInputSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { supabase, user } = await requireMarketingUser();

    const { data, error } = await supabase
      .from("event_briefs")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(error.message, 500, "DATABASE_ERROR");
    }

    return NextResponse.json({ briefs: data ?? [] }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireMarketingUser();
    const body = await request.json().catch(() => null);
    const parsed = eventBriefInputSchema.parse(body);

    const basePayload = {
      user_id: user.id,
      institution_name: parsed.institution_name,
      event_type: parsed.event_type,
      program: parsed.program,
      title: parsed.title,
      event_date: parsed.event_date,
      event_time: parsed.event_time,
      audience: parsed.audience,
      registration_goal: parsed.registration_goal,
      paid_budget: parsed.paid_budget,
      status: "draft" as const,
    };

    const modality = parsed.event_modality ?? "online";
    let { data, error } = await supabase
      .from("event_briefs")
      .insert({ ...basePayload, event_modality: modality })
      .select("*")
      .single();

    // Backward-compatibility if 0004_add_event_modality.sql has not been applied yet
    if (error && (error.code === "42703" || error.code === "PGRST204" || error.message.includes("event_modality"))) {
      const retry = await supabase
        .from("event_briefs")
        .insert(basePayload)
        .select("*")
        .single();
      data = retry.data ? { ...retry.data, event_modality: modality } : null;
      error = retry.error;
    }

    if (error || !data) {
      throw new AppError(
        error?.message ?? "Failed to create event brief.",
        500,
        "DATABASE_ERROR"
      );
    }

    await recordAuditLog(supabase, {
      userId: user.id,
      eventBriefId: data.id,
      entityType: "event_brief",
      entityId: data.id,
      action: "event_brief.created",
      newValue: {
        title: data.title,
        program: data.program,
        paid_budget: data.paid_budget,
        registration_goal: data.registration_goal,
        status: data.status,
      },
      metadata: { institution_name: data.institution_name },
    });

    return NextResponse.json({ brief: data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
