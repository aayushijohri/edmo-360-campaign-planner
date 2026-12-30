import type { ValidationIssue, ValidationResult } from "@/lib/types/domain";

interface ProhibitedPattern {
  code: string;
  label: string;
  regex: RegExp;
}

/**
 * Case-insensitive phrase & pattern rules blocking prohibited admission
 * or career/academic outcome guarantees while avoiding false positives on
 * normal phrases (e.g. "secure your seat", "satisfaction guarantee on webinar access").
 */
const PROHIBITED_PATTERNS: ProhibitedPattern[] = [
  {
    code: "PROHIBITED_ADMISSION_PROMISE",
    label: "Guaranteed admission or acceptance",
    regex:
      /\b(?:guaranteed|guarantee[sd]?|100%\s*chance\s*of|certain|assured)\s+(?:your\s+|an?\s+|direct\s+|automatic\s+|fast-track\s+)?(?:admission|admissions|acceptance|admittance|enrollment|spot\s+in\s+the\s+program|entry\s+into\s+the\s+program)\b/i,
  },
  {
    code: "PROHIBITED_ADMISSION_PROMISE",
    label: "Admission guarantee phrasing",
    regex:
      /\b(?:admission|acceptance|enrollment|admittance)\s+(?:is\s+)?(?:guaranteed|assured|100%\s*certain)\b/i,
  },
  {
    code: "PROHIBITED_ADMISSION_PROMISE",
    label: "Promise to admit applicants",
    regex:
      /\b(?:we\s+(?:promise|guarantee)\s+(?:you\s+)?(?:will\s+be\s+)?(?:admitted|accepted)|automatic(?:ally)?\s+(?:admitted|accepted))\b/i,
  },
  {
    code: "PROHIBITED_OUTCOME_PROMISE",
    label: "Guaranteed job or placement",
    regex:
      /\b(?:guaranteed|guarantee[sd]?|assured|100%)\s+(?:your\s+|a\s+|an?\s+)?(?:job|jobs|job\s+placement|placement|employment|promotion|career\s+outcome|career\s+outcomes|career\s+success|dream\s+job|offer\s+letter)\b/i,
  },
  {
    code: "PROHIBITED_OUTCOME_PROMISE",
    label: "Guaranteed salary or income",
    regex:
      /\b(?:guaranteed|guarantee[sd]?|assured)\s+(?:your\s+|a\s+|an?\s+)?(?:salary|raise|income|pay|return\s+on\s+investment|roi|six-figure|\$\d{2,3}[k,]?\s*(?:salary|income|pay))\b/i,
  },
  {
    code: "PROHIBITED_OUTCOME_PROMISE",
    label: "Guaranteed academic success",
    regex:
      /\b(?:guaranteed|guarantee[sd]?|assured)\s+(?:your\s+|an?\s+)?(?:academic\s+success|graduation|degree|passing|top\s+grades|gpa|a\s+raise)\b/i,
  },
  {
    code: "PROHIBITED_OUTCOME_PROMISE",
    label: "Outcome guarantee phrasing",
    regex:
      /\b(?:job\s+placement|salary|career\s+outcomes?|academic\s+success|employment)\s+(?:is|are)\s+(?:guaranteed|assured|promised)\b/i,
  },
];

export function collectTextFields(
  value: unknown,
  prefix = ""
): Array<{ field: string; text: string }> {
  if (typeof value === "string") {
    return value.trim().length > 0 ? [{ field: prefix || "content", text: value }] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, idx) =>
      collectTextFields(item, prefix ? `${prefix}[${idx}]` : `[${idx}]`)
    );
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => {
      // Skip purely structural metadata keys that aren't user-facing marketing copy
      if (["name", "type", "required", "defaultChecked", "isEmailConsent", "eventDate", "eventTime"].includes(k)) {
        return [];
      }
      const next = prefix ? `${prefix}.${k}` : k;
      return collectTextFields(v, next);
    });
  }
  return [];
}

export function validateProhibitedClaims(
  textOrStructured: string | Record<string, unknown>,
  fieldLabel = "content"
): ValidationResult {
  const fields =
    typeof textOrStructured === "string"
      ? [{ field: fieldLabel, text: textOrStructured }]
      : collectTextFields(textOrStructured);

  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();

  for (const { field, text } of fields) {
    for (const pattern of PROHIBITED_PATTERNS) {
      const match = pattern.regex.exec(text);
      if (match) {
        const excerpt = match[0];
        const dedupeKey = `${pattern.code}:${field}:${excerpt.toLowerCase()}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          errors.push({
            code: pattern.code,
            field,
            message: `Prohibited promise detected (${pattern.label}): "${excerpt}". Remove guaranteed admission or outcome claims.`,
            excerpt,
          });
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
