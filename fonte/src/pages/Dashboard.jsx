import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import Grafico from '../components/Grafico.jsx';
import { painelResumo } from '../api.js';
import { num, rotuloMes, soTemValor } from '../utils/painel.js';
import { dataBr } from '../cliente/util.js';
import useAfiliados, { comissaoDe, iniciais, moeda } from '../hooks/useAfiliados.js';

const CORES_EVENTO = ['purple', 'blue', 'pink'];

export default function Dashboard() {
  const { lista } = useAfiliados();
  const { premium, abrirPlanos, usuario } = useContext(AppContext);
  const [resumo, setResumo] = useState(null);
  const [erro, setErro] = useState('');
  // os 5 afiliados com mais vendas (empate: mais recente primeiro)
  const topAfiliados = [...(lista || [])].sort((a, b) => Number(b.totalVendas) - Number(a.totalVendas)).slice(0, 5);

  useEffect(() => {
    painelResumo(usuario.id).then(setResumo).catch((e) => setErro(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const v = (x) => (resumo ? String(x) : '—');
  const delta = resumo ? resumo.agendamentosHoje - resumo.agendamentosOntem : 0;
  const cartoes = [
    { label: 'Influenciadores no diretório', value: v(resumo && resumo.influenciadores), icon: 'users', color: 'purple' },
    { label: 'Afiliados cadastrados', value: v(resumo && resumo.afiliados), icon: 'target', color: 'blue' },
    { label: 'Campanhas ativas', value: v(resumo && resumo.campanhasAtivas), icon: 'trending-up', color: 'pink' },
    { label: 'Agendamentos hoje', value: v(resumo && resumo.agendamentosHoje), icon: 'calendar', color: 'cyan',
      change: resumo ? (delta === 0 ? 'igual a ontem' : `${delta > 0 ? '+' : ''}${delta} vs ontem`) : null, positive: delta >= 0 },
  ];

  const meses = resumo ? resumo.meses : [];
  const labels = meses.map((m) => rotuloMes(m.mes));
  const vendas = { labels, moeda: true, series: [
    { label: 'Vendas no caixa', data: meses.map((m) => num(m.caixa)), cor: '#7c3aed' },
    { label: 'Vendas por afiliados', data: meses.map((m) => num(m.afiliados)), cor: '#ec4899' },
  ] };
  const reservas = { labels, label: 'Reservas', data: meses.map((m) => num(m.reservas)), cor: '#7c3aed' };
  const temVendas = resumo && soTemValor([...vendas.series[0].data, ...vendas.series[1].data]);
  const temReservas = resumo && soTemValor(reservas.data);

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Visão Geral</h1>
        <p className="page-subtitle">Acompanhe suas métricas e performance com os seus dados reais</p>
      </div>
      <div className="page-content">
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        <div className="stats-grid">
          {cartoes.map((s) => (
            <div className="stat-card" key={s.label}>
              <div className={`stat-icon ${s.color}`}><Icon name={s.icon} size={24} /></div>
              <p className="stat-label">{s.label}</p>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '8px' }}>
                <p className="stat-value" style={{ marginBottom: 0 }}>{s.value}</p>
                {s.change && <span className={`stat-change ${s.positive ? 'positive' : 'negative'}`}>{s.change}</span>}
              </div>
            </div>
          ))}
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header"><h2 className="card-title">Performance de Vendas (6 meses)</h2></div>
            {resumo && !temVendas
              ? <p className="cl-vazio">Ainda não há vendas. Elas aparecem aqui quando você lança vendas no Fluxo de Caixa (categoria Vendas) ou quando afiliados vendem seus produtos.</p>
              : <div className="chart-container"><Grafico id="dashVendas" tipo="linha" dados={vendas} descricao="Vendas dos últimos 6 meses" /></div>}
          </div>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Próximos Eventos</h2>
              <Icon name="calendar" />
            </div>
            <div className="events-list">
              {resumo && resumo.eventos.length === 0 && <p className="cl-vazio">Nenhum compromisso futuro. Crie um na Agenda.</p>}
              {(resumo ? resumo.eventos : []).map((e, i) => (
                <div className="event-item" key={`${e.data}-${e.hora}-${e.titulo}`}>
                  <div className={`event-indicator ${CORES_EVENTO[i % CORES_EVENTO.length]}`}></div>
                  <div>
                    <p className="event-time">{dataBr(e.data)} às {e.hora}{e.local ? ` - ${e.local}` : ''}</p>
                    <p className="event-title">{e.titulo}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid-2-eq">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Top Afiliados</h2>
              <Icon name="award" />
            </div>
            {!premium && (
              <div className="premium-mini">
                <Icon name="lock" size={22} />
                <p>A Gestão de Afiliados é um recurso Premium.</p>
                <button className="btn btn-primary" style={{ width: 'auto', padding: '8px 16px' }} onClick={abrirPlanos}>Liberar com o Premium</button>
              </div>
            )}
            {premium && lista !== null && topAfiliados.length === 0 && (
              <p style={{ color: 'var(--color-text-muted)' }}>Nenhum afiliado cadastrado ainda.</p>
            )}
            {topAfiliados.map((a) => (
              <div className="affiliate-card" key={a.id}>
                <div className="affiliate-avatar">{iniciais(a.nome)}</div>
                <div className="affiliate-info">
                  <p className="affiliate-name">{a.nome}</p>
                  <p className="affiliate-sales">Vendas: {moeda(a.totalVendas)}</p>
                </div>
                <div className="affiliate-stats">
                  <p className="affiliate-commission">{moeda(comissaoDe(a))}</p>
                  <p className="affiliate-conversion">{a.nivel}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="card">
            <div className="card-header"><h2 className="card-title">Reservas por mês</h2></div>
            {resumo && !temReservas
              ? <p className="cl-vazio">Nenhuma reserva ainda. Quando seus clientes agendarem pelo portal, o histórico aparece aqui.</p>
              : <div className="chart-container"><Grafico id="dashReservas" tipo="barra" dados={reservas} descricao="Reservas dos últimos 6 meses" /></div>}
          </div>
        </div>
      </div>
    </>
  );
}
