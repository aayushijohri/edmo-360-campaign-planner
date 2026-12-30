import type {
  RegistrationFormContent,
  RegistrationFormField,
  ValidationIssue,
  ValidationResult,
} from "@/lib/types/domain";

function isConsentField(field: RegistrationFormField): boolean {
  if (field.type !== "checkbox") return false;
  if (field.isEmailConsent === true) return true;
  const hay = `${field.name ?? ""} ${field.label ?? ""}`.toLowerCase();
  const mentionsEmail = /\b(email|communications?|updates?|messages?)\b/.test(hay);
  const mentionsConsent = /\b(consent|agree|opt[\s-]?in|permission|receive)\b/.test(hay);
  return mentionsEmail && mentionsConsent;
}

export function validateRegistrationForm(
  form: Partial<RegistrationFormContent>
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const fields = Array.isArray(form.fields) ? form.fields : [];

  if (fields.length === 0) {
    errors.push({
      code: "FORM_FIELDS_REQUIRED",
      field: "fields",
      message: "Registration form must define at least one field.",
    });
    return { valid: false, errors };
  }

  const hasEmailField = fields.some(
    (f) => f.type === "email" || f.name.toLowerCase() === "email"
  );
  if (!hasEmailField) {
    errors.push({
      code: "FORM_EMAIL_FIELD_MISSING",
      field: "fields",
      message: "Registration form must include an email address input field.",
    });
  }

  const consentField = fields.find(isConsentField);
  if (!consentField) {
    errors.push({
      code: "EMAIL_CONSENT_MISSING",
      field: "fields",
      message:
        "Registration form must include an explicit email-consent checkbox field before approval.",
    });
  } else {
    if (consentField.defaultChecked === true) {
      errors.push({
        code: "EMAIL_CONSENT_PRESELECTED",
        field: `fields.${consentField.name}`,
        message:
          "Email-consent checkbox must not be preselected by default.",
      });
    }
    if (!consentField.label || consentField.label.trim().length < 10) {
      errors.push({
        code: "EMAIL_CONSENT_LABEL_WEAK",
        field: `fields.${consentField.name}`,
        message:
          "Email-consent checkbox must have a clear, explicit consent statement.",
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
