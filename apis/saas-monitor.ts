import { request } from '#shared/utils/request';
import type { AccountInfo } from '~/types/types';

export interface MonitorAccount {
  id: string;
  fakeid: string;
  nickname: string;
  alias: string | null;
  serviceType: number | null;
  avatar: string | null;
  source: string;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MonitorUsage {
  current: number;
  limit: number;
  plan: string;
}

export interface MonitorAccountsResponse {
  accounts: MonitorAccount[];
  usage: MonitorUsage;
}

export interface AccountManifestLike {
  usefor: 'wechat-article-exporter';
  accounts: unknown[];
}

function toMonitorAccountPayload(account: AccountInfo) {
  return {
    fakeid: account.fakeid,
    nickname: account.nickname,
    alias: account.alias,
    service_type: account.service_type,
    round_head_img: account.round_head_img,
  };
}

export async function getMonitorAccounts() {
  return await request<MonitorAccountsResponse>('/api/saas/monitor/accounts');
}

export async function createMonitorAccount(account: AccountInfo) {
  return await request<{ account: MonitorAccount; created: boolean }>('/api/saas/monitor/accounts', {
    method: 'POST',
    body: toMonitorAccountPayload(account),
  });
}

export async function importMonitorAccountManifest(manifest: AccountManifestLike) {
  return await request<{ imported: number; skipped: number; accounts: MonitorAccount[] }>(
    '/api/saas/monitor/accounts/import',
    {
      method: 'POST',
      body: manifest,
    }
  );
}

export async function updateMonitorAccountSync(id: string, syncEnabled: boolean) {
  return await request<{ ok: true }>(`/api/saas/monitor/accounts/${id}`, {
    method: 'PATCH',
    body: { syncEnabled },
  });
}

export async function deleteMonitorAccount(id: string) {
  return await request<{ ok: true }>(`/api/saas/monitor/accounts/${id}`, {
    method: 'DELETE',
  });
}
