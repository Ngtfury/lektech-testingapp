import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("LekTech Internships"),

  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  DATABASE_URL: z.string().optional(),

  JUDGE0_API_URL: z.string().optional(),
  JUDGE0_API_KEY: z.string().optional(),
  JUDGE0_WEBHOOK_SECRET: z.string().optional(),

  NEXT_PUBLIC_LIVEKIT_URL: z.string().optional(),
  LIVEKIT_API_KEY: z.string().optional(),
  LIVEKIT_API_SECRET: z.string().optional(),

  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("ap-south-1"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  CRON_SECRET: z.string().optional(),
  JOB_WORKER_SECRET: z.string().optional(),

  DEFAULT_TIMEZONE: z.string().default("Asia/Kolkata"),
  DEFAULT_EXAM_DURATION_MINUTES: z.coerce.number().int().positive().default(30),
  DEFAULT_SCREEN_SWITCH_GRACE_SECONDS: z.coerce.number().int().positive().default(10),
  DEFAULT_VIDEO_RETENTION_DAYS: z.coerce.number().int().positive().default(30),

  DEMO_MODE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment configuration");
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isDemoMode(): boolean {
  const env = getEnv();
  // Never allow silent fallback to demo mode in production
  if (env.NODE_ENV === "production" && !env.DEMO_MODE) {
    return false;
  }
  return Boolean(env.DEMO_MODE);
}

export function hasSupabaseConfig(): boolean {
  const env = getEnv();
  return Boolean(
    env.NEXT_PUBLIC_SUPABASE_URL &&
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function hasJudge0Config(): boolean {
  const env = getEnv();
  return Boolean(env.JUDGE0_API_URL);
}

export function hasLiveKitConfig(): boolean {
  const env = getEnv();
  return Boolean(env.NEXT_PUBLIC_LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}

export function hasS3Config(): boolean {
  const env = getEnv();
  return Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);
}
