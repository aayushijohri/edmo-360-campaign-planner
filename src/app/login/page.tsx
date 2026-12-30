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

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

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
            <span className="h-9 w-9 rounded-lg bg-navy flex items-center justify-center">
              <span className="h-4.5 w-4.5 rounded border-[2.5px] border-gold" />
            </span>
            <span className="font-bold tracking-[0.04em] text-xl text-navy">EDMO</span>
            <span className="rounded bg-navy text-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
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

            <div className="pt-4 border-t border-ivory-border space-y-2">
              <p className="text-[11px] font-medium text-muted-foreground">
                Demo role email shortcuts
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setValue("email", "marketing@connected.example.edu")}
                >
                  Marketing Lead
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setValue("email", "advisor@connected.example.edu")}
                >
                  Admissions Advisor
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
