'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EnvioItem } from '@/lib/types';
import { parseCorpoEmail } from '@/lib/boletaFormatter';

const TAG_STYLES: Record<string, { bg: string; txt: string; bdr: string; dot: string }> = {
  'aguardar outra execução': { bg: '#ecfeff', txt: '#0e7490', bdr: '#a5f3fc', dot: '#2b7a8c' },
  'ajustar correta': { bg: '#fdf2f8', txt: '#be185d', bdr: '#fbcfe8', dot: '#ec4899' },
  'entrada completa': { bg: '#f7fee7', txt: '#4d7c0f', bdr: '#d9f99d', dot: '#65a30d' },
  'enviado a mesa': { bg: '#fefce8', txt: '#a16207', bdr: '#fef08a', dot: '#facc15' },
  'enviado à mesa': { bg: '#fefce8', txt: '#a16207', bdr: '#fef08a', dot: '#facc15' },
  'envio próximo pregão': { bg: '#f5f5f5', txt: '#404040', bdr: '#d4d4d4', dot: '#737373' },
  'erro operacional': { bg: '#fef2f2', txt: '#b91c1c', bdr: '#fecaca', dot: '#dc2626' },
  'estoque de ordem': { bg: '#f0fdfa', txt: '#0f766e', bdr: '#99f6e4', dot: '#2dd4bf' },
  estruturadas: { bg: '#fff1f2', txt: '#881337', bdr: '#fecdd3', dot: '#9f1239' },
  'exec leilão': { bg: '#eff6ff', txt: '#1d4ed8', bdr: '#bfdbfe', dot: '#3b82f6' },
  executada: { bg: '#ecfdf5', txt: '#047857', bdr: '#a7f3d0', dot: '#22c55e' },
  'executado parcial': { bg: '#f0fdf4', txt: '#14532d', bdr: '#bbf7d0', dot: '#15803d' },
  'outro operador direcionou': { bg: '#fff7ed', txt: '#c2410c', bdr: '#fed7aa', dot: '#ea580c' },
  'prorrogação de vencimento': { bg: '#f5f5f4', txt: '#57534e', bdr: '#e7e5e4', dot: '#a8a29e' },
  vencida: { bg: '#fff1f2', txt: '#be123c', bdr: '#fecdd3', dot: '#e11d48' },
  verificação: { bg: '#f5f3ff', txt: '#6d28d9', bdr: '#ddd6fe', dot: '#a78bfa' },
};

const diaSP = (dt: Date) => dt.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const EMAIL_TESTE = 'laiza.barbosa@librainvestimentos.com.br';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseMultiSearch(raw: string): string[] {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return [];
  if (/[,;\n]/.test(trimmed)) {
    return trimmed.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((p) => /\d/.test(p))) {
    return parts;
  }
  return [trimmed];
}

function formatarAtraso(dataIso: string): string {
  if (!dataIso) return '—';
  const diffMs = Date.now() - new Date(dataIso).getTime();
  if (isNaN(diffMs) || diffMs < 0) return '—';
  const totalMin = Math.floor(diffMs / 60000);
  if (totalMin < 60) return `há ${totalMin}min`;
  const totalHoras = Math.floor(totalMin / 60);
  if (totalHoras < 24) return `há ${totalHoras}h`;
  const dias = Math.floor(totalHoras / 24);
  const horasRest = totalHoras % 24;
  return horasRest > 0 ? `há ${dias}d ${horasRest}h` : `há ${dias}d`;
}

function extrairEmailAssessor(d: EnvioItem, nomeAlvo: string): string | null {
  const lista = String(d.email_assessor || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes('@'));
  if (lista.length === 0) return null;
  if (lista.length === 1) return lista[0];
  const tokens = nomeAlvo
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  const match = lista.find((em) => tokens.some((t) => em.includes(t)));
  return match || lista[0];
}

