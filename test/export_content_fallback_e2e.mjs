import { spawn } from 'node:child_process';
import http from 'node:http';
import puppeteer from 'puppeteer';

const appPort = 3011;
const proxyPort = 3123;
const appURL = `http://127.0.0.1:${appPort}/`;
const articleURL = 'https://mp.weixin.qq.com/s/export-content-fallback-e2e';

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForHTTP(url, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await wait(500);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startProxyServer() {
  let requestCount = 0;

  const server = http.createServer((req, res) => {
    requestCount++;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (requestCount === 1) {
      res.end(
        '<!doctype html><html><body><div class="weui-msg"><h2 class="weui-msg__title">环境异常</h2></div></body></html>'
      );
      return;
    }

    res.end(`<!doctype html>
      <html>
        <body>
          <div id="js_article"><div id="js_content">fallback ok</div></div>
          <script>var comment_id = '123456' || '0';</script>
        </body>
      </html>`);
  });

  return new Promise(resolve => {
    server.listen(proxyPort, '127.0.0.1', () => {
      resolve({
        server,
        getRequestCount: () => requestCount,
      });
    });
  });
}

async function resolveFirstModuleURL(page, candidates) {
  return await page.evaluate(async urls => {
    const errors = [];
    for (const url of urls) {
      try {
        const response = await fetch(url);
        if (response.ok) {
          return url;
        }
        errors.push(`${url}: ${response.status}`);
      } catch (error) {
        errors.push(`${url}: ${String(error)}`);
      }
    }
    throw new Error(errors.join('\n'));
  }, candidates);
}

async function run() {
  const proxy = await startProxyServer();
  const nuxt = spawn('yarn', ['dev', '--host', '127.0.0.1', '--port', String(appPort)], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });

  let nuxtOutput = '';
  nuxt.stdout.on('data', chunk => {
    nuxtOutput += chunk.toString();
  });
  nuxt.stderr.on('data', chunk => {
    nuxtOutput += chunk.toString();
  });

  let browser;
  try {
    await waitForHTTP(appURL);
    browser = await puppeteer.launch({
      headless: true,
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox'],
    });
    const page = await browser.newPage();
    page.on('console', msg => console.log(`[browser:${msg.type()}] ${msg.text()}`));
    await page.evaluateOnNewDocument(port => {
      localStorage.setItem(
        'preferences',
        JSON.stringify({
          hideDeleted: true,
          privateProxyList: [`http://127.0.0.1:${port}/proxy`],
          privateProxyAuthorization: '',
          exportConfig: {
            dirname: '${title}',
            maxlength: 0,
            exportExcelIncludeContent: true,
            exportJsonIncludeComments: true,
            exportJsonIncludeContent: true,
            exportHtmlIncludeComments: true,
            markdownImageMode: 'local-files',
            markdownIncludeComments: false,
            markdownAssetsSubdir: 'assets',
          },
          downloadConfig: {
            forceDownloadContent: true,
            metadataOverrideContent: false,
          },
          accountSyncSeconds: 3,
          syncDateRange: 'all',
          syncDatePoint: 1345651200000,
        })
      );
      localStorage.setItem('wechat-proxy', JSON.stringify([`//127.0.0.1:${port}/proxy`]));
    }, proxyPort);
    await page.goto(appURL, { waitUntil: 'networkidle0' });

    const root = process.cwd();
    const moduleBase = `/_nuxt/@fs${root}`;
    const downloaderURL = await resolveFirstModuleURL(page, [
      `${moduleBase}/utils/download/Downloader.ts`,
      '/_nuxt/utils/download/Downloader.ts',
      '/utils/download/Downloader.ts',
    ]);
    const dbURL = await resolveFirstModuleURL(page, [`${moduleBase}/store/v2/db.ts`, '/_nuxt/store/v2/db.ts']);
    const htmlURL = await resolveFirstModuleURL(page, [`${moduleBase}/store/v2/html.ts`, '/_nuxt/store/v2/html.ts']);

    const result = await page.evaluate(
      async ({ articleURL, proxyPort, downloaderURL, dbURL, htmlURL }) => {
        const { Downloader } = await import(downloaderURL);
        const { db } = await import(dbURL);
        const { getHtmlCache } = await import(htmlURL);

        await db.delete();
        await db.open();
        await db.article.put(
          {
            fakeid: 'FAKEID_E2E',
            aid: 'AID_E2E',
            appmsgid: 'APPMSG_E2E',
            itemidx: 1,
            link: articleURL,
            title: 'Fallback E2E',
            create_time: Math.floor(Date.now() / 1000),
            is_pay_subscribe: 0,
            _status: '',
          },
          'FAKEID_E2E:AID_E2E'
        );

        const downloader = new Downloader([articleURL], {
          concurrency: 1,
          timeout: 2_000,
          maxRetries: 1,
          cooldownPeriod: 1,
          maxFailures: 99,
        });
        const status = await downloader.startDownload('html');
        const cached = await getHtmlCache(articleURL);
        const html = cached ? await cached.file.text() : '';

        return {
          status: {
            completed: status.completed,
            failed: status.failed,
            deleted: status.deleted,
          },
          cached: Boolean(cached),
          commentID: cached?.commentID ?? null,
          html,
        };
      },
      {
        articleURL,
        proxyPort,
        downloaderURL,
        dbURL,
        htmlURL,
      }
    );

    console.log(
      JSON.stringify(
        { imports: { downloaderURL, dbURL, htmlURL }, result, proxyRequests: proxy.getRequestCount() },
        null,
        2
      )
    );

    if (result.status.completed.length !== 1 || result.status.failed.length !== 0 || !result.cached) {
      throw new Error('Downloader fallback did not complete and cache article HTML');
    }
    if (!result.html.includes('fallback ok') || result.commentID !== '123456') {
      throw new Error('Cached HTML content/commentID did not come from fallback response');
    }
    if (proxy.getRequestCount() < 2) {
      throw new Error('Expected normal download plus fallback proxy request');
    }
  } catch (error) {
    console.error(nuxtOutput);
    throw error;
  } finally {
    if (browser) await browser.close();
    nuxt.kill('SIGTERM');
    proxy.server.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
