import { z } from 'zod';

export const envSchema = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(3000),
  API_KEY: z.string().min(32),
  SITE_BASE_URL: z.url(),
  SITE_USER: z.string().min(1),
  SITE_PASSWORD: z.string().min(1),
  /** Authenticator setup key. Empty: a person sends each code to POST /session/verify. */
  SITE_TOTP_SECRET: z.string().default(''),
  /** Extra logins of the same account for slow work. Only after testing that the site allows two at once. */
  SITE_WORKER_LOGINS: z.coerce.number().int().min(0).max(5).default(0),
  /** Creating, changing or cancelling at the site. Everything else works without it. */
  ALLOW_REAL_CHANGES: z.enum(['on', 'off']).default('off'),
  DATA_DIR: z.string().default('./data'),
});

export type Env = z.infer<typeof envSchema>;
