import { z } from 'zod';

import { loadEnvFile } from './load-env-file.js';

const DEFAULT_PORT = 3000;
const DEFAULT_POOL_MAX = 10;
const MIN_SECRET_LENGTH = 32;
/** OWASP minimum for Argon2id, in KiB (19 MiB). */
const MIN_ARGON2_MEMORY_COST = 19_456;
const ERROR_COLUMN_WIDTH = 40;

const csvToArray = (value: string): string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

/**
 * The single source of truth for every environment variable the API reads
 * (docs/02-backend-core-va-drizzle-rls.md section 4). `.env.example` must stay
 * in sync with this object.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
    API_PREFIX: z.string().min(1).default('api'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    /** Runtime role `boilerplate_app`: DML only, NOBYPASSRLS. */
    DATABASE_URL: z.string().url(),
    /** Owner role `boilerplate_owner`: DDL. Used by migrations only. */
    MIGRATION_DATABASE_URL: z.string().url(),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(DEFAULT_POOL_MAX),

    REDIS_URL: z.string().url(),

    JWT_ACCESS_SECRET: z.string().min(MIN_SECRET_LENGTH),
    JWT_REFRESH_SECRET: z.string().min(MIN_SECRET_LENGTH),
    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL: z.string().default('7d'),

    ARGON2_MEMORY_COST: z.coerce
      .number()
      .int()
      .min(MIN_ARGON2_MEMORY_COST)
      .default(MIN_ARGON2_MEMORY_COST),

    CORS_ORIGINS: z.string().default('http://localhost:5173').transform(csvToArray),
    /** Origin of the SPA, used for the CSRF `Origin` allowlist check. */
    WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
    /**
     * Public base URL of this API, without the `/api` prefix. Payment gateways
     * post callbacks here. It is separate from WEB_ORIGIN because the web host
     * serves only the SPA and rejects POST.
     */
    API_PUBLIC_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    COOKIE_DOMAIN: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().optional(),
    ),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    CSRF_COOKIE_NAME: z.string().min(1).default('csrf_token'),
    BROWSING_SESSION_COOKIE_NAME: z.string().min(1).default('visitor_session'),

    OTEL_SERVICE_NAME: z.string().min(1).default('api'),
    // `z.string().url().optional()` only treats a MISSING key as absent — the
    // empty string from a documented-blank .env line (the default, export off)
    // still fails `.url()` before `.optional()` can skip it. Coerce '' first.
    OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    // Email Configuration
    SMTP_HOST: z.string().default('smtp.gmail.com'),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    SMTP_USER: z.string().default(''),
    SMTP_PASS: z.string().default(''),
    SMTP_FROM: z.string().default('OCOPify <no-reply@ocopify.vn>'),
    /** Printed in every mail's subject, header and footer. */
    APP_NAME: z.string().trim().min(1).default('OCOPify'),
    /*
     * The mail header's artwork. Left unset, MailService embeds
     * `core/mail/assets/logo-ocopify.png` as a `cid:` attachment, which renders
     * with images blocked and without the web app being reachable. Set it to a
     * URL when a CDN should serve the mark instead.
     */
    MAIL_LOGO_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .url()
        .refine((url) => !new URL(url).pathname.toLowerCase().endsWith('.svg'), {
          message:
            'MAIL_LOGO_URL must not be an SVG: Gmail, Outlook and Apple Mail all strip SVG images, so the header would render as a broken box. Use a PNG.',
        })
        .optional(),
    ),
    MAIL_SUPPORT_EMAIL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().email().optional(),
    ),

    // Storage (Cloudflare R2)
    STORAGE_DRIVER: z.enum(['local', 'r2']).default('r2'),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET_NAME: z.string().default('ocopify-storage'),
    R2_MEDIA_PRIVATE_BUCKET_NAME: z.string().min(1).optional(),
    R2_MEDIA_PUBLIC_BUCKET_NAME: z.string().min(1).optional(),
    R2_PUBLIC_DOMAIN: z.string().url().optional(),
    /*
     * Points the S3 client somewhere other than Cloudflare. Set it to
     * `http://localhost:9000` (or `http://minio:9000` from inside Compose) and
     * the whole upload path runs against the local MinIO; leave it unset and
     * the endpoint is derived from `R2_ACCOUNT_ID` as before.
     *
     * An override also switches the client to path-style addressing, because
     * MinIO serves `host/bucket/key` while R2 serves `bucket.host/key`.
     */
    R2_ENDPOINT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    // PayOS Payment Gateway
    PAYOS_CLIENT_ID: z.string().optional(),
    PAYOS_API_KEY: z.string().optional(),
    PAYOS_CHECKSUM_KEY: z.string().optional(),
    PAYOS_API_BASE_URL: z.string().url().default('https://api-merchant.payos.vn'),
    PAYOS_BANK_BIN: z.string().default('970422'),
    PAYOS_BANK_NAME: z.string().default('MBBank'),
    PAYOS_ACCOUNT_NUMBER: z.string().default('1234567890'),
    PAYOS_ACCOUNT_HOLDER_NAME: z.string().default('OCOPIFY'),

    // VNPay Payment Gateway
    VNPAY_TMN_CODE: z.string().optional(),
    VNPAY_HASH_SECRET: z.string().optional(),
    VNPAY_PAYMENT_URL: z
      .string()
      .url()
      .default('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
    VNPAY_API_URL: z
      .string()
      .url()
      .default('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction'),

    // ZaloPay Payment Gateway
    ZALOPAY_APP_ID: z.string().optional(),
    ZALOPAY_KEY1: z.string().optional(),
    ZALOPAY_KEY2: z.string().optional(),
    ZALOPAY_API_URL: z.string().url().default('https://sb-openapi.zalopay.vn'),

    /** Order status over SSE (DR-0069). `false` keeps the API from opening LISTEN. */
    REALTIME_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),

    // AI Assistant Copilot & AI Worker Integration
    AI_ASSISTANT_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((val) => val === 'true'),
    AI_ASSISTANT_ROLES: z
      .string()
      .default('PUBLIC,CUSTOMER,VENDOR_ADMIN,VENDOR_STAFF,PLATFORM_ADMIN'),
    AI_WORKER_URL: z.string().url().default('http://localhost:8000'),
    INTERNAL_HMAC_SECRET: z.string().min(MIN_SECRET_LENGTH),

    // Google OAuth2 (Hybrid Auth) — optional as a group; all three must be set together.
    GOOGLE_CLIENT_ID: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(1).optional(),
    ),
    GOOGLE_CLIENT_SECRET: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(1).optional(),
    ),
    GOOGLE_OAUTH_CALLBACK_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    /**
     * Prefixes a native app may ask the OAuth callback to redirect to, comma-separated.
     * Keep it to the app's own scheme in production; add an `exp://<host>:<port>`
     * prefix only to test with Expo Go.
     */
    OAUTH_APP_REDIRECT_PREFIXES: z.string().default('ocopify://').transform(csvToArray),
  })
  .superRefine((env, ctx) => {
    const googleFields = [
      ['GOOGLE_CLIENT_ID', env.GOOGLE_CLIENT_ID],
      ['GOOGLE_CLIENT_SECRET', env.GOOGLE_CLIENT_SECRET],
      ['GOOGLE_OAUTH_CALLBACK_URL', env.GOOGLE_OAUTH_CALLBACK_URL],
    ] as const;
    const configuredGoogleCount = googleFields.filter(([, val]) => val !== undefined).length;
    if (configuredGoogleCount > 0 && configuredGoogleCount < googleFields.length) {
      for (const [key, val] of googleFields) {
        if (val === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message:
              'Must be set when any GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_OAUTH_CALLBACK_URL is configured',
          });
        }
      }
    }

    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message:
          'Must differ from JWT_ACCESS_SECRET so a leaked access secret cannot mint refresh tokens',
      });
    }

    if (env.DATABASE_URL === env.MIGRATION_DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message:
          'Must differ from MIGRATION_DATABASE_URL: running the app as the owner role silently disables RLS',
      });
    }

    if (env.NODE_ENV !== 'production') return;

    if (!env.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'Must be true in production: refresh cookies may not travel over plain HTTP',
      });
    }

    if (env.COOKIE_DOMAIN === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_DOMAIN'],
        message: 'Required in production',
      });
    }

    if (env.API_PUBLIC_URL === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['API_PUBLIC_URL'],
        message: 'Required in production: payment gateways send callbacks to this URL',
      });
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Parses and validates the environment. On failure it prints one row per bad
 * variable and exits: a half-configured process is worse than no process
 * (docs/00 section 1.3).
 */
