import { describe, expect, it } from "vitest";
import { TemplateTextGenerationProvider } from "@/lib/generation/template-provider";
import { GenerationService } from "@/lib/generation/generation-service";
import type { TextGenerationProvider } from "@/lib/generation/provider-interface";
import { validateAsset } from "@/lib/validation/asset-validation-service";
import { buildAuditRecord } from "@/lib/audit/audit-service";
import type { ChannelKey, EventBrief } from "@/lib/types/domain";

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

describe("Text Generation Architecture", () => {
  it("template generator works completely offline without an API key and produces valid assets", async () => {
    const provider = new TemplateTextGenerationProvider();
    const channels: ChannelKey[] = [
      "meta_ads",
      "google_search",
      "linkedin_ads",
      "retargeting",
      "email_marketing",
      "organic_marketing",
    ];

    for (const channel of channels) {
      const ad = await provider.generateAdCopy({
        brief: SAMPLE_BRIEF,
        channel,
        targetAudience: SAMPLE_BRIEF.audience,
      });
      expect(ad.provider).toBe("template");
      expect(ad.content.length).toBeGreaterThan(10);

      const check = validateAsset({
        asset_type: "advertisement",
        channel,
        title: ad.title,
        content: ad.content,
        structured_content: ad.structured_content,
      });
      expect(check.valid).toBe(true);
    }

    const lp = await provider.generateLandingPage({ brief: SAMPLE_BRIEF });
    expect(
      validateAsset({
        asset_type: "landing_page",
        channel: null,
        title: lp.title,
        content: lp.content,
        structured_content: lp.structured_content,
      }).valid
    ).toBe(true);

    const form = await provider.generateRegistrationForm({ brief: SAMPLE_BRIEF });
    expect(
      validateAsset({
        asset_type: "registration_form",
        channel: null,
        title: form.title,
        content: form.content,
        structured_content: form.structured_content,
      }).valid
    ).toBe(true);
  });

  it("falls back to template provider when Groq provider fails", async () => {
    const failingGroq: TextGenerationProvider = {
      name: "groq",
      async generateAdCopy() {
        throw new Error("Simulated Groq 429 rate limit");
      },
      async generateLandingPage() {
        throw new Error("Simulated timeout");
      },
      async generateRegistrationForm() {
        throw new Error("Simulated invalid JSON");
      },
    };

    const service = new GenerationService({
      preferredProvider: "groq",
      groqProvider: failingGroq,
      templateProvider: new TemplateTextGenerationProvider(),
    });

    const result = await service.generateAdCopy({
      brief: SAMPLE_BRIEF,
      channel: "google_search",
      targetAudience: SAMPLE_BRIEF.audience,
    });
    expect(result.provider).toBe("template");
    expect(result.content).toContain("Headline:");
  });
});

describe("Audit Log Records", () => {
  it("builds server-timestamped audit entries for edit, approve, and launch actions", () => {
    const edit = buildAuditRecord({
      userId: SAMPLE_BRIEF.user_id,
      eventBriefId: SAMPLE_BRIEF.id,
      entityType: "asset",
      entityId: "asset-1",
      action: "asset.edited",
      previousValue: { status: "draft" },
      newValue: { status: "draft" },
    });

    const approve = buildAuditRecord({
      userId: SAMPLE_BRIEF.user_id,
      eventBriefId: SAMPLE_BRIEF.id,
      entityType: "asset",
      entityId: "asset-1",
      action: "asset.approved",
      previousValue: { status: "draft" },
      newValue: { status: "approved" },
    });

    const launch = buildAuditRecord({
      userId: SAMPLE_BRIEF.user_id,
      eventBriefId: SAMPLE_BRIEF.id,
      entityType: "campaign_launch",
      entityId: "launch-1",
      action: "campaign.launched",
      newValue: { simulated: true, total_budget: 3750 },
    });

    for (const entry of [edit, approve, launch]) {
      expect(entry.user_id).toBe(SAMPLE_BRIEF.user_id);
      expect(Number.isNaN(new Date(entry.created_at).getTime())).toBe(false);
    }
    expect(edit.action).toBe("asset.edited");
    expect(approve.action).toBe("asset.approved");
    expect(launch.action).toBe("campaign.launched");
  });
});
