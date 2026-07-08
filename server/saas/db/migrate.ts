import { migrate } from 'drizzle-orm/mysql2/migrator';
import { getMysqlPool, getSaasDb } from './client';

async function main() {
  await migrate(getSaasDb(), { migrationsFolder: 'server/saas/db/migrations' });
  await getMysqlPool().end();
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
