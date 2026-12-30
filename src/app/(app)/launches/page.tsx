"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, ArrowRight, Rocket } from "lucide-react";
import type { CampaignLaunch } from "@/lib/types/domain";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface LaunchRow extends CampaignLaunch {
  event_brief?: {
    id: string;
    title: string;
    program: string;
    institution_name: string;
  };
}

export default function LaunchHistoryPage() {
  const [launches, setLaunches] = useState<LaunchRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/launches")
      .then((res) => (res.ok ? res.json() : { launches: [] }))
      .then((json) => setLaunches(json.launches ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-burgundy">Campaign Operations / Launches</p>
        <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
          Simulated launches
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          All recorded campaign launch snapshots and simulated delivery identifiers.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
          Loading launch history...
        </div>
      ) : launches.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <Rocket className="h-10 w-10 mx-auto text-muted-foreground/70" />
            <h2 className="font-serif text-2xl text-navy">No launches yet</h2>
            <p className="text-sm text-muted-foreground">
              Approve a campaign plan and all required assets to record a simulated launch.
            </p>
            <Button asChild size="sm">
              <Link href="/briefs">View campaigns</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {launches.map((launch) => (
            <div
              key={launch.id}
              className="rounded-2xl bg-navy text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <p className="eyebrow text-gold">Simulated Live</p>
                <h2 className="font-serif text-2xl text-white font-normal">
                  {launch.event_brief?.title ?? "Campaign Launch"}
                </h2>
                <p className="text-xs text-slate-300">
                  {formatDateTime(launch.launched_at)} ·{" "}
                  {formatCurrency(Number(launch.total_budget))} budget ·{" "}
                  {formatNumber(launch.estimated_registrations)} forecast regs
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Badge variant="navy">
                    {launch.selected_campaigns_snapshot.length} channels
                  </Badge>
                  <Badge variant="navy">
                    {launch.assets_snapshot.length} approved assets
                  </Badge>
                </div>
              </div>
              <Button variant="gold" size="sm" asChild className="shrink-0">
                <Link href={`/briefs/${launch.event_brief_id}/launch`}>
                  View manifest
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
