/**
 * `AuthProvider` over Supabase Auth, used on the server only (NFR5, NFR6): the browser
 * never sees a Supabase key. Login and refresh use the anon key on a fresh client per
 * call (no shared session state); verification, logout and deletion use the service
 * role key.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { InvalidCredentialsError, type AuthProvider, type AuthUser, type LoginResult } from '../ports.ts';

export interface SupabaseAuthConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

interface SessionLike {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string };
}

function toLoginResult(session: SessionLike | null): LoginResult {
  if (!session) throw new InvalidCredentialsError();
  return {
    userId: session.user.id,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresIn: session.expires_in,
  };
}

/** Supabase reports bad credentials and bad refresh tokens as 400/401 client errors. */
function isCredentialError(error: { status?: number; code?: string }): boolean {
  return error.code === 'invalid_credentials' || error.status === 400 || error.status === 401;
}

export class SupabaseAuthProvider implements AuthProvider {
  private readonly admin: SupabaseClient;

  constructor(private readonly config: SupabaseAuthConfig) {
    this.admin = createClient(config.url, config.serviceRoleKey, CLIENT_OPTIONS);
  }

  private publicClient(): SupabaseClient {
    return createClient(this.config.url, this.config.anonKey, CLIENT_OPTIONS);
  }

  async login(email: string, password: string): Promise<LoginResult> {
    const { data, error } = await this.publicClient().auth.signInWithPassword({ email, password });
    if (error) {
      if (isCredentialError(error)) throw new InvalidCredentialsError();
      throw new Error(`Supabase login failed: ${error.message}`);
    }
    return toLoginResult(data.session);
  }

  async refresh(refreshToken: string): Promise<LoginResult> {
    const { data, error } = await this.publicClient().auth.refreshSession({ refresh_token: refreshToken });
    if (error) {
      if (isCredentialError(error)) throw new InvalidCredentialsError();
      throw new Error(`Supabase refresh failed: ${error.message}`);
    }
    return toLoginResult(data.session);
  }

  async verify(accessToken: string): Promise<AuthUser | null> {
    const { data, error } = await this.admin.auth.getUser(accessToken);
    if (error) {
      if (isCredentialError(error) || error.status === 403) return null;
      throw new Error(`Supabase token verification failed: ${error.message}`);
    }
    return data.user ? { userId: data.user.id, email: data.user.email ?? '' } : null;
  }

  async logout(accessToken: string): Promise<void> {
    const { error } = await this.admin.auth.admin.signOut(accessToken);
    if (error && !isCredentialError(error)) {
      throw new Error(`Supabase logout failed: ${error.message}`);
    }
  }

  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.admin.auth.admin.deleteUser(userId);
    if (error) throw new Error(`Supabase user deletion failed: ${error.message}`);
  }

  /** Seed script (FR1.2): creates a confirmed account. */
  async createUser(email: string, password: string): Promise<string> {
    const { data, error } = await this.admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw new Error(`Supabase user creation failed: ${error?.message ?? 'no user returned'}`);
    return data.user.id;
  }

  /** Seed script (R-03): every existing account email, lower-cased. */
  async listUserEmails(): Promise<Set<string>> {
    const emails = new Set<string>();
    const perPage = 1000;
    for (let page = 1; ; page += 1) {
      const { data, error } = await this.admin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(`Supabase user listing failed: ${error.message}`);
      for (const user of data.users) if (user.email) emails.add(user.email.toLowerCase());
      if (data.users.length < perPage) return emails;
    }
  }
}
