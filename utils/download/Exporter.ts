import dayjs from 'dayjs';
import mime from 'mime';
import TurndownService from 'turndown';
import { filterInvalidFilenameChars, sleep } from '#shared/utils/helpers';
import { parseCgiDataNew } from '#shared/utils/html';
import { renderHTMLFromCgiDataNew, renderTextFromCgiDataNew } from '#shared/utils/renderer';
import usePreferences from '~/composables/usePreferences';
import { getArticleByLink } from '~/store/v2/article';
import { getHtmlCache, type HtmlAsset } from '~/store/v2/html';
import { getAccountNameByFakeid, getAllInfo, type MpAccount } from '~/store/v2/info';
import { getMetadataCache } from '~/store/v2/metadata';
import { getResourceCache, updateResourceCache } from '~/store/v2/resource';
import { getResourceMapCache, updateResourceMapCache } from '~/store/v2/resource-map';
import type { Preferences } from '~/types/preferences';
import { getArticleComments, renderComments } from '~/utils/comment';
import { BaseDownloader } from '~/utils/download/BaseDownloader';
import { type ExcelExportEntity, export2ExcelFile, export2JsonFile } from '~/utils/exporter';
import { DEFAULT_IMAGE_OPTIONS, DEFAULT_MARKDOWN_OPTIONS } from './constants';
import { buildMarkdownFile, generateMarkdownFrontmatter } from './markdown-frontmatter';
import { blobToDataUrl, isImageUrl, replaceUrlsInHtml } from './markdown-images';
import type { DownloadOptions, ImageLocalizeOptions, MarkdownExportOptions } from './types';

// 导出类型
type ExportType = 'excel' | 'json' | 'html' | 'txt' | 'markdown' | 'obsidian' | 'word' | 'pdf';
type WikiExportEntry = {
  title: string;
  accountName: string;
  publishDate: string;
  referencePath: string;
  sourcePath: string;
  tags: string[];
};

const preferences: Ref<Preferences> = usePreferences() as unknown as Ref<Preferences>;

export class Exporter extends BaseDownloader {
  private exportType: ExportType = 'html';
  private allAccountInfo: MpAccount[] = [];

  // 导出的根目录
  private exportRootDirectoryHandle: FileSystemDirectoryHandle | null = null;
  private readonly resources: Set<{ url: string; fakeid: string }>;

  constructor(urls: string[], options: DownloadOptions = {}) {
    super(urls, options);
    this.resources = new Set();
  }

  // 启动导出任务
  public async startExport(type: ExportType = 'html') {
    if (this.isRunning) {
      throw new Error('导出任务正在运行中，无需重复启动');
    }

    if (['html', 'txt', 'markdown', 'obsidian', 'word', 'pdf'].includes(type)) {
      // 这些类型需要实时写入文件系统，提前初始化导出目录句柄
      try {
        await this.acquireExportDirectoryHandle();
      } catch (err) {
        console.error(err);
        return;
      }
    }

    this.exportType = type;
    this.isRunning = true;
    const start = Date.now();
    let exportError: unknown = null;
    this.emit('export:begin');

    this.allAccountInfo = await getAllInfo();

    try {
      if (this.exportType === 'excel') {
        await this.exportExcelFiles();
      } else if (this.exportType === 'json') {
        await this.exportJsonFiles();
      } else if (this.exportType === 'html') {
        // 1. 提取出所有html中需要下载的资源链接
        await this.extractResources();
        this.emit('export:download', this.resources.size);

        // 2. 采用队列下载 resources 资源
        await this.processExportQueue();

        // 3. 替换html中的资源路径，并写入文件系统
        await this.exportHtmlFiles();
      } else if (this.exportType === 'txt') {
        await this.exportTxtFiles();
      } else if (this.exportType === 'word') {
        await this.exportWordFiles();
      } else if (this.exportType === 'markdown') {
        // 1. 提取资源链接（复用 HTML 导出管线）
        await this.extractResources();
        this.emit('export:download', this.resources.size);

        // 2. 下载资源（复用 HTML 导出管线）
        await this.processExportQueue();

        // 3. 生成 Markdown 文件
        await this.exportMarkdownFiles();
      } else if (this.exportType === 'obsidian') {
        // 1. 提取资源链接（复用 HTML 导出管线）
        await this.extractResources();
        this.emit('export:download', this.resources.size);

        // 2. 下载资源（复用 HTML 导出管线）
        await this.processExportQueue();

        // 3. 生成 Obsidian / LLM Wiki 目录
        await this.exportObsidianWikiFiles();
      } else if (this.exportType === 'pdf') {
        // 1. 提取出所有html中需要下载的资源链接（复用HTML导出管线）
        await this.extractResources();
        this.emit('export:download', this.resources.size);

        // 2. 采用队列下载 resources 资源
        await this.processExportQueue();

        // 3. 将资源以 data URL 嵌入，生成 PDF 文件
        await this.exportPdfFiles();
      }
    } catch (error) {
      exportError = error;
      throw error;
    } finally {
      this.isRunning = false;
      const elapse = Math.round((Date.now() - start) / 1000);
      this.emit('export:finish', elapse, exportError);
      this.cancelAllPending();
    }
  }

