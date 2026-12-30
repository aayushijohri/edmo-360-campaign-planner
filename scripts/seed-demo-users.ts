/**
 * Seeds the two fictional Connected University demo users into Supabase Auth
 * and public.users. Reads passwords strictly from environment variables so
 * no credentials are ever hardcoded in source control.
 *
 * Usage:
 *   DEMO_MARKETING_PASSWORD=... DEMO_ADVISOR_PASSWORD=... npm run seed
 */
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

async function main() {
  loadEnvConfig(process.cwd());

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const marketingEmail =
    process.env.DEMO_MARKETING_EMAIL ?? "marketing@connected.example.edu";
  const marketingPassword = process.env.DEMO_MARKETING_PASSWORD;
  const advisorEmail =
    process.env.DEMO_ADVISOR_EMAIL ?? "advisor@connected.example.edu";
  const advisorPassword = process.env.DEMO_ADVISOR_PASSWORD;

  if (!marketingPassword || !advisorPassword) {
    throw new Error(
      "Provide DEMO_MARKETING_PASSWORD and DEMO_ADVISOR_PASSWORD environment variables."
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const demoUsers = [
    {
      email: marketingEmail,
      password: marketingPassword,
      name: "Maya Lin",
      role: "marketing_user" as const,
    },
    {
      email: advisorEmail,
      password: advisorPassword,
      name: "Alex Rivera",
      role: "admissions_advisor" as const,
    },
  ];

  const { data: existingList } = await admin.auth.admin.listUsers();
  const existingByEmail = new Map(
    (existingList?.users ?? []).map((u) => [u.email?.toLowerCase(), u])
  );

  for (const demo of demoUsers) {
    let userId = existingByEmail.get(demo.email.toLowerCase())?.id;

    if (!userId) {
      const { data, error } = await admin.auth.admin.createUser({
        email: demo.email,
        password: demo.password,
        email_confirm: true,
        user_metadata: { name: demo.name },
      });
      if (error || !data.user) {
        throw new Error(`Failed to create ${demo.email}: ${error?.message}`);
      }
      userId = data.user.id;
      console.log(`Created Auth user: ${demo.email} (${demo.role})`);
    } else {
      console.log(`Auth user already exists: ${demo.email}`);
    }

    const { error: profileError } = await admin.from("users").upsert(
      {
        id: userId,
        email: demo.email,
        name: demo.name,
        role: demo.role,
      },
      { onConflict: "id" }
    );
    if (profileError) {
      throw new Error(
        `Failed to upsert profile for ${demo.email}: ${profileError.message}`
      );
    }
    console.log(`Synced public.users profile for ${demo.email} (${demo.role})`);
  }

  console.log("Demo user seeding complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
