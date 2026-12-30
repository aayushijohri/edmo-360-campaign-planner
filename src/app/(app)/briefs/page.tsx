"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, ArrowRight, Loader2, Folder } from "lucide-react";
import type { EventBrief } from "@/lib/types/domain";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";

export default function BriefsListPage() {
  const [briefs, setBriefs] = useState<EventBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/briefs")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to fetch campaigns.");
        return json.briefs as EventBrief[];
      })
      .then((list) => {
        if (active) setBriefs(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading campaigns.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-burgundy">Enrollment Marketing / Portfolio</p>
          <h1 className="font-serif text-[38px] leading-[1.1] font-normal text-navy mt-1">
            Campaigns
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5">
            Manage upcoming Connected University events and continue their planning workflows.
          </p>
        </div>
        <Button asChild>
          <Link href="/briefs/new">
            <Plus className="h-4 w-4" />
            Create campaign
          </Link>
        </Button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-burgundy" />
          Loading campaigns...
        </div>
      )}

      {error && (
        <Card className="border-burgundy-border bg-burgundy-soft/50">
          <CardContent className="pt-6 text-sm text-burgundy">{error}</CardContent>
        </Card>
      )}

      {!loading && !error && briefs.length === 0 && (
        <Card>
          <CardContent className="py-16 text-center space-y-4">
            <Folder className="h-10 w-10 mx-auto text-muted-foreground/70" />
            <div>
              <h2 className="font-serif text-2xl text-navy">No campaigns yet</h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                Start with an event brief such as Connected University’s Online MBA webinar to generate channel recommendations and creative assets.
              </p>
            </div>
            <Button asChild>
              <Link href="/briefs/new">
                <Plus className="h-4 w-4" />
                Create campaign
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && briefs.length > 0 && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl text-navy">All campaigns</h2>
              <Badge variant="burgundy">{briefs.length} campaigns</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-ivory-border text-[11px] text-muted-foreground">
                  <tr>
                    <th className="text-left pb-3 font-medium">Campaign</th>
                    <th className="text-left pb-3 font-medium">Status</th>
                    <th className="text-right pb-3 font-medium">Budget</th>
                    <th className="text-right pb-3 font-medium">Goal</th>
                    <th className="text-right pb-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-border/80">
                  {briefs.map((brief) => (
                    <tr key={brief.id} className="hover:bg-ivory-subtle/40 transition-colors">
                      <td className="py-4 pr-4">
                        <Link
                          href={`/briefs/${brief.id}`}
                          className="font-semibold text-navy hover:text-burgundy transition-colors"
                        >
                          {brief.title}
                        </Link>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {formatDate(brief.event_date)} · {brief.program} · {brief.event_type}
                        </p>
                      </td>
                      <td className="py-4 pr-4">
                        <StatusBadge status={brief.status} />
                      </td>
                      <td className="py-4 text-right font-semibold text-navy tabular-nums">
                        {formatCurrency(Number(brief.paid_budget))}
                      </td>
                      <td className="py-4 text-right text-navy tabular-nums">
                        {formatNumber(brief.registration_goal)}
                      </td>
                      <td className="py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button variant="secondary" size="sm" asChild>
                            <Link href={`/briefs/${brief.id}`}>Brief</Link>
                          </Button>
                          <Button size="sm" asChild>
                            <Link href={`/briefs/${brief.id}/recommendations`}>
                              Open
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
