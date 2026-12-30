import { NextResponse } from "next/server";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { AppError, handleApiError } from "@/lib/errors";
import { loginSchema } from "@/lib/validation/schemas";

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
    const parsed = loginSchema.parse(body);

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.email,
      password: parsed.password,
    });

    if (error || !data.user) {
      throw new AppError(
        "Invalid email or password.",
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
