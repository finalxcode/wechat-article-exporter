import { request } from '#shared/utils/request';

export type FeaturePermissionSource = 'explicit_allow' | 'explicit_deny' | 'expired' | 'plan';

export interface FeaturePermission {
  allowed: boolean;
  source: FeaturePermissionSource;
  planAllowed: boolean;
  explicitEnabled: boolean | null;
  expiresAt: string | null;
}

export interface SaasAdminUser {
  id: string;
  email: string;
  status: string;
  plan: string;
  entitlementStatus: string;
  createdAt: string;
  updatedAt: string;
  llmWikiExport: FeaturePermission;
  usage: {
    monitoredAccounts: number;
    archivedArticles: number;
    exports: number;
  };
}

export interface FeatureEntitlementPatch {
  featureKey: 'llm_wiki_export';
  enabled: boolean;
  reason?: string | null;
  expiresAt?: string | null;
}

export async function listSaasUsers() {
  return await request<{ users: SaasAdminUser[] }>('/api/saas/admin/users');
}

export async function updateUserFeatureEntitlement(userId: string, patch: FeatureEntitlementPatch) {
  return await request<{ userId: string; llmWikiExport: FeaturePermission }>(
    `/api/saas/admin/users/${userId}/entitlements`,
    {
      method: 'PATCH',
      body: patch,
    }
  );
}
