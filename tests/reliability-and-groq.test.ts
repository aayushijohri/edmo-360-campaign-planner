import { describe, expect, it, vi, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  launchCampaignSafely,
  replaceAssetsSafely,
  replaceCampaignsSafely,
} from "@/lib/campaigns/persistence-service";
import {
  GroqTextGenerationProvider,
  parseJsonResponse,
} from "@/lib/generation/groq-provider";
import { GenerationService } from "@/lib/generation/generation-service";
import { TemplateTextGenerationProvider } from "@/lib/generation/template-provider";
import { parseStructuredAssetContent } from "@/lib/validation/asset-content-schemas";
import { ConflictError } from "@/lib/errors";
import type { EventBrief } from "@/lib/types/domain";

const SAMPLE_BRIEF: EventBrief = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  institution_name: "Connected University",
  event_type: "Webinar",
  program: "Online MBA",
  title: "Discover Your Future in Business",
  event_date: "2027-01-14",
  event_time: "6:00 PM",
  audience: "Working professionals interested in pursuing an MBA.",
  registration_goal: 500,
  paid_budget: 4000,
  status: "plan_approved",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Database Reliability & Atomic Persistence", () => {
  it("uses atomic RPC for campaign replacement when migration 0002 is present", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: [{ id: "c1", channel: "meta_ads" }],
      error: null,
    });
    const fakeSupabase = { rpc: rpcMock } as unknown as SupabaseClient;

    const result = await replaceCampaignsSafely(fakeSupabase, {
      briefId: SAMPLE_BRIEF.id,
      userId: SAMPLE_BRIEF.user_id,
      previousStatus: "draft",
      nextStatus: "recommendations_ready",
      rows: [{ channel: "meta_ads" }],
      metadata: {},
    });

    expect(result.mode).toBe("atomic_rpc");
    expect(result.campaigns).toHaveLength(1);
    expect(rpcMock).toHaveBeenCalledWith(
      "replace_event_campaigns",
      expect.objectContaining({ p_brief_id: SAMPLE_BRIEF.id })
    );
  });

  it("never deletes existing campaigns when fallback upsert fails", async () => {
    const deleteSpy = vi.fn();
    const fakeSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "42883", message: "missing" } }),
      from: (table: string) => {
        if (table === "campaigns") {
          return {
            upsert: () => ({
              select: async () => ({ data: null, error: { message: "DB write failed" } }),
            }),
            delete: deleteSpy,
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    await expect(
      replaceCampaignsSafely(fakeSupabase, {
        briefId: SAMPLE_BRIEF.id,
        userId: SAMPLE_BRIEF.user_id,
        previousStatus: "draft",
        nextStatus: "recommendations_ready",
        rows: [{ channel: "meta_ads" }],
        metadata: {},
      })
    ).rejects.toThrow("DB write failed");

    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("never deletes existing assets when fallback insert fails", async () => {
    const deleteSpy = vi.fn();
    const fakeSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } }),
      from: (table: string) => {
        if (table === "assets") {
          return {
            select: () => ({
              eq: async () => ({ data: [{ id: "old-asset-1" }], error: null }),
            }),
            insert: () => ({
              select: async () => ({ data: null, error: { message: "Insert failed" } }),
            }),
            delete: deleteSpy,
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    await expect(
      replaceAssetsSafely(fakeSupabase, {
        briefId: SAMPLE_BRIEF.id,
        userId: SAMPLE_BRIEF.user_id,
        previousStatus: "plan_approved",
        rows: [{ title: "New Ad" }],
        metadata: {},
      })
    ).rejects.toThrow("Insert failed");

    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("rolls back launch record when downstream brief status update fails", async () => {
    const deleteLaunchEq = vi.fn().mockResolvedValue({ error: null });
    const fakeSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "42883", message: "missing" } }),
      from: (table: string) => {
        if (table === "campaign_launches") {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: "launch-99", event_brief_id: SAMPLE_BRIEF.id },
                  error: null,
                }),
              }),
            }),
            delete: () => ({ eq: deleteLaunchEq }),
          };
        }
        if (table === "campaigns") {
          return {
            update: () => ({ in: async () => ({ error: null }) }),
          };
        }
        if (table === "event_briefs") {
          return {
            update: () => ({
              eq: () => ({
                eq: async () => ({ error: { message: "brief update failed" } }),
              }),
            }),
          };
        }
        return {};
      },
    } as unknown as SupabaseClient;

    await expect(
      launchCampaignSafely(fakeSupabase, {
        briefId: SAMPLE_BRIEF.id,
        userId: SAMPLE_BRIEF.user_id,
        previousStatus: "ready_to_launch",
        selectedCampaignIds: ["c1"],
        campaignsSnapshot: [{ channel: "meta_ads" }],
        assetsSnapshot: [],
        totalBudget: 1200,
        estimatedRegistrations: 100,
        metadata: {},
      })
    ).rejects.toThrow("rolled back");

    expect(deleteLaunchEq).toHaveBeenCalledWith("id", "launch-99");
  });

  it("maps duplicate launch unique constraint (23505) to 409 ConflictError", async () => {
    const fakeSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "23505", message: "duplicate" } }),
    } as unknown as SupabaseClient;

    await expect(
      launchCampaignSafely(fakeSupabase, {
        briefId: SAMPLE_BRIEF.id,
        userId: SAMPLE_BRIEF.user_id,
        previousStatus: "launched",
        selectedCampaignIds: ["c1"],
        campaignsSnapshot: [],
        assetsSnapshot: [],
        totalBudget: 0,
        estimatedRegistrations: 0,
        metadata: {},
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("Groq Provider (openai/gpt-oss-120b) & Fallback Behaviour", () => {
  it("strips markdown JSON fences cleanly and rejects malformed JSON", () => {
    const parsed = parseJsonResponse('```json\n{"headline":"Hi"}\n```');
    expect(parsed).toEqual({ headline: "Hi" });
    expect(() => parseJsonResponse("not-valid-json")).toThrow();
  });

  it("calls Groq OpenAI-compatible endpoint with openai/gpt-oss-120b on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                primaryText: "Join Connected University on January 14 to explore our Online MBA.",
                headline: "Online MBA Live Webinar",
                description: "Interactive Q&A with faculty and advisors.",
                callToAction: "Register Now",
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GroqTextGenerationProvider({ apiKey: "test-groq-key" });
    const result = await provider.generateAdCopy({
      brief: SAMPLE_BRIEF,
      channel: "meta_ads",
      targetAudience: SAMPLE_BRIEF.audience,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.groq.com/openai/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("openai/gpt-oss-120b"),
      })
    );
    expect(result.provider).toBe("groq");
  });

  it("rejects calls when GROQ_API_KEY is missing", async () => {
    const provider = new GroqTextGenerationProvider({ apiKey: "" });
    await expect(
      provider.generateAdCopy({
        brief: SAMPLE_BRIEF,
        channel: "meta_ads",
        targetAudience: SAMPLE_BRIEF.audience,
      })
    ).rejects.toThrow("GROQ_API_KEY is not configured.");
  });

  it("handles Groq HTTP API errors cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => "Service temporarily unavailable",
      })
    );

    const provider = new GroqTextGenerationProvider({ apiKey: "test-groq-key" });
    await expect(
      provider.generateAdCopy({
        brief: SAMPLE_BRIEF,
        channel: "meta_ads",
        targetAudience: SAMPLE_BRIEF.audience,
      })
    ).rejects.toThrow("HTTP 503");
  });

  it("enforces timeout cleanly when Groq hangs", async () => {
    const provider = new GroqTextGenerationProvider({
      timeoutMs: 30,
      generateTextFn: () => new Promise(() => {}),
    });

    await expect(
      provider.generateAdCopy({
        brief: SAMPLE_BRIEF,
        channel: "meta_ads",
        targetAudience: SAMPLE_BRIEF.audience,
      })
    ).rejects.toThrow("timed out");
  });

  it("retries once to self-repair an overlong Google headline", async () => {
    const calls: string[] = [];
    const provider = new GroqTextGenerationProvider({
      maxRepairAttempts: 1,
      generateTextFn: async (prompt) => {
        calls.push(prompt);
        if (calls.length === 1) {
          return JSON.stringify({
            headline: "This Google Headline Is Way Too Long For The Limit",
            description: "Explore our Online MBA webinar on Jan 14. Register free.",
            callToAction: "Register",
          });
        }
        return JSON.stringify({
          headline: "Online MBA Live Webinar",
          description: "Explore our Online MBA webinar on Jan 14. Register free.",
          callToAction: "Register",
        });
      },
    });

    const result = await provider.generateAdCopy({
      brief: SAMPLE_BRIEF,
      channel: "google_search",
      targetAudience: SAMPLE_BRIEF.audience,
    });

    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain("failed compliance validation");
    expect((result.structured_content as { headline: string }).headline).toBe(
      "Online MBA Live Webinar"
    );
    expect(result.provider).toBe("groq");
  });

  it("reports fallbackUsed accurately when Groq fails and falls back to template", async () => {
    const failingGroq = new GroqTextGenerationProvider({
      generateTextFn: async () => {
        throw new Error("HTTP 429 quota exceeded");
      },
    });

    const service = new GenerationService({
      preferredProvider: "groq",
      groqProvider: failingGroq,
      templateProvider: new TemplateTextGenerationProvider(),
    });

    const result = await service.generateAdCopy({
      brief: SAMPLE_BRIEF,
      channel: "meta_ads",
      targetAudience: SAMPLE_BRIEF.audience,
    });

    expect(result.provider).toBe("template");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackReason).toContain("429");
  });

  it("reports provider='groq' and fallbackUsed=false when Groq succeeds", async () => {
    const workingGroq = new GroqTextGenerationProvider({
      generateTextFn: async () =>
        JSON.stringify({
          primaryText: "Explore our Online MBA program live on January 14.",
          headline: "Online MBA Webinar",
          description: "Connect with faculty and advisors.",
          callToAction: "Register Now",
        }),
    });

    const service = new GenerationService({
      preferredProvider: "groq",
      groqProvider: workingGroq,
      templateProvider: new TemplateTextGenerationProvider(),
    });

    const result = await service.generateAdCopy({
      brief: SAMPLE_BRIEF,
      channel: "meta_ads",
      targetAudience: SAMPLE_BRIEF.audience,
    });

    expect(result.provider).toBe("groq");
    expect(result.fallbackUsed).toBe(false);
  });
});

describe("Strict Asset Structured Content Validation", () => {
  it("rejects malformed structured_content payloads on asset edit", () => {
    expect(() =>
      parseStructuredAssetContent("advertisement", "meta_ads", { foo: "bar" })
    ).toThrow();
    expect(() =>
      parseStructuredAssetContent("advertisement", "google_search", {
        headline: "Valid",
      })
    ).toThrow();
    expect(() =>
      parseStructuredAssetContent("registration_form", null, {
        formTitle: "Missing fields",
      })
    ).toThrow();
  });

  it("accepts well-formed social ad structured_content", () => {
    const parsed = parseStructuredAssetContent("advertisement", "meta_ads", {
      primaryText: "Join Connected University for our Online MBA webinar.",
      headline: "Online MBA Info Session",
      description: "Live Q&A with faculty on January 14.",
      callToAction: "Register Now",
    });
    expect((parsed as { headline: string }).headline).toBe(
      "Online MBA Info Session"
    );
  });
});
