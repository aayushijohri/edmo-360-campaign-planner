"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { loginSchema } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";
import type { z } from "zod";

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [demoLoadingRole, setDemoLoadingRole] = useState<
    "marketing_user" | "admissions_advisor" | null
  >(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function handleDemoLogin(role: "marketing_user" | "admissions_advisor") {
    setServerError(null);
    setDemoLoadingRole(role);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? "Unable to sign in to demo account.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      toast.success(`Welcome back, ${data.user.name}`);
      if (data.user.role === "admissions_advisor") {
        router.push("/unauthorized");
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setServerError("Network error while signing in. Please try again.");
    } finally {
      setDemoLoadingRole(null);
    }
  }

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? "Unable to sign in.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      toast.success(`Welcome back, ${data.user.name}`);
      if (data.user.role === "admissions_advisor") {
        router.push("/unauthorized");
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setServerError("Network error while signing in. Please try again.");
    }
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex items-center gap-2.5">
            <svg
              width="36"
              height="36"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="8" fill="#0B1526" />
              <circle
                cx="16"
                cy="16"
                r="9.5"
                stroke="#2563EB"
                strokeWidth="2.5"
                strokeDasharray="46 14"
                strokeLinecap="round"
                transform="rotate(-35 16 16)"
              />
              <path
                d="M16 9.5L22.5 13L16 16.5L9.5 13L16 9.5Z"
                fill="#FFFFFF"
              />
              <path
                d="M12.25 14.9V18.35C12.25 19.35 13.95 20.5 16 20.5C18.05 20.5 19.75 19.35 19.75 18.35V14.9"
                stroke="#14B8A6"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-bold tracking-[0.03em] text-xl text-navy">EDMO</span>
            <span className="rounded bg-burgundy/10 border border-burgundy/30 text-burgundy px-1.5 py-0.5 text-[10px] font-semibold">
              360
            </span>
          </div>
          <div>
            <h1 className="font-serif text-3xl text-navy font-normal">
              Campaign Planner
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Connected University · Enrollment marketing workspace
            </p>
          </div>
        </div>

        <Card>
          <CardContent className="p-6 sm:p-7 space-y-5">
            <div>
              <p className="eyebrow text-burgundy">Sign In</p>
              <p className="text-sm text-muted-foreground mt-1">
                Enter your Connected University credentials to continue.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="marketing@connected.example.edu"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-burgundy">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-burgundy">{errors.password.message}</p>
                )}
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-md border border-burgundy-border bg-burgundy-soft px-3 py-2 text-xs text-burgundy"
                >
                  {serverError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="pt-4 border-t border-ivory-border space-y-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                One-click demo access (Connected University)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting || demoLoadingRole !== null}
                  onClick={() => handleDemoLogin("marketing_user")}
                >
                  {demoLoadingRole === "marketing_user" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Continue as Marketing"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting || demoLoadingRole !== null}
                  onClick={() => handleDemoLogin("admissions_advisor")}
                >
                  {demoLoadingRole === "admissions_advisor" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Continue as Admissions Advisor"
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-accent" />
          Protected by server-side RBAC and Supabase Row Level Security
        </p>
      </div>
    </div>
  );
}
