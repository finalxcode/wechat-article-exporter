import { useLocalStorage } from '@vueuse/core';
import usePreferences from '~/composables/usePreferences';
import { PUBLIC_PROXY_LIST } from '~/config/public-proxy';
import type { ParsedCredential } from '~/types/credential';
import type { Preferences } from '~/types/preferences';
import { bestConcurrencyCount } from '~/utils';
import { DEFAULT_OPTIONS } from './constants';
import { ProxyManager } from './ProxyManager';
import type { Callback, DownloaderStatus, DownloadOptions } from './types';

const credentials = useLocalStorage<ParsedCredential[]>('auto-detect-credentials:credentials', []);
const preferences: Ref<Preferences> = usePreferences() as unknown as Ref<Preferences>;

// 下载器
// 支持下载文章HTML、阅读量、留言列表
// 注意：
//   1. 文章HTML可并发下载
//   2. 阅读量和留言数据由于使用了Credential，为了防止抓取过快，只能设置较低的并发量（通常为5）

export class BaseDownloader {
  protected readonly urls: string[]; // 需要爬取的文章url列表
  protected readonly pending: Set<string>; // 文章抓取中列表
  protected readonly completed: Set<string>; // 文章抓取成功列表
  protected readonly failed: Set<string>; // 文章抓取异常列表
  protected readonly deleted: Set<string>; // 文章已删除列表
  protected readonly urlFailures: Map<string, number>; // 跟踪每个URL的失败次数，避免无限重试

  protected readonly options: Required<DownloadOptions>;
  protected isRunning: boolean;
  protected readonly abortControllers: Map<string, AbortController>; // 每个文章url对应一个controller，方便进行取消
  public readonly proxyManager: ProxyManager;
  protected events: Map<string, Callback[]>;

  constructor(urls: string[], options: DownloadOptions = {}) {
    this.validateInputs(urls);

    const proxies = (preferences.value as Preferences).privateProxyList || [];
    if (proxies.length === 0) {
      // 如果没有配置私有代理，则使用公共代理
      proxies.push(...PUBLIC_PROXY_LIST);
    }

    this.urls = [...urls].reverse();
    this.pending = new Set();
    this.completed = new Set();
    this.failed = new Set();
    this.deleted = new Set();
    this.urlFailures = new Map();
    this.isRunning = false;
    this.abortControllers = new Map();
    this.events = new Map();

    this.options = {
      concurrency: options.concurrency ?? bestConcurrencyCount(proxies.length),
      timeout: options.timeout ?? DEFAULT_OPTIONS.TIMEOUT,
      maxRetries: options.maxRetries ?? DEFAULT_OPTIONS.MAX_RETRIES,
      cooldownPeriod: options.cooldownPeriod ?? DEFAULT_OPTIONS.COOLDOWN_PERIOD,
      maxFailures: options.maxFailures ?? DEFAULT_OPTIONS.MAX_FAILURES,
    };

    this.proxyManager = new ProxyManager(proxies, this.options.cooldownPeriod, this.options.maxFailures);
  }

  /**
   * 添加事件监听器
   * @param type 事件类型
   * @param listener 监听器
   */
  public on(type: string, listener: Callback) {
    if (!this.events.has(type)) {
      this.events.set(type, []);
    }
    this.events.get(type)!.push(listener);
  }

  /**
   * 删除事件监听器
   * @param type 事件类型
   * @param listener 监听器
   */
  public off(type: string, listener?: Callback) {
    if (!this.events.has(type)) {
      return;
    }
    if (!listener) {
      this.events.delete(type);
    } else {
      const idx = this.events.get(type)!.indexOf(listener);
      if (idx > -1) {
        this.events.get(type)!.splice(idx, 1);
      }
    }
  }

  /**
   * 移除所有事件监听器
   */
  public removeAllListeners() {
    this.events.clear();
  }

  /**
   * 取消所有正在下载的请求
   */
  public cancelAllPending(): void {
    this.abortControllers.forEach(controller => controller.abort());
    this.abortControllers.clear();
  }

  /**
   * 获取下载器状态
   */
  public getStatus(): DownloaderStatus {
    return {
      pending: Array.from(this.pending),
      completed: Array.from(this.completed),
      failed: Array.from(this.failed),
      deleted: Array.from(this.deleted),
      proxy: this.proxyManager.getProxyStatus(),
    };
  }

  // 触发指定类型的监听器
  protected emit(type: string, ...args: any[]) {
    if (this.events.has(type)) {
      this.events.get(type)!.forEach(fn => {
        fn.call(type, ...args);
      });
    }
  }

  // 代理下载失败时的处理逻辑
  protected handleDownloadFailure(proxy: string, url: string, attempt: number, error: any): void {
    this.proxyManager.recordFailure(proxy);
    // 跟踪每个URL的失败次数
    if (!this.urlFailures.has(url)) {
      this.urlFailures.set(url, 0);
    }
    this.urlFailures.set(url, this.urlFailures.get(url)! + 1);
    console.warn(`Attempt ${attempt + 1} failed for ${url} using ${proxy}:`, error);
  }

  // 检查URL是否达到最大失败次数，不再重试
  protected shouldSkipRetry(url: string): boolean {
    const failedCount = this.urlFailures.get(url) || 0;
    return failedCount >= this.options.maxRetries;
  }

  // 重置URL失败计数（当成功时调用）
  protected resetUrlFailureCount(url: string): void {
    this.urlFailures.delete(url);
  }

  /**
   * 执行实际下载操作
   * @param fakeid 伪ID，用于获取credentials
   * @param url 目标URL
   * @param proxy 使用的代理
   * @param withCredential 是否使用credentials进行下载
   * @returns 返回Blob对象
   */
  protected async download(fakeid: string, url: string, proxy: string, withCredential = false): Promise<Blob> {
    const abortController = new AbortController();
    this.abortControllers.set(url, abortController);

    const timeoutId = setTimeout(() => abortController.abort(), this.options.timeout);

    try {
      const headers: Record<string, string> = {};

      // 使用设置的 credentials 来抓取元数据
      if (withCredential) {
        const targetCredential = credentials.value.find(item => item.biz === fakeid && item.valid);
        if (targetCredential) {
          headers.cookie = `pass_ticket=${targetCredential.pass_ticket};wap_sid2=${targetCredential.wap_sid2}`;
        }
      }

      const Authorization = (preferences.value as Preferences).privateProxyAuthorization || '';
      const proxyUrl = `${proxy}?url=${encodeURIComponent(url)}&headers=${encodeURIComponent(JSON.stringify(headers))}&authorization=${Authorization}`;
      const response = await fetch(proxyUrl, {
        signal: abortController.signal,
        referrerPolicy: 'unsafe-url',
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // 下载成功，重置URL失败计数
      this.resetUrlFailureCount(url);
      return response.blob();
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        throw new Error('operation timeout');
      }
      throw error;
    } finally {
      this.abortControllers.delete(url);
    }
  }

  // 验证输入 urls 是否全部合法
  protected validateInputs(urls: string[]): void {
    urls.forEach(url => {
      try {
        new URL(url);
      } catch {
        throw new Error(`非法URL: ${url}`);
      }
    });
  }

  // 当获取阅读量和留言数据时，需要验证 Credential 是否设置正确
  protected validateCredential(fakeid: string): void {
    const targetCredential = credentials.value.find(item => item.biz === fakeid && item.valid);
    if (!targetCredential) {
      throw new Error('目标公众号的 Credential 未设置');
    }
  }
}