export default function EnviosTab() {
  const [items, setItems] = useState<EnvioItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [relModalOpen, setRelModalOpen] = useState(false);
  const [relModo, setRelModo] = useState<'assessores' | 'consolidado'>('assessores');
  const [relDestino, setRelDestino] = useState(EMAIL_TESTE);
  const [relTeste, setRelTeste] = useState(false);
  const [sendingRel, setSendingRel] = useState(false);

  const [q, setQ] = useState('');
  const [fPeriodo, setFPeriodo] = useState('ALL');
  const [dIni, setDIni] = useState('2026-11-09');
  const [dFim, setDFim] = useState(() => diaSP(new Date()));
  const [selectedAss, setSelectedAss] = useState<string[]>([]);
  const [assOpen, setAssOpen] = useState(false);
  const [assSearch, setAssSearch] = useState('');
  const [grupoFiltro, setGrupoFiltro] = useState('ALL');
  const [soAtraso2h, setSoAtraso2h] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const assRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hojeStr = diaSP(new Date());
    const ontemStr = diaSP(new Date(Date.now() - 86400000));
    try {
      const raw = localStorage.getItem('mesa_envios_filtros_v2');
      if (raw) {
        const st = JSON.parse(raw);
        if (typeof st.q === 'string') setQ(st.q);
        if (st.fPeriodo) {
          setFPeriodo(st.fPeriodo);
          if (st.fPeriodo === 'HOJE') {
            setDIni(hojeStr);
            setDFim(hojeStr);
          } else if (st.fPeriodo === 'ONTEM_HOJE') {
            setDIni(ontemStr);
            setDFim(hojeStr);
          } else if (st.fPeriodo === 'CUSTOM') {
            if (st.dIni) setDIni(st.dIni);
            if (st.dFim) setDFim(st.dFim);
          }
        }
        if (Array.isArray(st.assessores)) setSelectedAss(st.assessores);
        if (typeof st.grupoFiltro === 'string') setGrupoFiltro(st.grupoFiltro);
        if (typeof st.soAtraso2h === 'boolean') setSoAtraso2h(st.soAtraso2h);
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        'mesa_envios_filtros_v2',
        JSON.stringify({ q, fPeriodo, dIni, dFim, assessores: selectedAss, grupoFiltro, soAtraso2h })
      );
    } catch {
      // ignore
    }
  }, [hydrated, q, fPeriodo, dIni, dFim, selectedAss, grupoFiltro, soAtraso2h]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (assRef.current && !assRef.current.contains(e.target as Node)) setAssOpen(false);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  async function carregar() {
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch('/api/envios', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar envios');
      setItems(Array.isArray(data.items) ? data.items : []);
      setUpdatedAt(data.updatedAt || null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar');
    } finally {
      setLoading(false);
    }
  }

  async function sincronizar() {
    setSyncing(true);
    setErro(null);
    try {
      const res = await fetch('/api/envios', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao sincronizar Outlook');
      setItems(Array.isArray(data.items) ? data.items : []);
      setUpdatedAt(data.updatedAt || null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao sincronizar');
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  const assessores = useMemo(() => {
    const s = new Set<string>();
    items.forEach((d) => {
      if (Array.isArray(d.assessores_individuais) && d.assessores_individuais.length > 0) {
        d.assessores_individuais.forEach((a) => s.add(a));
      } else if (d.nome_assessor) {
        s.add(d.nome_assessor);
      }
    });
    return [...s].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [items]);

  const base = useMemo(() => {
    const qTokens = parseMultiSearch(q);
    const selSet = new Set(selectedAss);
    return items.filter((d) => {
      if ((dIni || dFim) && d.data_iso) {
        const dStr = diaSP(new Date(d.data_iso));
        if (dIni && dStr < dIni) return false;
        if (dFim && dStr > dFim) return false;
      }
      if (selSet.size > 0) {
        const matchIndiv =
          Array.isArray(d.assessores_individuais) && d.assessores_individuais.some((a) => selSet.has(a));
        if (!matchIndiv && !selSet.has(d.nome_assessor)) return false;
      }
      if (soAtraso2h) {
        const idadeMs = d.data_iso ? Date.now() - new Date(d.data_iso).getTime() : 0;
        if (d.tags.length > 0 || idadeMs < 7200000) return false;
      }
      if (qTokens.length > 0) {
        const hay = `${d.conta_cliente} ${d.nome_cliente} ${d.email_cliente} ${d.assunto} ${d.nome_assessor} ${d.tags.join(' ')} ${d.corpo_email || ''}`.toLowerCase();
        if (!qTokens.some((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
  }, [items, q, dIni, dFim, selectedAss, soAtraso2h]);

  const rows = useMemo(
    () => base.filter((d) => grupoFiltro === 'ALL' || d.grupo_status === grupoFiltro),
    [base, grupoFiltro]
  );

  const semCount = useMemo(() => base.filter((d) => d.grupo_status === 'Sem Resposta').length, [base]);
  const semPct = base.length > 0 ? Math.round((semCount / base.length) * 100) : 0;
  const retPct = base.length > 0 ? 100 - semPct : 0;
  const mesaCount = useMemo(() => base.filter((d) => d.grupo_status === 'Em Andamento / Mesa').length, [base]);
  const parcCount = useMemo(() => base.filter((d) => d.grupo_status === 'Executado Parcial').length, [base]);
  const execCount = useMemo(() => base.filter((d) => d.grupo_status === 'Executada').length, [base]);

  function onPeriodoChange(val: string) {
    setFPeriodo(val);
    const hojeStr = diaSP(new Date());
    const ontemStr = diaSP(new Date(Date.now() - 86400000));
    if (val === 'ALL') {
      setDIni('2026-11-09');
      setDFim(hojeStr);
    } else if (val === 'HOJE') {
      setDIni(hojeStr);
      setDFim(hojeStr);
    } else if (val === 'ONTEM_HOJE') {
      setDIni(ontemStr);
      setDFim(hojeStr);
    }
  }

  function resetFiltros() {
    setQ('');
    setFPeriodo('ALL');
    setDIni('2026-11-09');
    setDFim(diaSP(new Date()));
    setSelectedAss([]);
    setAssSearch('');
    setSoAtraso2h(false);
    setGrupoFiltro('ALL');
  }

  function exportCSV() {
    const lista = rows.length > 0 ? rows : items;
    const hdr = ['Horario', 'Conta', 'Cliente', 'Email Cliente', 'Assunto', 'Assessor (CC)', 'Email Assessor', 'Tags Outlook', 'Status Geral'];
    const cell = (v: unknown) =>
      '"' + String(v || '').replace(/[\r\n]+/g, ' ').trim().replace(/"/g, '""') + '"';
    const lines = lista.map((d) =>
      [
        d.horario,
        d.conta_cliente,
        d.nome_cliente,
        d.email_cliente,
        d.assunto,
        d.nome_assessor,
        d.email_assessor,
        d.tags.join(' | ') || 'Sem Resposta',
        d.grupo_status,
      ]
        .map(cell)
        .join(';')
    );
    const csv = '\uFEFF' + [hdr.join(';'), ...lines].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'envios_mesa_operacional.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const assVisiveis = assSearch.trim()
    ? assessores.filter((a) => a.toLowerCase().includes(assSearch.toLowerCase().trim()))
    : assessores;

  const semRespostaBase = useMemo(
    () => base.filter((d) => d.grupo_status === 'Sem Resposta'),
    [base]
  );

  const relatorioEmails = useMemo(() => {
    if (!relModalOpen || semRespostaBase.length === 0) return [];
    const formatData = (iso: string) => {
      const p = iso.split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    };
    const periodoTxt =
      dIni && dFim
        ? dIni === dFim
          ? formatData(dIni)
          : `${formatData(dIni)} a ${formatData(dFim)}`
        : 'Período filtrado';

    const FONT_STACK = "'Segoe UI', 'Nunito', 'Quicksand', 'Trebuchet MS', Arial, sans-serif";

    const wrapEmailHtml = (titulo: string, subtituloHtml: string, tabelaHtml: string) =>
      `<div style="background-color: #f8fafc; padding: 24px 12px; font-family: ${FONT_STACK}; color: #1e293b;">` +
      `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 920px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; font-family: ${FONT_STACK};">` +
      `<tr><td style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 18px 24px;">` +
      `<div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">Mesa RV • Libra Investimentos</div>` +
      `<div style="font-size: 18px; font-weight: 700; line-height: 1.3; color: #0f172a;">${escapeHtml(titulo)}</div>` +
      `</td></tr>` +
      `<tr><td style="padding: 18px 24px 8px; font-size: 14px; line-height: 1.5; color: #334155;">${subtituloHtml}</td></tr>` +
      `<tr><td style="padding: 8px 24px 22px;">${tabelaHtml}</td></tr>` +
      `<tr><td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 24px; font-size: 11px; color: #64748b;">` +
      `Relatório gerado pelo Portal Mesa RV • Por favor, verificar retorno junto aos clientes listados.` +
      `</td></tr></table></div>`;

    const buildTable = (lista: EnvioItem[], incluirAssessor: boolean) => {
      let html =
        `<table cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; width: 100%; font-family: ${FONT_STACK}; font-size: 12.5px; color: #1e293b; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">` +
        `<thead><tr style="background-color: #f8fafc; text-align: left; color: #475569;">` +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">Data / Hora</th>` +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">Conta</th>` +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">Cliente</th>` +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">E-mail Cliente</th>` +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">Assunto</th>` +
        (incluirAssessor ? `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0;">Assessor</th>` : '') +
        `<th style="padding: 10px 10px; font-weight: 700; border-bottom: 1px solid #e2e8f0; text-align: center;">Sem Resposta</th>` +
        `</tr></thead><tbody>`;
      lista.forEach((d, idx) => {
        const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        html +=
          `<tr style="background-color: ${bg};">` +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; white-space: nowrap; color: #475569;">${escapeHtml(d.horario)}</td>` +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; white-space: nowrap;"><span style="display: inline-block; background-color: #f1f5f9; color: #0f172a; font-weight: 700; padding: 3px 9px; border-radius: 999px; font-size: 11.5px;">${escapeHtml(d.conta_cliente)}</span></td>` +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #0f172a;">${escapeHtml(d.nome_cliente)}</td>` +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; color: #2563eb;">${escapeHtml(d.email_cliente)}</td>` +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; color: #334155;">${escapeHtml(d.assunto)}</td>` +
          (incluirAssessor ? `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">${escapeHtml(d.nome_assessor)}</td>` : '') +
          `<td style="padding: 9px 10px; border-bottom: 1px solid #e2e8f0; text-align: center; white-space: nowrap;"><span style="display: inline-block; background-color: #fef2f2; color: #dc2626; font-weight: 700; padding: 3px 10px; border-radius: 999px; font-size: 11.5px;">${escapeHtml(formatarAtraso(d.data_iso))}</span></td>` +
          `</tr>`;
      });
      html += `</tbody></table>`;
      return html;
    };

    if (relModo === 'consolidado') {
      const dest = relTeste ? EMAIL_TESTE : relDestino.trim();
      if (!dest || !dest.includes('@')) return [];
      const subtitulo =
        `<p style="margin: 0 0 8px;">Olá,</p>` +
        `<p style="margin: 0;">Seguem os <b>${semRespostaBase.length}</b> envio(s) <b>sem resposta de cliente</b> no período <b>${escapeHtml(periodoTxt)}</b>:</p>`;
      const htmlBody = wrapEmailHtml(
        `Clientes Sem Resposta (${periodoTxt})`,
        subtitulo,
        buildTable(semRespostaBase, true)
      );
      return [
        {
          email: dest,
          nome: 'Consolidado',
          count: semRespostaBase.length,
          subject: `[Mesa RV] Clientes sem resposta (${periodoTxt}) - ${semRespostaBase.length} pendência(s)`,
          htmlBody,
        },
      ];
    }

    const selSet = new Set(selectedAss);
    const mapa = new Map<string, { nome: string; email: string | null; lista: EnvioItem[] }>();
    for (const d of semRespostaBase) {
      const listaAss =
        Array.isArray(d.assessores_individuais) && d.assessores_individuais.length > 0
          ? d.assessores_individuais
          : [d.nome_assessor || 'Sem Assessor (CC)'];
      for (const assNome of listaAss) {
        if (selSet.size > 0 && !selSet.has(assNome)) continue;
        const emailAss = extrairEmailAssessor(d, assNome);
        if (!mapa.has(assNome)) {
          mapa.set(assNome, { nome: assNome, email: emailAss, lista: [] });
        }
        const entry = mapa.get(assNome)!;
        if (!entry.email && emailAss) entry.email = emailAss;
        entry.lista.push(d);
      }
    }

    const saida: { email: string; nome: string; count: number; subject: string; htmlBody: string }[] = [];
    for (const grupo of mapa.values()) {
      const dest = relTeste ? EMAIL_TESTE : grupo.email;
      if (!dest) continue;
      const subtitulo =
        `<p style="margin: 0 0 8px;">Olá, <b>${escapeHtml(grupo.nome)}</b>,</p>` +
        `<p style="margin: 0;">Seguem os <b>${grupo.lista.length}</b> e-mail(s) enviado(s) no período <b>${escapeHtml(periodoTxt)}</b> que ainda estão <b>sem resposta do cliente</b>:</p>`;
      const htmlBody = wrapEmailHtml(
        `Clientes Sem Resposta • ${grupo.nome}`,
        subtitulo,
        buildTable(grupo.lista, false)
      );
      saida.push({
        email: dest,
        nome: grupo.nome,
        count: grupo.lista.length,
        subject: `[Mesa RV] Clientes sem resposta - ${grupo.nome} (${periodoTxt})`,
        htmlBody,
      });
    }
    return saida;
  }, [relModalOpen, semRespostaBase, relModo, relDestino, relTeste, dIni, dFim, selectedAss]);

  async function dispararRelatorio() {
    if (relatorioEmails.length === 0) return;
    setSendingRel(true);
    setErro(null);
    setSucesso(null);
    try {
      const res = await fetch('/api/envios/relatorio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emails: relatorioEmails.map(({ email, nome, subject, htmlBody }) => ({
            email,
            squadName: nome,
            subject,
            htmlBody,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar relatório');
      setRelModalOpen(false);
      setSucesso(
        `Relatório enviado: ${data.sent || relatorioEmails.length} e-mail(s) disparado(s) via Outlook${relTeste ? ' (Modo Teste)' : ''}!`
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao enviar relatório');
    } finally {
      setSendingRel(false);
    }
  }

  return (
    <div className="main-shell">
      <div className="topbar">
        <div className="title-wrap">
          <h1>Controle de Envios & Ordens</h1>
          <span className="badge-count">{items.length} registros</span>
          <span className="badge-fonte">
            Desde 09/11/2026 • {updatedAt ? `Outlook (${updatedAt})` : 'Aguardando sync'}
          </span>
        </div>
        <div className="actions-group">
          <button className="btn-pill btn-sync" onClick={sincronizar} disabled={syncing}>
            {syncing ? 'Sincronizando Outlook...' : 'Sincronizar Outlook'}
          </button>
          <button
            className="btn-pill"
            onClick={() => {
              setErro(null);
              setSucesso(null);
              setRelModalOpen(true);
            }}
            disabled={semRespostaBase.length === 0}
            style={{ background: '#059669', color: '#fff', border: 'none' }}
          >
            Relatório Sem Resposta
          </button>
          <button className="btn-pill btn-csv" onClick={exportCSV}>
            Exportar CSV
          </button>
        </div>
      </div>

      {erro && (
        <div style={{ marginBottom: 10, padding: '8px 14px', borderRadius: 12, background: '#FFE4E6', color: '#BE123C', fontSize: '.8rem', fontWeight: 600 }}>
          {erro}
        </div>
      )}
      {sucesso && (
        <div style={{ marginBottom: 10, padding: '8px 14px', borderRadius: 12, background: '#DCFCE7', color: '#166534', fontSize: '.8rem', fontWeight: 600 }}>
          {sucesso}
        </div>
      )}

      <div className="kpis">
        <div className={`kpi ${grupoFiltro === 'ALL' ? 'sel' : ''}`} onClick={() => setGrupoFiltro('ALL')}>
          <div className="kpi-l">Total Enviados</div>
          <div className="kpi-v">
            <span>{base.length}</span>
            <span className="kpi-pct" style={{ color: '#059669', background: '#DCFCE7' }}>{retPct}% c/ retorno</span>
          </div>
        </div>
        <div className={`kpi ${grupoFiltro === 'Sem Resposta' ? 'sel' : ''}`} onClick={() => setGrupoFiltro('Sem Resposta')}>
          <div className="kpi-l">Sem Resposta</div>
          <div className="kpi-v" style={{ color: '#e11d48' }}>
            <span>{semCount}</span>
            <span className="kpi-pct" style={{ color: '#BE123C', background: '#FFE4E6' }}>{semPct}%</span>
          </div>
        </div>
        <div className={`kpi ${grupoFiltro === 'Em Andamento / Mesa' ? 'sel' : ''}`} onClick={() => setGrupoFiltro('Em Andamento / Mesa')}>
          <div className="kpi-l">Enviado à Mesa / Fila</div>
          <div className="kpi-v" style={{ color: '#ca8a04' }}>{mesaCount}</div>
        </div>
        <div className={`kpi ${grupoFiltro === 'Executado Parcial' ? 'sel' : ''}`} onClick={() => setGrupoFiltro('Executado Parcial')}>
          <div className="kpi-l">Executado Parcial</div>
          <div className="kpi-v" style={{ color: '#15803d' }}>{parcCount}</div>
        </div>
        <div className={`kpi ${grupoFiltro === 'Executada' ? 'sel' : ''}`} onClick={() => setGrupoFiltro('Executada')}>
          <div className="kpi-l">Executada / Completa</div>
          <div className="kpi-v" style={{ color: '#10b981' }}>{execCount}</div>
        </div>
      </div>

      <div className="filters-bar">
        <input
          className="inp"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por conta, cliente, assunto ou assessor..."
          style={{ flex: 1, minWidth: 200 }}
        />
        <div className="date-range">
          <select className="inp" value={fPeriodo} onChange={(e) => onPeriodoChange(e.target.value)}>
            <option value="ALL">Desde 09/11/2026</option>
            <option value="HOJE">Somente Hoje</option>
            <option value="ONTEM_HOJE">Ontem e Hoje</option>
            <option value="CUSTOM">Período</option>
          </select>
          <input
            type="date"
            className="date-inp"
            value={dIni}
            onChange={(e) => {
              setFPeriodo('CUSTOM');
              setDIni(e.target.value);
            }}
          />
          <span style={{ fontSize: '.76rem', color: 'var(--muted)', fontWeight: 600 }}>até</span>
          <input
            type="date"
            className="date-inp"
            value={dFim}
            onChange={(e) => {
              setFPeriodo('CUSTOM');
              setDFim(e.target.value);
            }}
          />
        </div>

        <div className="ass-wrap" ref={assRef}>
          <button type="button" className="ass-btn" onClick={() => setAssOpen((v) => !v)}>
            <span>
              {selectedAss.length === 0 ? (
                'Assessor: Todos'
              ) : selectedAss.length === 1 ? (
                <>
                  {selectedAss[0]} <span className="ass-count">1</span>
                </>
              ) : (
                <>
                  Assessores <span className="ass-count">{selectedAss.length}</span>
                </>
              )}
            </span>
            <span style={{ fontSize: '.66rem', color: 'var(--muted)' }}>▼</span>
          </button>
          {assOpen && (
            <div className="ass-menu">
              <input
                type="text"
                className="ass-search"
                value={assSearch}
                onChange={(e) => setAssSearch(e.target.value)}
                placeholder="Filtrar assessor..."
              />
              <div className="ass-actions">
                <button type="button" className="ass-link" onClick={() => setSelectedAss([...assessores])}>
                  Marcar todos
                </button>
                <button type="button" className="ass-link" onClick={() => setSelectedAss([])}>
                  Limpar
                </button>
              </div>
              <div className="ass-list">
                {assVisiveis.map((a) => {
                  const chk = selectedAss.includes(a);
                  return (
                    <label key={a} className="ass-item">
                      <input
                        type="checkbox"
                        checked={chk}
                        onChange={() =>
                          setSelectedAss((prev) => (chk ? prev.filter((x) => x !== a) : [...prev, a]))
                        }
                      />
                      <span>{a}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button type="button" className={`btn-tog ${soAtraso2h ? 'on' : ''}`} onClick={() => setSoAtraso2h((v) => !v)}>
          Sem resposta +2h
        </button>
        <button type="button" className="btn-clear" onClick={resetFiltros}>
          Limpar
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Data / Hora</th>
              <th>Conta</th>
              <th>Cliente (Para)</th>
              <th>Assunto do E-mail Enviado</th>
              <th>Assessor em Cópia (CC)</th>
              <th>Tags no Outlook (Status)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>
                  Carregando envios...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>
                  Nenhum e-mail encontrado para este filtro.
                </td>
              </tr>
            ) : (
              rows.map((d, idx) => {
                const rowKey = d.message_id || `${d.data_iso}|${d.conta_cliente}|${idx}`;
                const aberto = !!expanded[rowKey];
                let atrasoTxt = '';
                if (d.tags.length === 0 && d.data_iso) {
                  const diffH = Math.floor((Date.now() - new Date(d.data_iso).getTime()) / 3600000);
                  if (diffH >= 24) atrasoTxt = ` • há ${Math.floor(diffH / 24)}d`;
                  else if (diffH >= 2) atrasoTxt = ` • há ${diffH}h`;
                }
                const parsed = aberto ? parseCorpoEmail(d.corpo_email) : null;

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      className="data-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setExpanded((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))}
                    >
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--sec)', fontWeight: 500 }}>
                        <span style={{ marginRight: 6, color: '#94A3B8', fontSize: '.72rem' }}>{aberto ? '▾' : '▸'}</span>
                        {d.horario}
                      </td>
                      <td>
                        <span
                          className="mono"
                          title="Clique para copiar"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!d.conta_cliente || d.conta_cliente === '—') return;
                            navigator.clipboard?.writeText(d.conta_cliente).catch(() => {});
                            setCopiedKey(rowKey);
                            setTimeout(() => setCopiedKey(null), 900);
                          }}
                        >
                          {copiedKey === rowKey ? 'Copiado!' : d.conta_cliente}
                        </span>
                      </td>
                      <td>
                        <b>{d.nome_cliente}</b>
                        <br />
                        <span style={{ fontSize: '.75rem', color: 'var(--muted)' }}>{d.email_cliente}</span>
                      </td>
                      <td style={{ maxWidth: 420, fontWeight: 500 }}>{d.assunto}</td>
                      <td>
                        <b>{d.nome_assessor}</b>
                        <br />
                        <span style={{ fontSize: '.74rem', color: 'var(--muted)' }}>{d.email_assessor}</span>
                      </td>
                      <td>
                        {d.tags.length === 0 ? (
                          <span
                            className="tag-badge"
                            style={{
                              background: atrasoTxt ? '#ffe4e6' : '#fff1f2',
                              color: '#e11d48',
                              borderColor: atrasoTxt ? '#fda4af' : '#fecdd3',
                            }}
                          >
                            <span className="tag-dot" style={{ background: '#f43f5e' }} />
                            Sem Resposta{atrasoTxt}
                          </span>
                        ) : (
                          <div className="tags-wrap">
                            {d.tags.map((t) => {
                              const st = TAG_STYLES[t.toLowerCase().trim()] || {
                                bg: '#eef2ff',
                                txt: '#4f46e5',
                                bdr: '#c7d2fe',
                                dot: '#6366f1',
                              };
                              return (
                                <span
                                  key={t}
                                  className="tag-badge"
                                  style={{ background: st.bg, color: st.txt, borderColor: st.bdr }}
                                >
                                  <span className="tag-dot" style={{ background: st.dot }} />
                                  {t}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                    {aberto && parsed && (
                      <tr>
                        <td colSpan={6} style={{ padding: 0, border: 'none' }}>
                          <div className="mail-box">
                            <div className="mail-hdr">
                              <span>{parsed.isBoleta ? 'Boleta do e-mail enviado' : 'Conteúdo do e-mail enviado'}</span>
                              {parsed.orderId && <span className="oid-pill">OrderID: {parsed.orderId}</span>}
                            </div>
                            {parsed.isBoleta ? (
                              <>
                                {parsed.antes.length > 0 && (
                                  <div style={{ fontSize: '.77rem', color: '#334155', lineHeight: 1.45, marginBottom: 8 }}>
                                    {parsed.antes.map((txt, i) => (
                                      <div key={i} style={{ fontWeight: i === 0 ? 700 : 400 }}>{txt}</div>
                                    ))}
                                  </div>
                                )}
                                <table className="boleta-tbl">
                                  <thead>
                                    <tr>
                                      {parsed.headers.map((h, i) => (
                                        <th key={i}>{h}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {parsed.rows.map((r, rIdx) => (
                                      <tr key={rIdx}>
                                        {r.map((val, cIdx) => {
                                          const hNorm = (parsed.headers[cIdx] || '').toLowerCase();
                                          const lu = val.toUpperCase();
                                          if (hNorm.startsWith('lado') && (lu === 'C' || lu === 'COMPRA')) {
                                            return <td key={cIdx}><span className="lado-c">Compra (C)</span></td>;
                                          }
                                          if (hNorm.startsWith('lado') && (lu === 'V' || lu === 'VENDA')) {
                                            return <td key={cIdx}><span className="lado-v">Venda (V)</span></td>;
                                          }
                                          return <td key={cIdx}>{val}</td>;
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                {parsed.rodape.length > 0 && (
                                  <div className="mail-txt" style={{ marginTop: 6 }}>{parsed.rodape.join('\n')}</div>
                                )}
                              </>
                            ) : (
                              <div className="mail-txt">{parsed.textoLivre}</div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {relModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
            padding: 16,
          }}
          onClick={() => !sendingRel && setRelModalOpen(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: 22,
              width: '100%',
              maxWidth: 540,
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.18)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              Enviar Relatório de Clientes Sem Resposta
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '.78rem', color: '#64748b' }}>
              Usando os filtros da tela: <b>{semRespostaBase.length}</b> envio(s) sem resposta{' '}
              {selectedAss.length > 0 ? `(${selectedAss.join(', ')})` : '(todos os assessores)'}.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: relModo === 'consolidado' ? '1fr 1fr' : '1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Modo de Envio
                </label>
                <select className="inp" style={{ width: '100%' }} value={relModo} onChange={(e) => setRelModo(e.target.value as typeof relModo)}>
                  <option value="assessores">Enviar para cada Assessor (e-mail do CC)</option>
                  <option value="consolidado">Consolidado para 1 e-mail</option>
                </select>
              </div>
              {relModo === 'consolidado' && (
                <div>
                  <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                    Destinatário
                  </label>
                  <input
                    className="inp"
                    style={{ width: '100%' }}
                    value={relDestino}
                    onChange={(e) => setRelDestino(e.target.value)}
                    placeholder="email@librainvestimentos.com.br"
                  />
                </div>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.82rem', fontWeight: 600, color: '#334155', marginBottom: 14, cursor: 'pointer' }}>
              <input type="checkbox" checked={relTeste} onChange={(e) => setRelTeste(e.target.checked)} />
              Modo Teste (enviar tudo apenas para {EMAIL_TESTE})
            </label>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px', marginBottom: 16, fontSize: '.78rem', color: '#334155', maxHeight: 160, overflowY: 'auto' }}>
              {relatorioEmails.length === 0 ? (
                <span style={{ color: '#be123c', fontWeight: 600 }}>Nenhum destinatário válido encontrado para os filtros atuais.</span>
              ) : (
                <>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>
                    {relatorioEmails.length} e-mail(s) pronto(s) para envio:
                  </div>
                  {relatorioEmails.map((e) => (
                    <div key={e.nome} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '2px 0' }}>
                      <span><b>{e.nome}</b> ({e.count} pend.)</span>
                      <span style={{ color: '#64748b' }}>{e.email}</span>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-clear" onClick={() => setRelModalOpen(false)} disabled={sendingRel}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={dispararRelatorio}
                disabled={sendingRel || relatorioEmails.length === 0}
                style={{
                  background: relatorioEmails.length === 0 ? '#94a3b8' : '#059669',
                  color: '#fff',
                  border: 'none',
                  cursor: relatorioEmails.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                {sendingRel ? 'Enviando...' : `Disparar ${relatorioEmails.length} E-mail(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
