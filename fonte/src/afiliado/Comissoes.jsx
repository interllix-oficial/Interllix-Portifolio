import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { afResumo, afVendas } from '../api.js';
import { classeComissao, dataHora, moeda, pct } from './util.js';

const NIVEIS = [
  ['Bronze', '5%', 'a partir de R$ 0'],
  ['Prata', '7,5%', 'a partir de R$ 1.000 vendidos'],
  ['Ouro', '10%', 'a partir de R$ 5.000 vendidos'],
  ['Diamante', '12,5%', 'a partir de R$ 15.000 vendidos'],
];

// Sistema de Comissionamento: cada venda pelo link já entra com a comissão calculada pelo seu nível.
export default function Comissoes() {
  const { usuario } = useContext(AppContext);
  const [r, setR] = useState(null);
  const [vendas, setVendas] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([afResumo(usuario.id), afVendas(usuario.id)])
      .then(([resumo, v]) => { setR(resumo); setVendas(v); })
      .catch((e) => { setErro(e.message); setVendas([]); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Comissões</h1>
        <p className="page-subtitle">Rastreadas automaticamente a cada venda feita pelos seus links</p>
      </div>
      <div className="page-content">
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {r && (
          <>
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <div className="stat-card"><div className="stat-icon purple"><Icon name="dollar-sign" size={24} /></div><p className="stat-label">Comissão total</p><p className="stat-value">{moeda(r.comissaoTotal)}</p></div>
              <div className="stat-card"><div className="stat-icon pink"><Icon name="clock" size={24} /></div><p className="stat-label">A receber</p><p className="stat-value">{moeda(r.aPagar)}</p></div>
              <div className="stat-card"><div className="stat-icon cyan"><Icon name="check" size={24} /></div><p className="stat-label">Já recebida</p><p className="stat-value">{moeda(r.paga)}</p></div>
              <div className="stat-card"><div className="stat-icon blue"><Icon name="award" size={24} /></div><p className="stat-label">Seu nível</p><p className="stat-value">{r.nivel}</p><span className="stat-change positive">{pct(r.percentual)} por venda</span></div>
            </div>

            <div className="card" style={{ marginBottom: '24px' }}>
              <div className="card-header"><h2 className="card-title">Níveis de comissão</h2></div>
              {r.proximoNivel
                ? <p className="af-prox">Faltam <strong>{moeda(r.faltaParaProximo)}</strong> em vendas para chegar ao nível <strong>{r.proximoNivel}</strong>.</p>
                : <p className="af-prox">Você está no nível mais alto. Parabéns!</p>}
              <div className="af-niveis">
                {NIVEIS.map(([n, taxa, regra]) => (
                  <div key={n} className={`af-nivel ${n === r.nivel ? 'atual' : ''}`}>
                    <strong>{n}</strong><span className="af-taxa">{taxa}</span><small>{regra}</small>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="card">
          <div className="card-header"><h2 className="card-title">Vendas e comissões</h2><Icon name="dollar-sign" /></div>
          {vendas !== null && vendas.length === 0 && !erro && <p className="cl-vazio">Nenhuma venda ainda. Quando alguém comprar pelo seu link, ela aparece aqui.</p>}
          {vendas !== null && vendas.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>Data</th><th>Oferta</th><th>Comprador</th><th>Valor</th><th>Taxa</th><th>Comissão</th><th>Status</th></tr></thead>
                <tbody>
                  {vendas.map((v) => (
                    <tr key={v.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dataHora(v.data)}</td>
                      <td><strong>{v.produto}</strong><div className="af-sub">{v.meiNome}</div></td>
                      <td>{v.comprador}</td>
                      <td>{moeda(v.valor)}</td>
                      <td>{pct(v.percentual)}</td>
                      <td><strong>{moeda(v.comissao)}</strong></td>
                      <td><span className={`status-badge ${classeComissao[v.status] || ''}`}>{v.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="cl-nota">"A pagar" vira "Paga" quando o profissional confirma o repasse da comissão.</p>
        </div>
      </div>
    </>
  );
}
