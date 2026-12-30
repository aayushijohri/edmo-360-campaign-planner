import { NextResponse } from "next/server";
import { requireMarketingUser } from "@/lib/auth/session";
import { AppError, handleApiError } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireMarketingUser();
    const { searchParams } = new URL(request.url);

    const actionFilter = searchParams.get("action")?.trim();
    const briefFilter = searchParams.get("event_brief_id")?.trim();
    const fromDate = searchParams.get("date_from")?.trim();
    const toDate = searchParams.get("date_to")?.trim();

    let query = supabase
      .from("audit_logs")
      .select(
        `
        *,
        user:users(id, name, email, role)
      `
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (actionFilter && actionFilter !== "all") {
      query = query.ilike("action", `%${actionFilter}%`);
    }
    if (briefFilter && briefFilter !== "all") {
      query = query.eq("event_brief_id", briefFilter);
    }
    if (fromDate) {
      query = query.gte("created_at", `${fromDate}T00:00:00.000Z`);
    }
    if (toDate) {
      query = query.lte("created_at", `${toDate}T23:59:59.999Z`);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(error.message, 500, "DATABASE_ERROR");
    }

    return NextResponse.json({ logs: data ?? [] }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
