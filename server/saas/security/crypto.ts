import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const algorithm = 'aes-256-gcm';

function getSecret(name: 'SESSION_SECRET' | 'SESSION_ENCRYPTION_KEY'): string {
  const runtimeConfig = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null;
  const configKey = name === 'SESSION_SECRET' ? 'sessionSecret' : 'sessionEncryptionKey';
  const secret = process.env[name] || runtimeConfig?.[configKey];
  if (!secret || secret.length < 16) {
    throw new Error(`${name} must be set and at least 16 characters long`);
  }
  return secret;
}

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12);
  const key = deriveKey(getSecret('SESSION_ENCRYPTION_KEY'));
  const cipher = createCipheriv(algorithm, key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return ['v1', iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptJson<T>(payload: string): T {
  const [version, encodedIv, encodedTag, encodedEncrypted] = payload.split('.');
  if (version !== 'v1' || !encodedIv || !encodedTag || !encodedEncrypted) {
    throw new Error('Invalid encrypted payload format');
  }

  const key = deriveKey(getSecret('SESSION_ENCRYPTION_KEY'));
  const decipher = createDecipheriv(algorithm, key, Buffer.from(encodedIv, 'base64url'));
  decipher.setAuthTag(Buffer.from(encodedTag, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encodedEncrypted, 'base64url')),
    decipher.final(),
  ]).toString('utf8');

  return JSON.parse(decrypted) as T;
}
