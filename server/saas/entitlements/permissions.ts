import { randomUUID } from 'node:crypto';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getSaasDb } from '../db/client';
import {
  archivedArticles,
  knowledgeExports,
  monitoredAccounts,
  type User,
  type UserFeatureEntitlement,
  userFeatureEntitlements,
  users,
} from '../db/schema';
import { canUseLlmWikiExport } from '../quota/policy';
import { isSaasFeatureKey, SAAS_FEATURES, type SaasFeatureKey } from './features';

export type FeaturePermissionSource = 'explicit_allow' | 'explicit_deny' | 'expired' | 'plan';

export interface FeaturePermissionDto {
  allowed: boolean;
  source: FeaturePermissionSource;
  planAllowed: boolean;
  explicitEnabled: boolean | null;
  expiresAt: Date | null;
}

export interface SaasUserAdminDto {
  id: string;
  email: string;
  status: string;
  plan: string;
  entitlementStatus: string;
  createdAt: Date;
  updatedAt: Date;
  llmWikiExport: FeaturePermissionDto;
  usage: {
    monitoredAccounts: number;
    archivedArticles: number;
    exports: number;
  };
}

const entitlementPatchSchema = z
  .object({
    featureKey: z.string().trim(),
    enabled: z.boolean(),
    reason: z.string().trim().max(1000).optional().nullable(),
    expiresAt: z.string().trim().optional().nullable(),
  })
  .strict();

export type FeatureEntitlementPatch = z.input<typeof entitlementPatchSchema>;

function planAllowsFeature(plan: string | null | undefined, featureKey: SaasFeatureKey): boolean {
  if (featureKey === SAAS_FEATURES.llmWikiExport) {
    return canUseLlmWikiExport(plan);
  }
  return false;
}

function normalizeExpiresAt(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw createError({
      statusCode: 400,
      statusMessage: 'expiresAt must be a valid date',
    });
  }
  return date;
}

function toPermissionDto(
  plan: string | null | undefined,
  featureKey: SaasFeatureKey,
  entitlement: UserFeatureEntitlement | null
): FeaturePermissionDto {
  const planAllowed = planAllowsFeature(plan, featureKey);

  if (entitlement) {
    const expired = entitlement.expiresAt ? entitlement.expiresAt.getTime() <= Date.now() : false;
    if (expired) {
      return {
        allowed: planAllowed,
        source: 'expired',
        planAllowed,
        explicitEnabled: entitlement.enabled,
        expiresAt: entitlement.expiresAt,
      };
    }

    return {
      allowed: entitlement.enabled,
      source: entitlement.enabled ? 'explicit_allow' : 'explicit_deny',
      planAllowed,
      explicitEnabled: entitlement.enabled,
      expiresAt: entitlement.expiresAt,
    };
  }

  return {
    allowed: planAllowed,
    source: 'plan',
    planAllowed,
    explicitEnabled: null,
    expiresAt: null,
  };
}

export async function resolveUserFeaturePermission(
  user: Pick<User, 'id' | 'plan'>,
  featureKey: SaasFeatureKey
): Promise<FeaturePermissionDto> {
  const [entitlement] = await getSaasDb()
    .select()
    .from(userFeatureEntitlements)
    .where(and(eq(userFeatureEntitlements.userId, user.id), eq(userFeatureEntitlements.featureKey, featureKey)))
    .limit(1);

  return toPermissionDto(user.plan, featureKey, entitlement || null);
}

export async function assertUserCanUseFeature(user: Pick<User, 'id' | 'plan'>, featureKey: SaasFeatureKey) {
  const permission = await resolveUserFeaturePermission(user, featureKey);
  if (!permission.allowed) {
    throw createError({
      statusCode: 403,
      statusMessage:
        featureKey === SAAS_FEATURES.llmWikiExport
          ? '当前账号未开通 LLM Wiki 导出权限，请联系管理员开通'
          : '当前账号未开通该功能权限',
    });
  }
  return permission;
}

export function parseFeatureEntitlementPatch(rawPatch: unknown) {
  const patch = entitlementPatchSchema.parse(rawPatch);
  if (!isSaasFeatureKey(patch.featureKey)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Unsupported featureKey',
    });
  }

  return {
    featureKey: patch.featureKey,
    enabled: patch.enabled,
    reason: patch.reason || null,
    expiresAt: normalizeExpiresAt(patch.expiresAt),
  };
}

export async function setUserFeatureEntitlement(
  targetUserId: string,
  patch: ReturnType<typeof parseFeatureEntitlementPatch>,
  grantedBy: string
) {
  const db = getSaasDb();
  const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);

  if (!targetUser) {
    throw createError({
      statusCode: 404,
      statusMessage: 'SaaS user not found',
    });
  }

  const now = new Date();
  const values: typeof userFeatureEntitlements.$inferInsert = {
    id: randomUUID(),
    userId: targetUserId,
    featureKey: patch.featureKey,
    enabled: patch.enabled,
    reason: patch.reason,
    grantedBy,
    expiresAt: patch.expiresAt,
    createdAt: now,
    updatedAt: now,
  };

  await db
    .insert(userFeatureEntitlements)
    .values(values)
    .onDuplicateKeyUpdate({
      set: {
        enabled: values.enabled,
        reason: values.reason,
        grantedBy: values.grantedBy,
        expiresAt: values.expiresAt,
        updatedAt: values.updatedAt,
      },
    });

  const llmWikiExport = await resolveUserFeaturePermission(targetUser, SAAS_FEATURES.llmWikiExport);
  return {
    userId: targetUser.id,
    llmWikiExport,
  };
}

async function countUserRows(
  table: typeof monitoredAccounts | typeof archivedArticles | typeof knowledgeExports,
  userId: string
) {
  const [row] = await getSaasDb().select({ value: count() }).from(table).where(eq(table.userId, userId));
  return row?.value || 0;
}

async function buildAdminUserDto(user: User): Promise<SaasUserAdminDto> {
  const [llmWikiExport, monitoredAccountCount, archivedArticleCount, exportCount] = await Promise.all([
    resolveUserFeaturePermission(user, SAAS_FEATURES.llmWikiExport),
    countUserRows(monitoredAccounts, user.id),
    countUserRows(archivedArticles, user.id),
    countUserRows(knowledgeExports, user.id),
  ]);

  return {
    id: user.id,
    email: user.email,
    status: user.status,
    plan: user.plan,
    entitlementStatus: user.entitlementStatus,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    llmWikiExport,
    usage: {
      monitoredAccounts: monitoredAccountCount,
      archivedArticles: archivedArticleCount,
      exports: exportCount,
    },
  };
}

export async function listSaasUsersForAdmin(): Promise<SaasUserAdminDto[]> {
  const rows = await getSaasDb().select().from(users).orderBy(users.createdAt).limit(200);
  return await Promise.all(rows.map(buildAdminUserDto));
}
