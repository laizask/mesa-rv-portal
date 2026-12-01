import { NextRequest, NextResponse } from 'next/server';
import { getPool } from '@/lib/db';

export const dynamic = 'force-dynamic';

function calcularVencimentoB3(ticker: string): string | null {
  if (!ticker) return null;
  const t = ticker.trim().toUpperCase();
  if (t.length < 6) return null;
  const pref = t.substring(0, 3);
  const mesLetra = t.charAt(3);
  const ano = 2000 + parseInt(t.substring(4, 6), 10);
  if (isNaN(ano)) return null;

  const mapaMeses: Record<string, number> = {
    F: 0, G: 1, H: 2, J: 3, K: 4, M: 5, N: 6, Q: 7, U: 8, V: 9, X: 10, Z: 11,
  };
  const mesIdx = mapaMeses[mesLetra];
  if (mesIdx === undefined) return null;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (pref === 'BIT' || pref === 'BTI' || pref === 'BTC') {
    const ultimoDia = new Date(ano, mesIdx + 1, 0).getDate();
    for (let d = ultimoDia; d >= 1; d--) {
      if (new Date(ano, mesIdx, d).getDay() === 5) return `${pad(d)}/${pad(mesIdx + 1)}/${ano}`;
    }
  }
  if (pref === 'WIN' || pref === 'IND') {
    let melhorDia = 15;
    let menorDiff = 999;
    const ultimoDia = new Date(ano, mesIdx + 1, 0).getDate();
    for (let d = 1; d <= ultimoDia; d++) {
      if (new Date(ano, mesIdx, d).getDay() === 3) {
        const diff = Math.abs(d - 15);
        if (diff < menorDiff) {
          menorDiff = diff;
          melhorDia = d;
        }
      }
    }
    return `${pad(melhorDia)}/${pad(mesIdx + 1)}/${ano}`;
  }
  if (pref === 'WDO' || pref === 'DOL') {
    for (let d = 1; d <= 7; d++) {
      const day = new Date(ano, mesIdx, d).getDay();
      if (day >= 1 && day <= 5) return `${pad(d)}/${pad(mesIdx + 1)}/${ano}`;
    }
  }
  if (pref === 'CCM') {
    const dt = new Date(ano, mesIdx, 15);
    while (dt.getDay() === 0 || dt.getDay() === 6) dt.setDate(dt.getDate() + 1);
    return `${pad(dt.getDate())}/${pad(mesIdx + 1)}/${ano}`;
  }
  if (pref === 'WSP') {
    let sextaCount = 0;
    const ultimoDia = new Date(ano, mesIdx + 1, 0).getDate();
    for (let d = 1; d <= ultimoDia; d++) {
      if (new Date(ano, mesIdx, d).getDay() === 5) {
        sextaCount++;
        if (sextaCount === 3) return `${pad(d)}/${pad(mesIdx + 1)}/${ano}`;
      }
    }
  }
  return null;
}

async function ensureColumns() {
  const pool = getPool();
  try {
    await pool.query(`
      CREATE SCHEMA IF NOT EXISTS "MesaRV";
      CREATE TABLE IF NOT EXISTS "MesaRV"."Clientes_DB" ("Conta" TEXT, "Nome_Assessor" TEXT);
      CREATE TABLE IF NOT EXISTS "MesaRV".clientes_mesa_oficial (conta TEXT, squad TEXT);
      CREATE TABLE IF NOT EXISTS "MesaRV".custodia_futuros_btg (
        conta TEXT,
        cliente TEXT,
        ativo TEXT,
        quantidade INTEGER,
        atualizado_em TEXT,
        vencimento TEXT,
        assessor TEXT,
        squad TEXT,
        acao TEXT DEFAULT 'aguardando',
        observacao TEXT DEFAULT ''
      );
      ALTER TABLE "MesaRV".custodia_futuros_btg ADD COLUMN IF NOT EXISTS vencimento TEXT;
      ALTER TABLE "MesaRV".custodia_futuros_btg ADD COLUMN IF NOT EXISTS assessor TEXT;
      ALTER TABLE "MesaRV".custodia_futuros_btg ADD COLUMN IF NOT EXISTS squad TEXT;
      ALTER TABLE "MesaRV".custodia_futuros_btg ADD COLUMN IF NOT EXISTS acao TEXT DEFAULT 'aguardando';
      ALTER TABLE "MesaRV".custodia_futuros_btg ADD COLUMN IF NOT EXISTS observacao TEXT DEFAULT '';
      CREATE TABLE IF NOT EXISTS "MesaRV".vencimentos_datas (
        ativo TEXT PRIMARY KEY,
        vencimento TEXT
      );
    `);
  } catch {
    // Usuário restrito (ex: portal_libra_defs) pode não ser owner das tabelas já criadas
  }
}

