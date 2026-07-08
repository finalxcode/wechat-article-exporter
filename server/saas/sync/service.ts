import { randomUUID } from 'node:crypto';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { AppMsgEx, PublishInfo, PublishPage } from '~/types/types';
import { getSaasDb } from '../db/client';
import { monitoredAccounts, syncJobs, wechatSessions } from '../db/schema';
import { decryptJson } from '../security/crypto';
import { fetchArticleHtmlForArchive, fetchLatestPublishPage } from '../wechat/client';
import { invalidateWechatSessionById, type WechatSessionPayload } from '../wechat/session';
import { archiveArticle, isArticleArchived } from './archive';

export interface SyncRunResult {
  processedAccounts: number;
  newCount: number;
  skippedCount: number;
  failedCount: number;
}

function cookieStringFromPayload(payload: { cookies: unknown[] }): string {
  return payload.cookies
    .filter((cookie: any) => cookie?.value && cookie.value !== 'EXPIRED')
    .map((cookie: any) => `${cookie.name}=${cookie.value}`)
    .join('; ');
}

function extractArticles(publishPageJson: string): AppMsgEx[] {
  const publishPage = JSON.parse(publishPageJson) as PublishPage;
  return publishPage.publish_list
    .filter(item => !!item.publish_info)
    .flatMap(item => {
      const publishInfo = JSON.parse(item.publish_info) as PublishInfo;
      return publishInfo.appmsgex || [];
    })
    .filter(article => article.aid && article.link);
}

async function createSyncJob(userId: string, monitoredAccountId: string) {
  const now = new Date();
  const id = randomUUID();
  await getSaasDb().insert(syncJobs).values({
    id,
    userId,
    monitoredAccountId,
    status: 'running',
    attempts: 1,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

async function finishSyncJob(
  jobId: string,
  status: 'succeeded' | 'failed',
  counts: {
    newCount: number;
    skippedCount: number;
    failedCount: number;
    failureReason?: string;
  }
) {
  await getSaasDb()
    .update(syncJobs)
    .set({
      status,
      newCount: counts.newCount,
      skippedCount: counts.skippedCount,
      failedCount: counts.failedCount,
      failureReason: counts.failureReason || null,
      finishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(syncJobs.id, jobId));
}

async function syncOneAccount(account: typeof monitoredAccounts.$inferSelect): Promise<SyncRunResult> {
  const jobId = await createSyncJob(account.userId, account.id);
  let newCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  try {
    const [session] = await getSaasDb()
      .select()
      .from(wechatSessions)
      .where(
        and(
          eq(wechatSessions.userId, account.userId),
          eq(wechatSessions.status, 'active'),
          isNotNull(wechatSessions.encryptedPayload)
        )
      )
      .limit(1);

    if (!session) {
      throw new Error('WECHAT_SESSION_REQUIRED');
    }

    let payload: WechatSessionPayload;
    try {
      payload = decryptJson<WechatSessionPayload>(session.encryptedPayload);
    } catch {
      await invalidateWechatSessionById(session.id, 'decrypt_failed');
      throw new Error('WECHAT_SESSION_INVALID');
    }

    const cookie = cookieStringFromPayload(payload);
    const response = await fetchLatestPublishPage({
      fakeid: account.fakeid,
      token: payload.token,
      cookie,
      count: 20,
    });

    if (response.base_resp.ret !== 0) {
      throw new Error(`${response.base_resp.ret}:${response.base_resp.err_msg}`);
    }

    const articles = extractArticles(response.publish_page);
    for (const article of articles) {
      if (await isArticleArchived(account.userId, account.fakeid, article.aid)) {
        skippedCount++;
        continue;
      }

      try {
        const html = await fetchArticleHtmlForArchive(article.link, cookie);
        const result = await archiveArticle({
          userId: account.userId,
          monitoredAccountId: account.id,
          fakeid: account.fakeid,
          article,
          html,
          cookie,
        });
        if (result.archived) {
          newCount++;
        } else {
          failedCount++;
        }
      } catch (error) {
        failedCount++;
        console.error(`Archive failed: ${account.fakeid} ${article.aid}`, error);
      }
    }

    await getSaasDb()
      .update(monitoredAccounts)
      .set({
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(monitoredAccounts.id, account.id));

    await finishSyncJob(jobId, 'succeeded', { newCount, skippedCount, failedCount });
    return { processedAccounts: 1, newCount, skippedCount, failedCount };
  } catch (error) {
    failedCount++;
    const message = error instanceof Error ? error.message : 'Unknown sync error';
    await finishSyncJob(jobId, 'failed', {
      newCount,
      skippedCount,
      failedCount,
      failureReason: message,
    });
    return { processedAccounts: 1, newCount, skippedCount, failedCount };
  }
}

export async function runDailySyncOnce(): Promise<SyncRunResult> {
  const accounts = await getSaasDb().select().from(monitoredAccounts).where(eq(monitoredAccounts.syncEnabled, true));
  const total: SyncRunResult = {
    processedAccounts: 0,
    newCount: 0,
    skippedCount: 0,
    failedCount: 0,
  };

  for (const account of accounts) {
    const result = await syncOneAccount(account);
    total.processedAccounts += result.processedAccounts;
    total.newCount += result.newCount;
    total.skippedCount += result.skippedCount;
    total.failedCount += result.failedCount;
  }

  return total;
}
