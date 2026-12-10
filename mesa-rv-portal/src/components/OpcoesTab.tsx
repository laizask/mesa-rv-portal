'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { OpcaoItem } from '@/lib/types';

const EMAIL_TESTE = 'laiza.barbosa@librainvestimentos.com.br';

const SQUAD_EMAIL_MAP: Record<string, string> = {
  fabio: 'fabio.santos@librainvestimentos.com.br',
  gus: 'gustavo.finco@librainvestimentos.com.br',
  rafa: 'rafael.fedalto@librainvestimentos.com.br',
  thiago: 'thiago.zeve@librainvestimentos.com.br',
  matheus: 'matheus.zornig@librainvestimentos.com.br',
};

function resolveSquadEmail(squad: string): string | null {
  const s = (squad || '').toLowerCase();
  for (const [k, v] of Object.entries(SQUAD_EMAIL_MAP)) {
    if (s.includes(k)) return v;
  }
  return null;
}

function isTerceiraSextaHoje(d = new Date()): boolean {
  return d.getDay() === 5 && d.getDate() >= 15 && d.getDate() <= 21;
}

function getRegraAutomaticaHoje(d = new Date()): { limite: number; label: string } {
  const dia = d.getDay();
  if (dia === 1) return { limite: 5.0, label: 'Segunda-feira (Moneyness < 5%)' };
  if (dia === 3) return { limite: 3.0, label: 'Quarta-feira (Moneyness < 3%)' };
  if (dia === 4) return { limite: 1.5, label: 'Quinta-feira (Moneyness < 1,5%)' };
  if (dia === 5) return { limite: 1.5, label: 'Sexta-feira (Moneyness < 1,5%)' };
  return { limite: 1.5, label: 'Padrão (Moneyness < 1,5%)' };
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseMultiSearch(raw: string, splitSpaces = false): string[] {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return [];
  if (splitSpaces || /[,;\n]/.test(trimmed)) {
    return trimmed.split(splitSpaces ? /[,;\n\s]+/ : /[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((p) => /\d/.test(p))) {
    return parts;
  }
  return [trimmed];
}

export default function OpcoesTab() {
  const [items, setItems] = useState<OpcaoItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emVenc, setEmVenc] = useState('');
  const [emRegra, setEmRegra] = useState<'auto' | '5.0' | '3.0' | '1.5' | 'todos'>('auto');
  const [emMesa, setEmMesa] = useState<'auto' | 'ambos' | 'Mesa' | 'NOK'>('auto');
  const [emSquad, setEmSquad] = useState('');
  const [emTeste, setEmTeste] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const [q, setQ] = useState('');
  const [fAtivo, setFAtivo] = useState('');
  const [fVenc, setFVenc] = useState('');
  const [fSquad, setFSquad] = useState('');
  const [fAai, setFAai] = useState('');
  const [fTipo, setFTipo] = useState('');
  const [fMoney, setFMoney] = useState('');
  const [fMesa, setFMesa] = useState('');
  const [campoOrdem, setCampoOrdem] = useState('padrao');
  const [dirOrdem, setDirOrdem] = useState(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function carregar() {
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch('/api/opcoes', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar Opções');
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
      const res = await fetch('/api/opcoes', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao sincronizar planilha');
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

  const vencs = useMemo(() => [...new Set(items.map((d) => d.vencimento).filter((v) => v && v !== '—'))], [items]);
  const squads = useMemo(
    () => [...new Set(items.map((d) => d.squad).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [items]
  );
  const aais = useMemo(
    () => [...new Set(items.map((d) => d.aai).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [items]
  );

  const rows = useMemo(() => {
    const qTokens = parseMultiSearch(q);
    const ativoTokens = parseMultiSearch(fAtivo, true);
    const filtered = items.filter((d) => {
      if (fVenc && d.vencimento !== fVenc) return false;
      if (fSquad && d.squad !== fSquad) return false;
      if (fAai && d.aai !== fAai) return false;
      if (fTipo && !d.tipo.toLowerCase().includes(fTipo)) return false;
      if (fMesa && (d.mesa || 'Mesa') !== fMesa) return false;
      if (fMoney) {
        if (d.moneynessNum === null) return false;
        if (fMoney === 'ITM' && d.moneynessNum >= 0) return false;
        if (fMoney !== 'ITM' && d.moneynessNum >= parseFloat(fMoney)) return false;
      }
      if (ativoTokens.length > 0) {
        const atLow = d.ativo.toLowerCase();
        if (!ativoTokens.some((tok) => atLow.includes(tok))) return false;
      }
      if (qTokens.length > 0) {
        const hay = `${d.conta} ${d.cliente} ${d.ativo} ${d.aai} ${d.squad}`.toLowerCase();
        if (!qTokens.some((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    if (campoOrdem === 'padrao') return filtered;
    return filtered.slice().sort((a, b) => {
      if (campoOrdem === 'quantidade' || campoOrdem === 'moneynessNum') {
        const va = a[campoOrdem] !== null ? Number(a[campoOrdem]) : 999999;
        const vb = b[campoOrdem] !== null ? Number(b[campoOrdem]) : 999999;
        return (va - vb) * dirOrdem;
      }
      return String((a as unknown as Record<string, unknown>)[campoOrdem] || '').localeCompare(
        String((b as unknown as Record<string, unknown>)[campoOrdem] || ''),
        'pt-BR'
      ) * dirOrdem;
    });
  }, [items, q, fAtivo, fVenc, fSquad, fAai, fTipo, fMesa, fMoney, campoOrdem, dirOrdem]);

  function ordenar(campo: string) {
    if (campoOrdem === campo) setDirOrdem((d) => d * -1);
    else {
      setCampoOrdem(campo);
      setDirOrdem(1);
    }
  }

  function resetFiltros() {
    setQ('');
    setFAtivo('');
    setFVenc('');
    setFSquad('');
    setFAai('');
    setFTipo('');
    setFMoney('');
    setFMesa('');
  }

  const regraHoje = useMemo(() => getRegraAutomaticaHoje(), []);
  const terceiraSexta = useMemo(() => isTerceiraSextaHoje(), []);

  function abrirModalEmail() {
    setErro(null);
    setSucesso(null);
    setEmVenc(fVenc || vencs[0] || '');
    setEmSquad(fSquad || '');
    setEmRegra('auto');
    setEmMesa(fMesa === 'Mesa' || fMesa === 'NOK' ? fMesa : 'auto');
    setEmailModalOpen(true);
  }

  const emailsPreparados = useMemo(() => {
    if (!emailModalOpen) return [];
    const limite =
      emRegra === 'auto'
        ? regraHoje.limite
        : emRegra === 'todos'
        ? null
        : parseFloat(emRegra);
    const nomeRegra =
      emRegra === 'auto'
        ? regraHoje.label
        : emRegra === '5.0'
        ? 'Moneyness < 5%'
        : emRegra === '3.0'
        ? 'Moneyness < 3%'
        : emRegra === '1.5'
        ? 'Moneyness < 1,5%'
        : 'Todas as posições';
    const incluirNok =
      emMesa === 'ambos' || emMesa === 'NOK' || (emMesa === 'auto' && terceiraSexta);
    const rotuloMesa =
      emMesa === 'NOK' ? '(NOK)' : incluirNok ? '(Mesa e NOK)' : '(Mesa)';

    const porSquad: Record<string, { squadNome: string; emailDestino: string; opcoes: OpcaoItem[] }> = {};
    for (const d of items) {
      if (emVenc && d.vencimento !== emVenc) continue;
      if (emSquad && d.squad !== emSquad) continue;
      const mesaItem = d.mesa || 'Mesa';
      if (emMesa === 'Mesa' && mesaItem !== 'Mesa') continue;
      if (emMesa === 'NOK' && mesaItem !== 'NOK') continue;
      if (emMesa === 'auto' && !terceiraSexta && mesaItem !== 'Mesa') continue;
      if (limite !== null) {
        if (d.moneynessNum === null) continue;
        if (d.moneynessNum >= 0 && d.moneynessNum >= limite) continue;
      }

      const emailResolvido = resolveSquadEmail(d.squad);
      if (!emTeste && !emailResolvido) continue;
      const emailDestino = emTeste ? EMAIL_TESTE : (emailResolvido as string);

      if (!porSquad[d.squad]) {
        porSquad[d.squad] = { squadNome: d.squad, emailDestino, opcoes: [] };
      }
      porSquad[d.squad].opcoes.push(d);
    }

    return Object.values(porSquad).map((grupo) => {
      const opcoesOrd = grupo.opcoes.slice().sort((a, b) => {
        const cmpAai = a.aai.localeCompare(b.aai, 'pt-BR');
        if (cmpAai !== 0) return cmpAai;
        return (a.moneynessNum ?? Infinity) - (b.moneynessNum ?? Infinity);
      });

      let htmlTable =
        `<p>Olá, <b>${escapeHtml(grupo.squadNome)}</b>,</p>` +
        `<p>Seguem as posições de opções ${rotuloMesa} com vencimento em <b>${escapeHtml(emVenc || 'Todos')}</b> enquadradas no filtro de <b>${escapeHtml(nomeRegra)}</b>:</p>` +
        `<table style="border-collapse: collapse; width: 100%; font-family: Arial, sans-serif; font-size: 12px; color: #333;">` +
        `<thead><tr style="background-color: #f4f4f4; text-align: left;">` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Conta</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Cliente</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Ativo</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Qtd</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">AAI</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Tipo</th>` +
        (incluirNok ? `<th style="border: 1px solid #ddd; padding: 6px;">Mesa</th>` : '') +
        `<th style="border: 1px solid #ddd; padding: 6px;">Moneyness</th>` +
        `<th style="border: 1px solid #ddd; padding: 6px;">Vencimento</th>` +
        `</tr></thead><tbody>`;

      for (const op of opcoesOrd) {
        const corM =
          op.moneynessNum !== null && op.moneynessNum > 0
            ? 'color: #28a745; font-weight: bold;'
            : 'color: #d9534f; font-weight: bold;';
        const mDisplay =
          op.moneynessNum !== null
            ? op.moneynessNum.toFixed(2).replace('.', ',') + '%'
            : op.moneyness;
        htmlTable +=
          `<tr>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.conta)}</td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.cliente)}</td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;"><b>${escapeHtml(op.ativo)}</b></td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.quantidade.toLocaleString('pt-BR'))}</td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.aai)}</td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.tipo)}</td>` +
          (incluirNok ? `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.mesa || 'Mesa')}</td>` : '') +
          `<td style="border: 1px solid #ddd; padding: 6px; ${corM}">${escapeHtml(mDisplay)}</td>` +
          `<td style="border: 1px solid #ddd; padding: 6px;">${escapeHtml(op.vencimento)}</td>` +
          `</tr>`;
      }
      htmlTable += `</tbody></table><br>`;

      return {
        email: grupo.emailDestino,
        squadName: grupo.squadNome,
        count: opcoesOrd.length,
        subject: `[Vencimento de Opções] Squad ${grupo.squadNome} - Vencimento ${emVenc || 'Geral'}`,
        htmlBody: htmlTable,
      };
    });
  }, [emailModalOpen, items, emVenc, emRegra, emMesa, emSquad, emTeste, regraHoje, terceiraSexta]);

  async function dispararEmails() {
    if (emailsPreparados.length === 0) return;
    setSendingEmail(true);
    setErro(null);
    setSucesso(null);
    try {
      const res = await fetch('/api/opcoes/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emails: emailsPreparados.map(({ email, squadName, subject, htmlBody }) => ({
            email,
            squadName,
            subject,
            htmlBody,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar e-mails');
      setEmailModalOpen(false);
      setSucesso(
        `${data.sent || emailsPreparados.length} e-mail(s) disparado(s) com sucesso via Outlook${emTeste ? ' (Modo Teste)' : ''}!`
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao enviar e-mails');
    } finally {
      setSendingEmail(false);
    }
  }

  function exportCSV() {
    const lista = rows.length > 0 ? rows : items;
    const hdr = ['Conta', 'Cliente', 'Ativo', 'Quantidade', 'AAI', 'Tipo', 'Moneyness', 'Vencimento', 'Squad', 'Mesa'];
    const cell = (v: unknown) => '"' + String(v ?? '').replace(/[\r\n]+/g, ' ').trim().replace(/"/g, '""') + '"';
    const lines = lista.map((d) =>
      [d.conta, d.cliente, d.ativo, d.quantidade, d.aai, d.tipo, d.moneyness, d.vencimento, d.squad, d.mesa || 'Mesa'].map(cell).join(';')
    );
    const csv = '\uFEFF' + [hdr.join(';'), ...lines].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vencimento_opcoes_mesa.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="main-shell">
      <div className="topbar">
        <div className="title-wrap">
          <h1>Vencimento de Opções</h1>
          <span className="badge-count">{rows.length} posições</span>
          <span className="badge-fonte">Planilha Mesa RV • {updatedAt ? `Atualizado às ${updatedAt}` : 'Aguardando sync'}</span>
        </div>
        <div className="actions-group">
          <button className="btn-pill btn-sync" onClick={sincronizar} disabled={syncing}>
            {syncing ? 'Sincronizando...' : 'Sincronizar Planilha'}
          </button>
          <button
            className="btn-pill"
            onClick={abrirModalEmail}
            disabled={items.length === 0}
            style={{ background: '#059669', color: '#fff', border: 'none' }}
          >
            Enviar por E-mail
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

      <div className="filters-bar">
        <input
          className="inp"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar contas (ex: 5552142, 4127851), cliente ou AAI..."
          style={{ flex: 1, minWidth: 210 }}
        />
        <input
          className="inp"
          value={fAtivo}
          onChange={(e) => setFAtivo(e.target.value)}
          placeholder="Ativo (ex: BOVA, PETR)"
          style={{ width: 165 }}
        />
        <select className="inp" value={fVenc} onChange={(e) => setFVenc(e.target.value)}>
          <option value="">Vencimento: Todos</option>
          {vencs.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select className="inp" value={fSquad} onChange={(e) => setFSquad(e.target.value)}>
          <option value="">Squad: Todos</option>
          {squads.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className="inp" value={fAai} onChange={(e) => setFAai(e.target.value)}>
          <option value="">AAI: Todos</option>
          {aais.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className="inp" value={fTipo} onChange={(e) => setFTipo(e.target.value)}>
          <option value="">Tipo: Todos</option>
          <option value="call">Call</option>
          <option value="put">Put</option>
        </select>
        <select className="inp" value={fMesa} onChange={(e) => setFMesa(e.target.value)}>
          <option value="">Mesa: Todas</option>
          <option value="Mesa">Mesa</option>
          <option value="NOK">NOK</option>
        </select>
        <select className="inp" value={fMoney} onChange={(e) => setFMoney(e.target.value)}>
          <option value="">Moneyness: Todos</option>
          <option value="ITM">Apenas ITM (&lt; 0%)</option>
          <option value="1.5">ITM ou &lt; 1.5%</option>
          <option value="3.0">ITM ou &lt; 3.0%</option>
          <option value="5.0">ITM ou &lt; 5.0%</option>
        </select>
        <button type="button" className="btn-clear" onClick={resetFiltros}>Limpar</button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sortable" onClick={() => ordenar('conta')}>Conta</th>
              <th className="sortable" onClick={() => ordenar('cliente')}>Cliente</th>
              <th className="sortable" onClick={() => ordenar('ativo')}>Ativo</th>
              <th className="sortable" onClick={() => ordenar('quantidade')}>Qtd</th>
              <th className="sortable" onClick={() => ordenar('aai')}>AAI</th>
              <th className="sortable" onClick={() => ordenar('tipo')}>Tipo</th>
              <th className="sortable" onClick={() => ordenar('moneynessNum')}>Moneyness</th>
              <th className="sortable" onClick={() => ordenar('vencIso')}>Vencimento</th>
              <th className="sortable" onClick={() => ordenar('squad')}>Squad</th>
              <th className="sortable" onClick={() => ordenar('mesa')}>Mesa</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>Carregando opções...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>Nenhuma opção encontrada para este filtro.</td></tr>
            ) : (
              rows.map((d, idx) => {
                const key = `${d.conta}|${d.ativo}|${idx}`;
                const tipoCls = d.tipo.toLowerCase().includes('put') ? 'tipo-put' : 'tipo-call';
                const qtdCls = d.quantidade < 0 ? 'qtd-neg' : 'qtd-pos';
                let mCls = 'm-otm';
                if (d.moneynessNum !== null && d.moneynessNum <= 0) mCls = 'm-itm';
                else if (d.moneynessNum !== null && d.moneynessNum < 3) mCls = 'm-near';

                return (
                  <tr key={key} className="data-row">
                    <td>
                      <span
                        className="mono"
                        title="Clique para copiar"
                        onClick={() => {
                          navigator.clipboard?.writeText(d.conta).catch(() => {});
                          setCopiedKey(key);
                          setTimeout(() => setCopiedKey(null), 900);
                        }}
                      >
                        {copiedKey === key ? 'Copiado!' : d.conta}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{d.cliente}</td>
                    <td><b>{d.ativo}</b></td>
                    <td><span className={`pill ${qtdCls}`}>{d.quantidade}</span></td>
                    <td style={{ fontWeight: 600 }}>{d.aai}</td>
                    <td><span className={`pill ${tipoCls}`}>{d.tipo}</span></td>
                    <td><span className={`pill ${mCls}`}>{d.moneyness || '—'}</span></td>
                    <td><span className="pill pill-venc">{d.vencimento}</span></td>
                    <td><span className="pill pill-squad">{d.squad}</span></td>
                    <td>
                      <span
                        className="pill"
                        style={
                          (d.mesa || 'Mesa') === 'NOK'
                            ? { background: '#FFE4E6', color: '#BE123C' }
                            : { background: '#EEF2FF', color: '#4338CA' }
                        }
                      >
                        {d.mesa || 'Mesa'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {emailModalOpen && (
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
          onClick={() => !sendingEmail && setEmailModalOpen(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: 22,
              width: '100%',
              maxWidth: 520,
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.18)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              Enviar Vencimento de Opções por E-mail
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Vencimento Alvo
                </label>
                <select className="inp" style={{ width: '100%' }} value={emVenc} onChange={(e) => setEmVenc(e.target.value)}>
                  <option value="">Todos os vencimentos</option>
                  {vencs.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Regra de Moneyness
                </label>
                <select className="inp" style={{ width: '100%' }} value={emRegra} onChange={(e) => setEmRegra(e.target.value as typeof emRegra)}>
                  <option value="auto">Automático ({regraHoje.label})</option>
                  <option value="5.0">Segunda (&lt; 5,0%)</option>
                  <option value="3.0">Quarta (&lt; 3,0%)</option>
                  <option value="1.5">Quinta / Sexta (&lt; 1,5%)</option>
                  <option value="todos">Todas as posições</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Classificação (Mesa / NOK)
                </label>
                <select className="inp" style={{ width: '100%' }} value={emMesa} onChange={(e) => setEmMesa(e.target.value as typeof emMesa)}>
                  <option value="auto">Automático ({terceiraSexta ? '3ª Sexta: Mesa + NOK' : 'Normal: Só Mesa'})</option>
                  <option value="ambos">Mesa e NOK</option>
                  <option value="Mesa">Apenas Mesa</option>
                  <option value="NOK">Apenas NOK</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Squad
                </label>
                <select className="inp" style={{ width: '100%' }} value={emSquad} onChange={(e) => setEmSquad(e.target.value)}>
                  <option value="">Todos os Squads</option>
                  {squads.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.82rem', fontWeight: 600, color: '#334155', marginBottom: 14, cursor: 'pointer' }}>
              <input type="checkbox" checked={emTeste} onChange={(e) => setEmTeste(e.target.checked)} />
              Modo Teste (enviar tudo apenas para {EMAIL_TESTE})
            </label>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px', marginBottom: 16, fontSize: '.78rem', color: '#334155', maxHeight: 140, overflowY: 'auto' }}>
              {emailsPreparados.length === 0 ? (
                <span style={{ color: '#be123c', fontWeight: 600 }}>Nenhuma posição enquadrada nos filtros selecionados.</span>
              ) : (
                <>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>
                    {emailsPreparados.length} e-mail(s) pronto(s) para envio:
                  </div>
                  {emailsPreparados.map((e) => (
                    <div key={e.squadName} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                      <span><b>{e.squadName}</b> ({e.count} pos.)</span>
                      <span style={{ color: '#64748b' }}>{e.email}</span>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-clear" onClick={() => setEmailModalOpen(false)} disabled={sendingEmail}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={dispararEmails}
                disabled={sendingEmail || emailsPreparados.length === 0}
                style={{
                  background: emailsPreparados.length === 0 ? '#94a3b8' : '#059669',
                  color: '#fff',
                  border: 'none',
                  cursor: emailsPreparados.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                {sendingEmail ? 'Enviando...' : `Disparar ${emailsPreparados.length} E-mail(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
