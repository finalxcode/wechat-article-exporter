import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import mime from 'mime';
import { USER_AGENT } from '~/config';
import { articleStorageKey, readArtifact, writeArtifact } from '../storage/artifacts';

export interface ArchiveResourceManifestEntry {
  id: string;
  type: 'image';
  originalUrl: string;
  normalizedUrl: string;
  storageKey: string | null;
  contentType: string | null;
  size: number | null;
  sha256: string | null;
  status: 'downloaded' | 'failed';
  failureReason: string | null;
}

export interface ArchiveResourceManifest {
  version: 1;
  createdAt: string;
  resources: ArchiveResourceManifestEntry[];
}

export interface LocalizeArchiveResourcesResult {
  html: string;
  manifest: ArchiveResourceManifest;
  manifestStorageKey: string;
  downloadedCount: number;
  failedCount: number;
}

const allowedImageHosts = new Set(['mmbiz.qpic.cn', 'mmbiz.qlogo.cn', 'wx.qlogo.cn', 'thirdwx.qlogo.cn']);
const maxImageBytes = 10 * 1024 * 1024;

function normalizeImageUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  try {
    const url = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!allowedImageHosts.has(url.hostname)) return null;
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return null;
  }
}

function collectImageUrls(html: string): Array<{ originalUrl: string; normalizedUrl: string }> {
  const seen = new Set<string>();
  const resources: Array<{ originalUrl: string; normalizedUrl: string }> = [];
  const add = (originalUrl: string) => {
    const normalizedUrl = normalizeImageUrl(originalUrl);
    if (!normalizedUrl || seen.has(normalizedUrl)) return;
    seen.add(normalizedUrl);
    resources.push({ originalUrl, normalizedUrl });
  };

  const $ = cheerio.load(html, { decodeEntities: false });
  $('img').each((_, el) => {
    const img = $(el);
    const src = img.attr('src');
    const dataSrc = img.attr('data-src');
    if (src) add(src);
    if (dataSrc) add(dataSrc);
  });

  for (const match of html.matchAll(
    /(?:background|background-image)\s*:\s*url\((?:&quot;|["']?)([^)"'&]+)(?:&quot;|["']?)\)/gim
  )) {
    if (match[1]) add(match[1]);
  }

  return resources;
}

function extensionFrom(contentType: string | null, url: string): string {
  if (contentType) {
    const ext = mime.getExtension(contentType.split(';')[0].trim());
    if (ext) return ext;
  }

  const pathname = new URL(url).pathname;
  const ext = pathname.split('.').pop()?.toLowerCase();
  if (ext && /^[a-z0-9]{2,5}$/.test(ext)) return ext;
  return 'bin';
}

async function fetchImage(
  url: string,
  cookie?: string,
  redirectCount = 0
): Promise<{ data: Buffer; contentType: string | null }> {
  if (redirectCount > 2) {
    throw new Error('Too many redirects');
  }

  const headers = new Headers({
    Referer: 'https://mp.weixin.qq.com/',
    'User-Agent': USER_AGENT,
    'Accept-Encoding': 'identity',
  });
  if (cookie) headers.set('Cookie', cookie);

  const response = await fetch(url, {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
  });

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location');
    if (!location) throw new Error(`Redirect without location: ${response.status}`);
    const next = normalizeImageUrl(new URL(location, url).toString());
    if (!next) throw new Error(`Redirect target is not allowlisted: ${location}`);
    return await fetchImage(next, cookie, redirectCount + 1);
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxImageBytes) {
    throw new Error(`Image too large: ${contentLength}`);
  }

  const data = Buffer.from(await response.arrayBuffer());
  if (data.byteLength > maxImageBytes) {
    throw new Error(`Image too large: ${data.byteLength}`);
  }

  return {
    data,
    contentType: response.headers.get('content-type'),
  };
}

function rewriteHtml(html: string, urlMap: Map<string, string>) {
  let rewritten = html.replaceAll(
    /((?:background|background-image)\s*:\s*url\((?:&quot;|["']?))([^)"'&]+)((?:&quot;|["']?)\))/gim,
    (_, prefix, url, suffix) =>
      `${prefix}${urlMap.get(url) || urlMap.get(normalizeImageUrl(url) || '') || url}${suffix}`
  );

  const $ = cheerio.load(rewritten, { decodeEntities: false });
  $('img').each((_, el) => {
    const img = $(el);
    for (const attr of ['src', 'data-src']) {
      const value = img.attr(attr);
      const localUrl = value ? urlMap.get(value) || urlMap.get(normalizeImageUrl(value) || '') : null;
      if (localUrl) img.attr(attr, localUrl);
    }
  });

  rewritten = $.html();
  return rewritten;
}

export async function localizeArchiveResources(options: {
  userId: string;
  articleId: string;
  html: string;
  cookie?: string;
}): Promise<LocalizeArchiveResourcesResult> {
  const candidates = collectImageUrls(options.html);
  const urlMap = new Map<string, string>();
  const entries: ArchiveResourceManifestEntry[] = [];

  for (const [index, candidate] of candidates.entries()) {
    const id = `img_${String(index + 1).padStart(3, '0')}`;
    const entry: ArchiveResourceManifestEntry = {
      id,
      type: 'image',
      originalUrl: candidate.originalUrl,
      normalizedUrl: candidate.normalizedUrl,
      storageKey: null,
      contentType: null,
      size: null,
      sha256: null,
      status: 'failed',
      failureReason: null,
    };

    try {
      const { data, contentType } = await fetchImage(candidate.normalizedUrl, options.cookie);
      const sha256 = createHash('sha256').update(data).digest('hex');
      const ext = extensionFrom(contentType, candidate.normalizedUrl);
      const storageKey = articleStorageKey(
        options.userId,
        options.articleId,
        `assets/${id}_${sha256.slice(0, 12)}.${ext}`
      );
      await writeArtifact(storageKey, data);

      entry.storageKey = storageKey;
      entry.contentType = contentType;
      entry.size = data.byteLength;
      entry.sha256 = sha256;
      entry.status = 'downloaded';
      urlMap.set(candidate.originalUrl, `/api/saas/archive/${options.articleId}/resources/${id}`);
      urlMap.set(candidate.normalizedUrl, `/api/saas/archive/${options.articleId}/resources/${id}`);
    } catch (error) {
      entry.failureReason = error instanceof Error ? error.message : 'Unknown resource download error';
    }

    entries.push(entry);
  }

  const manifest: ArchiveResourceManifest = {
    version: 1,
    createdAt: new Date().toISOString(),
    resources: entries,
  };
  const manifestStorageKey = articleStorageKey(options.userId, options.articleId, 'resources.json');
  await writeArtifact(manifestStorageKey, JSON.stringify(manifest, null, 2));

  return {
    html: rewriteHtml(options.html, urlMap),
    manifest,
    manifestStorageKey,
    downloadedCount: entries.filter(entry => entry.status === 'downloaded').length,
    failedCount: entries.filter(entry => entry.status === 'failed').length,
  };
}

export async function readArchiveResourceManifest(storageKey: string): Promise<ArchiveResourceManifest> {
  return JSON.parse((await readArtifact(storageKey)).toString('utf8')) as ArchiveResourceManifest;
}
