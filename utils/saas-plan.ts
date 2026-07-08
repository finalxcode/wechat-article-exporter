const SAAS_PLAN_LABELS: Record<string, string> = {
  free: '免费版',
  pro: '专业版',
  team: '团队版',
  team_candidate: '团队版',
};

export function formatSaasPlanLabel(plan: string | null | undefined): string {
  if (!plan) return '未登录';
  return SAAS_PLAN_LABELS[plan] || plan;
}
