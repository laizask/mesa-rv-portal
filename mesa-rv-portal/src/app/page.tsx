'use client';

import React, { useEffect, useState } from 'react';
import EnviosTab from '@/components/EnviosTab';
import FuturosTab from '@/components/FuturosTab';
import OpcoesTab from '@/components/OpcoesTab';

type TabId = 'envios' | 'futuros' | 'opcoes';

const ABAS: { id: TabId; titulo: string }[] = [
  { id: 'envios', titulo: 'Envios & Ordens' },
  { id: 'futuros', titulo: 'Vencimentos Futuros' },
  { id: 'opcoes', titulo: 'Vencimento de Opções' },
];

export default function HomePage() {
  const [abaAtiva, setAbaAtiva] = useState<TabId>('envios');
  const [mountedTabs, setMountedTabs] = useState<Record<TabId, boolean>>({
    envios: true,
    futuros: false,
    opcoes: false,
  });
  const [saudacao, setSaudacao] = useState('Olá!');
  const [dataHoje, setDataHoje] = useState('');

  useEffect(() => {
    const h = new Date().getHours();
    const periodo = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    setSaudacao(`Olá! ${periodo}`);
    setDataHoje(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }));
  }, []);

  function selecionarAba(id: TabId) {
    setAbaAtiva(id);
    setMountedTabs((prev) => ({ ...prev, [id]: true }));
  }

  return (
    <div className="portal-root">
      <header className="hello-bar">
        <div className="hello-title">
          <span>{saudacao}</span>
          {dataHoje && <span className="hello-date">{dataHoje}</span>}
        </div>
      </header>

      <main className="stage">
        {mountedTabs.envios && (
          <div style={{ display: abaAtiva === 'envios' ? 'flex' : 'none', flex: 1, minHeight: 0, flexDirection: 'column' }}>
            <EnviosTab />
          </div>
        )}
        {mountedTabs.futuros && (
          <div style={{ display: abaAtiva === 'futuros' ? 'flex' : 'none', flex: 1, minHeight: 0, flexDirection: 'column' }}>
            <FuturosTab />
          </div>
        )}
        {mountedTabs.opcoes && (
          <div style={{ display: abaAtiva === 'opcoes' ? 'flex' : 'none', flex: 1, minHeight: 0, flexDirection: 'column' }}>
            <OpcoesTab />
          </div>
        )}
      </main>

      <footer className="dock-wrap">
        <nav className="dock">
          {ABAS.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`s-tab ${abaAtiva === a.id ? 'active' : ''}`}
              onClick={() => selecionarAba(a.id)}
            >
              <span>{a.titulo}</span>
            </button>
          ))}
        </nav>
      </footer>
    </div>
  );
}
