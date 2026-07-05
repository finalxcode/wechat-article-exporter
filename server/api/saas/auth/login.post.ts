import { createError, defineEventHandler, readBody } from 'h3';
import { createAppSession, createManualBetaUser, setAppSessionCookie } from '~/server/saas/auth/session';

export default defineEventHandler(async event => {
  const { email } = await readBody(event);

  if (!email || typeof email !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'email is required' });
  }

  const normalized = email.trim().toLowerCase();
  if (normalized.length < 3 || !normalized.includes('@')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid email address' });
  }

  const user = await createManualBetaUser(normalized);
  const { token, expiresAt } = await createAppSession(user.id);
  setAppSessionCookie(event, token, expiresAt);

  return { ok: true, userId: user.id };
});