async function readFuturosFromDb() {
  await ensureColumns();
  const pool = getPool();
  const [custRes, vencRes] = await Promise.all([
    pool.query(`
      SELECT
        b.conta AS "Conta",
        b.cliente AS "Cliente",
        b.ativo AS "Ativo",
        b.quantidade AS "Quantidade",
        b.atualizado_em AS "AtualizadoEm",
        NULLIF(b.vencimento, '') AS "Vencimento",
        COALESCE(NULLIF(b.assessor, ''), cli."Nome_Assessor", 'Não vinculado') AS "Assessor",
        COALESCE(NULLIF(b.squad, ''), squads.squad, 'Geral') AS "Squad",
        COALESCE(NULLIF(b.acao, ''), 'aguardando') AS "Acao",
        COALESCE(b.observacao, '') AS "Observacao"
      FROM "MesaRV".custodia_futuros_btg b
      LEFT JOIN "MesaRV"."Clientes_DB" cli ON b.conta = cli."Conta"::text
      LEFT JOIN "MesaRV"."clientes_mesa_oficial" squads ON b.conta = squads.conta::text;
    `),
    pool.query('SELECT ativo, vencimento FROM "MesaRV".vencimentos_datas;'),
  ]);

  const mapaVenc: Record<string, string> = {};
  const mapaPref: Record<string, string> = {};
  for (const r of vencRes.rows) {
    if (r.ativo && r.vencimento) {
      const a = String(r.ativo).trim().toUpperCase();
      mapaVenc[a] = r.vencimento;
      const p = a.substring(0, 3);
      if (!mapaPref[p]) mapaPref[p] = r.vencimento;
    }
  }

  let updatedAt: string | null = null;
  const items = custRes.rows.map((c, idx) => {
    const ativo = String(c.Ativo || '').trim().toUpperCase();
    if (!updatedAt && c.AtualizadoEm) {
      updatedAt = String(c.AtualizadoEm).replace(/^BTG Ao Vivo\s*\(([^)]+)\)/i, 'Atualizado às $1');
    }
    let venc = c.Vencimento || mapaVenc[ativo];
    if (!venc) {
      venc = calcularVencimentoB3(ativo) || mapaPref[ativo.substring(0, 3)] || 'Não encontrado';
    }
    return {
      id: `card-${idx}`,
      conta: String(c.Conta || '').trim(),
      ativo,
      cliente: c.Cliente || 'Cliente não identificado',
      quantidade: Number(c.Quantidade || 0),
      assessor: c.Assessor || 'Não vinculado',
      squad: c.Squad || 'Geral',
      vencimento: venc,
      acao: c.Acao || 'aguardando',
      observacao: c.Observacao || '',
    };
  });

  return { items, updatedAt };
}

export async function GET() {
  try {
    const data = await readFuturosFromDb();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao ler Futuros do Postgres' },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const syncUrl = process.env.N8N_SYNC_FUTUROS_URL;
    if (!syncUrl) {
      return NextResponse.json(
        { error: 'N8N_SYNC_FUTUROS_URL nao configurada na Vercel.' },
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
    const data = await readFuturosFromDb();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao sincronizar BTG' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureColumns();
    const body = await req.json();
    const conta = String(body.conta || '').trim();
    const ativo = String(body.ativo || '').trim().toUpperCase();
    const acao = String(body.acao || 'aguardando').trim();
    const observacao = String(body.observacao || '').trim();

    if (!conta || !ativo) {
      return NextResponse.json({ error: 'Conta e ativo obrigatorios.' }, { status: 400 });
    }

    const pool = getPool();
    await pool.query(
      'UPDATE "MesaRV".custodia_futuros_btg SET acao = $1, observacao = $2 WHERE conta = $3 AND ativo = $4;',
      [acao, observacao, conta, ativo]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao salvar anotacao' },
      { status: 500 }
    );
  }
}
