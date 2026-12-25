import type { AuthUser, UserRepository } from '../../application/ports';
import type { NewUserDefaults } from '../../domain/newUser';

/** A fast stand-in for the user table, following the same contract as the Prisma repository. */
export class InMemoryUserRepository implements UserRepository {
  private readonly byHash = new Map<string, AuthUser>();
  /** What each created user was given, so tests can assert the defaults a new account starts with. */
  readonly createdWith: { userHash: string; defaults: NewUserDefaults }[] = [];

  async findByIdentityHash(userHash: string): Promise<AuthUser | null> {
    return this.byHash.get(userHash) ?? null;
  }

  async findById(userId: string): Promise<AuthUser | null> {
    return [...this.byHash.values(), ...this.guests.values()].find((user) => user.id === userId) ?? null;
  }

  private readonly guests = new Map<string, AuthUser>();

  /** Arrange: a demo guest account (it has no identity hash, like the real ones). */
  addGuest(id: string): AuthUser {
    const guest: AuthUser = { id, country: 'Spain', hasPasskey: false, isGuest: true };
    this.guests.set(id, guest);
    return guest;
  }

  async create(userHash: string, defaults: NewUserDefaults): Promise<AuthUser> {
    const user: AuthUser = { id: `user-${this.byHash.size + 1}`, country: defaults.country, hasPasskey: false, isGuest: false };
    this.byHash.set(userHash, user);
    this.createdWith.push({ userHash, defaults });
    return user;
  }

  /** Arrange: an account that already registered a passkey. */
  async createWithPasskey(userHash: string, defaults: NewUserDefaults): Promise<AuthUser> {
    const created = await this.create(userHash, defaults);
    const user: AuthUser = { ...created, hasPasskey: true };
    this.byHash.set(userHash, user);
    return user;
  }

  async erase(userId: string): Promise<boolean> {
    for (const [userHash, user] of this.byHash) if (user.id === userId) return this.byHash.delete(userHash);
    return false;
  }

  private readonly signedInAt = new Map<string, Date>();

  async recordLogin(userId: string, at: Date): Promise<void> {
    this.signedInAt.set(userId, at);
  }

  async identityHashOf(userId: string): Promise<string | null> {
    for (const [userHash, user] of this.byHash) if (user.id === userId) return userHash;
    return null;
  }

  /** Assert: when the account last signed in, if it did. */
  lastLoginOf(userId: string): Date | null {
    return this.signedInAt.get(userId) ?? null;
  }

  get size(): number {
    return this.byHash.size;
  }
}
