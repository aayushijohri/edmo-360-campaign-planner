"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { EventBrief } from "@/lib/types/domain";
import { EventBriefForm } from "@/components/event-brief-form";
import { WorkflowStepper } from "@/components/workflow-stepper";
import { Card, CardContent } from "@/components/ui/card";

export default function BriefDetailPage() {
  const params = useParams<{ id: string }>();
  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/briefs/${params.id}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Brief not found.");
        return json.brief as EventBrief;
      })
      .then((b) => {
        if (active) setBrief(b);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading brief.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
        Loading event brief...
      </div>
    );
  }

  if (error || !brief) {
    return (
      <Card className="border-burgundy-border bg-burgundy-soft/50">
        <CardContent className="pt-6 text-sm text-burgundy">
          {error ?? "Event brief not found."}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-burgundy">Campaign Workflow / 01</p>
        <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
          Event brief
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Set the event details and goals that will shape your channel and creative recommendations.
        </p>
      </div>

      <WorkflowStepper
        briefId={brief.id}
        currentStatus={brief.status}
        activeTab="brief"
      />

      <EventBriefForm mode="edit" initialBrief={brief} />
    </div>
  );
}
