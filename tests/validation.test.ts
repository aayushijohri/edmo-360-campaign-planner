import { describe, expect, it } from "vitest";
import { validateGoogleAds } from "@/lib/validation/google-ads-validator";
import { validateProhibitedClaims } from "@/lib/validation/prohibited-claims-validator";
import { validateRegistrationForm } from "@/lib/validation/registration-form-validator";
import { validateAsset } from "@/lib/validation/asset-validation-service";

describe("Google Search Ads Validator", () => {
  it("passes a valid Google headline under 30 chars and description under 90 chars", () => {
    const result = validateGoogleAds({
      headline: "Online MBA Info Session", // 23 chars
      description:
        "Join Connected University on Jan 14 to explore our flexible Online MBA. Register free.", // 86 chars
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("fails when Google headline exceeds 30 characters", () => {
    const result = validateGoogleAds({
      headline: "Discover Your Amazing Future in Business Today", // 46 chars
      description: "Register free for our live Online MBA webinar.",
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "GOOGLE_HEADLINE_TOO_LONG")).toBe(
      true
    );
  });

  it("fails when Google description exceeds 90 characters", () => {
    const result = validateGoogleAds({
      headline: "Online MBA Webinar",
      description:
        "Join Connected University faculty and admissions advisors for an extended interactive webinar exploring every course in detail.", // >90 chars
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "GOOGLE_DESCRIPTION_TOO_LONG")).toBe(
      true
    );
  });
});

describe("Prohibited Claims Validator", () => {
  it("blocks prohibited admission promises", () => {
    const result = validateProhibitedClaims(
      "Attend our webinar for guaranteed admission to Connected University!"
    );
    expect(result.valid).toBe(false);
    expect(
      result.errors.some((e) => e.code === "PROHIBITED_ADMISSION_PROMISE")
    ).toBe(true);
  });

  it("blocks prohibited outcome promises (job placement / salary)", () => {
    const result = validateProhibitedClaims(
      "Graduates receive guaranteed job placement and a six-figure salary."
    );
    expect(result.valid).toBe(false);
    expect(
      result.errors.some((e) => e.code === "PROHIBITED_OUTCOME_PROMISE")
    ).toBe(true);
  });

  it("allows legitimate higher-education marketing copy without false positives", () => {
    const result = validateProhibitedClaims(
      "Reserve your seat for our live Online MBA Q&A. Learn about application tips, flexible schedules, and career support resources."
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});

describe("Registration Form Email Consent Validator", () => {
  it("passes when an unchecked explicit email-consent checkbox is present", () => {
    const result = validateRegistrationForm({
      formTitle: "Register",
      formDescription: "Sign up for our webinar.",
      submitLabel: "Submit",
      privacyNote: "Unsubscribe anytime.",
      fields: [
        { name: "first_name", label: "First Name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        {
          name: "email_consent",
          label:
            "I agree to receive email communications about this event and related program information.",
          type: "checkbox",
          required: true,
          defaultChecked: false,
          isEmailConsent: true,
        },
      ],
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("fails when the email-consent field is missing", () => {
    const result = validateRegistrationForm({
      formTitle: "Register",
      fields: [
        { name: "first_name", label: "First Name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true },
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "EMAIL_CONSENT_MISSING")).toBe(
      true
    );
  });

  it("fails when the email-consent checkbox is preselected by default", () => {
    const result = validateRegistrationForm({
      formTitle: "Register",
      fields: [
        { name: "email", label: "Email", type: "email", required: true },
        {
          name: "email_consent",
          label:
            "I agree to receive email communications about this event and related program information.",
          type: "checkbox",
          required: true,
          defaultChecked: true,
          isEmailConsent: true,
        },
      ],
    });
    expect(result.valid).toBe(false);
    expect(
      result.errors.some((e) => e.code === "EMAIL_CONSENT_PRESELECTED")
    ).toBe(true);
  });
});

describe("Centralized Asset Validation Service", () => {
  it("does not apply Google Search character limits to Meta Ads", () => {
    const result = validateAsset({
      asset_type: "advertisement",
      channel: "meta_ads",
      title: "Meta Ads — Discover Your Future in Business",
      content: "Long Meta copy",
      structured_content: {
        primaryText: "Explore our Online MBA webinar tailored for busy professionals.",
        headline:
          "This Meta headline intentionally exceeds thirty characters for social feeds",
        description:
          "Join Connected University on January 14 to meet faculty, review curriculum flexibility, and ask admissions advisors your questions.",
        callToAction: "Register Now",
      },
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});
