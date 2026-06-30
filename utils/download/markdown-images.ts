/**
 * 判断 URL 是否为图片资源
 * 基于文件扩展名和常见微信 CDN 域名判断
 */
export function isImageUrl(url: string): boolean {
  if (!url) return false;
  try {
    const urlObj = new URL(url, window.location.origin);
    const pathname = urlObj.pathname.toLowerCase();
    // 匹配常见图片扩展名
    if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?|$)/i.test(pathname)) {
      return true;
    }
    // 微信 CDN 域名通常带 .png/.jpg 等扩展名
    if (urlObj.hostname.includes('mmbiz') || urlObj.hostname.includes('wxq')) {
      if (/\.(png|jpe?g|gif|webp|svg)/i.test(urlObj.pathname)) {
        return true;
      }
    }
    return false;
  } catch {
    // 相对 URL 或非标准 URL
    return /\.(png|jpe?g|gif|webp|svg|bmp|avif)/i.test(url);
  }
}

/**
 * 将 Blob 转换为 data URL
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * 将 HTML 字符串中的远程 URL 替换为本地路径
 */
export function replaceUrlsInHtml(html: string, urlMap: Map<string, string>): string {
  let result = html;

  for (const [remoteUrl, localPath] of urlMap) {
    if (remoteUrl === localPath) {
      continue;
    }

    const escapedUrl = remoteUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    result = result.replace(new RegExp(`(src=["'])(${escapedUrl})(["'])`, 'g'), `$1${localPath}$3`);
    result = result.replace(new RegExp(`(data-src=["'])(${escapedUrl})(["'])`, 'g'), `$1${localPath}$3`);
  }

  return result;
}
