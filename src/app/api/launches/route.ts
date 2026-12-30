import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { AppError, handleApiError } from "@/lib/errors";

export async function GET() {
  try {
    const { supabase, user } = await requireMarketingUser();

    const { data, error } = await supabase
      .from("campaign_launches")
      .select(
        `
        *,
        event_brief:event_briefs!inner(id, title, program, institution_name, event_date, event_time, user_id)
      `
      )
      .eq("event_brief.user_id", user.id)
      .order("launched_at", { ascending: false });

    if (error) {
      throw new AppError(error.message, 500, "DATABASE_ERROR");
    }

    return NextResponse.json({ launches: data ?? [] }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
