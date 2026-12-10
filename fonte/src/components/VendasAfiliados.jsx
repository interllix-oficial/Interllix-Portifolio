import { useContext, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';
import { listarVendasAfiliados, pagarComissao } from '../api.js';
import { classeComissao, dataHora, moeda, pct } from '../afiliado/util.js';

// Lado do MEI: vendas que afiliados fizeram pelos links dos seus produtos, com o repasse da comissão.
export default function VendasAfiliados() {
  const { usuario } = useContext(AppContext);
  const [vendas, setVendas] = useState(null);
  const [erro, setErro] = useState('');

  const carregar = () => listarVendasAfiliados(usuario.id).then((v) => { setVendas(v); setErro(''); }).catch((e) => { setErro(e.message); setVendas([]); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function pagar(v) {
    if (!window.confirm(`Confirmar o repasse de ${moeda(v.comissao)} a ${v.afiliado}?`)) return;
    try { await pagarComissao(v.id, usuario.id); await carregar(); } catch (e) { setErro(e.message); }
  }

  const devendo = (vendas || []).filter((v) => v.status !== 'Paga').reduce((t, v) => t + Number(v.comissao), 0);

  return (
    <div className="card" style={{ marginBottom: '24px' }}>
      <div className="card-header"><h2 className="card-title">Vendas por afiliados</h2><Icon name="dollar-sign" /></div>
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {vendas !== null && vendas.length === 0 && !erro && <p className="cl-vazio">Nenhuma venda por afiliados ainda. Os afiliados divulgam os produtos da sua Vitrine.</p>}
      {vendas !== null && vendas.length > 0 && (
        <>
          <p className="cl-nota" style={{ marginTop: 0 }}>Comissões a repassar: <strong>{moeda(devendo)}</strong></p>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Data</th><th>Afiliado</th><th>Produto</th><th>Comprador</th><th>Valor</th><th>Comissão</th><th>Taxa Interllix</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {vendas.map((v) => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dataHora(v.data)}</td>
                    <td>{v.afiliado}</td>
                    <td>{v.produto}</td>
                    <td>{v.comprador}<div className="af-sub">{v.telefone}</div></td>
                    <td>{moeda(v.valor)}</td>
                    <td>{moeda(v.comissao)} <span className="af-sub">({pct(v.percentual)})</span></td>
                    <td>{v.taxaPlataforma ? <>{moeda(v.taxaPlataforma)} <span className="af-sub">({pct(v.taxaPlataformaPct)})</span></> : '-'}</td>
                    <td><span className={`status-badge ${classeComissao[v.status] || ''}`}>{v.status}</span></td>
                    <td>{v.status !== 'Paga' && <button className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} onClick={() => pagar(v)}>Marcar como paga</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
