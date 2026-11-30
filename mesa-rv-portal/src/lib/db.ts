import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!global.__pgPool) {
    const connStr = process.env.LIBRA_SUPABASE_DATABASE_URL || process.env.DATABASE_URL || '';
    const isSupabase = connStr.includes('supabase.com') || connStr.includes('supabase.co');
    const useSsl = isSupabase || process.env.DATABASE_SSL === 'true';
    global.__pgPool = new Pool({
      connectionString: connStr,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 5,
    });
  }
  return global.__pgPool;
}
