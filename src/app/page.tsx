import { redirect } from "next/navigation";
import { getOptionalSession } from "@/lib/auth/session";

export default async function HomePage() {
  let session = null;
  try {
    session = await getOptionalSession();
  } catch {
    redirect("/login");
  }

  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "admissions_advisor") {
    redirect("/unauthorized");
  }

  redirect("/dashboard");
}
