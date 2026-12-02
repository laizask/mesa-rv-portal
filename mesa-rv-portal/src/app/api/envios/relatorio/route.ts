import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const emails = Array.isArray(body?.emails) ? body.emails : [];
    if (emails.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum e-mail para enviar.' },
        { status: 400 }
      );
    }

    const sendUrl =
      process.env.N8N_SEND_EMAIL_URL ||
      process.env.N8N_SEND_OPCOES_URL ||
      'https://libradatalab.com/webhook/enviar-opcoes-mesa';

    const resp = await fetch(sendUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emails }),
      cache: 'no-store',
    });

    if (!resp.ok) {
      return NextResponse.json(
        { error: `n8n retornou HTTP ${resp.status}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, sent: emails.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao enviar relatório' },
      { status: 500 }
    );
  }
}
