import type {
  ChannelKey,
  EmailAdContent,
  EventBrief,
  GenerationProviderName,
  GoogleAdContent,
  LandingPageContent,
  RegistrationFormContent,
  SocialAdContent,
} from "@/lib/types/domain";

export interface AdGenerationRequest {
  brief: EventBrief;
  channel: ChannelKey;
  targetAudience: string;
  variationSeed?: number;
}

export interface AdGenerationResponse {
  title: string;
  content: string;
  structured_content: GoogleAdContent | SocialAdContent | EmailAdContent;
  provider: GenerationProviderName;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export interface LandingPageGenerationRequest {
  brief: EventBrief;
  variationSeed?: number;
}

export interface LandingPageGenerationResponse {
  title: string;
  content: string;
  structured_content: LandingPageContent;
  provider: GenerationProviderName;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export interface RegistrationFormGenerationRequest {
  brief: EventBrief;
  variationSeed?: number;
}

export interface RegistrationFormGenerationResponse {
  title: string;
  content: string;
  structured_content: RegistrationFormContent;
  provider: GenerationProviderName;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export interface TextGenerationProvider {
  readonly name: GenerationProviderName;
  generateAdCopy(request: AdGenerationRequest): Promise<AdGenerationResponse>;
  generateLandingPage(
    request: LandingPageGenerationRequest
  ): Promise<LandingPageGenerationResponse>;
  generateRegistrationForm(
    request: RegistrationFormGenerationRequest
  ): Promise<RegistrationFormGenerationResponse>;
}
