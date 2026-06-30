import * as pool from '~/utils/pool';
import { downloadAssetWithProxy } from '~/utils/proxy-download';

export interface ArticleHTMLFallbackResult {
  status: 'Success' | 'Deleted';
  html?: string;
}

export interface ArticleHTMLFallbackOptions {
  proxies?: string[];
  headers?: Record<string, string>;
  authorization?: string;
}

/**
 * 使用合集下载同款代理池策略抓取文章 HTML。
 * Downloader 的常规路径失败时走这里，避免文章页导出和合集下载出现行为分叉。
 */
export async function downloadArticleHTMLWithProxyPool(
  articleURL: string,
  title: string,
  withCredential = false,
  options: ArticleHTMLFallbackOptions = {}
): Promise<ArticleHTMLFallbackResult> {
  let html = '';
  let deleted = false;
  const parser = new DOMParser();

  const htmlDownloadFn = async (url: string, proxy: string) => {
    const fullHTML = await downloadAssetWithProxy<string>(
      url,
      proxy,
      withCredential,
      30,
      options.headers || {},
      options.authorization || ''
    );
    const document = parser.parseFromString(fullHTML, 'text/html');
    const $jsContent = document.querySelector('#js_content');
    const $layout = document.querySelector('#js_fullscreen_layout_padding');

    if (!$jsContent) {
      if ($layout) {
        deleted = true;
        console.warn(`文章(${title})已被删除，跳过下载`);
        return 0;
      }

      console.warn(`文章(${title})下载失败`);
      throw new Error('下载失败，请重试');
    }

    html = fullHTML;
    return new Blob([fullHTML]).size;
  };

  await pool.downloads([articleURL], htmlDownloadFn, true, options.proxies);

  if (html) {
    return { status: 'Success', html };
  }

  if (deleted) {
    return { status: 'Deleted' };
  }

  throw new Error('下载html失败，请稍后重试');
}
