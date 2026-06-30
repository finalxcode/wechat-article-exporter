import type { HtmlAsset } from '~/store/v2/html';
import type { ArticleMetadata } from '~/utils/download/types';

/**
 * Front Matter 字段配置
 */
export interface MarkdownFrontmatterOptions {
  includeSourceUrl: boolean;
  includeAuthor: boolean;
  includeAccountName: boolean;
  includePublishDate: boolean;
  includeTags: boolean;
  includeCoverImage: boolean;
  includeReadCount: boolean;
  includeDigest: boolean;
  includeIpLocation: boolean;
  includeOriginalTag: boolean;
  dateFormat: string;
}

/**
 * 默认 front matter 配置
 */
export const DEFAULT_FRONTMATTER_OPTIONS: Required<MarkdownFrontmatterOptions> = {
  includeSourceUrl: true,
  includeAuthor: true,
  includeAccountName: true,
  includePublishDate: true,
  includeTags: true,
  includeCoverImage: true,
  includeReadCount: false,
  includeDigest: true,
  includeIpLocation: true,
  includeOriginalTag: true,
  dateFormat: 'YYYY-MM-DD',
};

/**
 * 对字符串进行 YAML 值转义
 */
function yamlEscape(value: string): string {
  if (
    value.includes('\\') ||
    value.includes('"') ||
    value.includes("'") ||
    value.includes(': ') ||
    value.includes('\n')
  ) {
    return '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }
  return value;
}

/**
 * 生成 Obsidian 兼容的 YAML front matter 字符串
 *
 * @param cgiData - 解析后的 cgiDataNew 对象
 * @param cachedHtml - HTML 缓存记录
 * @param sourceUrl - 文章链接
 * @param metadata - 可选的元数据（阅读量等）
 * @param accountName - 可选的公众号名称
 * @param options - front matter 字段配置
 * @returns YAML front matter 字符串（不含 --- 分隔线）
 */
export function generateMarkdownFrontmatter(
  cgiData: any,
  cachedHtml: HtmlAsset,
  sourceUrl: string,
  metadata?: ArticleMetadata,
  accountName?: string | null,
  options: Partial<MarkdownFrontmatterOptions> = {}
): string {
  const cfg = { ...DEFAULT_FRONTMATTER_OPTIONS, ...options };
  const lines: string[] = [];

  // === P0: Core Identity ===

  // title
  const title = cgiData?.title || cachedHtml?.title || '';
  lines.push(`title: ${yamlEscape(title)}`);

  // source
  if (cfg.includeSourceUrl) {
    const source = cgiData?.link || sourceUrl;
    if (source) {
      lines.push(`source: "${source}"`);
    }
  }

  // author
  if (cfg.includeAuthor) {
    const author = cgiData?.author || cgiData?.author_name || '';
    if (author) {
      lines.push(`author: ${yamlEscape(author)}`);
    }
  }

  // account
  if (cfg.includeAccountName) {
    const account = accountName || cgiData?.nick_name || '';
    if (account) {
      lines.push(`account: ${yamlEscape(account)}`);
    }
  }

  // date (ISO 8601)
  if (cfg.includePublishDate) {
    const createTime = cgiData?.create_time || cgiData?.update_time;
    if (createTime) {
      const dateStr =
        typeof createTime === 'number' ? new Date(createTime * 1000).toISOString().split('T')[0] : createTime;
      lines.push(`date: "${dateStr}"`);
    }
  }

  // tags
  if (cfg.includeTags) {
    const tags: string[] = ['wechat'];

    // 原创标签
    if (cfg.includeOriginalTag) {
      const copyrightStat = cgiData?.copyright_stat;
      const copyrightType = cgiData?.copyright_type;
      if (copyrightStat === 1 && copyrightType === 1) {
        tags.push('original');
      }
    }

    // 合集标签
    const albums = cgiData?.appmsg_album_infos || cgiData?.album_list;
    if (albums && Array.isArray(albums)) {
      for (const album of albums) {
        if (album?.title) {
          tags.push(`album/${album.title.replace(/\s+/g, '-')}`);
        }
      }
    }

    // IP 属地标签
    if (cfg.includeIpLocation) {
      const ipWording = cgiData?.ip_wording;
      if (ipWording) {
        const location = ipWording.province_name || ipWording.country_name || '';
        if (location) {
          tags.push(`ip/${location}`);
        }
      }
    }

    // 文章类型标签
    const itemShowType = cgiData?.item_show_type;
    if (itemShowType != null) {
      const itemShowTypeLabel = getItemShowTypeLabel(itemShowType);
      if (itemShowTypeLabel) {
        tags.push(`type/${itemShowTypeLabel}`);
      }
    }

    lines.push('tags:');
    for (const tag of tags) {
      lines.push(`  - ${tag}`);
    }
  }

  // cover
  if (cfg.includeCoverImage) {
    const coverUrl = cgiData?.pic_cdn_url_16_9 || cgiData?.cover_img || cgiData?.cover;
    if (coverUrl) {
      lines.push(`cover: "./assets/cover.jpg"`);
    }
  }

  // === P1: Metadata ===

  // description / digest
  if (cfg.includeDigest) {
    const digest = cgiData?.digest || '';
    if (digest) {
      lines.push(`description: ${yamlEscape(digest.slice(0, 200))}`);
    }
  }

  // read count
  if (cfg.includeReadCount && metadata?.readNum != null) {
    lines.push(`read_num: ${metadata.readNum}`);
  }

  // like count
  if (cfg.includeReadCount && metadata?.oldLikeNum != null) {
    lines.push(`like_num: ${metadata.oldLikeNum}`);
  }

  // share count
  if (cfg.includeReadCount && metadata?.shareNum != null) {
    lines.push(`share_num: ${metadata.shareNum}`);
  }

  // comment count
  if (cfg.includeReadCount && metadata?.commentNum != null) {
    lines.push(`comment_num: ${metadata.commentNum}`);
  }

  // IP location
  if (cfg.includeIpLocation) {
    const ipWording = cgiData?.ip_wording;
    if (ipWording) {
      const location = ipWording.province_name || ipWording.country_name || '';
      if (location) {
        lines.push(`ip_location: ${yamlEscape(location)}`);
      }
    }
  }

  // is_original
  const copyrightStat = cgiData?.copyright_stat;
  const copyrightType = cgiData?.copyright_type;
  if (copyrightStat === 1 && copyrightType === 1) {
    lines.push('is_original: true');
  }

  // is_pay_subscribe
  if (cgiData?.is_pay_subscribe === 1) {
    lines.push('is_pay_subscribe: true');
  }

  // item_show_type
  const itemShowType = cgiData?.item_show_type;
  if (itemShowType != null) {
    lines.push(`item_show_type: ${itemShowType}`);
    const label = getItemShowTypeLabel(itemShowType);
    if (label) {
      lines.push(`item_show_type_label: ${yamlEscape(label)}`);
    }
  }

  // fakeid
  const fakeid = cgiData?.fakeid || cachedHtml?.fakeid;
  if (fakeid) {
    lines.push(`fakeid: ${yamlEscape(fakeid)}`);
  }

  return lines.join('\n');
}

/**
 * 生成完整的 Markdown 文件内容（front matter + 正文）
 */
export function buildMarkdownFile(frontmatter: string, bodyMarkdown: string, includeSeparator: boolean = true): string {
  const separator = includeSeparator ? '---\n' : '';
  return `---\n${frontmatter}\n---\n\n${bodyMarkdown}`;
}

/**
 * 文章显示类型映射
 */
function getItemShowTypeLabel(type: number): string | null {
  const labels: Record<number, string> = {
    0: '普通图文',
    5: '视频分享',
    6: '音乐分享',
    7: '音频分享',
    8: '图片分享',
    10: '文本分享',
    11: '文章分享',
    17: '短文',
  };
  return labels[type] || null;
}
