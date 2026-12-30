import { EventBriefForm } from "@/components/event-brief-form";

export default function NewBriefPage() {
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
      <EventBriefForm mode="create" />
    </div>
  );
}
