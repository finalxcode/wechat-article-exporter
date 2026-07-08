import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

let pool: mysql.Pool | null = null;

function getDatabaseUrl(): string {
  const runtimeConfig = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null;
  const databaseUrl = process.env.DATABASE_URL || runtimeConfig?.databaseUrl;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for SaaS database access');
  }
  return databaseUrl;
}

export function getMysqlPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      uri: getDatabaseUrl(),
      connectionLimit: 10,
      namedPlaceholders: true,
    });
  }
  return pool;
}

export function getSaasDb() {
  return drizzle(getMysqlPool(), { schema, mode: 'default' });
}

export type SaasDb = ReturnType<typeof getSaasDb>;
