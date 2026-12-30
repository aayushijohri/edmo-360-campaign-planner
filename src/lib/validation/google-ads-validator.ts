import type {
  GoogleAdContent,
  ValidationIssue,
  ValidationResult,
} from "@/lib/types/domain";

export const GOOGLE_ADS_LIMITS = {
  headline: 30,
  description: 90,
} as const;

export function countChars(value: string | undefined | null): number {
  return (value ?? "").trim().length;
}

export function validateGoogleAds(
  ad: Partial<GoogleAdContent>,
  limits: { headline: number; description: number } = GOOGLE_ADS_LIMITS
): ValidationResult {
  const errors: ValidationIssue[] = [];

  const h1 = countChars(ad.headline);
  if (h1 === 0) {
    errors.push({
      code: "GOOGLE_HEADLINE_REQUIRED",
      field: "headline",
      message: "Google headline is required.",
      actual: 0,
      limit: limits.headline,
    });
  } else if (h1 > limits.headline) {
    errors.push({
      code: "GOOGLE_HEADLINE_TOO_LONG",
      field: "headline",
      message: `Google headline exceeds ${limits.headline} characters (${h1}/${limits.headline}).`,
      excerpt: ad.headline?.trim(),
      actual: h1,
      limit: limits.headline,
    });
  }

  if (ad.headline2 !== undefined && ad.headline2.trim().length > 0) {
    const h2 = countChars(ad.headline2);
    if (h2 > limits.headline) {
      errors.push({
        code: "GOOGLE_HEADLINE_TOO_LONG",
        field: "headline2",
        message: `Google secondary headline exceeds ${limits.headline} characters (${h2}/${limits.headline}).`,
        excerpt: ad.headline2.trim(),
        actual: h2,
        limit: limits.headline,
      });
    }
  }

  const d1 = countChars(ad.description);
  if (d1 === 0) {
    errors.push({
      code: "GOOGLE_DESCRIPTION_REQUIRED",
      field: "description",
      message: "Google description is required.",
      actual: 0,
      limit: limits.description,
    });
  } else if (d1 > limits.description) {
    errors.push({
      code: "GOOGLE_DESCRIPTION_TOO_LONG",
      field: "description",
      message: `Google description exceeds ${limits.description} characters (${d1}/${limits.description}).`,
      excerpt: ad.description?.trim(),
      actual: d1,
      limit: limits.description,
    });
  }

  if (ad.description2 !== undefined && ad.description2.trim().length > 0) {
    const d2 = countChars(ad.description2);
    if (d2 > limits.description) {
      errors.push({
        code: "GOOGLE_DESCRIPTION_TOO_LONG",
        field: "description2",
        message: `Google secondary description exceeds ${limits.description} characters (${d2}/${limits.description}).`,
        excerpt: ad.description2.trim(),
        actual: d2,
        limit: limits.description,
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
