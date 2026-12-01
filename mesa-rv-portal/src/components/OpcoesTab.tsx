'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { OpcaoItem } from '@/lib/types';

export default function OpcoesTab() {
  const [items, setItems] = useState<OpcaoItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [q, setQ] = useState('');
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
    const qLow = q.toLowerCase().trim();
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
      if (qLow) {
        const hay = `${d.conta} ${d.cliente} ${d.ativo} ${d.aai} ${d.squad}`.toLowerCase();
        if (!hay.includes(qLow)) return false;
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
  }, [items, q, fVenc, fSquad, fAai, fTipo, fMesa, fMoney, campoOrdem, dirOrdem]);

  function ordenar(campo: string) {
    if (campoOrdem === campo) setDirOrdem((d) => d * -1);
    else {
      setCampoOrdem(campo);
      setDirOrdem(1);
    }
  }

  function resetFiltros() {
    setQ('');
    setFVenc('');
    setFSquad('');
    setFAai('');
    setFTipo('');
    setFMoney('');
    setFMesa('');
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

      <div className="filters-bar">
        <input
          className="inp"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por conta, cliente, ativo ou AAI..."
          style={{ flex: 1, minWidth: 200 }}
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
    </div>
  );
}
