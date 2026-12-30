import { redirect } from "next/navigation";
import { getOptionalSession } from "@/lib/auth/session";
import { AppShell } from "@/components/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let session = null;
  try {
    session = await getOptionalSession();
  } catch {
    redirect("/login");
  }

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "marketing_user") {
    redirect("/unauthorized");
  }

  return <AppShell user={session.user}>{children}</AppShell>;
}
