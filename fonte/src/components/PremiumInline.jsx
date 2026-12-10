import { useContext } from 'react';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';

// Bloqueio Premium dentro de uma página que continua livre (aba ou seção): cadeado + chamada para assinar.
export default function PremiumInline({ titulo, chamada }) {
  const { abrirPlanos } = useContext(AppContext);
  return (
    <div className="card pi-card">
      <div className="premium-lock"><Icon name="lock" size={28} /></div>
      <h2 className="pi-titulo">{titulo}</h2>
      <p className="pi-texto">{chamada}</p>
      <button className="btn btn-primary" style={{ width: 'auto', padding: '12px 24px' }} onClick={abrirPlanos}>
        <Icon name="sparkles" size={18} /> Liberar com o Premium
      </button>
    </div>
  );
}
