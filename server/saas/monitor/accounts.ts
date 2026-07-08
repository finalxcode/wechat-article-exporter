import { randomUUID } from 'node:crypto';
import { and, count, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { getSaasDb } from '../db/client';
import { monitoredAccounts, type User } from '../db/schema';
import { assertWithinQuota, getPlanQuota } from '../quota/policy';

const accountInputSchema = z.object({
  fakeid: z.string().trim().min(1),
  nickname: z.string().trim().min(1),
  alias: z.string().trim().optional().nullable(),
  serviceType: z.number().int().optional().nullable(),
  service_type: z.number().int().optional().nullable(),
  avatar: z.string().trim().optional().nullable(),
  round_head_img: z.string().trim().optional().nullable(),
});

const manifestSchema = z.object({
  usefor: z.literal('wechat-article-exporter'),
  accounts: z.array(z.unknown()).min(1),
});

export type MonitorAccountInput = z.infer<typeof accountInputSchema>;

export interface MonitorAccountDto {
  id: string;
  fakeid: string;
  nickname: string;
  alias: string | null;
  serviceType: number | null;
  avatar: string | null;
  source: string;
  syncEnabled: boolean;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function toDto(row: typeof monitoredAccounts.$inferSelect): MonitorAccountDto {
  return {
    id: row.id,
    fakeid: row.fakeid,
    nickname: row.nickname,
    alias: row.alias,
    serviceType: row.serviceType,
    avatar: row.avatar,
    source: row.source,
    syncEnabled: row.syncEnabled,
    lastSyncedAt: row.lastSyncedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function normalizeAccountInput(input: unknown, source: 'search' | 'import') {
  const parsed = accountInputSchema.parse(input);

  return {
    fakeid: parsed.fakeid,
    nickname: parsed.nickname,
    alias: parsed.alias || null,
    serviceType: parsed.serviceType ?? parsed.service_type ?? null,
    avatar: parsed.avatar || parsed.round_head_img || null,
    source,
  };
}

export function parseMonitorAccountInput(input: unknown, source: 'search' | 'import' = 'search') {
  return normalizeAccountInput(input, source);
}

export function parseMonitorAccountManifest(input: unknown) {
  const parsed = manifestSchema.parse(input);
  const byFakeid = new Map<string, ReturnType<typeof normalizeAccountInput>>();

  for (const rawAccount of parsed.accounts) {
    const account = normalizeAccountInput(rawAccount, 'import');
    byFakeid.set(account.fakeid, account);
  }

  return [...byFakeid.values()];
}

export async function listMonitorAccounts(userId: string) {
  const rows = await getSaasDb()
    .select()
    .from(monitoredAccounts)
    .where(eq(monitoredAccounts.userId, userId))
    .orderBy(monitoredAccounts.createdAt);

  return rows.map(toDto);
}

export async function getMonitorAccountUsage(user: Pick<User, 'id' | 'plan'>) {
  const [row] = await getSaasDb()
    .select({ value: count() })
    .from(monitoredAccounts)
    .where(eq(monitoredAccounts.userId, user.id));

  const quota = getPlanQuota(user.plan);
  return {
    current: row?.value || 0,
    limit: quota.monitoredAccounts,
    plan: user.plan,
  };
}

export async function createMonitorAccount(user: Pick<User, 'id' | 'plan'>, rawInput: unknown) {
  const input = parseMonitorAccountInput(rawInput, 'search');
  const db = getSaasDb();

  const [existing] = await db
    .select()
    .from(monitoredAccounts)
    .where(and(eq(monitoredAccounts.userId, user.id), eq(monitoredAccounts.fakeid, input.fakeid)))
    .limit(1);

  if (existing) {
    return { account: toDto(existing), created: false };
  }

  const usage = await getMonitorAccountUsage(user);
  assertWithinQuota({
    plan: user.plan,
    quota: 'monitoredAccounts',
    current: usage.current,
  });

  const now = new Date();
  const values: typeof monitoredAccounts.$inferInsert = {
    id: randomUUID(),
    userId: user.id,
    fakeid: input.fakeid,
    nickname: input.nickname,
    alias: input.alias,
    serviceType: input.serviceType,
    avatar: input.avatar,
    source: input.source,
    syncEnabled: true,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(monitoredAccounts).values(values);
  return { account: toDto(values as typeof monitoredAccounts.$inferSelect), created: true };
}

export async function importMonitorAccounts(user: Pick<User, 'id' | 'plan'>, rawManifest: unknown) {
  const accounts = parseMonitorAccountManifest(rawManifest);
  const db = getSaasDb();
  const fakeids = accounts.map(account => account.fakeid);

  const existing =
    fakeids.length > 0
      ? await db
          .select({ fakeid: monitoredAccounts.fakeid })
          .from(monitoredAccounts)
          .where(and(eq(monitoredAccounts.userId, user.id), inArray(monitoredAccounts.fakeid, fakeids)))
      : [];
  const existingFakeids = new Set(existing.map(row => row.fakeid));
  const newAccounts = accounts.filter(account => !existingFakeids.has(account.fakeid));

  const usage = await getMonitorAccountUsage(user);
  assertWithinQuota({
    plan: user.plan,
    quota: 'monitoredAccounts',
    current: usage.current,
    increment: newAccounts.length,
  });

  const now = new Date();
  const values = newAccounts.map(account => ({
    id: randomUUID(),
    userId: user.id,
    fakeid: account.fakeid,
    nickname: account.nickname,
    alias: account.alias,
    serviceType: account.serviceType,
    avatar: account.avatar,
    source: account.source,
    syncEnabled: true,
    createdAt: now,
    updatedAt: now,
  }));

  if (values.length > 0) {
    await db.insert(monitoredAccounts).values(values);
  }

  return {
    imported: values.length,
    skipped: existing.length,
    accounts: await listMonitorAccounts(user.id),
  };
}

export async function updateMonitorAccount(
  userId: string,
  accountId: string,
  patch: {
    syncEnabled?: boolean;
  }
) {
  await getSaasDb()
    .update(monitoredAccounts)
    .set({
      syncEnabled: patch.syncEnabled,
      updatedAt: new Date(),
    })
    .where(and(eq(monitoredAccounts.userId, userId), eq(monitoredAccounts.id, accountId)));
}

export async function deleteMonitorAccount(userId: string, accountId: string) {
  await getSaasDb()
    .delete(monitoredAccounts)
    .where(and(eq(monitoredAccounts.userId, userId), eq(monitoredAccounts.id, accountId)));
}
