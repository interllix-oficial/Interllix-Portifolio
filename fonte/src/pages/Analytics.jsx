import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Grafico from '../components/Grafico.jsx';
import { AppContext } from '../contexto.js';
import { painelAnalytics } from '../api.js';
import { abreviar, moedaBr, num, rotuloMes, soTemValor } from '../utils/painel.js';

const CORES = { caixa: '#7c3aed', afiliados: '#ec4899' };

export default function Analytics() {
  const { usuario } = useContext(AppContext);
  const [meses, setMeses] = useState(12);
  const [a, setA] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setA(null); setErro('');
    painelAnalytics(usuario.id, meses).then(setA).catch((e) => setErro(e.message));
  }, [meses]); // eslint-disable-line react-hooks/exhaustive-deps

  const serie = a ? a.serie : [];
  const labels = serie.map((m) => rotuloMes(m.mes));
  const desempenho = { labels, moeda: true, series: [
    { label: 'Vendas no caixa', data: serie.map((m) => num(m.caixa)), cor: CORES.caixa },
    { label: 'Vendas por afiliados', data: serie.map((m) => num(m.afiliados)), cor: CORES.afiliados },
  ] };
  const canais = a ? [
    { canal: 'Vendas diretas (caixa)', valor: num(a.receitaCaixa), cor: CORES.caixa },
    { canal: 'Vendas por afiliados', valor: num(a.receitaAfiliados), cor: CORES.afiliados },
  ] : [];
  const totalCanais = canais.reduce((s, c) => s + c.valor, 0);
  const pizza = { labels: canais.map((c) => c.canal), valores: canais.map((c) => c.valor), cores: canais.map((c) => c.cor) };
  const crescimento = { labels, moeda: false, legenda: false, series: [{ label: 'Afiliados com link', data: serie.map((m) => num(m.afiliadosAcumulados)), cor: '#ec4899' }] };
  const vendasAf = { labels, label: 'Vendas por afiliados', data: serie.map((m) => num(m.vendasAfiliados)), cor: '#06b6d4' };

  const cartoes = a ? [
    { label: 'Vendas no caixa', value: moedaBr(a.receitaCaixa), icon: 'dollar-sign', color: 'purple' },
    { label: 'Vendas por afiliados', value: moedaBr(a.receitaAfiliados), icon: 'target', color: 'pink' },
    { label: 'Cliques nos links de afiliados', value: abreviar(a.cliques), icon: 'users', color: 'blue' },
    { label: 'Conversão dos links', value: a.conversao === null ? '—' : `${String(a.conversao).replace('.', ',')}%`, icon: 'trending-up', color: 'cyan' },
  ] : [];

  const camps = a ? a.campanhas : [];
  const comConversao = camps.filter((c) => c.conversao !== null && c.conversao !== undefined);
  const melhor = comConversao.length ? comConversao.reduce((m, c) => (c.conversao > m.conversao ? c : m)) : null;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Analytics &amp; Métricas</h1>
        <p className="page-subtitle">Visão completa do desempenho do seu negócio, com os seus dados reais</p>
      </div>
      <div className="page-content">
        <div className="cx-periodo" role="group" aria-label="Período">
          {[6, 12].map((m) => <button key={m} className={`adm-tab ${meses === m ? 'on' : ''}`} onClick={() => setMeses(m)}>{m} meses</button>)}
        </div>
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {a && (
          <>
            <div className="stats-grid">
              {cartoes.map((m) => (
                <div className="stat-card" key={m.label}>
                  <div className={`stat-icon ${m.color}`}><Icon name={m.icon} size={24} /></div>
                  <p className="stat-label">{m.label}</p>
                  <p className="stat-value" style={{ marginBottom: 0 }}>{m.value}</p>
                </div>
              ))}
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-header"><h2 className="card-title">Performance Geral ({a.meses} meses)</h2></div>
                {soTemValor([...desempenho.series[0].data, ...desempenho.series[1].data])
                  ? <div className="chart-container"><Grafico id="anPerformance" tipo="linha" dados={desempenho} descricao="Vendas por mês" /></div>
                  : <p className="cl-vazio">Sem vendas no período. Lance vendas no Fluxo de Caixa (categoria Vendas) para ver a evolução.</p>}
              </div>
              <div className="card">
                <div className="card-header"><h2 className="card-title">Origem das Vendas</h2></div>
                {totalCanais > 0 ? (
                  <>
                    <div className="chart-container" style={{ height: '220px' }}><Grafico id="anCanais" tipo="pizza" dados={pizza} descricao="Origem das vendas" /></div>
                    <div className="channel-legend">
                      {canais.map((c) => (
                        <div className="channel-legend-item" key={c.canal}>
                          <div className="channel-legend-left"><div className="channel-dot" style={{ background: c.cor }}></div>{c.canal}</div>
                          <strong>{Math.round((c.valor / totalCanais) * 100)}%</strong>
                        </div>
                      ))}
                    </div>
                  </>
                ) : <p className="cl-vazio">Sem vendas no período para dividir por origem.</p>}
              </div>
            </div>

            <div className="grid-2-eq">
              <div className="card">
                <div className="card-header"><h2 className="card-title">Crescimento de Afiliados</h2></div>
                {a.afiliadosAtivos > 0
                  ? <div className="chart-container"><Grafico id="anCrescimento" tipo="linha" dados={crescimento} descricao="Afiliados com link, acumulado por mês" /></div>
                  : <p className="cl-vazio">Nenhum afiliado criou link para os seus produtos ainda.</p>}
              </div>
              <div className="card">
                <div className="card-header"><h2 className="card-title">Vendas por Afiliados (quantidade)</h2></div>
                {soTemValor(vendasAf.data)
                  ? <div className="chart-container"><Grafico id="anVendasAf" tipo="barra" dados={vendasAf} descricao="Vendas por afiliados por mês" /></div>
                  : <p className="cl-vazio">Nenhuma venda por afiliados no período.</p>}
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h2 className="card-title">Campanhas de Co-marketing</h2></div>
              {camps.length === 0 && <p className="cl-vazio">Nenhuma campanha criada ainda. Crie em Co-marketing para acompanhar investimento, alcance e conversão aqui.</p>}
              {camps.map((c) => (
                <div className="roi-card" key={`${c.nome}-${c.inicio}`}>
                  <div className="roi-header">
                    <p className="roi-title">{c.nome}</p>
                    <span className="roi-badge">{c.status}</span>
                  </div>
                  <div className="roi-metrics">
                    <div className="roi-metric"><p className="roi-metric-label">Investimento</p><p className="roi-metric-value" style={{ color: '#ef4444' }}>{c.investimento == null ? '—' : moedaBr(c.investimento)}</p></div>
                    <div className="roi-metric"><p className="roi-metric-label">Alcance</p><p className="roi-metric-value" style={{ color: '#3b82f6' }}>{c.alcance == null ? '—' : abreviar(c.alcance)}</p></div>
                    <div className="roi-metric"><p className="roi-metric-label">Conversão</p><p className="roi-metric-value" style={{ color: '#10b981' }}>{c.conversao == null ? '—' : `${String(c.conversao).replace('.', ',')}%`}</p></div>
                  </div>
                  <div className="roi-bar-track"><div className="roi-bar-fill" style={{ width: `${Math.min(num(c.conversao) * 5, 100)}%` }}></div></div>
                </div>
              ))}
              {camps.length > 0 && (
                <div className="insight-box" style={{ marginTop: '8px' }}>
                  <h4>Análise de Performance</h4>
                  <p><strong>Investimento total:</strong> {moedaBr(a.investimento)} em {camps.length} campanha(s)</p>
                  <p><strong>Alcance total:</strong> {abreviar(a.alcance)} pessoas</p>
                  <p><strong>Melhor conversão:</strong> {melhor ? `${melhor.nome}, com ${String(melhor.conversao).replace('.', ',')}%` : 'ainda sem conversão registrada'}</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
