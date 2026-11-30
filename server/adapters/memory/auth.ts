/**
 * In-memory `AuthProvider` for tests and local development. Passwords are kept only
 * in this process's memory; tokens are random opaque strings.
 */
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { InvalidCredentialsError, type AuthProvider, type AuthUser, type LoginResult } from '../../ports.ts';

interface Account {
  userId: string;
  email: string;
  password: string;
}

export interface MemoryAuthProvider extends AuthProvider {
  /** Registers an account and returns its user id. */
  addUser(email: string, password: string, userId?: string): string;
  /** Issues an access token for a user without a password (test helper). */
  issueToken(userId: string): string;
  hasUser(userId: string): boolean;
}

const ACCESS_TTL_SECONDS = 3600;

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createMemoryAuth(): MemoryAuthProvider {
  const accounts = new Map<string, Account>();
  const accessTokens = new Map<string, string>();
  const refreshTokens = new Map<string, string>();

  function issue(userId: string): LoginResult {
    const accessToken = randomBytes(24).toString('hex');
    const refreshToken = randomBytes(24).toString('hex');
    accessTokens.set(accessToken, userId);
    refreshTokens.set(refreshToken, userId);
    return { userId, accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS };
  }

  function findByEmail(email: string): Account | undefined {
    const wanted = email.trim().toLowerCase();
    return [...accounts.values()].find((account) => account.email === wanted);
  }

  return {
    addUser(email, password, userId = randomUUID()) {
      accounts.set(userId, { userId, email: email.trim().toLowerCase(), password });
      return userId;
    },
    issueToken(userId) {
      return issue(userId).accessToken;
    },
    hasUser(userId) {
      return accounts.has(userId);
    },
    async login(email, password) {
      const account = findByEmail(email);
      if (!account || !sameSecret(account.password, password)) throw new InvalidCredentialsError();
      return issue(account.userId);
    },
    async refresh(refreshToken) {
      const userId = refreshTokens.get(refreshToken);
      if (!userId || !accounts.has(userId)) throw new InvalidCredentialsError();
      refreshTokens.delete(refreshToken);
      return issue(userId);
    },
    async verify(accessToken): Promise<AuthUser | null> {
      const userId = accessTokens.get(accessToken);
      const account = userId ? accounts.get(userId) : undefined;
      return account ? { userId: account.userId, email: account.email } : null;
    },
    async logout(accessToken) {
      accessTokens.delete(accessToken);
    },
    async deleteUser(userId) {
      accounts.delete(userId);
      for (const [token, owner] of accessTokens) if (owner === userId) accessTokens.delete(token);
      for (const [token, owner] of refreshTokens) if (owner === userId) refreshTokens.delete(token);
    },
  };
}
