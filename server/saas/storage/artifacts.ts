import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

function getArtifactBase(): string {
  const runtimeConfig = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null;
  return process.env.SAAS_ARTIFACT_BASE || runtimeConfig?.saasArtifactBase || '.data';
}

export function resolveStorageKey(storageKey: string): string {
  if (!storageKey || path.isAbsolute(storageKey) || storageKey.includes('\\')) {
    throw new Error('Invalid storage key');
  }

  const base = path.resolve(getArtifactBase());
  const target = path.resolve(base, storageKey);
  const relative = path.relative(base, target);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Storage key escapes artifact base');
  }

  return target;
}

export async function writeArtifact(storageKey: string, data: string | Uint8Array): Promise<void> {
  const target = resolveStorageKey(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
}

export async function readArtifact(storageKey: string): Promise<Buffer> {
  return await readFile(resolveStorageKey(storageKey));
}

export async function deleteArtifact(storageKey: string): Promise<void> {
  await rm(resolveStorageKey(storageKey), { force: true });
}

export function articleStorageKey(userId: string, articleId: string, filename: string): string {
  return `archives/${userId}/${articleId}/${filename}`;
}

export function exportStorageKey(userId: string, exportId: string, filename = 'llm-wiki.zip'): string {
  return `exports/${userId}/${exportId}/${filename}`;
}
