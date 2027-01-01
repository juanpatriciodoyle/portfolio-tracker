import { z } from 'zod';
import { parseEmailList } from '../application/adminIdentities';
import { PROFILE_ENCRYPTION_KEY_PATTERN } from '../infrastructure/aesGcmFieldCipher';

/** Every setting the server reads, parsed once at start. Past this point nothing asks the environment for anything. */
export interface AppConfig {
  readonly nodeEnv: 'development' | 'production' | 'test';
  readonly port: number;
  readonly jwtSecret: string;
  readonly userHashSalt: string;
  /** Seals the profile and the portfolio. It comes from the environment only: never the repository, never the database. */
  readonly profileEncryptionKey: string;
  /** The passkey identity: the site's domain, and the exact address the browser shows. */
  readonly rpId: string;
  readonly origin: string;
  readonly googleClientId: string | undefined;
  readonly adminEmails: readonly string[];
  /** The only people who may sign in (the administrators always can). Empty: no list, anyone may. */
  readonly allowedEmails: readonly string[];
  /** How many reverse proxies stand in front of the API (0 for none). It decides which address counts as the client's. */
  readonly trustProxy: number;
  /** False closes sign-up: only people who already have an account can sign in. */
  readonly allowRegistration: boolean;
  /** "Try the demo": a private demo account for every visit. Off by default in production unless set. */
  readonly enableDemo: boolean;
  /** Shown on the privacy page as where to write about one's data. */
  readonly contactEmail: string | null;
  readonly benchmarkRefresh: boolean;
  /** The human check (hCaptcha) before Google sign-in. Absent: no check, no widget. */
  readonly hcaptcha: { readonly secret: string; readonly siteKey: string } | undefined;
}

