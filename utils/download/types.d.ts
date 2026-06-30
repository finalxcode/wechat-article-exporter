// 代理状态
export interface ProxyStatus {
  failures: number;
  lastUsed: number;
  cooldown: boolean;
  totalUse: number;
  totalSuccess: number;
  totalFailures: number;
}

// 下载选项
export interface DownloadOptions {
  concurrency?: number;

  // 资源下载超时时间
  timeout?: number;

  // 每个资源下载重试次数
  maxRetries?: number;
  cooldownPeriod?: number;
  maxFailures?: number;
}

// 下载结果
export interface DownloadResult {
  url: string;
  content: Blob;
  resources: Set<string>;
  sourceUrl?: string;
}

export type ResourceSelectors = {
  [key: string]: string;
};

export type Callback = (...args: any[]) => void;

export interface DownloaderStatus {
  pending: string[];
  completed: string[];
  failed: string[];
  deleted: string[];
  proxy: Map<string, ProxyStatus>;
}

export interface ExporterStatus {
  pending: string[];
  completed: string[];
  failed: string[];
  proxy: Map<string, ProxyStatus>;
}

export interface ArticleMetadata {
  // 阅读
  readNum: number;

  // 点赞
  oldLikeNum: number;

  // 分享
  shareNum: number;

  // 喜欢
  likeNum: number;

  // 留言
  commentNum: number;
}

// ==================== Markdown 导出类型 ====================

/**
 * Markdown 导出选项
 */
export interface MarkdownExportOptions {
  /** 并发数，默认 3 */
  concurrency?: number;

  /** 图片本地化模式: 'local-files'(相对路径) | 'data-uri'(内嵌) */
  imageMode?: 'local-files' | 'data-uri';

  /** 是否包含 Front Matter，默认 true */
  includeFrontmatter?: boolean;

  /** Front Matter 字段配置 */
  frontmatter?: Partial<MarkdownFrontmatterOptions>;

  /** 资源子目录名，默认 'assets' */
  assetsSubdir?: string;

  /** data URI 模式下最大内嵌图片尺寸（字节），默认 1MB */
  maxDataUriSize?: number;
}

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
 * 完整的 Markdown 导出选项（带默认值）
 */
export interface RequiredMarkdownExportOptions extends MarkdownExportOptions {
  concurrency: number;
  imageMode: 'local-files' | 'data-uri';
  includeFrontmatter: boolean;
  frontmatter: Required<MarkdownFrontmatterOptions>;
  assetsSubdir: string;
  maxDataUriSize: number;
}

/**
 * 图片本地化选项
 */
export interface ImageLocalizeOptions {
  mode: 'local-files' | 'data-uri';
  assetsSubdir: string;
  maxDataUriSize?: number;
}
