import "server-only";
import { z } from "zod";

const REQUIRED_IN_PRODUCTION = [
  "NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT",
  "NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY",
  "IMAGEKIT_PRIVATE_KEY",
  "OPENAI_API_KEY",
  "NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY",
  "FINGERPRINT_SECRET_API_KEY",
  "RESEND_API_KEY",
  "ADMIN_ALERT_EMAIL",
] as const;

// Validated once on first import; a missing/invalid var fails loudly instead of at the first API call.
const schema = z
  .object({
    NEXT_PUBLIC_APP_URL: z.url(),
    DATABASE_URL: z.url(),
    DATABASE_URL_UNPOOLED: z.url().optional(),
    NEON_AUTH_BASE_URL: z.url(),
    NEON_AUTH_COOKIE_SECRET: z.string().min(32),
    NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: z.url().optional(),
    NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: z.string().min(1).optional(),
    IMAGEKIT_PRIVATE_KEY: z.string().min(1).optional(),
    VERIFY_MN_MODE: z.enum(["live", "mock"]).default("mock"),
    VERIFY_MN_API_KEY: z.string().optional(),
    VERIFY_MN_CALLBACK_SECRET: z.string().min(16).optional(),
    VERIFY_MN_CALLBACK_SECRET_PREVIOUS: z.string().min(16).optional(),
    EBARIMT_ENABLED: z.enum(["true", "false"]).default("false"),
    CRON_SECRET: z.string().min(16),
    OPENAI_API_KEY: z.string().min(1).optional(),
    NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY: z.string().min(1).optional(),
    NEXT_PUBLIC_FINGERPRINT_REGION: z.enum(["us", "eu", "ap"]).default("us"),
    FINGERPRINT_SECRET_API_KEY: z.string().min(1).optional(),
    FINGERPRINT_RULESET_ID: z.string().optional(),
    RESEND_API_KEY: z.string().startsWith("re_").optional(),
    EMAIL_FROM: z.string().min(1),
    ADMIN_ALERT_EMAIL: z.email().optional(),
  })
  .superRefine((e, ctx) => {
    if (e.VERIFY_MN_MODE === "live") {
      if (!e.VERIFY_MN_API_KEY?.startsWith("vrf_")) ctx.addIssue({ code: "custom", path: ["VERIFY_MN_API_KEY"], message: "live mode needs a vrf_ key" });
      if (!e.VERIFY_MN_CALLBACK_SECRET) ctx.addIssue({ code: "custom", path: ["VERIFY_MN_CALLBACK_SECRET"], message: "live mode needs the callback secret" });
      if (!e.NEXT_PUBLIC_APP_URL.startsWith("https://")) ctx.addIssue({ code: "custom", path: ["NEXT_PUBLIC_APP_URL"], message: "Verify.MN callbacks need an https:// URL" });
    }
    // Mock payments must never be reachable on the production deployment.
    if (e.VERIFY_MN_MODE === "mock" && process.env.VERCEL_ENV === "production")
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_MODE"], message: "mock payments are not allowed in production" });
    // Optional only so a local checkout can run before every account exists: the feature using a missing key is
    // switched off (stylist hidden, email skipped with a log line). Production must have all of them.
    if (process.env.VERCEL_ENV === "production")
      for (const key of REQUIRED_IN_PRODUCTION)
        if (!e[key]) ctx.addIssue({ code: "custom", path: [key], message: "required in production" });
  });

type Env = z.infer<typeof schema>;
let parsed: Env | undefined;

/**
 * Parsed on first use, not at import, so `next build` (which loads route modules) works without secrets.
 * The first request that touches a secret fails loudly if anything is missing or invalid.
 */
// `KEY=` in .env arrives as "", which would fail `.optional()`: an empty value counts as unset.
const withoutBlanks = (vars: NodeJS.ProcessEnv) => Object.fromEntries(Object.entries(vars).filter(([, v]) => v !== ""));

export const env = new Proxy({} as Env, {
  get: (_, key: string) => (parsed ??= schema.parse(withoutBlanks(process.env)))[key as keyof Env],
});

export const isEbarimtEnabled = () => env.EBARIMT_ENABLED === "true";
