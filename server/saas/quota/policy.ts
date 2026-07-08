export type SaasPlan = 'free' | 'pro' | 'team_candidate';

export interface PlanQuota {
  monitoredAccounts: number;
  dailySyncJobs: number;
  dailyExportJobs: number;
  retentionDays: number;
  llmWikiExport: boolean;
  automaticDailySync: boolean;
}

export const PLAN_QUOTAS: Record<SaasPlan, PlanQuota> = {
  free: {
    monitoredAccounts: 3,
    dailySyncJobs: 0,
    dailyExportJobs: 1,
    retentionDays: 30,
    llmWikiExport: false,
    automaticDailySync: false,
  },
  pro: {
    monitoredAccounts: 30,
    dailySyncJobs: 30,
    dailyExportJobs: 5,
    retentionDays: 365,
    llmWikiExport: true,
    automaticDailySync: true,
  },
  team_candidate: {
    monitoredAccounts: 100,
    dailySyncJobs: 100,
    dailyExportJobs: 20,
    retentionDays: 365,
    llmWikiExport: true,
    automaticDailySync: true,
  },
};

export function normalizePlan(plan: string | null | undefined): SaasPlan {
  if (plan === 'pro' || plan === 'team_candidate') {
    return plan;
  }
  return 'free';
}

export function getPlanQuota(plan: string | null | undefined): PlanQuota {
  return PLAN_QUOTAS[normalizePlan(plan)];
}

export function assertWithinQuota(options: {
  plan: string | null | undefined;
  quota: keyof Pick<PlanQuota, 'monitoredAccounts' | 'dailySyncJobs' | 'dailyExportJobs'>;
  current: number;
  increment?: number;
}): void {
  const quota = getPlanQuota(options.plan)[options.quota];
  const next = options.current + (options.increment ?? 1);
  if (next > quota) {
    throw createError({
      statusCode: 403,
      statusMessage: `Plan quota exceeded: ${options.quota}`,
    });
  }
}

export function canUseLlmWikiExport(plan: string | null | undefined): boolean {
  return getPlanQuota(plan).llmWikiExport;
}

export function canUseAutomaticDailySync(plan: string | null | undefined): boolean {
  return getPlanQuota(plan).automaticDailySync;
}
