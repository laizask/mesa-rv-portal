import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';

export const dynamic = 'force-dynamic';

async function readEnviosFromDb() {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "MesaRV".envios_ordens_cache (
      id INTEGER PRIMARY KEY,
      dados_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  const res = await pool.query(
    'SELECT dados_json, updated_at FROM "MesaRV".envios_ordens_cache WHERE id = 1;'
  );
  if (res.rows.length === 0) {
    return { items: [], updatedAt: null };
  }
  const row = res.rows[0];
  let items = [];
  try {
    items = JSON.parse(row.dados_json || '[]');
  } catch {
    items = [];
  }
  return { items, updatedAt: row.updated_at || null };
}

export async function GET() {
  try {
    const data = await readEnviosFromDb();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao ler Postgres' },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const syncUrl = process.env.N8N_SYNC_ENVIOS_URL;
    if (!syncUrl) {
      return NextResponse.json(
        { error: 'N8N_SYNC_ENVIOS_URL nao configurada na Vercel.' },
        { status: 500 }
      );
    }
    const resp = await fetch(syncUrl, { method: 'GET', cache: 'no-store' });
    if (!resp.ok) {
      return NextResponse.json(
        { error: `n8n retornou HTTP ${resp.status}` },
        { status: 502 }
      );
    }
    const data = await readEnviosFromDb();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao sincronizar Outlook' },
      { status: 500 }
    );
  }
}
