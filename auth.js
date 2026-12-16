// Sign-in for The Plot & Playlist (Auth.js v5)
// Email + password is the main way in. Google and Apple are wired up for later: they switch on when
// their keys are in .env, but the log-in page doesn't show their buttons yet.
import NextAuth, { CredentialsSignin } from 'next-auth';
import Google from 'next-auth/providers/google';
import Apple from 'next-auth/providers/apple';
import Credentials from 'next-auth/providers/credentials';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { uniqueUsername } from '@/services/users';
import { authenticate, sessionVersionProof, adminEmailFor } from '@/services/accounts';
import { ipFrom } from '@/lib/request';

const env = process.env;
export const devLoginEnabled = env.AUTH_DEV_LOGIN === 'true' && env.NODE_ENV !== 'production';

/** Which sign-in options are switched on (used by the sign-in page). */
export const enabledProviders = {
  google: Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET),
  apple: Boolean(env.AUTH_APPLE_ID && env.AUTH_APPLE_SECRET),
  dev: devLoginEnabled,
};

/** Log-in refused: `code` tells the log-in page which message to show. */
class LoginError extends CredentialsSignin {
  constructor(code, retryAfterSec) {
    super(code);
    this.code = retryAfterSec ? `${code}:${retryAfterSec}` : code;
  }
}

const clientIp = (request) => ipFrom((name) => request?.headers?.get?.(name));

const providers = [
  Credentials({
    id: 'password',
    name: 'Email and password',
    credentials: {
      email: { label: 'Email', type: 'email' },
      password: { label: 'Password', type: 'password' },
    },
    async authorize(raw, request) {
      const email = typeof raw?.email === 'string' ? raw.email : '';
      const password = typeof raw?.password === 'string' ? raw.password : '';
      if (!email || !password) throw new LoginError('invalid');
      const result = await authenticate(email, password, { ip: clientIp(request) });
      if (result.error) throw new LoginError(result.error, result.retryAfterSec);
      return result.user;
    },
  }),
];
if (enabledProviders.google)
  providers.push(Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET }));
if (enabledProviders.apple)
  providers.push(Apple({ clientId: env.AUTH_APPLE_ID, clientSecret: env.AUTH_APPLE_SECRET }));

// Development-only sign-in: type any email to become that user. Never active in production.
if (devLoginEnabled) {
  const devInput = z.object({ email: z.email(), name: z.string().trim().max(60).optional() });
  providers.push(
    Credentials({
      id: 'dev',
      name: 'Developer login',
      credentials: { email: { label: 'Email' }, name: { label: 'Name' } },
      async authorize(raw) {
        const parsed = devInput.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        let [user] = await db.select().from(schema.users).where(eq(schema.users.email, email));
        if (!user) {
          const typed = parsed.data.name;
          const name = typed && typed !== 'undefined' ? typed : email.split('@')[0];
          [user] = await db
            .insert(schema.users)
            .values({
              email,
              name,
              username: await uniqueUsername(name),
              role: email === adminEmailFor() ? 'ADMIN' : 'USER',
              emailVerified: new Date(), // developer login only (never on the live site)
            })
            .returning();
        }
        return user;
      },
    }),
  );
}

async function loadProfile(userId) {
  const [u] = await db
    .select({
      role: schema.users.role,
      username: schema.users.username,
      isBanned: schema.users.isBanned,
      image: schema.users.image,
      name: schema.users.name,
      sessionVersion: schema.users.sessionVersion,
    })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  return u;
}

export const {
  handlers,
  auth,
  signIn,
  signOut,
  unstable_update: refreshSession,
} = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: schema.users,
    accountsTable: schema.accounts,
    sessionsTable: schema.sessions,
    verificationTokensTable: schema.verificationTokens,
  }),
  providers,
  // JWT sessions: fast (no DB lookup per request) and required for the dev login.
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  trustHost: true,
  pages: { signIn: '/login', error: '/login' },
  callbacks: {
    async signIn({ user }) {
      if (!user?.id) return true; // first-time OAuth/email sign-in: user row is created after this
      const profile = await loadProfile(user.id);
      return !profile?.isBanned;
    },
    async jwt({ token, user, trigger, session }) {
      if (user?.id) token.uid = user.id;
      // Refresh role/username from the database at sign-in, on update(), and every 5 minutes.
      const stale = !token.refreshedAt || Date.now() - token.refreshedAt > 5 * 60 * 1000;
      if (token.uid && (user || trigger === 'update' || stale)) {
        const p = await loadProfile(token.uid);
        if (!p || p.isBanned) return null; // deleted or banned: sign out
        // After a password change, the device that changed it is told the new version (with a proof
        // only the server can make); every other device is signed out at its next refresh.
        const accepted =
          trigger === 'update' &&
          session?.sessionVersion === p.sessionVersion &&
          session?.proof === sessionVersionProof(token.uid, p.sessionVersion);
        if (user || accepted) token.sv = p.sessionVersion;
        else if ((token.sv ?? 0) !== p.sessionVersion) return null;
        Object.assign(token, { role: p.role, username: p.username, name: p.name, picture: p.image });
        token.refreshedAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      if (token?.uid) {
        session.user.id = token.uid;
        session.user.role = token.role;
        session.user.username = token.username;
      }
      return session;
    },
  },
  events: {
    // Runs once when a new account is created through Google, Apple or email.
    async createUser({ user }) {
      const updates = { username: await uniqueUsername(user.name || user.email?.split('@')[0] || 'reader') };
      // Google and Apple only hand over addresses they have already confirmed.
      updates.emailVerified = new Date();
      const adminEmail = adminEmailFor();
      if (adminEmail && user.email?.toLowerCase() === adminEmail) updates.role = 'ADMIN';
      await db.update(schema.users).set(updates).where(eq(schema.users.id, user.id));
    },
  },
});
