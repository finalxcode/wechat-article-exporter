import { type H3Event } from 'h3';
import { type User } from '../db/schema';
import { requireCurrentSaasUser } from './session';

function configuredAdminEmails(): Set<string> {
  const runtimeConfig = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null;
  const raw = process.env.SAAS_ADMIN_EMAILS || runtimeConfig?.saasAdminEmails || '';
  return new Set(
    raw
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isSaasAdmin(user: Pick<User, 'email'>): boolean {
  return configuredAdminEmails().has(user.email.trim().toLowerCase());
}

export async function requireSaasAdmin(event: H3Event): Promise<User> {
  const user = await requireCurrentSaasUser(event);
  if (!isSaasAdmin(user)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'SaaS admin access required',
    });
  }
  return user;
}
