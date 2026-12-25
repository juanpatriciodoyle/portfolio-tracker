import type { AdminDirectory, IdentityHasher } from './ports';

/** The emails of a setting such as `ADMIN_EMAILS` or `ALLOWED_EMAILS`: a comma separated list, spaces and blanks ignored. */
export function parseEmailList(setting: string | undefined): string[] {
  return (setting ?? '')
    .split(',')
    .map((email) => email.trim())
    .filter((email) => email.length > 0);
}

/** Knows the administrators by the hash of their email, like every account: the emails are not kept after hashing. */
export class AdminIdentities implements AdminDirectory {
  private readonly hashes: ReadonlySet<string>;

  constructor(emails: readonly string[], hashIdentity: IdentityHasher) {
    this.hashes = new Set(emails.map(hashIdentity));
  }

  isAdmin(userHash: string): boolean {
    return this.hashes.has(userHash);
  }
}

/** The guest list, by email hash. Undefined when there is no list: then nobody is turned away by it. */
export function allowlistOf(emails: readonly string[], hashIdentity: IdentityHasher): ReadonlySet<string> | undefined {
  return emails.length > 0 ? new Set(emails.map(hashIdentity)) : undefined;
}
