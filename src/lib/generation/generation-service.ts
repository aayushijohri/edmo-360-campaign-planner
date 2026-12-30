import type { GenerationProviderName } from "@/lib/types/domain";
import { GroqTextGenerationProvider } from "./groq-provider";
import { TemplateTextGenerationProvider } from "./template-provider";
import type {
  AdGenerationRequest,
  AdGenerationResponse,
  LandingPageGenerationRequest,
  LandingPageGenerationResponse,
  RegistrationFormGenerationRequest,
  RegistrationFormGenerationResponse,
  TextGenerationProvider,
} from "./provider-interface";

export interface GenerationServiceOptions {
  preferredProvider?: GenerationProviderName;
  groqProvider?: TextGenerationProvider;
  templateProvider?: TextGenerationProvider;
}

export function getConfiguredProviderName(): GenerationProviderName {
  const raw = (process.env.TEXT_GENERATION_PROVIDER ?? "template")
    .trim()
    .toLowerCase();
  if (raw === "groq" && Boolean(process.env.GROQ_API_KEY?.trim())) {
    return "groq";
  }
  return "template";
}

/**
 * Facade that depends only on the common TextGenerationProvider interface.
 * Uses the template provider by default and gracefully falls back to template
 * whenever the Groq provider fails, times out, or returns malformed output.
 */
export class GenerationService {
  private readonly preferred: GenerationProviderName;
  private readonly groqProvider: TextGenerationProvider;
  private readonly templateProvider: TextGenerationProvider;

  constructor(options?: GenerationServiceOptions) {
    this.preferred = options?.preferredProvider ?? getConfiguredProviderName();
    this.templateProvider =
      options?.templateProvider ?? new TemplateTextGenerationProvider();
    this.groqProvider =
      options?.groqProvider ?? new GroqTextGenerationProvider();
  }

  public getActiveProviderName(): GenerationProviderName {
    return this.preferred;
  }

  private async runWithFallback<T extends object>(
    label: string,
    fn: (provider: TextGenerationProvider) => Promise<T>
  ): Promise<T & { fallbackUsed?: boolean; fallbackReason?: string }> {
    if (this.preferred === "groq") {
      try {
        const result = await fn(this.groqProvider);
        return {
          ...result,
          fallbackUsed: false,
        } as T & { fallbackUsed?: boolean; fallbackReason?: string };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown Groq error";
        console.warn(
          `[GenerationService] Groq failed for ${label}; falling back to template provider: ${message}`
        );
        const result = await fn(this.templateProvider);
        return {
          ...result,
          fallbackUsed: true,
          fallbackReason: message,
        };
      }
    }

    const result = await fn(this.templateProvider);
    return {
      ...result,
      fallbackUsed: false,
    } as T & { fallbackUsed?: boolean; fallbackReason?: string };
  }

  async generateAdCopy(request: AdGenerationRequest): Promise<AdGenerationResponse> {
    return this.runWithFallback(`ad:${request.channel}`, (p) =>
      p.generateAdCopy(request)
    );
  }

  async generateLandingPage(
    request: LandingPageGenerationRequest
  ): Promise<LandingPageGenerationResponse> {
    return this.runWithFallback("landing_page", (p) =>
      p.generateLandingPage(request)
    );
  }

  async generateRegistrationForm(
    request: RegistrationFormGenerationRequest
  ): Promise<RegistrationFormGenerationResponse> {
    return this.runWithFallback("registration_form", (p) =>
      p.generateRegistrationForm(request)
    );
  }
}

export function createGenerationService(
  options?: GenerationServiceOptions
): GenerationService {
  return new GenerationService(options);
}
