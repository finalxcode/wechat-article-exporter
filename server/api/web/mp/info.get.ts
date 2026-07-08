/**
 * 获取登录用户信息接口
 *
 * 备注：
 * 这个接口用于后端登录成功之后调用，非客户端直接调用
 */

import { getTokenFromStore } from '~/server/utils/CookieStore';
import { proxyMpRequest } from '~/server/utils/proxy-request';

export default defineEventHandler(async event => {
  const token = await getTokenFromStore(event);
  if (!token) {
    return { nick_name: '', head_img: '', error: '未登录或登录已过期，请重新扫码登录' };
  }

  const html: string = await proxyMpRequest({
    event: event,
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/home',
    query: {
      t: 'home/index',
      token: token,
      lang: 'zh_CN',
    },
  }).then(resp => resp.text());

  // 从 cgi-bin/home 页面 HTML 中提取 nick_name 和 head_img
  const result = extractAccountInfoFromHtml(html);

  return result;
});

/**
 * 从 cgi-bin/home 页面 HTML 中提取公众号昵称和头像
 *
 * 页面中用户信息以 JavaScript 变量形式嵌入，例如：
 *   wx.cgiData.nick_name = "xxx";
 *   wx.cgiData.head_img = "xxx";
 * 或 JSON 格式：
 *   "nick_name":"xxx","head_img":"xxx"
 */
function matchFirst(html: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }
  return '';
}

function extractAccountInfoFromHtml(html: string): { user_name: string; nick_name: string; head_img: string } {
  let user_name = matchFirst(html, [
    /wx\.cgiData\.user_name\s*=\s*["']([^"']+)["']/,
    /(?:var\s+user_name|user_name)\s*=\s*["']([^"']+)["']/,
    /["']user_name["']\s*:\s*["']([^"']+)["']/,
    /user_name\s*:\s*["']([^"']+)["']/,
  ]);
  let nick_name = '';
  let head_img = '';

  // 尝试匹配 wx.cgiData.nick_name = "xxx"; 格式
  const wxNickMatch = html.match(/wx\.cgiData\.nick_name\s*=\s*"([^"]+)"/);
  if (wxNickMatch) {
    nick_name = wxNickMatch[1];
  }

  // 尝试匹配 wx.cgiData.head_img = "xxx"; 格式
  const wxHeadMatch = html.match(/wx\.cgiData\.head_img\s*=\s*"([^"]+)"/);
  if (wxHeadMatch) {
    head_img = wxHeadMatch[1];
  }

  // 降级：尝试匹配 JSON 格式中的字段
  if (!nick_name) {
    const nickMatch = html.match(/"nick_name"\s*:\s*"([^"]+)"/);
    if (nickMatch) {
      nick_name = nickMatch[1];
    }
  }

  if (!head_img) {
    const headMatch = html.match(/"(?:head_img|round_head_img|avatar)"\s*:\s*"([^"]+)"/);
    if (headMatch) {
      head_img = headMatch[1];
    }
  }

  return {
    user_name: user_name,
    nick_name: nick_name,
    head_img: head_img,
  };
}
