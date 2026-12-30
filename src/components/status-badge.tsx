import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "approved":
      return <Badge variant="success">Approved</Badge>;
    case "ready_to_launch":
      return <Badge variant="success">Ready</Badge>;
    case "launched":
    case "simulated_live":
      return <Badge variant="success">{status === "simulated_live" ? "Simulated" : "Complete"}</Badge>;
    case "plan_approved":
      return <Badge variant="success">Plan approved</Badge>;
    case "needs_revision":
    case "failed":
      return <Badge variant="burgundy">Needs edit</Badge>;
    case "assets_in_review":
      return <Badge variant="burgundy">In review</Badge>;
    case "recommendations_ready":
      return <Badge variant="default">In planning</Badge>;
    case "draft":
      return <Badge variant="burgundy">Draft</Badge>;
    default:
      return <Badge variant="outline">{status.replace(/_/g, " ")}</Badge>;
  }
}
