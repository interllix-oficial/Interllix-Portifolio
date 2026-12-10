import { useContext } from 'react';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';

// Tela mostrada no lugar de uma página Premium para quem está no plano Gratuito:
// prévia borrada (FOMO visual do documento) + cadeado + chamada para assinar.
export default function PremiumBloqueado({ titulo, subtitulo, chamada }) {
  const { abrirPlanos } = useContext(AppContext);
  return (
    <>
      <div className="page-header">
        <h1 className="page-title">{titulo}</h1>
        <p className="page-subtitle">{subtitulo}</p>
      </div>
      <div className="page-content premium-wrap">
        <div className="premium-preview" aria-hidden="true">
          <div className="stats-grid">
            {[0, 1, 2, 3].map((i) => (
              <div className="stat-card" key={i}><div className="skel skel-ic" /><div className="skel skel-l" /><div className="skel skel-v" /></div>
            ))}
          </div>
          <div className="card"><div className="skel skel-h" /><div className="skel skel-row" /><div className="skel skel-row" /><div className="skel skel-row" /></div>
        </div>
        <div className="premium-cta">
          <div className="premium-lock"><Icon name="lock" size={28} /></div>
          <h2>Recurso Premium</h2>
          <p>{chamada}</p>
          <button className="btn btn-primary" style={{ width: 'auto', padding: '12px 24px' }} onClick={abrirPlanos}>
            <Icon name="sparkles" size={18} /> Liberar com o Premium
          </button>
        </div>
      </div>
    </>
  );
}
