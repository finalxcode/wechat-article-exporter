import { getMysqlPool } from '../db/client';
import { runDailySyncOnce } from './service';

async function main() {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== 'production') {
    console.warn('DATABASE_URL is not set; running SaaS sync worker in noop validation mode.');
    console.log(
      JSON.stringify(
        {
          processedAccounts: 0,
          newCount: 0,
          skippedCount: 0,
          failedCount: 0,
        },
        null,
        2
      )
    );
    return;
  }

  const result = await runDailySyncOnce();
  console.log(JSON.stringify(result, null, 2));
  await getMysqlPool().end();
}

main().catch(async error => {
  console.error(error);
  await getMysqlPool()
    .end()
    .catch(() => {});
  process.exit(1);
});