  // 提取出 html 中的子资源，并保存在 resource-map 表中
  private async extractResources(): Promise<void> {
    const parser = new DOMParser();

    for (const url of this.urls) {
      const article = await getArticleByLink(url);
      if (!article) {
        continue;
      }

      const cached = await getHtmlCache(url);
      if (!cached) {
        console.warn(`文章(url: ${url} )的 html 还未下载，不能导出`);
        continue;
      }

      const html = await cached.file.text();
      const document = parser.parseFromString(html, 'text/html');

      // 该 html 内部的资源，包括图片、背景图片、样式
      const resources: string[] = [];

      // 提取图片地址
      const imgs = document.querySelectorAll<HTMLImageElement>('img');
      for (const img of imgs) {
        const imgUrl = img.getAttribute('src') || img.getAttribute('data-src');
        if (imgUrl) {
          resources.push(imgUrl);
          this.resources.add({ url: imgUrl, fakeid: article.fakeid });
        }
      }

      // 提取样式地址
      const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
      for (const link of links) {
        const url = link.href;
        if (url) {
          resources.push(url);
          this.resources.add({ url: url, fakeid: article.fakeid });
        }
      }

      // 提取背景图片地址
      html.replaceAll(
        /((?:background|background-image): url\((?:&quot;)?)((?:https?|\/\/)[^)]+?)((?:&quot;)?\))/gs,
        (_, p1, url, p3) => {
          resources.push(url);
          this.resources.add({ url: url, fakeid: article.fakeid });
          return `${p1}${url}${p3}`;
        }
      );

      await updateResourceMapCache({
        fakeid: article.fakeid,
        url: url,
        resources: resources,
      });
    }
  }

  // 处理导出任务队列
  private async processExportQueue() {
    const activePromises: Set<Promise<any>> = new Set();
    const resources = [...this.resources];

    while (resources.length > 0 || activePromises.size > 0) {
      // 检查是否需要启动新的下载任务，需同时满足以下两点:
      // - 没有达到并发量限制
      // - 还有更多 URL 需要下载
      while (activePromises.size < this.options.concurrency && resources.length > 0) {
        // 启动新的下载任务
        const resource: { url: string; fakeid: string } = resources.pop()!;
        const promise = this.downloadResourceTask(resource.url, resource.fakeid);
        activePromises.add(promise);
        promise.finally(() => {
          activePromises.delete(promise);

          // 下载任务结束，触发通知
          this.emit('export:download:progress', resource.url, this.completed.has(resource.url), this.getStatus());
        });
      }

      // 等待任何活动任务完成
      if (activePromises.size > 0) {
        await Promise.race(activePromises);
      }
    }
  }

  /**
   * 并发处理文件导出队列
   * 复用 processExportQueue 的 Promise.race() 并发模型
   * @param urls 待处理的文章 URL 列表
   * @param task 每篇文章的处理函数
   * @param options 可选配置
   */
  private async processFileExportQueue(
    urls: string[],
    task: (url: string) => Promise<void>,
    options: { concurrency?: number; progressEvent?: string } = {}
  ): Promise<void> {
    const { concurrency = 5, progressEvent = 'export:progress' } = options;
    const activePromises: Set<Promise<void>> = new Set();
    const queue = [...urls];
    let completedCount = 0;

    while (queue.length > 0 || activePromises.size > 0) {
      while (activePromises.size < concurrency && queue.length > 0) {
        const url = queue.pop()!;
        const promise = task(url)
          .then(() => {
            completedCount++;
            this.emit(progressEvent, completedCount);
          })
          .catch(e => {
            console.error(`导出文件失败(url: ${url}):`, e);
            completedCount++;
            this.emit(progressEvent, completedCount);
          });
        activePromises.add(promise);
        promise.finally(() => {
          activePromises.delete(promise);
        });
      }

      if (activePromises.size > 0) {
        await Promise.race(activePromises);
      }
    }
  }

  // 下载资源任务
  private async downloadResourceTask(url: string, fakeid: string): Promise<void> {
    this.pending.add(url);

    // 检查缓存是否可用，避免重复下载相同资源
    const cached = await getResourceCache(url);
    if (cached) {
      this.pending.delete(url);
      this.completed.add(url);
      return;
    }

    for (let attempt = 0; attempt < this.options.maxRetries; attempt++) {
      const proxy = this.proxyManager.getBestProxy();

      try {
        const blob = await this.download(fakeid, url, proxy);
        await updateResourceCache({
          fakeid: fakeid,
          url: url,
          file: blob,
        });
        this.pending.delete(url);
        this.completed.add(url);
        this.proxyManager.recordSuccess(proxy);
        return;
      } catch (error) {
        await this.handleDownloadFailure(proxy, url, attempt, error);
      }
    }

    this.pending.delete(url);
    this.failed.add(url);
  }

  // 导出 excel 文件
  private async exportExcelFiles(): Promise<void> {
    const total = this.urls.length;
    this.emit('export:total', total);

    const data: ExcelExportEntity[] = [];

    for (let i = 0; i < total; i++) {
      const url = this.urls[i];
      console.debug(`(${i + 1}/${total})开始导出: ${url}`);

      const article = await getArticleByLink(url);
      if (!article) {
        console.warn(`文章(url: ${url}) 记录不存在，跳过`);
        this.emit('export:progress', i + 1);
        continue;
      }
      const accountName = await getAccountNameByFakeid(article.fakeid);
      const exportedArticle: ExcelExportEntity = { ...article, _accountName: accountName };
      if (preferences.value.exportConfig.exportExcelIncludeContent) {
        exportedArticle.content = await this.getRenderedText(url);
      }
      const metadata = await getMetadataCache(url);
      if (metadata) {
        exportedArticle.readNum = metadata.readNum;
        exportedArticle.oldLikeNum = metadata.oldLikeNum;
        exportedArticle.shareNum = metadata.shareNum;
        exportedArticle.likeNum = metadata.likeNum;
        exportedArticle.commentNum = metadata.commentNum;
      }
      data.push(exportedArticle);

      this.emit('export:progress', i + 1);
    }

    await export2ExcelFile(data, '微信公众号文章');
  }

  // 导出 json 文件
  private async exportJsonFiles(): Promise<void> {
    const total = this.urls.length;
    this.emit('export:total', total);

    const data: ExcelExportEntity[] = [];

    for (let i = 0; i < total; i++) {
      const url = this.urls[i];
      console.log(`(${i + 1}/${total})开始导出: ${url}`);

      const article = await getArticleByLink(url);
      if (!article) {
        console.warn(`文章(url: ${url}) 记录不存在，跳过`);
        this.emit('export:progress', i + 1);
        continue;
      }
      const accountName = await getAccountNameByFakeid(article.fakeid);
      const exportedArticle: ExcelExportEntity = { ...article, _accountName: accountName };

      if (preferences.value.exportConfig.exportJsonIncludeContent) {
        exportedArticle.content = await this.getRenderedText(url);
      }
      const metadata = await getMetadataCache(url);
      if (metadata) {
        exportedArticle.readNum = metadata.readNum;
        exportedArticle.oldLikeNum = metadata.oldLikeNum;
        exportedArticle.shareNum = metadata.shareNum;
        exportedArticle.likeNum = metadata.likeNum;
        exportedArticle.commentNum = metadata.commentNum;
      }
      if (preferences.value.exportConfig.exportJsonIncludeComments) {
        // 包含评论
        exportedArticle.comments = await getArticleComments(url);
      }
      data.push(exportedArticle);

      this.emit('export:progress', i + 1);
    }

    await export2JsonFile(data, '微信公众号文章');
  }

  // 导出 html 文件（并发处理）
  private async exportHtmlFiles() {
    const total = this.urls.length;
    console.log(`总共${total}篇文章`);
    this.emit('export:write', total);

    await this.processFileExportQueue(
      this.urls,
      async url => {
        const cached = await getHtmlCache(url);
        if (!cached) {
          console.warn(`文章(url: ${url} )的 html 还未下载，不能导出`);
          return;
        }

        const dirname = await this.exportDirName(cached.url);

        console.log(`开始导出: ${cached.title}，目录名: ${dirname}`);
        const html = await cached.file.text();
        const resourceMap = await getResourceMapCache(url);
        if (!resourceMap) {
          console.warn(`文章(url: ${url} )的 resource-map 缺失，无法导出`);
          return;
        }

        const urlmap = new Map<string, string>();
        for (const resourceUrl of resourceMap.resources) {
          const resource = await getResourceCache(resourceUrl);
          if (!resource) {
            continue;
          }

          const uuid = new Date().getTime() + Math.random().toString();
          const ext = mime.getExtension(resource.file.type);
          if (ext) {
            await this.writeFile(dirname + `/assets/${uuid}.${ext}`, resource.file);
            urlmap.set(resourceUrl, `./assets/${uuid}.${ext}`);
          }
        }

        const finalHtml = await this.normalizeHtml(cached, html, urlmap);
        const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });

        await this.writeFile(dirname + '/index.html', blob);
      },
      { progressEvent: 'export:write:progress' }
    );
    await sleep(100);
  }

  // 导出 txt 文件（并发处理）
  private async exportTxtFiles() {
    const total = this.urls.length;
    this.emit('export:total', total);

    await this.processFileExportQueue(this.urls, async url => {
      const filename = await this.exportDirName(url);
      console.log(`开始导出: ${filename}(${url})`);

      const content = await this.getRenderedText(url);
      if (!content) return;

      const blob = new Blob([content], { type: 'text/plain' });
      await this.writeFile(filename + '.txt', blob);
    });
    await sleep(100);
  }

  // 导出 markdown 文件（完整管线：资源下载 → 本地化 → front matter → Markdown 写入）
  private async exportMarkdownFiles() {
    const total = this.urls.length;
    this.emit('export:total', total);
    this.emit('export:write', total);

    // 一次性创建 TurndownService（复用实例，避免每篇重复创建）
    const turndownService = this.createObsidianTurndownService();

    await this.processFileExportQueue(
      this.urls,
      async url => {
        // 1. 获取 HTML 缓存
        const cached = await getHtmlCache(url);
        if (!cached) {
          console.warn(`文章(url: ${url}) 的 HTML 缓存不存在，跳过`);
          return;
        }

        // 2. 解析 cgiDataNew
        const html = await cached.file.text();
        let cgiData: any = null;
        try {
          cgiData = await parseCgiDataNew(html);
        } catch {
          console.warn(`文章(url: ${url}) 解析 cgiDataNew 失败，跳过`);
          return;
        }
        if (!cgiData) {
          console.warn(`文章(url: ${url}) cgiDataNew 为空，跳过`);
          return;
        }

        // 3. 获取资源映射
        const resourceMap = await getResourceMapCache(url);
        const resourceUrls = resourceMap?.resources || [];

        // 4. 构建 dirname
        const dirname = await this.exportDirName(url);

        // 5. 本地化资源
        const urlMap = await this.localizeMarkdownResources(
          cached.fakeid,
          resourceUrls,
          dirname,
          DEFAULT_IMAGE_OPTIONS
        );

        // 6. 渲染干净 HTML（复用 renderer.ts 管线）
        const cleanHtml = await this.renderCleanHtml(cgiData);

        // 7. URL 替换
        const localizedHtml = replaceUrlsInHtml(cleanHtml, urlMap);

        // 8. Turndown 转换
        let markdown = turndownService.turndown(localizedHtml);

        // 9. 生成 Front Matter
        const metadata = await getMetadataCache(url);
        const accountName = await getAccountNameByFakeid(cached.fakeid);
        let frontmatter = '';
        if (DEFAULT_MARKDOWN_OPTIONS.includeFrontmatter) {
          frontmatter = generateMarkdownFrontmatter(cgiData, cached, url, metadata, accountName);
        }

        // 10. 组装最终文件
        const finalContent = buildMarkdownFile(frontmatter, markdown);
        const blob = new Blob([finalContent], { type: 'text/markdown;charset=utf-8' });

        // 11. 写入文件
        await this.writeFile(dirname + '.md', blob);
      },
      { concurrency: DEFAULT_MARKDOWN_OPTIONS.concurrency, progressEvent: 'export:progress' }
    );
    await sleep(100);
  }

  // 导出 Obsidian / LLM Wiki 目录（raw sources + references + manifest）
  private async exportObsidianWikiFiles() {
    const total = this.urls.length;
    const exportedEntries: WikiExportEntry[] = [];
    const skippedReasons: string[] = [];
    const manifest: Record<string, any> = {};

    this.emit('export:total', total);
    this.emit('export:write', total);

    const sourceTurndownService = this.createObsidianTurndownService('wikilink');
    const referenceTurndownService = this.createObsidianTurndownService('wikilink');

    await this.processFileExportQueue(
      this.urls,
      async url => {
        const cached = await getHtmlCache(url);
        if (!cached) {
          const reason = `文章(url: ${url}) 的 HTML 缓存不存在，跳过`;
          skippedReasons.push(reason);
          console.warn(reason);
          return;
        }

        const article = await getArticleByLink(url);
        if (!article) {
          const reason = `文章(url: ${url}) 记录不存在，跳过`;
          skippedReasons.push(reason);
          console.warn(reason);
          return;
        }
        const html = await cached.file.text();
        let cgiData: any = null;
        try {
          cgiData = await parseCgiDataNew(html);
        } catch {
          const reason = `文章(url: ${url}) 解析 cgiDataNew 失败，跳过`;
          skippedReasons.push(reason);
          console.warn(reason);
          return;
        }
        if (!cgiData) {
          const reason = `文章(url: ${url}) cgiDataNew 为空，跳过`;
          skippedReasons.push(reason);
          console.warn(reason);
          return;
        }

        const metadata = await getMetadataCache(url);
        const comments = await getArticleComments(url);
        const accountName = (await getAccountNameByFakeid(cached.fakeid)) || cgiData?.nick_name || '未知公众号';
        const safeAccountName = this.safeObsidianPathSegment(accountName);
        const publishDate = this.getArticlePublishDate(article, cgiData);
        const safeTitle = this.safeObsidianPathSegment(cgiData?.title || cached.title || article.title || '未命名文章');
        const articleSlug = `${publishDate}-${safeTitle}`;
        const sourceDir = `sources/wechat/${safeAccountName}/${articleSlug}`;
        const referenceDir = `references/wechat/${safeAccountName}`;
        const sourceMarkdownPath = `${sourceDir}/article.md`;
        const sourceHtmlPath = `${sourceDir}/article.html`;
        const referencePath = `${referenceDir}/${articleSlug}.md`;
        const entityPath = `entities/${safeAccountName}.md`;

        const resourceMap = await getResourceMapCache(url);
        const resourceUrls = resourceMap?.resources || [];
        const cleanHtml = await this.renderCleanHtml(cgiData);

        const sourceUrlMap = await this.localizeObsidianResources(cached.fakeid, resourceUrls, `${sourceDir}/assets`);
        const sourceMarkdown = sourceTurndownService.turndown(replaceUrlsInHtml(cleanHtml, sourceUrlMap));
        const sourceFrontmatter = this.buildObsidianFrontmatter({
          title: cgiData?.title || cached.title || article.title,
          category: 'sources',
          sourceType: 'wechat_article',
          sourceUrl: url,
          accountName,
          author: cgiData?.author || cgiData?.author_name || article.author_name,
          publishDate,
          tags: ['wechat', 'raw-source'],
          summary: cgiData?.digest || article.digest || '',
          extra: {
            fakeid: cached.fakeid,
            aid: article.aid,
            content_role: 'raw_source',
            summary_status: 'not_applicable',
            learning_status: 'source_only',
            lifecycle: 'raw',
            tier: 'source',
            base_confidence: 1,
          },
        });
        await this.writeFile(
          sourceMarkdownPath,
          new Blob([buildMarkdownFile(sourceFrontmatter, sourceMarkdown)], {
            type: 'text/markdown;charset=utf-8',
          })
        );
        await this.writeFile(sourceHtmlPath, new Blob([html], { type: 'text/html;charset=utf-8' }));
        await this.writeFile(
          `${sourceDir}/metadata.json`,
          new Blob(
            [
              JSON.stringify(
                {
                  article,
                  metadata,
                  cgiData: this.pickSerializableCgiData(cgiData),
                },
                null,
                2
              ),
            ],
            { type: 'application/json;charset=utf-8' }
          )
        );
        await this.writeFile(
          `${sourceDir}/comments.json`,
          new Blob([JSON.stringify(comments || [], null, 2)], { type: 'application/json;charset=utf-8' })
        );

        const referenceUrlMap = await this.localizeObsidianResources(
          cached.fakeid,
          resourceUrls,
          `${referenceDir}/${articleSlug}/assets`
        );
        const referenceMarkdown = referenceTurndownService.turndown(replaceUrlsInHtml(cleanHtml, referenceUrlMap));
        const referenceTags = ['wechat', 'reference'];
        const initialSummary = cgiData?.digest || article.digest || '待 LLM Wiki 基于正文生成摘要。';
        const referenceFrontmatter = this.buildObsidianFrontmatter({
          title: cgiData?.title || cached.title || article.title,
          category: 'references',
          sourceType: 'wechat_article',
          sourceUrl: url,
          accountName,
          author: cgiData?.author || cgiData?.author_name || article.author_name,
          publishDate,
          tags: referenceTags,
          summary: cgiData?.digest || article.digest || '',
          sourcePath: sourceMarkdownPath,
          extra: {
            fakeid: cached.fakeid,
            aid: article.aid,
            read_num: metadata?.readNum,
            like_num: metadata?.oldLikeNum ?? metadata?.likeNum,
            share_num: metadata?.shareNum,
            comment_num: metadata?.commentNum,
            base_confidence: 0.55,
            lifecycle: 'draft',
            tier: 'learning-note',
            content_role: 'llm_reference',
            summary_status: 'pending',
            learning_status: 'unread',
            needs_llm_summary: true,
          },
        });
        const referenceBody = [
          `# ${cgiData?.title || cached.title || article.title}`,
          '',
          '> [!info] 来源',
          `> 公众号：[[entities/${safeAccountName}|${accountName}]]`,
          `> 原文：[微信文章](${url})`,
          `> 原始文档：[[${sourceMarkdownPath}|article.md]]`,
          `> 原始 HTML：[[${sourceHtmlPath}|article.html]]`,
          `> 元数据：[[${sourceDir}/metadata.json|metadata.json]]`,
          `> 留言：[[${sourceDir}/comments.json|comments.json]]`,
          '',
          '## 摘要',
          '',
          initialSummary,
          '',
          '> LLM Wiki: 请将本节改写为 3-5 句学习摘要，保留作者主张、适用场景和关键结论。',
          '',
          '## 核心观点',
          '',
          '- 待 LLM Wiki 从正文提炼。',
          '',
          '## 概念解释',
          '',
          '- 待 LLM Wiki 提取文中重要概念、术语和背景知识。',
          '',
          '## 行动建议',
          '',
          '- 待 LLM Wiki 总结可实践的方法、步骤或判断标准。',
          '',
          '## 复习问题',
          '',
          '- 这篇文章最重要的观点是什么？',
          '- 作者用什么证据或案例支持这个观点？',
          '- 我可以把这篇文章的方法应用到哪个真实场景？',
          '',
          '## 相关主题',
          '',
          '- 待 LLM Wiki 根据正文补充主题标签或关联文章。',
          '',
          '## 正文',
          '',
          referenceMarkdown,
          '',
          '## Open Questions',
          '',
          '- 是否需要与其它文章合并为专题综述？',
          '',
          '## Sources',
          '',
          `- [[${sourceMarkdownPath}|原始文章]]`,
        ].join('\n');
        await this.writeFile(
          referencePath,
          new Blob([buildMarkdownFile(referenceFrontmatter, referenceBody)], { type: 'text/markdown;charset=utf-8' })
        );

        exportedEntries.push({
          title: cgiData?.title || cached.title || article.title,
          accountName,
          publishDate,
          referencePath,
          sourcePath: sourceMarkdownPath,
          tags: referenceTags,
        });

        manifest[sourceHtmlPath] = {
          source_type: 'wechat_article',
          source_id: url,
          original_url: url,
          title: cgiData?.title || cached.title || article.title,
          account: accountName,
          fakeid: cached.fakeid,
          aid: article.aid,
          content_hash: this.stringHash(html),
          ingested_at: new Date().toISOString(),
          summary_status: 'pending',
          learning_status: 'unread',
          lifecycle: 'draft',
          tier: 'learning-note',
          pages_created: [sourceMarkdownPath, referencePath, entityPath],
          pages_updated: [],
        };
      },
      { concurrency: DEFAULT_MARKDOWN_OPTIONS.concurrency, progressEvent: 'export:write:progress' }
    );

    if (exportedEntries.length === 0) {
      const detail = skippedReasons[0] ? `首个跳过原因：${skippedReasons[0]}` : '未写入任何文章文件';
      throw new Error(`Obsidian Wiki 导出失败：没有可导出的文章。${detail}`);
    }

    await this.writeObsidianEntities(exportedEntries);
    await this.writeObsidianIndex(exportedEntries);
    await this.writeFile(
      'manifest.json',
      new Blob([JSON.stringify(manifest, null, 2)], {
        type: 'application/json;charset=utf-8',
      })
    );
    await this.writeFile(
      'log.md',
      new Blob([this.buildObsidianLog(exportedEntries.length)], {
        type: 'text/markdown;charset=utf-8',
      })
    );
    await sleep(100);
  }

  /**
   * 创建 Obsidian 优化的 TurndownService 实例
   */
  private createObsidianTurndownService(imageStyle: 'markdown' | 'wikilink' = 'markdown'): TurndownService {
    const service = new TurndownService({
      headingStyle: 'atx',
      bulletListMarker: '-',
      codeBlockStyle: 'fenced',
      emDelimiter: '*',
    });

    // 自定义图片规则：保留 alt 文本
    service.addRule('image', {
      filter: 'img',
      replacement: (_content: string, node: HTMLElement) => {
        const src = node.getAttribute('src') || node.getAttribute('data-src') || '';
        const alt = node.getAttribute('alt') || '';
        if (imageStyle === 'wikilink' && src && !src.startsWith('http') && !src.startsWith('data:')) {
          return `![[${src}${alt ? `|${alt}` : ''}]]`;
        }
        return `![${alt}](${src})`;
      },
    });

    // 微信自定义标签占位符
    const placeholders: Record<string, string> = {
      mpvoice: '[语音]',
      mpshop: '[商品]',
      qqmusic: '[音乐]',
      mpgongyi: '[公益]',
      'mp-miniprogram': '[小程序]',
      'mp-weapp': '[小程序]',
      mpproduct: '[商品]',
      mpcps: '[商品]',
      'iframe.vote_card': '[投票]',
      'iframe.video_iframe': '[视频]',
    };

    for (const [selector, placeholder] of Object.entries(placeholders)) {
      service.addRule(selector.replace('.', ''), {
        filter: selector.includes('.') ? selector.replace('.', '') : selector,
        replacement: () => placeholder,
      });
    }

    return service;
  }

  /**
   * 渲染干净的 HTML 正文（复用 renderer.ts 管线）
   */
  private async renderCleanHtml(cgiData: any): Promise<string> {
    try {
      const html = await renderHTMLFromCgiDataNew(cgiData, false);
      // 只提取 #js_content 内的 HTML，去除页面噪音
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      const content = doc.querySelector('#js_content');
      return content?.innerHTML || html;
    } catch {
      // 回退：直接返回完整 HTML
      return renderTextFromCgiDataNew(cgiData);
    }
  }

  /**
   * 将资源下载到本地 assets/ 目录，返回 URL → 本地路径映射
   */
  private async localizeMarkdownResources(
    fakeid: string,
    resourceUrls: string[],
    dirname: string,
    options: ImageLocalizeOptions
  ): Promise<Map<string, string>> {
    const urlMap = new Map<string, string>();
    const { assetsSubdir, mode, maxDataUriSize } = options;

    // 确保 assets 目录存在（通过写入第一个文件触发）
    let dirCreated = false;

    for (const resourceUrl of resourceUrls) {
      if (!isImageUrl(resourceUrl)) {
        continue; // 跳过 CSS 等非图片资源
      }

      const cached = await getResourceCache(resourceUrl);
      if (!cached) {
        urlMap.set(resourceUrl, resourceUrl); // 未下载成功，保留远程 URL
        continue;
      }

      const ext = mime.getExtension(cached.file.type) || 'bin';
      const seq = urlMap.size + 1;
      const filename = `img_${String(seq).padStart(3, '0')}.${ext}`;
      const localPath = `./${assetsSubdir}/${filename}`;

      if (!dirCreated) {
        // 创建一个空文件触发目录创建
        const emptyBlob = new Blob([], { type: 'application/octet-stream' });
        await this.writeFile(`${dirname}/${assetsSubdir}/.gitkeep`, emptyBlob);
        dirCreated = true;
      }

      if (mode === 'data-uri' && cached.file.size <= (maxDataUriSize || 1_048_576)) {
        try {
          const dataUrl = await blobToDataUrl(cached.file);
          urlMap.set(resourceUrl, dataUrl);
        } catch {
          urlMap.set(resourceUrl, resourceUrl);
        }
      } else {
        try {
          await this.writeFile(`${dirname}/${localPath}`, cached.file);
          urlMap.set(resourceUrl, localPath);
        } catch {
          urlMap.set(resourceUrl, resourceUrl);
        }
      }
    }

    return urlMap;
  }

  private async localizeObsidianResources(
    fakeid: string,
    resourceUrls: string[],
    assetsDir: string
  ): Promise<Map<string, string>> {
    const urlMap = new Map<string, string>();

    for (const resourceUrl of resourceUrls) {
      if (!isImageUrl(resourceUrl)) {
        continue;
      }

      const cached = await getResourceCache(resourceUrl);
      if (!cached) {
        urlMap.set(resourceUrl, resourceUrl);
        continue;
      }

      const ext = mime.getExtension(cached.file.type) || 'bin';
      const seq = urlMap.size + 1;
      const filename = `img_${String(seq).padStart(3, '0')}.${ext}`;
      const assetPath = `${assetsDir}/${filename}`;

      try {
        await this.writeFile(assetPath, cached.file);
        urlMap.set(resourceUrl, assetPath);
      } catch {
        urlMap.set(resourceUrl, resourceUrl);
      }
    }

    return urlMap;
  }

  private safeObsidianPathSegment(value: string): string {
    const sanitized = filterInvalidFilenameChars(value || '未命名')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
    return sanitized || '未命名';
  }

  private getArticlePublishDate(article: any, cgiData: any): string {
    const timestamp = cgiData?.create_time || article?.create_time || article?.update_time;
    if (typeof timestamp === 'number') {
      return dayjs.unix(timestamp).format('YYYY-MM-DD');
    }
    if (typeof timestamp === 'string' && /^\d+$/.test(timestamp)) {
      return dayjs.unix(Number(timestamp)).format('YYYY-MM-DD');
    }
    return dayjs().format('YYYY-MM-DD');
  }

  private yamlEscape(value: string): string {
    const normalized = String(value ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');
    if (
      normalized === '' ||
      normalized.includes('\\') ||
      normalized.includes('"') ||
      normalized.includes("'") ||
      normalized.includes(': ') ||
      normalized.includes('\n') ||
      normalized.startsWith('[') ||
      normalized.startsWith('{')
    ) {
      return '"' + normalized.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
    }
    return normalized;
  }

  private normalizeObsidianTag(tag: string): string {
    return tag
      .replace(/^#/, '')
      .replace(/\s+/g, '-')
      .replace(/[^\u4e00-\u9fa5a-zA-Z0-9/_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private buildObsidianFrontmatter(options: {
    title: string;
    category: string;
    sourceType: string;
    sourceUrl: string;
    accountName: string;
    author?: string;
    publishDate: string;
    tags: string[];
    summary?: string;
    sourcePath?: string;
    extra?: Record<string, string | number | boolean | undefined | null>;
  }): string {
    const lines: string[] = [
      `title: ${this.yamlEscape(options.title)}`,
      `category: ${this.yamlEscape(options.category)}`,
      `source_type: ${this.yamlEscape(options.sourceType)}`,
      `original_url: "${options.sourceUrl}"`,
      `account: ${this.yamlEscape(options.accountName)}`,
      `publish_time: "${options.publishDate}"`,
    ];

    if (options.author) {
      lines.push(`author: ${this.yamlEscape(options.author)}`);
    }
    if (options.sourcePath) {
      lines.push(`source_path: ${this.yamlEscape(options.sourcePath)}`);
    }
    if (options.summary) {
      lines.push(`summary: ${this.yamlEscape(options.summary.slice(0, 200))}`);
    }

    lines.push('tags:');
    for (const tag of options.tags.map(tag => this.normalizeObsidianTag(tag)).filter(Boolean)) {
      lines.push(`  - ${tag}`);
    }

    if (options.extra) {
      for (const [key, value] of Object.entries(options.extra)) {
        if (value === undefined || value === null || value === '') {
          continue;
        }
        if (typeof value === 'string') {
          lines.push(`${key}: ${this.yamlEscape(value)}`);
        } else {
          lines.push(`${key}: ${value}`);
        }
      }
    }

    const now = new Date().toISOString();
    lines.push(`created: "${now}"`);
    lines.push(`updated: "${now}"`);
    return lines.join('\n');
  }

  private pickSerializableCgiData(cgiData: any): Record<string, any> {
    const keys = [
      'title',
      'digest',
      'author',
      'author_name',
      'nick_name',
      'create_time',
      'update_time',
      'fakeid',
      'copyright_stat',
      'copyright_type',
      'item_show_type',
      'ip_wording',
      'appmsg_album_infos',
      'album_list',
    ];
    return keys.reduce<Record<string, any>>((result, key) => {
      if (cgiData?.[key] !== undefined) {
        result[key] = cgiData[key];
      }
      return result;
    }, {});
  }

  private stringHash(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      hash = (hash << 5) - hash + value.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16);
  }

  private async writeObsidianEntities(entries: WikiExportEntry[]): Promise<void> {
    const accountMap = new Map<string, WikiExportEntry[]>();
    for (const entry of entries) {
      const group = accountMap.get(entry.accountName) || [];
      group.push(entry);
      accountMap.set(entry.accountName, group);
    }

    for (const [accountName, accountEntries] of accountMap) {
      const safeAccountName = this.safeObsidianPathSegment(accountName);
      const frontmatter = this.buildObsidianFrontmatter({
        title: accountName,
        category: 'entities',
        sourceType: 'wechat_account',
        sourceUrl: '',
        accountName,
        publishDate: dayjs().format('YYYY-MM-DD'),
        tags: ['wechat', 'account'],
        summary: `${accountName} 的微信公众号学习主页。`,
        extra: {
          lifecycle: 'draft',
          tier: 'index',
          base_confidence: 0.55,
          content_role: 'account_hub',
          summary_status: 'pending',
          learning_status: 'active',
          article_count: accountEntries.length,
        },
      }).replace('original_url: ""\n', '');
      const sortedEntries = accountEntries.sort((a, b) => b.referencePath.localeCompare(a.referencePath));
      const body = [
        `# ${accountName}`,
        '',
        '> [!info] 公众号学习主页',
        `> 用于跟踪 ${accountName} 的文章、主题和可复习问题。`,
        '',
        '## 学习目标',
        '',
        '- 待 LLM Wiki 根据该公众号的文章主题生成长期学习目标。',
        '',
        '## 作者/公众号画像',
        '',
        '- 待 LLM Wiki 根据文章集合总结作者关注领域、常用论证方式和核心立场。',
        '',
        '## 文章列表',
        '',
        ...sortedEntries.map(entry => {
          const referenceLink = entry.referencePath.replace(/\.md$/, '');
          return `- ${entry.publishDate} [[${referenceLink}|${entry.title}]]`;
        }),
        '',
        '## 主题脉络',
        '',
        '- 待 LLM Wiki 聚合同一公众号文章后提炼主题演进。',
        '',
        '## 复习队列',
        '',
        '- 待 LLM Wiki 从文章列表中挑选需要二次复习的文章。',
      ].join('\n');
      await this.writeFile(
        `entities/${safeAccountName}.md`,
        new Blob([buildMarkdownFile(frontmatter, body)], { type: 'text/markdown;charset=utf-8' })
      );
    }
  }

  private async writeObsidianIndex(entries: WikiExportEntry[]): Promise<void> {
    const frontmatter = this.buildObsidianFrontmatter({
      title: 'LLM Wiki Index',
      category: 'indexes',
      sourceType: 'wechat_export',
      sourceUrl: '',
      accountName: 'wechat-export',
      publishDate: dayjs().format('YYYY-MM-DD'),
      tags: ['wechat', 'llm-wiki', 'index'],
      summary: '微信公众号文章学习索引。',
      extra: {
        lifecycle: 'draft',
        tier: 'index',
        base_confidence: 0.55,
        content_role: 'wiki_index',
        summary_status: 'pending',
        learning_status: 'active',
        article_count: entries.length,
      },
    }).replace('original_url: ""\n', '');
    const lines = [
      '# LLM Wiki Index',
      '',
      '> [!info] 学习入口',
      '> 这里汇总本次导出的公众号文章 reference、公众号主页和后续可由 LLM Wiki 生成的主题综述。',
      '',
      '## WeChat References',
      '',
    ];
    for (const entry of entries.sort((a, b) => b.referencePath.localeCompare(a.referencePath))) {
      const tags = entry.tags.map(tag => `#${this.normalizeObsidianTag(tag)}`).join(' ');
      const referenceLink = entry.referencePath.replace(/\.md$/, '');
      lines.push(`- ${entry.publishDate} [[${referenceLink}|${entry.title}]] - ${entry.accountName} (${tags})`);
    }

    lines.push('', '## Account Hubs', '');
    const accounts = [...new Set(entries.map(entry => entry.accountName))].sort((a, b) => a.localeCompare(b));
    for (const accountName of accounts) {
      const safeAccountName = this.safeObsidianPathSegment(accountName);
      lines.push(`- [[entities/${safeAccountName}|${accountName}]] - 微信公众号 (#wechat #account)`);
    }

    lines.push(
      '',
      '## Topic Reviews',
      '',
      '- 待 LLM Wiki 根据 references 生成跨文章主题综述。',
      '',
      '## Study Queue',
      '',
      '- 待 LLM Wiki 根据 `learning_status` 和 `summary_status` 生成复习计划。'
    );

    await this.writeFile(
      'index.md',
      new Blob([buildMarkdownFile(frontmatter, lines.join('\n'))], { type: 'text/markdown;charset=utf-8' })
    );
  }

  private buildObsidianLog(exportedCount: number): string {
    const timestamp = new Date().toISOString();
    return ['## Log', '', `- [${timestamp}] INGEST source="wechat-export" pages_created=${exportedCount}`].join('\n');
  }

  // 导出 word 文件（并发处理）
  private async exportWordFiles() {
    const total = this.urls.length;
    this.emit('export:total', total);

    const writtenCount = { value: 0 };
    const skippedReasons: string[] = [];

    await this.processFileExportQueue(
      this.urls,
      async url => {
        const content = await this.getRenderedHTML(url);
        if (!content) {
          skippedReasons.push(`文章(url: ${url}) 无法渲染 HTML，跳过`);
          return;
        }
        const filename = await this.exportDirName(url);
        console.log(`开始导出: ${filename}(${url})`);
        let blob: Blob;
        try {
          blob = (window as any).htmlDocx?.asBlob(content) as Blob;
        } catch (e) {
          skippedReasons.push(`文章(url: ${url}) 导出 Word 失败: html-docx 库不可用`);
          console.error('htmlDocx.asBlob failed:', e);
          return;
        }
        if (!blob) {
          skippedReasons.push(`文章(url: ${url}) 导出 Word 失败: html-docx 库未加载，无法生成 DOCX`);
          return;
        }
        await this.writeFile(filename + '.docx', blob);
        writtenCount.value++;
      },
      { concurrency: 5, progressEvent: 'export:progress' }
    );
    await sleep(100);

    if (writtenCount.value === 0) {
      const detail = skippedReasons[0] ? `首个跳过原因：${skippedReasons[0]}` : '未写入任何文章文件';
      throw new Error(`Word 导出失败：没有可导出的文章。${detail}`);
    }
  }

  /**
   * 导出 PDF：调用服务端 Puppeteer API 静默生成
   * 复用 normalizeHtml 保留原始微信排版，资源以 data URL 内嵌，
   * 逐篇文章 POST HTML 到服务端，接收 PDF Blob 后写入文件系统。
   */
  private async exportPdfFiles() {
    const total = this.urls.length;
    this.emit('export:write', total);

    const writtenCount = { value: 0 };
    const skippedReasons: string[] = [];

    await this.processFileExportQueue(
      this.urls,
      async url => {
        const cached = await getHtmlCache(url);
        if (!cached) {
          const reason = `文章(url: ${url}) 的 HTML 缓存不存在，跳过`;
          skippedReasons.push(reason);
          console.warn(reason);
          return;
        }

        const filename = await this.exportDirName(url);
        console.log(`开始导出 PDF: ${cached.title}，文件名: ${filename}`);

        const html = await cached.file.text();
        const resourceMap = await getResourceMapCache(url);
        const urlmap = new Map<string, string>();
        if (resourceMap) {
          for (const resourceUrl of resourceMap.resources) {
            const resource = await getResourceCache(resourceUrl);
            if (resource) {
              urlmap.set(resourceUrl, await this.blobToDataUrl(resource.file));
            }
          }
        }

        let finalHtml = await this.normalizeHtml(cached, html, urlmap);

        const doc = new DOMParser().parseFromString(finalHtml, 'text/html');
        const jsContentText = doc.querySelector('#js_content')?.textContent?.replace(/[\s\u00A0]+/g, '') || '';
        if (!jsContentText) {
          const renderedHTML = await this.getRenderedHTML(url, true);
          if (renderedHTML) {
            finalHtml = renderedHTML;
          }
        }

        const pdfStyleTag = `<style>
  html, body { background: white !important; background-color: white !important; }
  p { margin-block: 0.3em !important; }
</style>`;
        finalHtml = finalHtml.replace('</head>', `${pdfStyleTag}\n</head>`);

        const response = await fetch('/api/web/pdf/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
          body: finalHtml,
        });

        if (!response.ok) {
          throw new Error(`PDF 生成失败: ${response.status} ${response.statusText}`);
        }

        const pdfBlob = await response.blob();
        await this.writeFile(filename + '.pdf', pdfBlob);
        writtenCount.value++;
      },
      { concurrency: 2, progressEvent: 'export:write:progress' }
    );
    await sleep(100);

    if (writtenCount.value === 0) {
      const detail = skippedReasons[0] ? `首个跳过原因：${skippedReasons[0]}` : '未写入任何 PDF 文件';
      throw new Error(`PDF 导出失败：没有可导出的文章。${detail}`);
    }
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * 获取渲染后的完整 HTML 文档
   * 使用 parseCgiDataNew + renderHTMLFromCgiDataNew 管线
   */
  private async getRenderedHTML(url: string, comments = false): Promise<string> {
    const cached = await getHtmlCache(url);
    if (!cached) {
      console.warn(`文章(url: ${url})的 html 还未下载，不能导出其内容`);
      return '';
    }
    const html = await cached.file.text();
    const cgiData = await parseCgiDataNew(html);
    if (!cgiData) {
      console.warn(`文章(url: ${url})无法解析 cgiDataNew，跳过导出`);
      return '';
    }
    return await renderHTMLFromCgiDataNew(cgiData, comments);
  }

  /**
   * 获取渲染后的纯文本内容
   * 使用 parseCgiDataNew + renderTextFromCgiDataNew 管线
   */
  private async getRenderedText(url: string): Promise<string> {
    const cached = await getHtmlCache(url);
    if (!cached) {
      console.warn(`文章(url: ${url})的 html 还未下载，不能导出其内容`);
      return '';
    }
    const html = await cached.file.text();
    const cgiData = await parseCgiDataNew(html);
    if (!cgiData) {
      console.warn(`文章(url: ${url})无法解析 cgiDataNew，跳过导出`);
      return '';
    }
    return renderTextFromCgiDataNew(cgiData);
  }

  static async getHtmlContent(url: string) {
    const exporter = new Exporter([]);
    return exporter.getRenderedHTML(url);
  }

  // 调整最终的 html
  private async normalizeHtml(
    cachedHtml: HtmlAsset,
    html: string,
    urlmap: Map<string, string> = new Map()
  ): Promise<string> {
    // 替换背景图片为本地路径
    // 背景图片无法用选择器选中并修改，因此只能用正则进行匹配替换
    html = html.replaceAll(
      /((?:background|background-image): url\((?:&quot;)?)((?:https?|\/\/)[^)]+?)((?:&quot;)?\))/gs,
      (_, p1, url, p3) => {
        if (urlmap.has(url)) {
          const path = urlmap.get(url)!;
          return `${p1}${path}${p3}`;
        } else {
          console.warn('背景图片丢失: ', url);
          return `${p1}${url}${p3}`;
        }
      }
    );

    const parser = new DOMParser();
    const document = parser.parseFromString(html, 'text/html');
    const $jsArticleContent = document.querySelector('#js_article')!;

    // #js_content 默认是不可见的(通过js修改为可见)，需要移除该样式
    const $jsContent = $jsArticleContent.querySelector('#js_content');
    $jsContent?.removeAttribute('style');

    const contentText = $jsContent?.textContent?.replace(/[\s\u00A0]+/g, '') || '';
    if ($jsContent && !contentText && cachedHtml.title) {
      $jsContent.innerHTML = `<p style="font-size:17px;line-height:1.6;white-space:pre-wrap;">${cachedHtml.title.replace(/\n/g, '<br />')}</p>`;
    }

    // 删除无用dom元素
    $jsArticleContent.querySelector('#js_top_ad_area')?.remove();
    $jsArticleContent.querySelector('#js_tags_preview_toast')?.remove();
    $jsArticleContent.querySelector('#content_bottom_area')?.remove();
    $jsArticleContent.querySelectorAll('script').forEach(el => {
      el.remove();
    });
    $jsArticleContent.querySelector('#js_pc_qr_code')?.remove();
    $jsArticleContent.querySelector('#wx_stream_article_slide_tip')?.remove();

    let bodyCls = document.body.className;

    // 渲染发布时间
    function __setPubTime(oriTimestamp: number, dom: HTMLElement) {
      const dateObj = new Date(oriTimestamp * 1000);
      const padStart = function padStart(v: number) {
        return '0'.concat(v.toString()).slice(-2);
      };
      const year = dateObj.getFullYear().toString();
      const month = padStart(dateObj.getMonth() + 1);
      const date = padStart(dateObj.getDate());
      const hour = padStart(dateObj.getHours());
      const minute = padStart(dateObj.getMinutes());
      const timeString = ''.concat(hour, ':').concat(minute);
      const dateString = ''.concat(year, '年').concat(month, '月').concat(date, '日');
      const showDate = ''.concat(dateString, ' ').concat(timeString);

      if (dom) {
        dom.innerText = showDate;
      }
    }
    const pubTimeMatchResult = html.match(/var oriCreateTime = '(?<date>\d+)'/);
    if (pubTimeMatchResult && pubTimeMatchResult.groups && pubTimeMatchResult.groups.date) {
      __setPubTime(parseInt(pubTimeMatchResult.groups.date), document.getElementById('publish_time')!);
    }

    // 渲染ip属地
    function getIpWoridng(ipConfig: any) {
      let ipWording = '';
      if (parseInt(ipConfig.countryId, 10) === 156) {
        ipWording = ipConfig.provinceName;
      } else if (ipConfig.countryId) {
        ipWording = ipConfig.countryName;
      }
      return ipWording;
    }
    const ipWrp = document.getElementById('js_ip_wording_wrp')!;
    const ipWording = document.getElementById('js_ip_wording')!;
    const ipWordingMatchResult = html.match(/window\.ip_wording = (?<data>{\s+countryName: '[^']+',[^}]+})/s);
    if (ipWrp && ipWording && ipWordingMatchResult && ipWordingMatchResult.groups && ipWordingMatchResult.groups.data) {
      const json = ipWordingMatchResult.groups.data;
      // eslint-disable-next-line no-eval
      eval('window.ip_wording = ' + json);
      const ipWordingDisplay = getIpWoridng((window as any).ip_wording);
      if (ipWordingDisplay !== '') {
        ipWording.innerHTML = ipWordingDisplay;
        ipWrp.style.display = 'inline-block';
      }
    }

    // 渲染 标题已修改
    function __setTitleModify(isTitleModified: boolean) {
      const wrp = document.getElementById('js_title_modify_wrp')!;
      const titleModifyNode = document.getElementById('js_title_modify')!;
      if (!wrp) return;
      if (isTitleModified) {
        titleModifyNode.innerHTML = '标题已修改';
        wrp.style.display = 'inline-block';
      } else {
        wrp.parentNode?.removeChild(wrp);
      }
    }
    const titleModifiedMatchResult = html.match(/window\.isTitleModified = "(?<data>\d*)" \* 1;/);
    if (titleModifiedMatchResult && titleModifiedMatchResult.groups && titleModifiedMatchResult.groups.data) {
      __setTitleModify(titleModifiedMatchResult.groups.data === '1');
    }

    // 文章引用
    const js_share_source = document.getElementById('js_share_source');
    const contentTpl = document.getElementById('content_tpl');
    if (js_share_source && contentTpl) {
      const html = contentTpl.innerHTML
        .replace(/<img[^>]*>/g, '<p>[图片]</p>')
        .replace(
          /<iframe [^>]*?class=\"res_iframe card_iframe js_editor_card\"[^>]*?data-cardid=[\'\"][^\'\"]*[^>]*?><\/iframe>/gi,
          '<p>[卡券]</p>'
        )
        .replace(/<mpvoice([^>]*?)js_editor_audio([^>]*?)><\/mpvoice>/g, '<p>[语音]</p>')
        .replace(/<mpgongyi([^>]*?)js_editor_gy([^>]*?)><\/mpgongyi>/g, '<p>[公益]</p>')
        .replace(/<qqmusic([^>]*?)js_editor_qqmusic([^>]*?)><\/qqmusic>/g, '<p>[音乐]</p>')
        .replace(/<mpshop([^>]*?)js_editor_shop([^>]*?)><\/mpshop>/g, '<p>[小店]</p>')
        .replace(/<iframe([^>]*?)class=[\'\"][^\'\"]*video_iframe([^>]*?)><\/iframe>/g, '<p>[视频]</p>')
        .replace(/(<iframe[^>]*?js_editor_vote_card[^<]*?<\/iframe>)/gi, '<p>[投票]</p>')
        .replace(/<mp-weapp([^>]*?)weapp_element([^>]*?)><\/mp-weapp>/g, '<p>[小程序]</p>')
        .replace(/<mp-miniprogram([^>]*?)><\/mp-miniprogram>/g, '<p>[小程序]</p>')
        .replace(/<mpproduct([^>]*?)><\/mpproduct>/g, '<p>[商品]</p>')
        .replace(/<mpcps([^>]*?)><\/mpcps>/g, '<p>[商品]</p>');
      const div = document.createElement('div');
      div.innerHTML = html;
      let content = div.innerText;
      content = content.replace(/</g, '&lt;').replace(/>/g, '&gt;').trim();
      if (content.length > 140) {
        content = content.substr(0, 140) + '...';
      }
      const digest = content.split('\n').map(function (line) {
        return '<p>' + line + '</p>';
      });
      document.getElementById('js_content')!.innerHTML = digest.join('');

      // 替换url
      const sourceURL = js_share_source.getAttribute('data-url');
      if (sourceURL) {
        const link = document.createElement('a');
        link.href = sourceURL;
        link.className = js_share_source.className;
        link.innerHTML = js_share_source.innerHTML;
        js_share_source.replaceWith(link);
      }
    }

    // 渲染阅读量
    const metadata = await getMetadataCache(cachedHtml.url);
    const $interaction_bar = document.querySelector('#js_article_bottom_bar .interaction_bar');
    if ($interaction_bar) {
      $interaction_bar.insertAdjacentHTML(
        'afterbegin',
        '<button id="js_temp_sns_sc_readnum_btn" aria-labelledby="js_a11y_zan_btn_txt readNum" style="-webkit-text-size-adjust:  100% ;" class="sns_opr_btn sns_view_btn weui-wa-hotarea js_wx_tap_highlight wx_tap_link">' +
          `<span class="sns_opr_gap" aria-hidden="true" id="js_bar_readnum_btn">${metadata?.readNum}</span></button>`
      );
    }

    // 渲染留言
    let commentHTML = '';
    if ((preferences.value as Preferences).exportConfig.exportHtmlIncludeComments) {
      commentHTML = await renderComments(cachedHtml.url);
    }

    // 文本分享消息
    const $js_text_desc = $jsArticleContent.querySelector('#js_text_desc') as HTMLElement | null;
    if ($js_text_desc) {
      // 文本分享页面样式
      bodyCls += ' page_share_text';

      // 顶部作者栏
      const qmtplTextMatchResult = html.match(/(?<code>window\.__QMTPL_SSR_DATA__\s*=\s*\{.+?};)/s);
      if (qmtplTextMatchResult && qmtplTextMatchResult.groups && qmtplTextMatchResult.groups.code) {
        const code = qmtplTextMatchResult.groups.code;
        // eslint-disable-next-line no-eval
        eval(code);
        const data = (window as any).__QMTPL_SSR_DATA__;
        if (data && typeof data.title === 'string' && !$js_text_desc.innerHTML.trim()) {
          let text = data.title as string;
          text = text.replace(/\r/g, '').replace(/\n/g, '<br>');
          $js_text_desc.innerHTML = text;
        }
        $jsArticleContent.querySelector('#js_top_profile')?.classList.remove('profile_area_hide');
      }

      // 正文内容
      if (!$js_text_desc.innerHTML.trim()) {
        const textContentMatch = html.match(
          /var\s+TextContentNoEncode\s*=\s*window\.a_value_which_never_exists\s*\|\|\s*(?<value>'[^']*')/s
        );
        const contentMatch = html.match(
          /var\s+ContentNoEncode\s*=\s*window\.a_value_which_never_exists\s*\|\|\s*(?<value>'[^']*')/s
        );

        let desc: string | null = null;
        const assignFromMatch = (match: RegExpMatchArray | null, key: string) => {
          if (match && match.groups && match.groups.value) {
            const code = `window.${key} = ${match.groups.value}`;
            // eslint-disable-next-line no-eval
            eval(code);
            // @ts-ignore
            return (window as any)[key] as string;
          }
          return null;
        };

        desc = assignFromMatch(textContentMatch, '__WX_TEXT_NO_ENCODE__');
        if (!desc) {
          desc = assignFromMatch(contentMatch, '__WX_CONTENT_NO_ENCODE__');
        }

        if (desc) {
          desc = desc.replace(/\r/g, '').replace(/\n/g, '<br>');
          $js_text_desc.innerHTML = desc;
        }
      }
    }

    // 图片分享消息
    const $js_image_desc = $jsArticleContent.querySelector('#js_image_desc');
    if ($js_image_desc) {
      bodyCls += 'pages_skin_pc page_share_img';

      function decode_html(data: string, encode: boolean) {
        const replace = [
          '&#39;',
          "'",
          '&quot;',
          '"',
          '&nbsp;',
          ' ',
          '&gt;',
          '>',
          '&lt;',
          '<',
          '&yen;',
          '¥',
          '&amp;',
          '&',
        ];
        const replaceReverse = [
          '&',
          '&amp;',
          '¥',
          '&yen;',
          '<',
          '&lt;',
          '>',
          '&gt;',
          ' ',
          '&nbsp;',
          '"',
          '&quot;',
          "'",
          '&#39;',
        ];

        let target = encode ? replaceReverse : replace;
        let str = data;
        for (let i = 0; i < target.length; i += 2) {
          str = str.replace(new RegExp(target[i], 'g'), target[i + 1]);
        }
        return str;
      }

      const qmtplMatchResult = html.match(/(?<code>window\.__QMTPL_SSR_DATA__\s*=\s*\{.+?)<\/script>/s);
      if (qmtplMatchResult && qmtplMatchResult.groups && qmtplMatchResult.groups.code) {
        const code = qmtplMatchResult.groups.code;
        eval(code);
        const data = (window as any).__QMTPL_SSR_DATA__;
        let desc = data.desc.replace(/\r/g, '').replace(/\n/g, '<br>').replace(/\s/g, '&nbsp;');
        desc = decode_html(desc, false);
        $js_image_desc.innerHTML = desc;

        $jsArticleContent.querySelector('#js_top_profile')!.classList.remove('profile_area_hide');
      }
      const pictureMatchResult = html.match(/(?<code>window\.picture_page_info_list\s*=.+\.slice\(0,\s*20\);)/s);
      if (pictureMatchResult && pictureMatchResult.groups && pictureMatchResult.groups.code) {
        const code = pictureMatchResult.groups.code;
        eval(code);
        const picture_page_info_list = (window as any).picture_page_info_list;
        const containerEl = $jsArticleContent.querySelector('#js_share_content_page_hd')!;
        let innerHTML =
          '<div style="display: flex;flex-direction: column;align-items: center;gap: 10px;padding-block: 20px;">';
        for (const picture of picture_page_info_list) {
          innerHTML += `<img src="${picture.cdn_url}" alt="" style="display: block;border: 1px solid gray;border-radius: 5px;max-width: 90%;" onclick="window.open(this.src, '_blank', 'popup')" />`;
        }
        innerHTML += '</div>';
        containerEl.innerHTML = innerHTML;
      }
    }

    // 替换图片路径为本地路径
    const imgs = document.querySelectorAll<HTMLImageElement>('img');
    for (const img of imgs) {
      const imgUrl = img.getAttribute('src') || img.getAttribute('data-src');
      if (imgUrl && urlmap.has(imgUrl)) {
        img.src = urlmap.get(imgUrl)!;
      }
    }

    // 所有图片都替换完成后，重新解析得到最终的主内容和bottom内容
    const newDocument = parser.parseFromString(document.documentElement.outerHTML, 'text/html');
    const pageContentHTML = newDocument.querySelector('#js_article')!.outerHTML;
    const jsArticleBottomBarHTML = newDocument.querySelector('#js_article_bottom_bar')?.outerHTML;

    // 替换样式路径为本地路径
    let localLinks: string = '';
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
    for (const link of links) {
      let linkUrl = link.href;
      if (linkUrl && urlmap.has(linkUrl)) {
        localLinks += `<link rel="stylesheet" href="${urlmap.get(linkUrl)}">\n`;
      }
    }

    return `<!DOCTYPE html>
<html lang="zh_CN">
<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=0,viewport-fit=cover">
    <title>${cachedHtml.title}</title>
    ${localLinks}
    <style>
        #page-content,
        #js_article_bottom_bar,
        .__page_content__ {
            max-width: 667px;
            margin: 0 auto;
        }
        img {
            max-width: 100%;
        }
        .sns_opr_btn::before {
            width: 16px;
            height: 16px;
            margin-right: 3px;
        }
    </style>
</head>
<body class="${bodyCls}">
${pageContentHTML}
${jsArticleBottomBarHTML}

<!-- 评论数据 -->
${commentHTML}
</body>
</html>`;
  }

  // 获取文件存储目录
  private async acquireExportDirectoryHandle(): Promise<void> {
    if (!this.exportRootDirectoryHandle) {
      // @ts-ignore
      this.exportRootDirectoryHandle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'downloads',
      });
    }
  }

  // 写入文件
  public async writeFile(path: string, file: Blob): Promise<void> {
    const segment = this.normalizeExportPath(path);
    const filename = segment[segment.length - 1];
    let directory = this.exportRootDirectoryHandle!;
    if (segment.length > 1) {
      // 创建目录
      for (const name of segment.slice(0, -1)) {
        directory = await directory.getDirectoryHandle(name, { create: true }).catch(e => {
          console.warn(`路径(${path})(${name})中包含非法字符，不能作为文件系统的路径名`);
          throw e;
        });
      }
    }
    const fileHandle = await directory.getFileHandle(filename, { create: true });
    // @ts-ignore
    const writable = await fileHandle.createWritable();
    await writable.write(file);
    await writable.close();
  }

  private normalizeExportPath(path: string): string[] {
    const segments = path
      .split('/')
      .map(segment => this.safeExportPathSegment(segment))
      .filter(Boolean);

    if (segments.length === 0) {
      return ['未命名'];
    }
    return segments;
  }

  private safeExportPathSegment(segment: string): string {
    const sanitized = (segment || '未命名')
      .trim()
      .replace(/[<>:"\\|?*\x00-\x1F]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._\s]+|[\s.]+$/g, '')
      .slice(0, 120);

    if (!sanitized || sanitized === '.' || sanitized === '..') {
      return '未命名';
    }
    return sanitized;
  }

  // 确定导出文件的目录名
  private async exportDirName(articleUrl: string): Promise<string> {
    let dirnameTpl = (preferences.value as Preferences).exportConfig.dirname;
    const maxlength = (preferences.value as Preferences).exportConfig.maxlength;

    const article = await getArticleByLink(articleUrl);
    if (!article) {
      console.warn(`文章(url: ${articleUrl}) 记录不存在，使用默认目录名`);
      return dirnameTpl;
    }

    const articleUpdateTime = dayjs.unix(article.update_time);
    const account = this.allAccountInfo.find(account => account.fakeid === article.fakeid);
    if (account && account.nickname) {
      dirnameTpl = dirnameTpl.replace(/\$\{account}/g, filterInvalidFilenameChars(account.nickname));
    }

    dirnameTpl = dirnameTpl.replace(/\$\{title}/g, filterInvalidFilenameChars(article.title));
    dirnameTpl = dirnameTpl.replace(/\$\{aid}/g, filterInvalidFilenameChars(article.aid));
    dirnameTpl = dirnameTpl.replace(/\$\{author}/g, filterInvalidFilenameChars(article.author_name));
    dirnameTpl = dirnameTpl.replace(/\$\{YYYY}/g, articleUpdateTime.format('YYYY'));
    dirnameTpl = dirnameTpl.replace(/\$\{MM}/g, articleUpdateTime.format('MM'));
    dirnameTpl = dirnameTpl.replace(/\$\{DD}/g, articleUpdateTime.format('DD'));
    dirnameTpl = dirnameTpl.replace(/\$\{HH}/g, articleUpdateTime.format('HH'));
    dirnameTpl = dirnameTpl.replace(/\$\{mm}/g, articleUpdateTime.format('mm'));

    if (maxlength) {
      return dirnameTpl.slice(0, maxlength);
    }
    return dirnameTpl;
  }
}
