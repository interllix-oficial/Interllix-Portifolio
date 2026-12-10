import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { afLinks, afResumo } from '../api.js';
import { moeda, pct } from './util.js';

// Funil próprio do afiliado: cliques no link x vendas efetivadas
function FunilGrafico({ cliques, vendas }) {
  const largVendas = cliques > 0 ? Math.max((vendas / cliques) * 100, 14) : 14; // mínimo para o rótulo caber
  const W = 560; const H = 200; const topo = 90;
  const x2 = (W * (100 - largVendas)) / 200; // inclinação do trapézio até a largura das vendas
  return (
    <svg className="af-funil" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Funil: ${cliques} cliques e ${vendas} vendas`}>
      <defs>
        <linearGradient id="afG1" x1="0" x2="1"><stop offset="0" stopColor="#7c3aed" /><stop offset="1" stopColor="#a855f7" /></linearGradient>
        <linearGradient id="afG2" x1="0" x2="1"><stop offset="0" stopColor="#db2777" /><stop offset="1" stopColor="#ec4899" /></linearGradient>
      </defs>
      <polygon points={`0,0 ${W},0 ${W},${topo} 0,${topo}`} fill="url(#afG1)" />
      <polygon points={`0,${topo + 6} ${W},${topo + 6} ${W - x2},${H} ${x2},${H}`} fill="url(#afG2)" />
      <text x={W / 2} y={topo / 2 - 4} textAnchor="middle" className="af-funil-n">{cliques}</text>
      <text x={W / 2} y={topo / 2 + 20} textAnchor="middle" className="af-funil-l">cliques no link</text>
      <text x={W / 2} y={topo + 6 + (H - topo - 6) / 2 + 2} textAnchor="middle" className="af-funil-n">{vendas}</text>
      <text x={W / 2} y={topo + 6 + (H - topo - 6) / 2 + 26} textAnchor="middle" className="af-funil-l">vendas efetivadas</text>
    </svg>
  );
}

export default function Funil() {
  const { usuario } = useContext(AppContext);
  const [r, setR] = useState(null);
  const [links, setLinks] = useState([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([afResumo(usuario.id), afLinks(usuario.id)])
      .then(([resumo, l]) => { setR(resumo); setLinks(l); })
      .catch((e) => setErro(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const maxCliques = Math.max(1, ...links.map((l) => l.cliques));

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Dashboard de Conversão</h1>
        <p className="page-subtitle">Quantos cliques seus links receberam e quantos viraram vendas</p>
      </div>
      <div className="page-content">
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {r && (
          <>
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="stat-card"><div className="stat-icon purple"><Icon name="link" size={24} /></div><p className="stat-label">Links ativos</p><p className="stat-value">{r.links}</p></div>
              <div className="stat-card"><div className="stat-icon blue"><Icon name="eye" size={24} /></div><p className="stat-label">Cliques</p><p className="stat-value">{r.cliques}</p></div>
              <div className="stat-card"><div className="stat-icon pink"><Icon name="check" size={24} /></div><p className="stat-label">Vendas</p><p className="stat-value">{r.vendas}</p></div>
              <div className="stat-card"><div className="stat-icon cyan"><Icon name="trending-up" size={24} /></div><p className="stat-label">Taxa de conversão</p><p className="stat-value">{pct(r.conversao)}</p></div>
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-header"><h2 className="card-title">Funil de conversão</h2></div>
                <FunilGrafico cliques={r.cliques} vendas={r.vendas} />
                <p className="cl-nota">{r.cliques === 0 ? 'Sem cliques ainda: divulgue seus links para o funil começar a encher.' : `De cada 100 cliques, ${Math.round(r.conversao)} viram venda. Faturamento gerado: ${moeda(r.faturamento)}.`}</p>
              </div>
              <div className="card">
                <div className="card-header"><h2 className="card-title">Por link</h2></div>
                {links.length === 0 && <p className="cl-vazio">Gere um link na aba Meus Links para ver o funil de cada oferta.</p>}
                {links.map((l) => (
                  <div className="af-linha" key={l.id}>
                    <div className="af-linha-topo"><strong>{l.produtoNome}</strong><span>{l.cliques} cliques · {l.vendas} vendas · {pct(l.conversao)}</span></div>
                    <div className="cl-barra" aria-hidden="true"><div style={{ width: `${(l.cliques / maxCliques) * 100}%` }} /></div>
                    <div className="cl-barra af-barra-venda" aria-hidden="true"><div style={{ width: `${l.cliques ? (l.vendas / l.cliques) * 100 : 0}%` }} /></div>
                  </div>
                ))}
                <p className="cl-nota">Barra roxa: cliques. Barra rosa: vendas em relação aos cliques.</p>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
