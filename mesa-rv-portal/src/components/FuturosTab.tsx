'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FuturoItem } from '@/lib/types';

function parseVenc(v: string): Date | null {
  if (!v) return null;
  const s = String(v).trim();
  if (!isNaN(Number(s)) && Number(s) > 20000 && Number(s) < 80000) {
    const u = new Date(Math.round((Number(s) - 25569) * 86400000));
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
  }
  const base = s.substring(0, 10);
  let dt: Date | null = null;
  if (base.includes('/')) {
    const p = base.split('/').map(Number);
    const ano = p[2] < 100 ? 2000 + p[2] : p[2];
    dt = new Date(ano, p[1] - 1, p[0]);
  } else if (base.includes('-')) {
    const p2 = base.split('-').map(Number);
    const ano2 = p2[0] < 100 ? 2000 + p2[0] : p2[0];
    dt = new Date(ano2, p2[1] - 1, p2[2]);
  }
  return dt && !isNaN(dt.getTime()) ? dt : null;
}

function fmtVenc(v: string): string {
  const dt = parseVenc(v);
  if (!dt) return String(v || '');
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

function classeAtivo(ativo: string): string {
  const p = String(ativo).substring(0, 3).toUpperCase();
  if (['BIT', 'CCM', 'WIN', 'WDO', 'DOL', 'GLD', 'WSP'].includes(p)) return `ativo-${p}`;
  return 'ativo-DEF';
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

export default function FuturosTab() {
  const [items, setItems] = useState<FuturoItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [fVenc, setFVenc] = useState('');
  const [fAss, setFAss] = useState('');
  const [fSq, setFSq] = useState('');
  const [fAt, setFAt] = useState('');
  const [fAcao, setFAcao] = useState('');
  const [aba, setAba] = useState<'ativos' | 'zerados'>('ativos');
  const [campoOrdem, setCampoOrdem] = useState('padrao');
  const [dirOrdem, setDirOrdem] = useState(1);

  async function carregar() {
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch('/api/futuros', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar Futuros');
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
      const res = await fetch('/api/futuros', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao sincronizar BTG');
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

  const validos = useMemo(() => {
    const now = new Date();
    const hoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return items.filter((d) => {
      if (Number(d.quantidade) !== 0) return true;
      const dt = parseVenc(d.vencimento);
      return !(dt && dt < hoje);
    });
  }, [items]);

  const vencimentos = useMemo(() => {
    return [...new Set(validos.map((d) => fmtVenc(d.vencimento)).filter(Boolean))].sort((a, b) => {
      const da = parseVenc(a);
      const db = parseVenc(b);
      return (da ? da.getTime() : 9e12) - (db ? db.getTime() : 9e12);
    });
  }, [validos]);

  const assessores = useMemo(
    () => [...new Set(validos.map((d) => d.assessor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [validos]
  );
  const squads = useMemo(
    () => [...new Set(validos.map((d) => d.squad).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [validos]
  );
  const ativosFiltro = useMemo(
    () => [...new Set(validos.map((d) => d.ativo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [validos]
  );

  const filtrados = useMemo(() => {
    const qTokens = parseMultiSearch(q);
    return validos.filter((d) => {
      if (fAss && d.assessor !== fAss) return false;
      if (fSq && d.squad !== fSq) return false;
      if (fAt && d.ativo !== fAt) return false;
      if (fVenc && fmtVenc(d.vencimento) !== fVenc) return false;
      if (fAcao && d.acao !== fAcao) return false;
      if (qTokens.length > 0) {
        const hay = `${d.conta} ${d.cliente} ${d.ativo} ${d.assessor} ${d.squad}`.toLowerCase();
        if (!qTokens.some((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
  }, [validos, q, fAss, fSq, fAt, fVenc, fAcao]);

  const ativos = useMemo(() => filtrados.filter((d) => Number(d.quantidade) !== 0), [filtrados]);
  const zerados = useMemo(() => filtrados.filter((d) => Number(d.quantidade) === 0), [filtrados]);

  const listaVisivel = useMemo(() => {
    const base = aba === 'ativos' ? ativos : zerados;
    return base.slice().sort((a, b) => {
      if (campoOrdem === 'padrao' || campoOrdem === 'vencimento') {
        const da = parseVenc(a.vencimento);
        const db = parseVenc(b.vencimento);
        const diffV = ((da ? da.getTime() : 9e12) - (db ? db.getTime() : 9e12)) * dirOrdem;
        if (diffV !== 0) return diffV;
        const diffA = a.assessor.localeCompare(b.assessor, 'pt-BR');
        if (diffA !== 0) return diffA;
        const diffAt = a.ativo.localeCompare(b.ativo, 'pt-BR');
        if (diffAt !== 0) return diffAt;
        return a.cliente.localeCompare(b.cliente, 'pt-BR');
      }
      if (campoOrdem === 'quantidade') return (Number(a.quantidade) - Number(b.quantidade)) * dirOrdem;
      const cmp = String((a as unknown as Record<string, unknown>)[campoOrdem] || '').localeCompare(
        String((b as unknown as Record<string, unknown>)[campoOrdem] || ''),
        'pt-BR'
      ) * dirOrdem;
      if (cmp !== 0) return cmp;
      return a.cliente.localeCompare(b.cliente, 'pt-BR');
    });
  }, [aba, ativos, zerados, campoOrdem, dirOrdem]);

  function ordenar(campo: string) {
    if (campoOrdem === campo) setDirOrdem((d) => d * -1);
    else {
      setCampoOrdem(campo);
      setDirOrdem(1);
    }
  }

  async function salvarAlteracao(item: FuturoItem, novoAcao: string, novaObs: string) {
    setItems((prev) =>
      prev.map((x) => (x.conta === item.conta && x.ativo === item.ativo ? { ...x, acao: novoAcao, observacao: novaObs } : x))
    );
    try {
      await fetch('/api/futuros', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conta: item.conta, ativo: item.ativo, acao: novoAcao, observacao: novaObs }),
      });
    } catch {
      // ignore
    }
  }

  function baixarCSV() {
    if (!listaVisivel.length) return;
    const cab = 'CONTA;CLIENTE;ATIVO;QUANTIDADE;VENCIMENTO;ASSESSOR;SQUAD;ACAO;OBSERVACAO';
    const linhas = listaVisivel.map(
      (d) =>
        `${d.conta};"${d.cliente}";${d.ativo};${d.quantidade};${fmtVenc(d.vencimento)};"${d.assessor}";"${d.squad}";${d.acao};"${d.observacao || ''}"`
    );
    const csv = '\uFEFF' + [cab, ...linhas].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'basket_vencimentos.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="main-shell">
      <div className="topbar">
        <div className="title-wrap">
          <h1>Vencimentos Futuros</h1>
          <span className="badge-count">{ativos.length} em aberto</span>
          <span className="badge-fonte">{updatedAt || 'Aguardando sync'}</span>
        </div>
        <div className="actions-group">
          <button className="btn-pill btn-sync" onClick={sincronizar} disabled={syncing}>
            {syncing ? 'Sincronizando...' : 'Atualizar Custódia BTG'}
          </button>
          <button className="btn-pill btn-csv" onClick={baixarCSV}>
            Baixar Basket CSV
          </button>
        </div>
      </div>

      {erro && (
        <div style={{ marginBottom: 10, padding: '8px 14px', borderRadius: 12, background: '#FFE4E6', color: '#BE123C', fontSize: '.8rem', fontWeight: 600 }}>
          {erro}
        </div>
      )}

      <div className="filters-bar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input
            className="inp"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar contas (ex: 4122171, 1248605) ou cliente..."
            style={{ minWidth: 230, flex: 1 }}
          />
          <select className="inp" value={fVenc} onChange={(e) => setFVenc(e.target.value)}>
            <option value="">Vencimento: Mais próximos</option>
            {vencimentos.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
          <select className="inp" value={fAss} onChange={(e) => setFAss(e.target.value)}>
            <option value="">Assessor: Todos (A-Z)</option>
            {assessores.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <select className="inp" value={fSq} onChange={(e) => setFSq(e.target.value)}>
            <option value="">Squad: Todos (A-Z)</option>
            {squads.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="inp" value={fAt} onChange={(e) => setFAt(e.target.value)}>
            <option value="">Ativo: Todos (A-Z)</option>
            {ativosFiltro.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <select className="inp" value={fAcao} onChange={(e) => setFAcao(e.target.value)}>
            <option value="">Ação: Todas</option>
            <option value="aguardando">Aguardando</option>
            <option value="rolar">Rolar</option>
            <option value="executar">Vai Executar</option>
          </select>
        </div>
        <div className="tabs-mini">
          <button type="button" className={`tab-mini ${aba === 'ativos' ? 'ativo' : ''}`} onClick={() => setAba('ativos')}>
            Em Aberto ({ativos.length})
          </button>
          <button type="button" className={`tab-mini ${aba === 'zerados' ? 'ativo' : ''}`} onClick={() => setAba('zerados')}>
            Zerados na Custódia ({zerados.length})
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sortable" onClick={() => ordenar('conta')}>Conta</th>
              <th className="sortable" onClick={() => ordenar('cliente')}>Cliente</th>
              <th className="sortable" onClick={() => ordenar('ativo')}>Ativo</th>
              <th className="sortable" onClick={() => ordenar('quantidade')}>Qtd</th>
              <th className="sortable" onClick={() => ordenar('vencimento')}>Vencimento</th>
              <th className="sortable" onClick={() => ordenar('assessor')}>Assessor</th>
              <th className="sortable" onClick={() => ordenar('squad')}>Squad</th>
              <th>Ação</th>
              <th>Observação</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>Carregando posições...</td></tr>
            ) : listaVisivel.length === 0 ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>Nenhum registro encontrado.</td></tr>
            ) : (
              listaVisivel.map((d) => {
                const isZerado = Number(d.quantidade) === 0;
                const qtdClass = isZerado ? 'qtd-zero' : Number(d.quantidade) < 0 ? 'qtd-neg' : 'qtd-pos';
                return (
                  <tr key={`${d.conta}|${d.ativo}`} className={`data-row ${isZerado ? 'zerado' : ''}`}>
                    <td style={{ color: '#64748B', fontWeight: 700 }}>{d.conta}</td>
                    <td style={{ fontWeight: 700 }}>{d.cliente}</td>
                    <td><span className={`pill ${classeAtivo(d.ativo)}`}>{d.ativo}</span></td>
                    <td><span className={`pill ${qtdClass}`}>{isZerado ? '0 (Zerado)' : d.quantidade}</span></td>
                    <td><span className="pill pill-venc">{fmtVenc(d.vencimento)}</span></td>
                    <td style={{ fontWeight: 600 }}>{d.assessor}</td>
                    <td><span className="pill pill-squad">{d.squad}</span></td>
                    <td>
                      {isZerado ? (
                        <span className="pill qtd-zero">Finalizado na Custódia</span>
                      ) : (
                        <select
                          className={`sel-pill acao-${d.acao || 'aguardando'}`}
                          value={d.acao || 'aguardando'}
                          onChange={(e) => salvarAlteracao(d, e.target.value, d.observacao)}
                        >
                          <option value="aguardando">Aguardando</option>
                          <option value="rolar">Rolar</option>
                          <option value="executar">Vai Executar</option>
                        </select>
                      )}
                    </td>
                    <td>
                      <input
                        type="text"
                        className={`input-obs ${d.observacao ? 'com-obs' : ''}`}
                        defaultValue={d.observacao || ''}
                        placeholder="Adicionar obs..."
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v !== (d.observacao || '')) salvarAlteracao(d, d.acao || 'aguardando', v);
                        }}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
