import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Grafico from '../components/Grafico.jsx';
import { adminMapaCalor, adminMetricas } from '../api.js';

const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const pct = (v) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')}%`);

function MapaDeCalor({ mapa }) {
  if (!mapa) return null;
  if (mapa.eventos === 0) return <p className="adm-vazio">Ainda não há atividade registrada nesse período.</p>;
  // horário de pico: a célula mais usada
  let pico = { d: 0, h: 0, v: -1 };
  mapa.matriz.forEach((linha, d) => linha.forEach((v, h) => { if (v > pico.v) pico = { d, h, v }; }));
  return (
    <>
      <p className="hm-pico">Pico de uso: <strong>{DIAS[pico.d]} às {String(pico.h).padStart(2, '0')}h</strong> ({pico.v} ações) · {mapa.eventos} ações no período</p>
      <div className="hm-wrap" role="table" aria-label="Mapa de calor de uso por dia da semana e hora">
        <div className="hm-linha hm-horas" role="row"><span className="hm-dia" />{Array.from({ length: 24 }, (_, h) => <span key={h} className="hm-h" role="columnheader">{h % 3 === 0 ? h : ''}</span>)}</div>
        {mapa.matriz.map((linha, d) => (
          <div className="hm-linha" role="row" key={d}>
            <span className="hm-dia" role="rowheader">{DIAS[d]}</span>
            {linha.map((v, h) => (
              <span key={h} role="cell" className="hm-cel" aria-label={`${DIAS[d]} ${h}h: ${v} ações`} title={`${DIAS[d]} ${String(h).padStart(2, '0')}h: ${v} ações`}
                style={{ background: v === 0 ? 'var(--color-border)' : `rgba(124, 58, 237, ${0.18 + 0.82 * (v / mapa.max)})` }} />
            ))}
          </div>
        ))}
      </div>
      <div className="hm-legenda"><span>menos</span><i style={{ background: 'rgba(124,58,237,.2)' }} /><i style={{ background: 'rgba(124,58,237,.5)' }} /><i style={{ background: 'rgba(124,58,237,.8)' }} /><i style={{ background: '#7c3aed' }} /><span>mais</span></div>
    </>
  );
}

export default function AdminMetricas({ token }) {
  const [m, setM] = useState(null);
  const [mapa, setMapa] = useState(null);
  const [dias, setDias] = useState(30);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => {
    adminMetricas(token).then(setM).catch((e) => setErro(e.message));
  }, [token]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { adminMapaCalor(token, dias).then(setMapa).catch((e) => setErro(e.message)); }, [token, dias]);

  if (erro) return <p className="adm-erro">{erro}</p>;
  if (!m) return <p className="adm-vazio">Carregando métricas...</p>;
  const nps = m.nps;
  const cartoes = [
    ['Usuários ativos hoje (DAU)', m.dau, 'users', 'purple', 'quem fez alguma ação hoje'],
    ['Usuários ativos em 30 dias (MAU)', m.mau, 'activity', 'blue', `engajamento DAU/MAU: ${pct(m.stickiness)}`],
    ['Receita recorrente (MRR)', brl(m.mrr), 'dollar-sign', 'green', `${m.premiumMensal} mensal · ${m.premiumAnual} anual · ARR ${brl(m.arr)}`],
    ['Churn (30 dias)', pct(m.churn30d), 'trending-up', 'pink', `${m.cancelamentos30d} cancelamento(s) · ${m.novosPremium30d} nova(s) assinatura(s)`],
    ['NPS (90 dias)', nps.nps === null ? '—' : nps.nps, 'sparkles', 'cyan', nps.respostas ? `${nps.respostas} resposta(s): ${nps.promotores} promotores, ${nps.neutros} neutros, ${nps.detratores} detratores` : 'sem respostas ainda'],
    ['Chamados abertos', m.ticketsAbertos, 'message-circle', 'blue', 'aguardando resposta'],
    ['Take rate (30 dias)', brl(m.takeRate30d), 'landmark', 'green', `${String(m.takeRatePct).replace('.', ',')}% sobre ${brl(m.gmvAfiliados30d)} vendidos por afiliados`],
  ];
  return (
    <>
      <div className="adm-cards">
        {cartoes.map(([l, n, ic, cor, sub]) => (
          <div className="adm-card" key={l}>
            <div className={`adm-ico ${cor}`}><Icon name={ic} size={22} /></div>
            <div><div className="n">{n}</div><div className="l">{l}</div><small className="adm-sub">{sub}</small></div>
          </div>
        ))}
      </div>
      <div className="adm-box">
        <h3>Usuários ativos por dia (últimos 30 dias)</h3>
        <div className="chart-container" style={{ height: 260 }}>
          <Grafico id="admDau" tipo="linha" descricao="Usuários ativos por dia"
            dados={{ labels: m.serie.map((s) => s.dia.slice(8) + '/' + s.dia.slice(5, 7)), series: [{ label: 'Usuários ativos', data: m.serie.map((s) => s.usuarios), cor: '#7c3aed' }], legenda: false }} />
        </div>
      </div>
      <div className="adm-box" style={{ marginTop: 24 }}>
        <div className="adm-bar">
          <h3 style={{ margin: 0 }}>Mapa de calor de uso</h3>
          {[7, 30, 90].map((d) => <button key={d} className={`adm-tab ${dias === d ? 'on' : ''}`} style={{ padding: '6px 14px' }} onClick={() => setDias(d)}>{d} dias</button>)}
        </div>
        <MapaDeCalor mapa={mapa} />
      </div>
      <p className="adm-vazio">DAU/MAU e o mapa de calor contam as ações registradas nas Movimentações (login e uso dos recursos), sem o administrador.</p>
    </>
  );
}
