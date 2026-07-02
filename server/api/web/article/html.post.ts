import { urlIsValidMpArticle } from '#shared/utils';
import { parseCgiDataNew, validateHTMLContent } from '#shared/utils/html';
import { fetchMpText } from '~/server/utils/mp-fetch';

interface ArticleHtmlBody {
  url: string;
  cookie?: string;
  timeoutMs?: number;
}

export interface ArticleHtmlResponse {
  status: 'Success' | 'Deleted' | 'Exception' | 'Error';
  html?: string;
  commentID?: string | null;
  resolvedFakeid?: string;
  errorCode?: string;
  errorMessage?: string;
}

export default defineEventHandler(async event => {
  const body = await readBody<ArticleHtmlBody | undefined>(event);
  const url = decodeURIComponent((body?.url || '').trim());

  if (!url || !urlIsValidMpArticle(url)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'url 不合法',
    });
  }

  try {
    const html = await fetchMpText(url, {
      cookie: body?.cookie,
      timeoutMs: body?.timeoutMs,
    });
    const [status, commentID] = validateHTMLContent(html);
    const response: ArticleHtmlResponse = {
      status,
      commentID,
    };

    if (status === 'Success') {
      response.html = html;
      try {
        const cgiData = await parseCgiDataNew(html);
        response.resolvedFakeid = cgiData?.bizuin;
      } catch {
        // cgiData 解析失败不影响文章正文下载。
      }
    }

    if (status === 'Exception') {
      response.errorCode = 'WECHAT_RISK_CONTROL';
      response.errorMessage = commentID || '微信返回异常页面';
    } else if (status === 'Error') {
      response.errorCode = 'ARTICLE_PARSE_FAILED';
      response.errorMessage = '文章 HTML 解析失败';
    }

    return response;
  } catch (error: any) {
    if (error?.statusCode) {
      throw error;
    }

    throw createError({
      statusCode: 502,
      statusMessage: error?.message || '服务端直连微信失败',
    });
  }
});
