import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export const eventBriefInputSchema = z.object({
  institution_name: z
    .string()
    .trim()
    .min(2, "Institution name is required.")
    .max(120),
  event_type: z
    .string()
    .trim()
    .min(2, "Event type is required.")
    .max(80),
  event_modality: z
    .enum(["online", "in_person", "hybrid"])
    .optional(),
  program: z
    .string()
    .trim()
    .min(2, "Program is required.")
    .max(120),
  title: z
    .string()
    .trim()
    .min(3, "Event title must be at least 3 characters.")
    .max(160),
  event_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Event date must be in YYYY-MM-DD format.")
    .refine((val) => {
      const d = new Date(`${val}T00:00:00`);
      return !Number.isNaN(d.getTime());
    }, "Event date is not a valid calendar date."),
  event_time: z
    .string()
    .trim()
    .min(3, "Event time is required.")
    .max(40),
  audience: z
    .string()
    .trim()
    .min(10, "Describe the target audience (at least 10 characters).")
    .max(500),
  registration_goal: z.coerce
    .number({ invalid_type_error: "Registration goal must be a number." })
    .int("Registration goal must be a whole number.")
    .min(1, "Registration goal must be at least 1.")
    .max(100000, "Registration goal cannot exceed 100,000."),
  paid_budget: z.coerce
    .number({ invalid_type_error: "Paid budget must be a number." })
    .finite("Paid budget must be a valid number.")
    .min(0, "Paid budget cannot be negative.")
    .max(10000000, "Paid budget exceeds maximum supported value."),
});

export type EventBriefInput = z.infer<typeof eventBriefInputSchema>;

export const campaignUpdateItemSchema = z.object({
  id: z.string().uuid("Invalid campaign ID."),
  is_selected: z.boolean().optional(),
  budget: z.coerce
    .number({ invalid_type_error: "Budget must be a number." })
    .finite("Budget must be a valid number.")
    .min(0, "Campaign budget cannot be negative.")
    .max(10000000)
    .optional(),
});

export const campaignBatchUpdateSchema = z.object({
  campaigns: z
    .array(campaignUpdateItemSchema)
    .min(1, "Provide at least one campaign update."),
});

export const assetUpdateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  content: z.string().max(15000).optional(),
  structured_content: z.record(z.unknown()).optional(),
});

export const launchCampaignSchema = z.object({
  event_brief_id: z.string().uuid("Invalid event brief ID."),
  confirmed: z.literal(true, {
    errorMap: () => ({
      message: "You must explicitly confirm the campaign launch.",
    }),
  }),
});
