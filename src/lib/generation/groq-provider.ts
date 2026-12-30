import { z } from "zod";
import { CHANNEL_META } from "@/lib/types/domain";
import { validateAsset } from "@/lib/validation/asset-validation-service";
import {
  serializeAdContent,
  serializeLandingPage,
  serializeRegistrationForm,
} from "./template-provider";
import type {
  AdGenerationRequest,
  AdGenerationResponse,
  LandingPageGenerationRequest,
  LandingPageGenerationResponse,
  RegistrationFormGenerationRequest,
  RegistrationFormGenerationResponse,
  TextGenerationProvider,
} from "./provider-interface";

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";

const googleAdSchema = z.object({
  headline: z.string().trim().min(1),
  headline2: z.string().trim().optional(),
  description: z.string().trim().min(1),
  description2: z.string().trim().optional(),
  callToAction: z.string().trim().min(1),
  displayUrl: z.string().trim().optional(),
});

const socialAdSchema = z.object({
  primaryText: z.string().trim().min(1),
  headline: z.string().trim().min(1),
  description: z.string().trim().min(1),
  callToAction: z.string().trim().min(1),
});

const emailAdSchema = z.object({
  subject: z.string().trim().min(1),
  previewText: z.string().trim().min(1),
  body: z.string().trim().min(1),
  callToAction: z.string().trim().min(1),
});

const landingPageSchema = z.object({
  heroTitle: z.string().trim().min(1),
  heroSubtitle: z.string().trim().min(1),
  institutionName: z.string().trim().min(1),
  programName: z.string().trim().min(1),
  eventDate: z.string().trim().min(1),
  eventTime: z.string().trim().min(1),
  targetAudience: z.string().trim().min(1),
  introduction: z.string().trim().min(1),
  benefits: z.array(z.string().trim().min(1)).min(2),
  agenda: z.array(z.object({ time: z.string(), topic: z.string() })).min(2),
  ctaText: z.string().trim().min(1),
  footerNote: z.string().trim().min(1),
});

const registrationFormSchema = z.object({
  formTitle: z.string().trim().min(1),
  formDescription: z.string().trim().min(1),
  submitLabel: z.string().trim().min(1),
  fields: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        label: z.string().trim().min(1),
        type: z.enum(["text", "email", "tel", "select", "textarea", "checkbox"]),
        required: z.boolean(),
        placeholder: z.string().optional(),
        options: z.array(z.string()).optional(),
        defaultChecked: z.boolean().optional(),
        isEmailConsent: z.boolean().optional(),
      })
    )
    .min(3),
  privacyNote: z.string().trim().min(1),
});

export function parseJsonResponse(raw: string): unknown {
  const trimmed = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(trimmed);
}

export interface GroqProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRepairAttempts?: number;
  /** Optional raw text generator hook for deterministic unit testing */
  generateTextFn?: (prompt: string) => Promise<string>;
}

/**
 * Optional Groq LLM provider (OpenAI-compatible Chat Completions API).
 * Defaults to model `openai/gpt-oss-120b` at `https://api.groq.com/openai/v1`.
 * Uses GROQ_API_KEY exclusively on the server with AbortController timeouts,
 * timer cleanup, Zod response validation, variation awareness, and self-repair retries.
 */
export class GroqTextGenerationProvider implements TextGenerationProvider {
  public readonly name = "groq" as const;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRepairAttempts: number;
  private readonly generateTextFn?: (prompt: string) => Promise<string>;

  constructor(options?: GroqProviderOptions) {
    this.apiKey = options?.apiKey ?? process.env.GROQ_API_KEY ?? "";
    this.model = options?.model ?? process.env.GROQ_MODEL ?? GROQ_DEFAULT_MODEL;
    this.baseUrl = (options?.baseUrl ?? process.env.GROQ_BASE_URL ?? GROQ_BASE_URL).replace(
      /\/+$/,
      ""
    );
    this.timeoutMs = options?.timeoutMs ?? 20000;
    this.maxRepairAttempts = options?.maxRepairAttempts ?? 1;
    this.generateTextFn = options?.generateTextFn;
  }

