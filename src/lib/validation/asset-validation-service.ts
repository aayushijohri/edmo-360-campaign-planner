import type {
  Asset,
  AssetType,
  ChannelKey,
  GoogleAdContent,
  RegistrationFormContent,
  ValidationIssue,
  ValidationResult,
} from "@/lib/types/domain";
import { validateGoogleAds } from "./google-ads-validator";
import { validateProhibitedClaims } from "./prohibited-claims-validator";
import { validateRegistrationForm } from "./registration-form-validator";

export interface AssetValidationInput {
  asset_type: AssetType;
  channel: ChannelKey | null;
  title?: string;
  content?: string;
  structured_content?: Record<string, unknown> | unknown;
}

export function validateAsset(input: AssetValidationInput): ValidationResult {
  const errors: ValidationIssue[] = [];
  const structured =
    input.structured_content && typeof input.structured_content === "object"
      ? (input.structured_content as Record<string, unknown>)
      : {};

  // 1. Prohibited promises check applies to all marketing assets (title, content, structured copy)
  if (input.title) {
    const titleCheck = validateProhibitedClaims(input.title, "title");
    errors.push(...titleCheck.errors);
  }
  if (input.content) {
    const contentCheck = validateProhibitedClaims(input.content, "content");
    errors.push(...contentCheck.errors);
  }
  const structuredClaims = validateProhibitedClaims(structured);
  errors.push(...structuredClaims.errors);

  // 2. Google Search character limit checks (only applied to Google Search ads)
  if (
    input.asset_type === "advertisement" &&
    input.channel === "google_search"
  ) {
    const googleCheck = validateGoogleAds(structured as Partial<GoogleAdContent>);
    errors.push(...googleCheck.errors);
  }

  // 3. Registration form email consent check
  if (input.asset_type === "registration_form") {
    const formCheck = validateRegistrationForm(
      structured as Partial<RegistrationFormContent>
    );
    errors.push(...formCheck.errors);
  }

  // Deduplicate identical errors (e.g. same prohibited phrase in both content & structured_content)
  const seen = new Set<string>();
  const uniqueErrors = errors.filter((err) => {
    const key = `${err.code}:${err.field ?? ""}:${err.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    valid: uniqueErrors.length === 0,
    errors: uniqueErrors,
  };
}

export function validateAssetRecord(asset: Pick<
  Asset,
  "asset_type" | "channel" | "title" | "content" | "structured_content"
>): ValidationResult {
  return validateAsset({
    asset_type: asset.asset_type,
    channel: asset.channel,
    title: asset.title,
    content: asset.content,
    structured_content: asset.structured_content,
  });
}
