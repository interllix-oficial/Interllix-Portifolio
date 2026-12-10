import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { obterKpis } from '../api.js';
import { moeda } from '../cliente/util.js';

const semDado = (v) => (v === null || v === undefined ? '—' : moeda(v));

// Leitura em palavras simples da razão LTV:CAC (regra de bolso do mercado: 3 ou mais é saudável)
function leitura(k) {
  if (k.ltvCac === null || k.ltvCac === undefined) return null;
  const r = Number(k.ltvCac);
  if (r >= 3) return { tom: 'ok', texto: `Cada cliente devolve ${r.toFixed(1).replace('.', ',')}x o que custou para conquistar: saudável (a regra de bolso é 3x ou mais).` };
  if (r >= 1) return { tom: 'aviso', texto: `Cada cliente devolve ${r.toFixed(1).replace('.', ',')}x o que custou: dá lucro, mas o ideal é 3x ou mais. Veja se dá para gastar menos em marketing ou vender mais por cliente.` };
  return { tom: 'erro', texto: `Cada cliente devolve só ${r.toFixed(1).replace('.', ',')}x o que custou para conquistar: está saindo mais dinheiro do que entra por cliente.` };
}

export default function Kpis() {
  const { usuario } = useContext(AppContext);
  const [dias, setDias] = useState(90);
  const [k, setK] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setK(null); setErro('');
    obterKpis(usuario.id, dias).then(setK).catch((e) => setErro(e.message));
  }, [dias]); // eslint-disable-line react-hooks/exhaustive-deps

  const l = k ? leitura(k) : null;
  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Painel de KPIs</h1>
        <p className="page-subtitle">Quanto custa conquistar um cliente (CAC) e quanto ele vale ao longo do tempo (LTV)</p>
      </div>
      <div className="page-content">
        <div className="cx-periodo" role="group" aria-label="Período">
          {[30, 90, 180, 365].map((d) => <button key={d} className={`adm-tab ${dias === d ? 'on' : ''}`} onClick={() => setDias(d)}>{d === 365 ? '1 ano' : `${d} dias`}</button>)}
        </div>
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {k && (
          <>
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
              <div className="stat-card"><div className="stat-icon purple"><Icon name="users" size={24} /></div><p className="stat-label">CAC (custo por cliente novo)</p><p className="stat-value">{semDado(k.cac)}</p></div>
              <div className="stat-card"><div className="stat-icon pink"><Icon name="award" size={24} /></div><p className="stat-label">LTV (valor de cada cliente)</p><p className="stat-value">{semDado(k.ltv)}</p></div>
              <div className="stat-card"><div className="stat-icon blue"><Icon name="activity" size={24} /></div><p className="stat-label">LTV ÷ CAC</p><p className="stat-value">{k.ltvCac === null ? '—' : `${Number(k.ltvCac).toFixed(1).replace('.', ',')}x`}</p></div>
              <div className="stat-card"><div className="stat-icon purple"><Icon name="dollar-sign" size={24} /></div><p className="stat-label">Ticket médio</p><p className="stat-value">{semDado(k.ticketMedio)}</p></div>
            </div>

            {l && <div className={`auth-msg ${l.tom === 'ok' ? 'auth-msg-ok' : 'auth-msg-erro'}`} role="status">{l.texto}</div>}
            {!l && <div className="auth-msg auth-msg-erro" role="status">Faltam dados para calcular: é preciso ter clientes novos no período, investimento em marketing e vendas lançadas no Fluxo de Caixa.</div>}

            <div className="card">
              <div className="card-header"><h2 className="card-title">De onde vêm os números ({k.dias === 365 ? 'último ano' : `últimos ${k.dias} dias`})</h2><Icon name="bar-chart-3" /></div>
              <div style={{ overflowX: 'auto' }}>
                <table className="table">
                  <thead><tr><th>Indicador</th><th>Valor</th><th>Como é calculado</th></tr></thead>
                  <tbody>
                    <tr><td>Receita de vendas</td><td>{moeda(k.receita)}</td><td>Entradas realizadas da categoria "Vendas" no Fluxo de Caixa ({k.vendas} venda{k.vendas === 1 ? '' : 's'})</td></tr>
                    <tr><td>Investimento em marketing</td><td>{moeda(k.investimento)}</td><td>Saídas da categoria "Marketing" + investimento das campanhas de Co-marketing iniciadas no período</td></tr>
                    <tr><td>Clientes novos</td><td>{k.novosClientes}</td><td>Clientes cuja primeira reserva (não cancelada) com você caiu no período</td></tr>
                    <tr><td>Clientes ativos</td><td>{k.clientesAtivos}</td><td>Clientes com reserva no período (de {k.clientesTotal} no total)</td></tr>
                    <tr><td>CAC</td><td>{semDado(k.cac)}</td><td>Investimento ÷ clientes novos</td></tr>
                    <tr><td>LTV</td><td>{semDado(k.ltv)}</td><td>Receita de vendas de todo o histórico ({moeda(k.receitaTotal)}) ÷ clientes ({k.clientesTotal})</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="fo-nota">O LTV aqui é o valor já observado por cliente, sem prever o futuro. Quanto mais vendas e gastos de marketing você lançar no Fluxo de Caixa, mais fiel fica o painel.</p>
            </div>
          </>
        )}
      </div>
    </>
  );
}
