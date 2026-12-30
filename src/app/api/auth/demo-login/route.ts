import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createServerSupabaseClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { AppError, handleApiError } from "@/lib/errors";

const demoLoginSchema = z.object({
  role: z.enum(["marketing_user", "admissions_advisor"]),
});

export async function POST(request: Request) {
  try {
    if (!isSupabaseServerConfigured()) {
      throw new AppError(
        "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        503,
        "DATABASE_NOT_CONFIGURED"
      );
    }

    const body = await request.json().catch(() => null);
    const { role } = demoLoginSchema.parse(body);

    const email =
      role === "marketing_user"
        ? process.env.DEMO_MARKETING_EMAIL || "marketing@connected.example.edu"
        : process.env.DEMO_ADVISOR_EMAIL || "advisor@connected.example.edu";
    const password =
      role === "marketing_user"
        ? process.env.DEMO_MARKETING_PASSWORD
        : process.env.DEMO_ADVISOR_PASSWORD;

    if (!password) {
      throw new AppError(
        "One-click demo login is not configured on this server. Enter your credentials manually.",
        503,
        "DEMO_NOT_CONFIGURED"
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      throw new AppError(
        "Unable to sign in with the configured demo account.",
        401,
        "INVALID_CREDENTIALS"
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("id, email, name, role, created_at, updated_at")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) {
      throw new AppError(
        "Authenticated user is missing a profile row in public.users.",
        403,
        "PROFILE_NOT_FOUND"
      );
    }

    return NextResponse.json({ user: profile }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
