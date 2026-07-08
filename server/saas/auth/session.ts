import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { deleteCookie, getCookie, getRequestProtocol, type H3Event, setCookie } from 'h3';
import { getSaasDb } from '../db/client';
import { appSessions, type User, users } from '../db/schema';
import { hashToken } from '../security/crypto';

export const SAAS_SESSION_COOKIE = 'saas-session';
const sessionTtlMs = 1000 * 60 * 60 * 24 * 30;

function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export async function createManualBetaUser(email: string, plan: User['plan'] = 'free'): Promise<User> {
  const db = getSaasDb();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing) {
    return existing;
  }

  const now = new Date();
  const user: typeof users.$inferInsert = {
    id: randomUUID(),
    email,
    status: 'active',
    plan,
    entitlementStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(users).values(user);
  return user as User;
}

export function createWechatSaasEmail(identity: string): string {
  const localPart = identity.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'unknown';
  return `wechat+${localPart}@wechat.local`;
}

export async function createWechatSaasSession(identity: string): Promise<{
  user: User;
  token: string;
  expiresAt: Date;
}> {
  const user = await createManualBetaUser(createWechatSaasEmail(identity));
  const { token, expiresAt } = await createAppSession(user.id);

  return {
    user,
    token,
    expiresAt,
  };
}

export async function createAppSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = getSaasDb();
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + sessionTtlMs);
  const now = new Date();

  await db.insert(appSessions).values({
    id: randomUUID(),
    userId,
    sessionHash: hashToken(token),
    expiresAt,
    createdAt: now,
    updatedAt: now,
  });

  return { token, expiresAt };
}

export function setAppSessionCookie(event: H3Event, token: string, expiresAt: Date): void {
  const secure = getRequestProtocol(event) === 'https';
  setCookie(event, SAAS_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: expiresAt,
  });
}

export function createAppSessionCookieHeader(event: H3Event, token: string, expiresAt: Date): string {
  const secure = getRequestProtocol(event) === 'https' ? ' Secure;' : '';
  return `${SAAS_SESSION_COOKIE}=${token}; Path=/; Expires=${expiresAt.toUTCString()}; SameSite=Lax;${secure} HttpOnly`;
}

export async function revokeAppSession(token: string): Promise<void> {
  await getSaasDb()
    .delete(appSessions)
    .where(eq(appSessions.sessionHash, hashToken(token)));
}

export async function clearAppSession(event: H3Event): Promise<void> {
  const token = getCookie(event, SAAS_SESSION_COOKIE);
  if (token) {
    await revokeAppSession(token);
  }
  deleteCookie(event, SAAS_SESSION_COOKIE, { path: '/' });
}

export async function getCurrentSaasUser(event: H3Event): Promise<User | null> {
  const token = getCookie(event, SAAS_SESSION_COOKIE);
  if (!token) {
    return null;
  }

  const [row] = await getSaasDb()
    .select({ user: users })
    .from(appSessions)
    .innerJoin(users, eq(appSessions.userId, users.id))
    .where(and(eq(appSessions.sessionHash, hashToken(token)), gt(appSessions.expiresAt, new Date())))
    .limit(1);

  return row?.user || null;
}

export async function requireCurrentSaasUser(event: H3Event): Promise<User> {
  const user = await getCurrentSaasUser(event);
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'SaaS session required',
    });
  }
  return user;
}
