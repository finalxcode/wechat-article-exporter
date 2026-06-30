import type { ImageLocalizeOptions } from './types';

/**
 * 代理管理默认选项
 */
export const DEFAULT_OPTIONS = {
  TIMEOUT: 30_000, // 单次请求超时 30 秒
  MAX_RETRIES: 3, // 每篇文章最多重试 3 次
  COOLDOWN_PERIOD: 60_000, // 冷却期 60 秒
  MAX_FAILURES: 3, // 连续失败 3 次进入冷却
} as const;

/**
 * 图片本地化默认选项
 */
export const DEFAULT_IMAGE_OPTIONS: Required<ImageLocalizeOptions> = {
  mode: 'local-files',
  assetsSubdir: 'assets',
  maxDataUriSize: 1_048_576, // 1 MB
};

/**
 * Markdown 导出默认选项
 */
export const DEFAULT_MARKDOWN_OPTIONS: Required<ImageLocalizeOptions> & {
  concurrency: number;
  includeFrontmatter: boolean;
} = {
  mode: 'local-files',
  assetsSubdir: 'assets',
  maxDataUriSize: 1_048_576,
  concurrency: 3,
  includeFrontmatter: true,
};
