import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { AppError, ForbiddenError, UnauthorizedError } from "@/lib/errors";
import type { AppUser, UserRole } from "@/lib/types/domain";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AuthContext {
  user: AppUser;
  supabase: SupabaseClient;
}

/**
 * Pure authorization check helper (easy to unit test independently of HTTP/Next.js).
 */
export function assertRole(
  user: Pick<AppUser, "id" | "role"> | null | undefined,
  allowedRoles: UserRole[]
): asserts user is Pick<AppUser, "id" | "role"> {
  if (!user) {
    throw new UnauthorizedError("You must be signed in to perform this action.");
  }
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError(
      "Your role does not have permission to access the Campaign Planner."
    );
  }
}

export async function getOptionalSession(): Promise<AuthContext | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  // Always load the trusted role from public.users on the server.
  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("id, email, name, role, created_at, updated_at")
    .eq("id", authUser.id)
    .single();

  if (profileError || !profile) {
    throw new AppError(
      "User profile is missing in public.users. Run the demo seed script or insert the user profile row.",
      403,
      "PROFILE_NOT_FOUND"
    );
  }

  return {
    user: profile as AppUser,
    supabase,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  if (!isSupabaseServerConfigured()) {
    throw new AppError(
      "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your environment.",
      503,
      "DATABASE_NOT_CONFIGURED"
    );
  }
  const session = await getOptionalSession();
  if (!session) {
    throw new UnauthorizedError("Please sign in to continue.");
  }
  return session;
}

export async function requireMarketingUser(): Promise<AuthContext> {
  const ctx = await requireAuth();
  assertRole(ctx.user, ["marketing_user"]);
  return ctx;
}
