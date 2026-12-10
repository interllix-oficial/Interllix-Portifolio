import { useContext, useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { AppContext } from '../../contexto.js';
import { fluxoCaixa } from '../../api.js';
import { dataBr, moeda } from '../../cliente/util.js';

const W = 640, H = 240, PL = 64, PR = 16, PT = 16, PB = 32;

// Linha do saldo projetado (hoje + fim de cada semana), com a linha do zero em destaque.
function Grafico({ fluxo }) {
  const pontos = [{ rotulo: 'Hoje', saldo: Number(fluxo.saldoAtual) }, ...fluxo.semanas.map((s, i) => ({ rotulo: `S${i + 1}`, saldo: Number(s.saldo) }))];
  const valores = pontos.map((p) => p.saldo).concat(0);
  let min = Math.min(...valores), max = Math.max(...valores);
  if (max === min) { max += 1; min -= 1; }
  const folga = (max - min) * 0.1;
  min -= folga; max += folga;
  const x = (i) => PL + (i * (W - PL - PR)) / Math.max(1, pontos.length - 1);
  const y = (v) => PT + ((max - v) * (H - PT - PB)) / (max - min);
  const linha = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.saldo).toFixed(1)}`).join(' ');
  const area = `${linha} L${x(pontos.length - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
  const marcas = [min + folga, 0, max - folga].filter((v, i, a) => a.indexOf(v) === i);
  const resumo = `Saldo projetado: hoje ${moeda(pontos[0].saldo)}, em ${fluxo.dias} dias ${moeda(pontos[pontos.length - 1].saldo)}.`;
  return (
    <svg className="cx-grafico" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={resumo}>
      <defs>
        <linearGradient id="cx-grad" x1="0" x2="1"><stop offset="0%" stopColor="#7c3aed" /><stop offset="100%" stopColor="#ec4899" /></linearGradient>
        <linearGradient id="cx-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7c3aed" stopOpacity=".25" /><stop offset="100%" stopColor="#ec4899" stopOpacity=".03" /></linearGradient>
      </defs>
      {marcas.map((v) => (
        <g key={v}>
          <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} className={v === 0 ? 'cx-zero' : 'cx-grade'} />
          <text x={PL - 8} y={y(v) + 4} textAnchor="end" className="cx-eixo">{Math.round(v).toLocaleString('pt-BR')}</text>
        </g>
      ))}
      <path d={area} fill="url(#cx-area)" />
      <path d={linha} fill="none" stroke="url(#cx-grad)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {pontos.map((p, i) => (
        <g key={p.rotulo}>
          <circle cx={x(i)} cy={y(p.saldo)} r="5" className={p.saldo < 0 ? 'cx-ponto neg' : 'cx-ponto'}><title>{`${p.rotulo}: ${moeda(p.saldo)}`}</title></circle>
          <text x={x(i)} y={H - 10} textAnchor="middle" className="cx-eixo">{p.rotulo}</text>
        </g>
      ))}
    </svg>
  );
}

export default function ProjecaoCaixa() {
  const { usuario } = useContext(AppContext);
  const [dias, setDias] = useState(30);
  const [fluxo, setFluxo] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setFluxo(null); setErro('');
    fluxoCaixa(usuario.id, dias).then(setFluxo).catch((e) => setErro(e.message));
  }, [dias]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="cx-periodo" role="group" aria-label="Período da projeção">
        {[30, 60, 90].map((d) => <button key={d} className={`adm-tab ${dias === d ? 'on' : ''}`} onClick={() => setDias(d)}>{d} dias</button>)}
      </div>
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {fluxo && (
        <>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <div className="stat-card"><div className="stat-icon purple"><Icon name="wallet" size={24} /></div><p className="stat-label">Saldo atual</p><p className="stat-value">{moeda(fluxo.saldoAtual)}</p></div>
            <div className="stat-card"><div className="stat-icon blue"><Icon name="trending-up" size={24} /></div><p className="stat-label">Entradas previstas</p><p className="stat-value cx-pos">{moeda(fluxo.entradasPrevistas)}</p></div>
            <div className="stat-card"><div className="stat-icon pink"><Icon name="arrow-right" size={24} /></div><p className="stat-label">Saídas previstas</p><p className="stat-value cx-neg">{moeda(fluxo.saidasPrevistas)}</p></div>
            <div className="stat-card"><div className="stat-icon purple"><Icon name="dollar-sign" size={24} /></div><p className="stat-label">Saldo em {fluxo.dias} dias</p><p className={`stat-value ${Number(fluxo.saldoFinal) < 0 ? 'cx-neg' : ''}`}>{moeda(fluxo.saldoFinal)}</p></div>
          </div>

          {fluxo.alerta && (
            <div className="auth-msg auth-msg-erro" role="alert">
              <strong><Icon name="alert-triangle" size={16} /> Atenção:</strong> o caixa pode ficar negativo em {moeda(fluxo.menorSaldo)} ({fluxo.semanaMenorSaldo}). Antecipe recebimentos ou adie saídas.
            </div>
          )}

          <div className="card" style={{ marginBottom: '24px' }}>
            <div className="card-header"><h2 className="card-title">Saldo projetado</h2><Icon name="bar-chart-3" /></div>
            <Grafico fluxo={fluxo} />
            <p className="fo-nota">Saldo atual = entradas e saídas realizadas, menos as compras registradas em Fornecedores ({moeda(fluxo.totalCompras)}). A linha parte de hoje e soma o que está previsto semana a semana.</p>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="card-title">Semana a semana</h2><Icon name="calendar" /></div>
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>Semana</th><th>Período</th><th>Entradas</th><th>Saídas</th><th>Saldo no fim</th></tr></thead>
                <tbody>
                  {fluxo.semanas.map((s, i) => (
                    <tr key={s.inicio}>
                      <td>S{i + 1}</td><td>{dataBr(s.inicio)} a {dataBr(s.fim)}</td>
                      <td className="cx-pos">{moeda(s.entradas)}</td><td className="cx-neg">{moeda(s.saidas)}</td>
                      <td><strong className={Number(s.saldo) < 0 ? 'cx-neg' : ''}>{moeda(s.saldo)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
