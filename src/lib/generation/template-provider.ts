import type {
  ChannelKey,
  EmailAdContent,
  GoogleAdContent,
  LandingPageContent,
  RegistrationFormContent,
  SocialAdContent,
} from "@/lib/types/domain";
import { CHANNEL_META } from "@/lib/types/domain";
import { formatDate } from "@/lib/utils";
import type {
  AdGenerationRequest,
  AdGenerationResponse,
  LandingPageGenerationRequest,
  LandingPageGenerationResponse,
  RegistrationFormGenerationRequest,
  RegistrationFormGenerationResponse,
  TextGenerationProvider,
} from "./provider-interface";

function truncateCleanly(text: string, max: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  const sliced = cleaned.slice(0, max);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > Math.floor(max * 0.5)) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
}

export function serializeAdContent(
  channel: ChannelKey,
  structured: GoogleAdContent | SocialAdContent | EmailAdContent
): string {
  if (channel === "google_search") {
    const g = structured as GoogleAdContent;
    return [
      `Headline: ${g.headline}`,
      g.headline2 ? `Headline 2: ${g.headline2}` : "",
      `Description: ${g.description}`,
      g.description2 ? `Description 2: ${g.description2}` : "",
      `CTA: ${g.callToAction}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (channel === "email_marketing") {
    const e = structured as EmailAdContent;
    return [
      `Subject: ${e.subject}`,
      `Preview: ${e.previewText}`,
      "",
      e.body,
      "",
      `CTA: ${e.callToAction}`,
    ].join("\n");
  }
  const s = structured as SocialAdContent;
  return [s.primaryText, "", `${s.headline} — ${s.description}`, `CTA: ${s.callToAction}`].join(
    "\n"
  );
}

export function serializeLandingPage(lp: LandingPageContent): string {
  return [
    `${lp.heroTitle}`,
    `${lp.heroSubtitle}`,
    `${lp.institutionName} | ${lp.programName} | ${lp.eventDate} at ${lp.eventTime}`,
    "",
    lp.introduction,
    "",
    "Key Benefits:",
    ...lp.benefits.map((b) => `- ${b}`),
    "",
    `CTA: ${lp.ctaText}`,
  ].join("\n");
}

export function serializeRegistrationForm(form: RegistrationFormContent): string {
  return [
    form.formTitle,
    form.formDescription,
    "Fields:",
    ...form.fields.map((f) => `- ${f.label} (${f.type}${f.required ? ", required" : ""})`),
    `Submit: ${form.submitLabel}`,
  ].join("\n");
}

/**
 * Deterministic, offline-ready template text generator.
 * Requires no API key and always produces compliant, channel-specific copy.
 */
export class TemplateTextGenerationProvider implements TextGenerationProvider {
  public readonly name = "template" as const;

  async generateAdCopy(
    request: AdGenerationRequest
  ): Promise<AdGenerationResponse> {
    const { brief, channel, variationSeed = 0 } = request;
    const dateStr = formatDate(brief.event_date);
    const meta = CHANNEL_META[channel];
    const variant = Math.abs(variationSeed) % 2;

    if (channel === "google_search") {
      const h1Raw =
        variant === 0
          ? `${brief.program} ${brief.event_type}`
          : `Join ${brief.program} Live`;
      const h2Raw =
        variant === 0
          ? `${brief.institution_name.split(" ")[0]} Info Session`
          : `Free Event ${dateStr}`;
      const d1Raw =
        variant === 0
          ? `Join ${brief.institution_name} on ${dateStr} to explore the ${brief.program}. Register free.`
          : `Explore ${brief.program} at ${brief.institution_name}. Live Q&A on ${dateStr} at ${brief.event_time}.`;
      const d2Raw = `Connect with faculty and admissions advisors. Reserve your spot today.`;

      const structured: GoogleAdContent = {
        headline: truncateCleanly(h1Raw, 30),
        headline2: truncateCleanly(h2Raw, 30),
        description: truncateCleanly(d1Raw, 90),
        description2: truncateCleanly(d2Raw, 90),
        callToAction: "Register Free",
        displayUrl: `connected.example.edu/${brief.program
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")}`,
      };

      return {
        title: `${meta.label} — ${brief.title}`,
        content: serializeAdContent(channel, structured),
        structured_content: structured,
        provider: this.name,
      };
    }

    if (channel === "email_marketing") {
      const structured: EmailAdContent = {
        subject:
          variant === 0
            ? `You're invited: ${brief.title} (${dateStr})`
            : `Inside the ${brief.program} at ${brief.institution_name}`,
        previewText: `Save your seat for our live ${brief.event_type.toLowerCase()} on ${dateStr} at ${brief.event_time}.`,
        body: `Hello,\n\nAre you ready to explore what the ${brief.program} at ${brief.institution_name} can offer? Join us for "${brief.title}", a live ${brief.event_type.toLowerCase()} tailored for ${brief.audience.toLowerCase()}\n\nEvent Details:\n• Date: ${dateStr}\n• Time: ${brief.event_time}\n• Program: ${brief.program}\n\nDuring this session, you will hear directly from program faculty, review curriculum flexibility, and get answers to your admissions questions during a live Q&A.\n\nWe look forward to seeing you there.\n\nWarm regards,\n${brief.institution_name} Admissions Team`,
        callToAction: "Save Your Seat",
      };

      return {
        title: `${meta.label} — ${brief.title}`,
        content: serializeAdContent(channel, structured),
        structured_content: structured,
        provider: this.name,
      };
    }

    let structured: SocialAdContent;

    if (channel === "meta_ads") {
      structured = {
        primaryText:
          variant === 0
            ? `Curious about advancing with a ${brief.program}? Join ${brief.institution_name} on ${dateStr} at ${brief.event_time} for "${brief.title}". Meet faculty, explore flexible coursework, and ask admissions advisors your questions live.`
            : `Take the next step toward your goals with ${brief.institution_name}. Our upcoming ${brief.event_type.toLowerCase()} on ${dateStr} breaks down the ${brief.program} curriculum, application checklist, and student experience.`,
        headline: truncateCleanly(`${brief.title}`, 65),
        description: `Live ${brief.event_type} · ${dateStr} at ${brief.event_time} · Free to attend`,
        callToAction: "Register Now",
      };
    } else if (channel === "linkedin_ads") {
      structured = {
        primaryText:
          variant === 0
            ? `Designed for ${brief.audience} Discover how ${brief.institution_name}'s ${brief.program} supports working schedules without pausing momentum. Join "${brief.title}" on ${dateStr} at ${brief.event_time} for faculty insights and admissions guidance.`
            : `Considering the ${brief.program}? Connect with ${brief.institution_name} leaders and advisors during "${brief.title}" (${dateStr}, ${brief.event_time}) to evaluate program fit, cohort structure, and next steps.`,
        headline: `${brief.program} ${brief.event_type} — ${brief.institution_name}`,
        description: `Live overview & Q&A tailored for ambitious professionals. Register today.`,
        callToAction: "Reserve Your Spot",
      };
    } else if (channel === "retargeting") {
      structured = {
        primaryText:
          variant === 0
            ? `Still exploring the ${brief.program} at ${brief.institution_name}? Don't miss "${brief.title}" on ${dateStr} at ${brief.event_time}. Registration takes under a minute and gives you direct access to our live Q&A.`
            : `You recently checked out ${brief.program} details. Join us on ${dateStr} for "${brief.title}" and get every curriculum and admissions question answered by our team.`,
        headline: `Spots Are Open: ${brief.title}`,
        description: `Live ${dateStr} at ${brief.event_time}. Finish registering in seconds.`,
        callToAction: "Complete Registration",
      };
    } else {
      // organic_marketing
      structured = {
        primaryText:
          variant === 0
            ? `Mark your calendar! ${brief.institution_name} is hosting "${brief.title}" on ${dateStr} at ${brief.event_time}. Share this free ${brief.event_type.toLowerCase()} with anyone interested in our ${brief.program}. #ConnectedUniversity #HigherEd`
            : `Join our community for "${brief.title}" — an interactive look inside the ${brief.program} at ${brief.institution_name}. Happening ${dateStr} at ${brief.event_time}. Tag a colleague who should attend!`,
        headline: `${brief.title} | ${brief.institution_name}`,
        description: `Community invite for the ${brief.program} ${brief.event_type.toLowerCase()}.`,
        callToAction: "Learn More & RSVP",
      };
    }

    return {
      title: `${meta.label} — ${brief.title}`,
      content: serializeAdContent(channel, structured),
      structured_content: structured,
      provider: this.name,
    };
  }

  async generateLandingPage(
    request: LandingPageGenerationRequest
  ): Promise<LandingPageGenerationResponse> {
    const { brief } = request;
    const dateStr = formatDate(brief.event_date);

    const structured: LandingPageContent = {
      heroTitle: brief.title,
      heroSubtitle: `Explore the ${brief.program} at ${brief.institution_name} in a live, interactive ${brief.event_type.toLowerCase()}.`,
      institutionName: brief.institution_name,
      programName: brief.program,
      eventDate: dateStr,
      eventTime: brief.event_time,
      targetAudience: brief.audience,
      introduction: `Join faculty leaders, student advisors, and fellow prospective students for "${brief.title}". Designed specifically for ${brief.audience.toLowerCase()}, this session walks through the ${brief.program} curriculum, flexible pacing, tuition planning resources, and how to prepare a competitive application.`,
      benefits: [
        `Live walkthrough of the ${brief.program} curriculum and learning format`,
        `Q&A with ${brief.institution_name} faculty and enrollment advisors`,
        `Clear overview of application requirements, deadlines, and financial aid options`,
        `Actionable next steps to decide whether the program aligns with your goals`,
      ],
      agenda: [
        { time: "0:00 – 0:10", topic: `Welcome & ${brief.institution_name} Overview` },
        { time: "0:10 – 0:30", topic: `Inside the ${brief.program}: Structure & Flexibility` },
        { time: "0:30 – 0:45", topic: "Application Guide & Admissions Tips" },
        { time: "0:45 – 1:00", topic: "Live Q&A with Faculty and Advisors" },
      ],
      ctaText: "Reserve Your Free Seat",
      footerNote: `${brief.institution_name} · Fictional demonstration institution for EDMO 360 Campaign Planner.`,
    };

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
    const { brief } = request;

    const structured: RegistrationFormContent = {
      formTitle: `Register for ${brief.title}`,
      formDescription: `Complete the form below to receive event joining instructions for the ${brief.program} ${brief.event_type.toLowerCase()} on ${formatDate(
        brief.event_date
      )} at ${brief.event_time}.`,
      submitLabel: "Complete Registration",
      fields: [
        {
          name: "first_name",
          label: "First Name",
          type: "text",
          required: true,
          placeholder: "Jordan",
        },
        {
          name: "last_name",
          label: "Last Name",
          type: "text",
          required: true,
          placeholder: "Taylor",
        },
        {
          name: "email",
          label: "Email Address",
          type: "email",
          required: true,
          placeholder: "you@example.edu",
        },
        {
          name: "phone",
          label: "Phone Number (Optional)",
          type: "tel",
          required: false,
          placeholder: "+1 (555) 234-5678",
        },
        {
          name: "program_of_interest",
          label: "Program of Interest",
          type: "select",
          required: true,
          options: [
            brief.program,
            "Online Master of Science in Analytics",
            "Executive Leadership Certificate",
            "Undecided / Exploring Options",
          ],
        },
        {
          name: "question_for_panel",
          label: "What questions would you like answered during the live Q&A?",
          type: "textarea",
          required: false,
          placeholder: "Share any questions about curriculum, schedules, or admissions...",
        },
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
      privacyNote:
        "You can withdraw email consent at any time. No real applicant data is collected in this demo environment.",
    };

    return {
      title: `Registration Form — ${brief.title}`,
      content: serializeRegistrationForm(structured),
      structured_content: structured,
      provider: this.name,
    };
  }
}