export function validateEnv(raw: NodeJS.ProcessEnv): EnvConfig {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;

  const rows = result.error.issues.map((issue) => ({
    variable: issue.path.join('.') || '(root)',
    problem: issue.message,
  }));
  const width = Math.max(...rows.map((row) => row.variable.length), 'VARIABLE'.length);

  // process.stderr, not the Nest logger: this runs before the DI container.
  const lines = [
    '',
    'Invalid environment configuration:',
    '',
    `  ${'VARIABLE'.padEnd(width)}  PROBLEM`,
    `  ${'-'.repeat(width)}  ${'-'.repeat(ERROR_COLUMN_WIDTH)}`,
    ...rows.map((row) => `  ${row.variable.padEnd(width)}  ${row.problem}`),
    '',
    'See apps/api/.env.example for the full list.',
    '',
  ];
  process.stderr.write(`${lines.join('\n')}\n`);
  process.exit(1);
}

let cached: EnvConfig | undefined;

/**
 * Memoised accessor.
 *
 * Loads `.env` itself rather than trusting the caller to have done it. The
 * telemetry bootstrap has to be the very first import of `main.ts` and it needs
 * configuration, so "call loadEnvFile() first" is a rule that cannot be kept —
 * better to make the ordering irrelevant.
 */
export function getEnv(): EnvConfig {
  if (cached === undefined) {
    loadEnvFile();
    cached = validateEnv(process.env);
  }

  return cached;
}

/** Test seam: drops the memoised environment so a fixture can be installed. */
export function resetEnvCache(): void {
  cached = undefined;
}