/** The setting is missing or wrong. `problems` name the variables and say what is expected, never what was found. */
export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`The server cannot start, its settings are not right:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

const MIN_SECRET_LENGTH = 32;
/** How many people a guest list (ALLOWED_EMAILS) may name, administrators included. Open sign-up has no limit. */
export const MAX_INVITED = 10;

/** A copied .env.example has empty values: they mean "not set". */
const nothingIfEmpty = (value: string | undefined): string | undefined => (value === undefined || value.trim() === '' ? undefined : value.trim());

const switchValue = z.enum(['true', 'false'], { error: 'must be "true" or "false"' }).transform((value) => value === 'true');

const settings = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test'], { error: 'must be development, production or test' }),
  PORT: z.coerce.number({ error: 'must be a port number' }).int().min(1, 'must be a port number').max(65535, 'must be a port number'),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  USER_HASH_SALT: z.string().optional(),
  PROFILE_ENCRYPTION_KEY: z.string().regex(PROFILE_ENCRYPTION_KEY_PATTERN, 'must be 32 random bytes as base64 (openssl rand -base64 32)').optional(),
  RP_ID: z.string().optional(),
  ORIGIN: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  ALLOWED_EMAILS: z.string().optional(),
  TRUST_PROXY: z.coerce.number({ error: 'must be a whole number from 0 to 10' }).int().min(0, 'must be a whole number from 0 to 10').max(10, 'must be a whole number from 0 to 10'),
  ALLOW_REGISTRATION: switchValue,
  ENABLE_DEMO: switchValue.optional(),
  BENCHMARK_REFRESH: z.string().optional(),
  HCAPTCHA_SECRET: z.string().optional(),
  HCAPTCHA_SITEKEY: z.string().optional(),
  CONTACT_EMAIL: z.email({ error: 'must be an email address' }).optional(),
});

const NAMES = Object.keys(settings.shape);

const isLocalOrigin = (url: URL) => url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');

/**
 * Parse, don't validate: the environment becomes a typed AppConfig, or the server refuses to start. Production
 * must say everything itself (no localhost defaults, long secrets); development only needs the two secrets and the encryption key.
 */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const raw: Record<string, string | undefined> = {};
  for (const name of NAMES) raw[name] = nothingIfEmpty(env[name]);
  raw.NODE_ENV ??= 'development';
  raw.PORT ??= '3000';
  raw.TRUST_PROXY ??= '0';
  raw.ALLOW_REGISTRATION ??= 'true';

  const parsed = settings.safeParse(raw);
  const problems: string[] = parsed.success ? [] : parsed.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`);

  // Checks that need several settings at once run on the raw text, so every problem is reported together.
  const production = raw.NODE_ENV === 'production';
  // Without it nothing of a portfolio can be stored or read, in development too.
  if (raw.PROFILE_ENCRYPTION_KEY === undefined) problems.push('PROFILE_ENCRYPTION_KEY: is required (openssl rand -base64 32)');
  for (const name of ['JWT_SECRET', 'USER_HASH_SALT'] as const) {
    const value = raw[name];
    if (value === undefined) problems.push(`${name}: is required`);
    else if (production && value.length < MIN_SECRET_LENGTH) problems.push(`${name}: must be at least ${MIN_SECRET_LENGTH} characters (openssl rand -base64 48)`);
  }
  // The human check needs both halves, or it would silently run unprotected (or refuse everyone).
  if ((raw.HCAPTCHA_SECRET === undefined) !== (raw.HCAPTCHA_SITEKEY === undefined)) {
    problems.push(`${raw.HCAPTCHA_SECRET === undefined ? 'HCAPTCHA_SECRET' : 'HCAPTCHA_SITEKEY'}: is required when ${raw.HCAPTCHA_SECRET === undefined ? 'HCAPTCHA_SITEKEY' : 'HCAPTCHA_SECRET'} is set (both or neither)`);
  }
  if (production) {
    for (const name of ['DATABASE_URL', 'RP_ID', 'ORIGIN'] as const) {
      if (raw[name] === undefined) problems.push(`${name}: is required in production`);
    }
  }

  const adminEmails = parseEmailList(raw.ADMIN_EMAILS);
  const allowedEmails = parseEmailList(raw.ALLOWED_EMAILS);
  const people = new Set([...adminEmails, ...allowedEmails].map((email) => email.toLowerCase()));
  if (allowedEmails.length > 0 && people.size > MAX_INVITED) problems.push(`ALLOWED_EMAILS: at most ${MAX_INVITED} people, counting ADMIN_EMAILS`);

  const rpId = raw.RP_ID ?? (production ? '' : 'localhost');
  const origin = raw.ORIGIN ?? (production ? '' : 'http://localhost:5173');
  if (origin !== '') {
    try {
      const url = new URL(origin);
      if (production && url.protocol !== 'https:' && !isLocalOrigin(url)) problems.push('ORIGIN: must be an https address in production');
      if (rpId !== '' && url.hostname !== rpId && !url.hostname.endsWith(`.${rpId}`)) problems.push('RP_ID: must be the domain of ORIGIN (or a parent domain of it)');
    } catch {
      problems.push('ORIGIN: must be a full address such as https://portfolio.example.com');
    }
  }

  const values = parsed.success ? parsed.data : undefined;
  if (!values || values.JWT_SECRET === undefined || values.USER_HASH_SALT === undefined || values.PROFILE_ENCRYPTION_KEY === undefined || problems.length > 0) throw new ConfigError(problems);

  return {
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    jwtSecret: values.JWT_SECRET,
    userHashSalt: values.USER_HASH_SALT,
    profileEncryptionKey: values.PROFILE_ENCRYPTION_KEY,
    rpId,
    origin,
    googleClientId: values.GOOGLE_CLIENT_ID,
    adminEmails,
    allowedEmails,
    trustProxy: values.TRUST_PROXY,
    allowRegistration: values.ALLOW_REGISTRATION,
    enableDemo: values.ENABLE_DEMO ?? !production,
    benchmarkRefresh: values.BENCHMARK_REFRESH !== 'off',
    contactEmail: values.CONTACT_EMAIL ?? null,
    hcaptcha: values.HCAPTCHA_SECRET !== undefined && values.HCAPTCHA_SITEKEY !== undefined ? { secret: values.HCAPTCHA_SECRET, siteKey: values.HCAPTCHA_SITEKEY } : undefined,
  };
}