  private async callJson(prompt: string): Promise<unknown> {
    if (!this.generateTextFn && !this.apiKey) {
      throw new Error("GROQ_API_KEY is not configured.");
    }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Groq request timed out after ${this.timeoutMs}ms`));
        }, this.timeoutMs);
      });

      const requestPromise = this.generateTextFn
        ? this.generateTextFn(prompt)
        : (async () => {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${this.apiKey}`,
              },
              body: JSON.stringify({
                model: this.model,
                messages: [
                  {
                    role: "system",
                    content:
                      "You are a higher-education marketing copywriter. Always respond with strictly valid JSON and never promise guaranteed admission, acceptance, jobs, salaries, or career outcomes.",
                  },
                  { role: "user", content: prompt },
                ],
                response_format: { type: "json_object" },
                temperature: 0.7,
              }),
              signal: controller.signal,
            });

            if (!response.ok) {
              const errText = await response.text().catch(() => "");
              throw new Error(
                `Groq API error (HTTP ${response.status})${errText ? `: ${errText.slice(0, 200)}` : ""}`
              );
            }

            const data = (await response.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            return data.choices?.[0]?.message?.content ?? "";
          })();

      const text = await Promise.race([requestPromise, timeoutPromise]);
      if (!text || !text.trim()) {
        throw new Error("Groq returned an empty response.");
      }
      return parseJsonResponse(text);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  async generateAdCopy(
    request: AdGenerationRequest
  ): Promise<AdGenerationResponse> {
    const { brief, channel, targetAudience, variationSeed = 0 } = request;
    const meta = CHANNEL_META[channel];

    const shapeHint =
      channel === "google_search"
        ? `{ "headline": "<=30 chars", "headline2": "<=30 chars", "description": "<=90 chars", "description2": "<=90 chars", "callToAction": "string", "displayUrl": "string" }`
        : channel === "email_marketing"
          ? `{ "subject": "string", "previewText": "string", "body": "string", "callToAction": "string" }`
          : `{ "primaryText": "string", "headline": "string", "description": "string", "callToAction": "string" }`;

    const basePrompt = [
      `Write compliant, compelling ${meta.label} ad copy for ${brief.institution_name}:`,
      `Title: ${brief.title}`,
      `Type: ${brief.event_type}`,
      `Program: ${brief.program}`,
      `Date: ${brief.event_date} at ${brief.event_time}`,
      `Target audience: ${targetAudience}`,
      `Creative angle seed: ${variationSeed} (vary phrasing and hook cleanly).`,
      `Rules:`,
      `- NEVER guarantee admission, acceptance, job placement, salary, or career outcomes.`,
      channel === "google_search"
        ? `- Strictly keep headline and headline2 <= 30 characters, description and description2 <= 90 characters.`
        : `- Tailor tone specifically for ${meta.label}.`,
      `Return ONLY valid JSON matching: ${shapeHint}`,
    ].join("\n");

    let prompt = basePrompt;
    let lastResponse: AdGenerationResponse | null = null;

    for (let attempt = 0; attempt <= this.maxRepairAttempts; attempt++) {
      const parsedRaw = await this.callJson(prompt);
      const structured =
        channel === "google_search"
          ? googleAdSchema.parse(parsedRaw)
          : channel === "email_marketing"
            ? emailAdSchema.parse(parsedRaw)
            : socialAdSchema.parse(parsedRaw);

      const candidate: AdGenerationResponse = {
        title: `${meta.label} — ${brief.title}`,
        content: serializeAdContent(channel, structured),
        structured_content: structured,
        provider: this.name,
      };
      lastResponse = candidate;

      const check = validateAsset({
        asset_type: "advertisement",
        channel,
        title: candidate.title,
        content: candidate.content,
        structured_content: candidate.structured_content,
      });

      if (check.valid || attempt === this.maxRepairAttempts) {
        return candidate;
      }

      prompt = [
        basePrompt,
        "",
        "Your previous output failed compliance validation:",
        ...check.errors.map((e) => `- ${e.message}`),
        "Fix every issue above and return ONLY the corrected JSON.",
      ].join("\n");
    }

    return lastResponse!;
  }

  async generateLandingPage(
    request: LandingPageGenerationRequest
  ): Promise<LandingPageGenerationResponse> {
    const { brief, variationSeed = 0 } = request;
    const prompt = [
      `Create event landing page copy as JSON for ${brief.institution_name}.`,
      `Event: ${brief.title} (${brief.event_type}), Program: ${brief.program}`,
      `Date: ${brief.event_date} at ${brief.event_time}, Audience: ${brief.audience}`,
      `Variation seed: ${variationSeed}`,
      `Never guarantee admission, acceptance, jobs, salaries, or academic outcomes.`,
      `Return ONLY JSON with keys: heroTitle, heroSubtitle, institutionName, programName, eventDate, eventTime, targetAudience, introduction, benefits (array of 4 strings), agenda (array of {time, topic}), ctaText, footerNote.`,
    ].join("\n");

    const structured = landingPageSchema.parse(await this.callJson(prompt));
    return {
      title: `Landing Page — ${brief.title}`,
      content: serializeLandingPage(structured),
      structured_content: structured,
      provider: this.name,
    };
  }

  async generateRegistrationForm(
    request: RegistrationFormGenerationRequest
  ): Promise<RegistrationFormGenerationResponse> {
    const { brief, variationSeed = 0 } = request;
    const prompt = [
      `Create an event registration form configuration as JSON for ${brief.institution_name}.`,
      `Event: ${brief.title}, Program: ${brief.program}`,
      `Variation seed: ${variationSeed}`,
      `Must include first_name, last_name, email (type="email"), phone (optional), program_of_interest (select), and an explicit email consent checkbox (type="checkbox", required=true, defaultChecked=false, isEmailConsent=true).`,
      `Return ONLY JSON with keys: formTitle, formDescription, submitLabel, fields (array of {name, label, type, required, placeholder?, options?, defaultChecked?, isEmailConsent?}), privacyNote.`,
    ].join("\n");

    const structured = registrationFormSchema.parse(await this.callJson(prompt));
    return {
      title: `Registration Form — ${brief.title}`,
      content: serializeRegistrationForm(structured),
      structured_content: structured,
      provider: this.name,
    };
  }
}
