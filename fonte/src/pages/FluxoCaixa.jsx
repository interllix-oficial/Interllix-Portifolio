import { useState } from 'react';
import ProjecaoCaixa from './caixa/ProjecaoCaixa.jsx';
import LancamentosCaixa from './caixa/LancamentosCaixa.jsx';
import ConciliacaoBancaria from './caixa/ConciliacaoBancaria.jsx';

const ABAS = [
  { id: 'projecao', label: 'Projeção' },
  { id: 'lancamentos', label: 'Lançamentos' },
  { id: 'conciliacao', label: 'Conciliação bancária' },
];

// Página Premium (App.jsx mostra a tela borrada com cadeado para quem é Gratuito).
export default function FluxoCaixa() {
  const [aba, setAba] = useState('projecao');
  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Fluxo de Caixa</h1>
        <p className="page-subtitle">Projete o saldo, lance entradas e saídas e concilie com o extrato do banco</p>
      </div>
      <div className="page-content">
        <nav className="pg-tabs" aria-label="Seções do fluxo de caixa">
          {ABAS.map((a) => <button key={a.id} className={`adm-tab ${aba === a.id ? 'on' : ''}`} onClick={() => setAba(a.id)}>{a.label}</button>)}
        </nav>
        {aba === 'projecao' && <ProjecaoCaixa />}
        {aba === 'lancamentos' && <LancamentosCaixa />}
        {aba === 'conciliacao' && <ConciliacaoBancaria />}
      </div>
    </>
  );
}
