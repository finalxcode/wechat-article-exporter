import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getSaasDb } from '../db/client';
import { wechatSessions } from '../db/schema';
import { decryptJson, encryptJson, hashToken } from '../security/crypto';

export interface WechatSessionPayload {
  token: string;
  cookies: unknown[];
}

export async function storeEncryptedWechatSession(options: {
  userId: string;
  authKey: string;
  payload: WechatSessionPayload;
  expiresAt?: Date | null;
}) {
  const now = new Date();
  const values = {
    id: randomUUID(),
    userId: options.userId,
    authKeyHash: hashToken(options.authKey),
    encryptedPayload: encryptJson(options.payload),
    status: 'active',
    expiresAt: options.expiresAt || null,
    lastValidatedAt: now,
    invalidReason: null,
    createdAt: now,
    updatedAt: now,
  };

  await getSaasDb()
    .insert(wechatSessions)
    .values(values)
    .onDuplicateKeyUpdate({
      set: {
        userId: values.userId,
        encryptedPayload: values.encryptedPayload,
        status: values.status,
        expiresAt: values.expiresAt,
        lastValidatedAt: values.lastValidatedAt,
        invalidReason: values.invalidReason,
        updatedAt: values.updatedAt,
      },
    });
}

export async function loadEncryptedWechatSession(authKey: string): Promise<WechatSessionPayload | null> {
  const [row] = await getSaasDb()
    .select()
    .from(wechatSessions)
    .where(eq(wechatSessions.authKeyHash, hashToken(authKey)))
    .limit(1);

  if (!row || row.status !== 'active') {
    return null;
  }

  try {
    return decryptJson<WechatSessionPayload>(row.encryptedPayload);
  } catch (error) {
    await invalidateWechatSession(authKey, 'decrypt_failed');
    throw error;
  }
}

export async function invalidateWechatSession(authKey: string, reason: string): Promise<void> {
  await getSaasDb()
    .update(wechatSessions)
    .set({
      status: 'invalid',
      invalidReason: reason,
      updatedAt: new Date(),
    })
    .where(eq(wechatSessions.authKeyHash, hashToken(authKey)));
}

export async function invalidateWechatSessionById(id: string, reason: string): Promise<void> {
  await getSaasDb()
    .update(wechatSessions)
    .set({
      status: 'invalid',
      invalidReason: reason,
      updatedAt: new Date(),
    })
    .where(eq(wechatSessions.id, id));
}
