import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditEntityType, AuditLog } from "@/lib/types/domain";

export interface AuditEntryInput {
  userId: string;
  eventBriefId?: string | null;
  entityType: AuditEntityType;
  entityId?: string | null;
  action: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}

export interface AuditWriter {
  insert(entry: AuditEntryInput): Promise<AuditLog>;
}

/**
 * Pure audit record builder used by both the Supabase writer and unit tests.
 * Server-generated timestamp is always enforced here / by Postgres default.
 */
export function buildAuditRecord(
  input: AuditEntryInput
): Omit<AuditLog, "id" | "user"> {
  return {
    user_id: input.userId,
    event_brief_id: input.eventBriefId ?? null,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    action: input.action,
    previous_value: input.previousValue ?? null,
    new_value: input.newValue ?? null,
    metadata: input.metadata ?? {},
    created_at: new Date().toISOString(),
  };
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  input: AuditEntryInput
): Promise<AuditLog> {
  const record = buildAuditRecord(input);
  const { data, error } = await supabase
    .from("audit_logs")
    .insert({
      user_id: record.user_id,
      event_brief_id: record.event_brief_id,
      entity_type: record.entity_type,
      entity_id: record.entity_id,
      action: record.action,
      previous_value: record.previous_value,
      new_value: record.new_value,
      metadata: record.metadata,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to record audit log (${input.action}): ${error?.message ?? "Unknown error"}`
    );
  }

  return data as AuditLog;
}
