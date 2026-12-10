import { useContext, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import PremiumInline from './PremiumInline.jsx';
import { AppContext } from '../contexto.js';
import { matrizFornecedores } from '../api.js';

const W = 640, H = 340, PL = 52, PR = 20, PT = 20, PB = 46;
const LIM_CUSTO = 1.15; // até 15% acima do mais barato ainda conta como "preço bom"
const XMIN = 0.9;      // folga à esquerda: o fornecedor mais barato (1,00x) não encosta na borda
const LIM_NOTA = 4;     // 4 estrelas ou mais = qualidade alta

function leitura(p) {
  const barato = p.indiceCusto <= LIM_CUSTO, bom = p.avaliacao >= LIM_NOTA;
  if (barato && bom) return 'Melhor escolha';
  if (bom) return 'Qualidade, mas caro';
  if (barato) return 'Barato, qualidade baixa';
  return 'Evitar';
}

export default function MatrizCustoQualidade() {
  const { usuario, premium } = useContext(AppContext);
  const [m, setM] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (premium) matrizFornecedores(usuario.id).then(setM).catch((e) => setErro(e.message));
  }, [premium]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!premium) {
    return <div style={{ marginTop: '24px' }}><PremiumInline titulo="Matriz Custo × Qualidade" chamada="Veja num gráfico quais fornecedores unem preço baixo e nota alta, e quais custam caro sem entregar qualidade." /></div>;
  }

  const pontos = m ? m.pontos : [];
  const xmax = Math.max(1.5, ...pontos.map((p) => p.indiceCusto + 0.1));
  const x = (v) => PL + ((v - XMIN) / (xmax - XMIN)) * (W - PL - PR);
  const y = (n) => PT + ((6 - n) / 5.5) * (H - PT - PB);
  const xl = x(LIM_CUSTO), yl = y(LIM_NOTA - 0.5);

  return (
    <div className="card" style={{ marginTop: '24px' }}>
      <div className="card-header"><h2 className="card-title">Matriz Custo × Qualidade</h2><Icon name="target" /></div>
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {m && pontos.length === 0 && <p className="cl-vazio">Ainda não há o que comparar. Avalie os fornecedores com estrelas e cadastre o mesmo produto no catálogo de pelo menos dois deles (ou registre compras) para comparar o preço.</p>}
      {pontos.length > 0 && (
        <>
          <svg className="mx-grafico" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Matriz com ${pontos.length} fornecedor(es): ${pontos.map((p) => `${p.nome}, ${p.avaliacao} estrelas, custo ${p.indiceCusto.toFixed(2)}`).join('; ')}`}>
            <rect x={PL} y={PT} width={xl - PL} height={yl - PT} className="mx-q mx-q-bom" />
            <rect x={xl} y={PT} width={W - PR - xl} height={yl - PT} className="mx-q" />
            <rect x={PL} y={yl} width={xl - PL} height={H - PB - yl} className="mx-q" />
            <rect x={xl} y={yl} width={W - PR - xl} height={H - PB - yl} className="mx-q mx-q-ruim" />
            <text x={PL + 8} y={PT + 16} className="mx-rot">Melhor escolha</text>
            <text x={W - PR - 8} y={PT + 16} textAnchor="end" className="mx-rot">Qualidade, mas caro</text>
            <text x={PL + 8} y={H - PB - 8} className="mx-rot">Barato, qualidade baixa</text>
            <text x={W - PR - 8} y={H - PB - 8} textAnchor="end" className="mx-rot">Evitar</text>
            {[1, 2, 3, 4, 5].map((n) => <text key={n} x={PL - 8} y={y(n) + 4} textAnchor="end" className="cx-eixo">{n}★</text>)}
            {[1, (1 + xmax) / 2, xmax].map((v) => <text key={v} x={x(v)} y={H - PB + 18} textAnchor="middle" className="cx-eixo">{v.toFixed(2).replace('.', ',')}x</text>)}
            <text x={(PL + W - PR) / 2} y={H - 6} textAnchor="middle" className="cx-eixo">Custo: 1,00x = o mais barato → mais caro</text>
            {pontos.map((p) => (
              <g key={p.id}>
                <circle cx={x(p.indiceCusto)} cy={y(p.avaliacao)} r="8" className="mx-ponto"><title>{`${p.nome}: ${p.avaliacao}★, custo ${p.indiceCusto.toFixed(2)}x`}</title></circle>
                <text x={x(p.indiceCusto)} y={y(p.avaliacao) + 24} textAnchor="middle" className="mx-nome">{p.nome.length > 18 ? `${p.nome.slice(0, 17)}…` : p.nome}</text>
              </g>
            ))}
          </svg>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Fornecedor</th><th>Nota</th><th>Custo</th><th>Produtos comparados</th><th>Leitura</th></tr></thead>
              <tbody>
                {[...pontos].sort((a, b) => b.avaliacao - a.avaliacao || a.indiceCusto - b.indiceCusto).map((p) => (
                  <tr key={p.id}><td><strong>{p.nome}</strong></td><td>{p.avaliacao}★</td><td>{p.indiceCusto.toFixed(2).replace('.', ',')}x</td><td>{p.produtosComparados}</td><td>{leitura(p)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {m && m.semDados.length > 0 && (
        <p className="fo-nota">Fora da matriz: {m.semDados.map((s) => `${s.nome} (${s.motivo.replace(/\.$/, '').toLowerCase()})`).join('; ')}.</p>
      )}
      <p className="fo-nota">Custo = quanto o fornecedor cobra em relação ao mais barato, nos produtos que ao menos dois vendem (catálogo, ou o último valor realmente pago). Qualidade = a nota em estrelas que você deu.</p>
    </div>
  );
}
