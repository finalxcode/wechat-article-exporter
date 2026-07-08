export const SAAS_FEATURES = {
  llmWikiExport: 'llm_wiki_export',
} as const;

export type SaasFeatureKey = (typeof SAAS_FEATURES)[keyof typeof SAAS_FEATURES];

const featureKeys = new Set<string>(Object.values(SAAS_FEATURES));

export function isSaasFeatureKey(value: unknown): value is SaasFeatureKey {
  return typeof value === 'string' && featureKeys.has(value);
}
