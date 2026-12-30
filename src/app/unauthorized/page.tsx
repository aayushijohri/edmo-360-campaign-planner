"use client";

import { useRouter } from "next/navigation";
import { ShieldAlert, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function UnauthorizedPage() {
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-burgundy-border">
        <CardContent className="p-8 space-y-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-burgundy-soft text-burgundy">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <p className="eyebrow text-burgundy">HTTP 403 / Restricted</p>
            <h1 className="font-serif text-3xl text-navy font-normal">
              Access restricted
            </h1>
            <p className="text-sm text-muted-foreground">
              Your account is assigned the <strong className="text-navy">Admissions Advisor</strong> role.
            </p>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The EDMO 360 Campaign Planner is restricted to Marketing Users across both the interface and every backend API endpoint.
          </p>
          <Button variant="secondary" className="w-full" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            Sign out and switch account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
