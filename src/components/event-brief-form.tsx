"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import {
  eventBriefInputSchema,
  type EventBriefInput,
} from "@/lib/validation/schemas";
import type { EventBrief } from "@/lib/types/domain";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/form-controls";

interface EventBriefFormProps {
  mode: "create" | "edit";
  initialBrief?: EventBrief;
}

const SAMPLE_BRIEF: EventBriefInput = {
  institution_name: "Connected University",
  event_type: "Webinar",
  event_modality: "online",
  program: "Online MBA",
  title: "Discover Your Future in Business",
  event_date: "2027-01-14",
  event_time: "6:00 PM",
  audience: "Working professionals interested in pursuing an MBA.",
  registration_goal: 500,
  paid_budget: 4000,
};

export function EventBriefForm({ mode, initialBrief }: EventBriefFormProps) {
  const router = useRouter();
  const isLocked = initialBrief?.status === "launched";

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<EventBriefInput>({
    resolver: zodResolver(eventBriefInputSchema),
    defaultValues: initialBrief
      ? {
          institution_name: initialBrief.institution_name,
          event_type: initialBrief.event_type,
          event_modality: initialBrief.event_modality ?? "online",
          program: initialBrief.program,
          title: initialBrief.title,
          event_date: initialBrief.event_date,
          event_time: initialBrief.event_time,
          audience: initialBrief.audience,
          registration_goal: Number(initialBrief.registration_goal),
          paid_budget: Number(initialBrief.paid_budget),
        }
      : {
          institution_name: "Connected University",
          event_type: "Webinar",
          event_modality: "online",
          program: "",
          title: "",
          event_date: "2027-01-14",
          event_time: "6:00 PM",
          audience: "",
          registration_goal: 500,
          paid_budget: 4000,
        },
  });

  const watchedTitle = watch("title");
  const watchedDate = watch("event_date");
  const watchedTime = watch("event_time");
  const watchedInstitution = watch("institution_name");
  const watchedProgram = watch("program");
  const watchedModality = watch("event_modality");

  async function onSubmit(values: EventBriefInput) {
    try {
      const endpoint =
        mode === "create" ? "/api/briefs" : `/api/briefs/${initialBrief?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();

      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to save event brief.");
        return;
      }

      const saved = json.brief as EventBrief;
      if (mode === "create") {
        toast.success("Event brief saved. Moving to channel recommendations.");
        router.push(`/briefs/${saved.id}/recommendations`);
      } else if (json.approvalsInvalidated) {
        toast.warning(
          "Brief updated. Dependent plan and asset approvals were reset for re-review."
        );
        router.push(`/briefs/${saved.id}/recommendations`);
      } else {
        toast.success("Event brief updated.");
        router.refresh();
      }
    } catch {
      toast.error("Network error while saving event brief.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Editorial Form Card */}
        <Card className="lg:col-span-8">
          <CardContent className="p-6 sm:p-7 space-y-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-serif text-2xl text-navy">Event details</h2>
              <div className="flex items-center gap-2">
                {mode === "create" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      reset(SAMPLE_BRIEF);
                      toast.info("Loaded sample Online MBA webinar details.");
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-burgundy" />
                    Load sample
                  </Button>
                )}
                {initialBrief && (
                  <Badge variant="burgundy">
                    {isLocked ? "Launched" : "Draft saved"}
                  </Badge>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="title">Event name</Label>
                <Input
                  id="title"
                  disabled={isLocked}
                  placeholder="Discover Your Future in Business"
                  {...register("title")}
                />
                {errors.title && (
                  <p className="text-xs text-burgundy">{errors.title.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="event_type">Event type</Label>
                  <Input
                    id="event_type"
                    disabled={isLocked}
                    placeholder="Webinar, Campus workshop..."
                    {...register("event_type")}
                  />
                  {errors.event_type && (
                    <p className="text-xs text-burgundy">{errors.event_type.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event_modality">Event modality</Label>
                  <select
                    id="event_modality"
                    disabled={isLocked}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-navy ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    {...register("event_modality")}
                  >
                    <option value="online">Online</option>
                    <option value="in_person">In-person</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                  {errors.event_modality && (
                    <p className="text-xs text-burgundy">{errors.event_modality.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="program">Academic program</Label>
                  <Input
                    id="program"
                    disabled={isLocked}
                    placeholder="Online MBA"
                    {...register("program")}
                  />
                  {errors.program && (
                    <p className="text-xs text-burgundy">{errors.program.message}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="event_date">Event date</Label>
                  <Input
                    id="event_date"
                    type="date"
                    disabled={isLocked}
                    {...register("event_date")}
                  />
                  {errors.event_date && (
                    <p className="text-xs text-burgundy">{errors.event_date.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event_time">Time and timezone</Label>
                  <Input
                    id="event_time"
                    disabled={isLocked}
                    placeholder="6:00 PM EST"
                    {...register("event_time")}
                  />
                  {errors.event_time && (
                    <p className="text-xs text-burgundy">{errors.event_time.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="institution_name">Institution</Label>
                <Input
                  id="institution_name"
                  disabled={isLocked}
                  placeholder="Connected University"
                  {...register("institution_name")}
                />
                {errors.institution_name && (
                  <p className="text-xs text-burgundy">
                    {errors.institution_name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-ivory-border space-y-4">
              <h2 className="font-serif text-2xl text-navy">Audience &amp; goals</h2>

              <div className="space-y-1.5">
                <Label htmlFor="audience">Target audience</Label>
                <Textarea
                  id="audience"
                  rows={3}
                  disabled={isLocked}
                  placeholder="Working professionals interested in pursuing an MBA."
                  {...register("audience")}
                />
                {errors.audience && (
                  <p className="text-xs text-burgundy">{errors.audience.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="registration_goal">Registration target</Label>
                  <Input
                    id="registration_goal"
                    type="number"
                    min={1}
                    step={1}
                    disabled={isLocked}
                    placeholder="500"
                    {...register("registration_goal", { valueAsNumber: true })}
                  />
                  {errors.registration_goal && (
                    <p className="text-xs text-burgundy">
                      {errors.registration_goal.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="paid_budget">Marketing budget (USD)</Label>
                  <Input
                    id="paid_budget"
                    type="number"
                    min={0}
                    step={50}
                    disabled={isLocked}
                    placeholder="4000"
                    {...register("paid_budget", { valueAsNumber: true })}
                  />
                  {errors.paid_budget && (
                    <p className="text-xs text-burgundy">
                      {errors.paid_budget.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {isLocked && (
              <div className="rounded-lg border border-teal-border bg-teal-soft px-4 py-2.5 text-xs text-teal-accent">
                This campaign has completed a simulated launch and its brief is locked for audit integrity.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Sidebars: Midnight Navy Snapshot + Warm Planning Note */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl bg-navy text-white p-6 space-y-3">
            <p className="eyebrow text-gold">Campaign Snapshot</p>
            <h3 className="font-serif text-[26px] leading-snug font-normal text-white">
              {watchedTitle || "Untitled event"}
            </h3>
            <p className="text-xs text-slate-300">
              {watchedDate ? formatDate(watchedDate) : "Date TBD"} ·{" "}
              {watchedTime || "Time TBD"}
            </p>
            <p className="text-xs text-slate-400">
              {watchedInstitution || "Connected University"}
              {watchedProgram ? ` · ${watchedProgram}` : ""}
              {watchedModality
                ? ` · ${
                    watchedModality === "in_person"
                      ? "In-person"
                      : watchedModality === "hybrid"
                        ? "Hybrid"
                        : "Online"
                  }`
                : ""}
            </p>
          </div>

          <div className="rounded-xl bg-ivory-subtle border border-ivory-border p-6 space-y-2">
            <p className="eyebrow text-burgundy">Planning Note</p>
            <h3 className="font-serif text-xl text-burgundy font-normal">
              Start with the audience
            </h3>
            <p className="text-xs text-navy/80 leading-relaxed">
              The audience, event date, and registration target directly inform the recommended channels, spend allocation, and creative messaging.
            </p>
          </div>
        </div>
      </div>

      {/* Editorial Footer Bar */}
      <div className="pt-4 border-t border-ivory-border flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.push("/briefs")}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>

        {!isLocked ? (
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                {mode === "create" ? "Save & plan channels" : "Save changes"}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        ) : (
          initialBrief && (
            <Button
              type="button"
              onClick={() => router.push(`/briefs/${initialBrief.id}/recommendations`)}
            >
              View channel mix
              <ArrowRight className="h-4 w-4" />
            </Button>
          )
        )}
      </div>
    </form>
  );
}
