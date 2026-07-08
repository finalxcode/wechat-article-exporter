import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './server/saas/db/schema.ts',
  out: './server/saas/db/migrations',
  dialect: 'mysql',
  dbCredentials: {
    url: process.env.DATABASE_URL || '',
  },
});
