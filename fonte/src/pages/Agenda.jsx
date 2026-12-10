import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';
import useSessao from '../hooks/useSessao.js';
import { AppContext } from '../contexto.js';
import { criarCompromisso, listarCompromissos } from '../api.js';

const LIMITE_GRATIS = 50; // igual ao backend (PlanoService.LIMITE_AGENDAMENTOS_MES)
const statusClass = { Confirmado: 'confirmado', Pendente: 'pendente' };
const setaStyle = { border: '1px solid var(--color-border)', borderRadius: '8px', padding: '6px', display: 'flex', cursor: 'pointer', background: 'var(--color-background)' };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const pad = (n) => String(n).padStart(2, '0');
const paraIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatarData = (iso) => iso.split('-').reverse().join('/');
const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

const comHorario = (c) => ({ ...c, horario: `${c.inicio} - ${c.fim}` });

function duracao(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h ${pad(m)}m`;
}

const vazio = { titulo: '', data: '', inicio: '09:00', fim: '10:00', local: '', participantes: '' };

function NovoAgendamento({ dataInicial, onSalvar, onFechar }) {
  const [f, setF] = useState({ ...vazio, data: dataInicial });
  const mudar = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const [salvando, setSalvando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (!f.titulo.trim()) { alert('Informe o título do agendamento.'); return; }
    if (!f.data) { alert('Escolha a data.'); return; }
    if (minutos(f.fim) <= minutos(f.inicio)) { alert('O horário de término deve ser depois do início.'); return; }
    setSalvando(true);
    try {
      await onSalvar({ ...f, titulo: f.titulo.trim(), local: f.local.trim() || 'A definir', status: 'Confirmado' });
    } catch (err) { alert(err.message); setSalvando(false); }
  }

  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <form className="fg-modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <div className="fg-modal-head">
          <h2 style={{ fontSize: 'calc(20px * var(--a11y-fs, 1))', fontWeight: 500 }}>Novo Agendamento</h2>
          <button type="button" className="fg-close" onClick={onFechar}><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">
          <div className="fg-stack">
            <div><label className="fg-label">Título</label><input className="fg-input" value={f.titulo} onChange={mudar('titulo')} placeholder="Ex: Reunião com parceiro" /></div>
            <div className="fg-two">
              <div><label className="fg-label">Data</label><input type="date" className="fg-input" value={f.data} onChange={mudar('data')} /></div>
              <div><label className="fg-label">Local</label><input className="fg-input" value={f.local} onChange={mudar('local')} placeholder="Google Meet, Zoom..." /></div>
            </div>
            <div className="fg-two">
              <div><label className="fg-label">Início</label><input type="time" className="fg-input" value={f.inicio} onChange={mudar('inicio')} /></div>
              <div><label className="fg-label">Término</label><input type="time" className="fg-input" value={f.fim} onChange={mudar('fim')} /></div>
            </div>
            <div><label className="fg-label">Participantes</label><input className="fg-input" value={f.participantes} onChange={mudar('participantes')} placeholder="Nomes separados por vírgula" /></div>
          </div>
        </div>
        <div className="fg-modal-foot">
          <button type="button" className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Cancelar</button>
          <button type="submit" disabled={salvando} className="fg-foot-btn" style={{ background: 'var(--g-purple)', opacity: salvando ? 0.6 : 1 }}><Icon name="plus" size={20} /> {salvando ? 'Salvando...' : 'Agendar'}</button>
        </div>
      </form>
    </div>,
    document.body
  );
}

export default function Agenda() {
  const hoje = new Date();
  const hojeIso = paraIso(hoje);
  const [ano, setAno] = useSessao('agendaAno', hoje.getFullYear());
  const [mes, setMes] = useSessao('agendaMes', hoje.getMonth()); // 0-11
  const [selecionado, setSelecionado] = useSessao('agendaDia', hojeIso);
  const { usuario, premium, abrirPlanos } = useContext(AppContext);
  const [agendamentos, setAgendamentos] = useSessao(`compromissos-${usuario.id}`, []);
  const [erro, setErro] = useState('');
  const [modal, setModal] = useState(false);

  useEffect(() => {
    let ativo = true;
    listarCompromissos(usuario.id)
      .then((d) => { if (ativo) { setAgendamentos(d.map(comHorario)); setErro(''); } })
      .catch((e) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [usuario.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ordenar = (a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio);

  function mudarMes(delta) {
    const d = new Date(ano, mes + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth());
  }

  const primeiroDia = new Date(ano, mes, 1);
  const totalDias = new Date(ano, mes + 1, 0).getDate();
  const dias = [];
  for (let i = 0; i < primeiroDia.getDay(); i++) dias.push(null);
  for (let i = 1; i <= totalDias; i++) dias.push(i);

  const diasComEvento = new Set(agendamentos.map((a) => a.data));
  const doDia = agendamentos.filter((a) => a.data === selecionado).sort(ordenar);
  const proximos = agendamentos.filter((a) => a.data > selecionado).sort(ordenar);
  const totalMin = doDia.reduce((t, a) => t + minutos(a.fim) - minutos(a.inicio), 0);

  let proximoTexto = 'Nenhum evento';
  if (selecionado === hojeIso) {
    const agora = hoje.getHours() * 60 + hoje.getMinutes();
    const prox = doDia.find((a) => minutos(a.inicio) > agora);
    if (prox) proximoTexto = `Em ${duracao(minutos(prox.inicio) - agora)}`;
  } else if (doDia.length) {
    proximoTexto = `Às ${doDia[0].inicio}`;
  }

  async function salvar(dados) {
    const novo = comHorario(await criarCompromisso({ ...dados, usuarioId: usuario.id }));
    setAgendamentos([...agendamentos, novo]);
    // leva o calendário para o mês/dia do novo agendamento
    const [a, m] = novo.data.split('-').map(Number);
    setAno(a); setMes(m - 1); setSelecionado(novo.data);
    setModal(false);
  }

  const tituloDia = selecionado === hojeIso ? 'Agendamentos de Hoje' : `Agendamentos de ${formatarData(selecionado)}`;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Agenda Inteligente</h1>
        <p className="page-subtitle">Gerencie seus compromissos e agendamentos online</p>
      </div>
      <div className="page-content">
        {erro && <p style={{ color: '#dc2626', marginBottom: '16px' }}>{erro}</p>}
        {!premium && (() => {
          const usados = agendamentos.filter((a) => a.data.startsWith(`${ano}-${pad(mes + 1)}`)).length;
          const cheio = usados >= LIMITE_GRATIS;
          return (
            <p className={`limite-plano ${cheio ? 'cheio' : ''}`}>
              Plano Gratuito: {usados}/{LIMITE_GRATIS} agendamentos em {MESES[mes]}.{' '}
              <button type="button" onClick={abrirPlanos}>{cheio ? 'Limite atingido — assine o Premium' : 'Agendamentos ilimitados no Premium'}</button>
            </p>
          );
        })()}
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">{MESES[mes]} {ano}</h2>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="btn-secondary" style={setaStyle} aria-label="Mês anterior" onClick={() => mudarMes(-1)}><Icon name="chevron-left" size={18} /></button>
                <button className="btn-secondary" style={setaStyle} aria-label="Próximo mês" onClick={() => mudarMes(1)}><Icon name="chevron-right" size={18} /></button>
              </div>
            </div>
            <div className="calendar-grid" style={{ marginBottom: '8px' }}>
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                <div className="calendar-weekday" key={d}>{d}</div>
              ))}
            </div>
            <div className="calendar-grid">
              {dias.map((dia, i) => {
                if (dia === null) return <div className="calendar-day empty" key={'v' + i}></div>;
                const iso = `${ano}-${pad(mes + 1)}-${pad(dia)}`;
                let classe = 'normal';
                if (iso === hojeIso) classe = 'today';
                else if (diasComEvento.has(iso)) classe = 'marked';
                const sel = iso === selecionado ? { outline: '2px solid #7c3aed', outlineOffset: '1px' } : null;
                return <div className={`calendar-day ${classe}`} style={sel} key={dia} onClick={() => setSelecionado(iso)}>{dia}</div>;
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="card-title">Resumo do Dia</h2><Icon name="calendar" /></div>
            <p style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)', marginBottom: '12px' }}>{formatarData(selecionado)}</p>
            <div className="summary-box" style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.08), rgba(236,72,153,0.08))' }}>
              <p className="summary-box-label">Total de Eventos</p><p className="summary-box-value">{doDia.length}</p>
            </div>
            <div className="summary-box" style={{ background: 'linear-gradient(135deg, rgba(59,130,246,0.08), rgba(6,182,212,0.08))' }}>
              <p className="summary-box-label">Horas Agendadas</p><p className="summary-box-value">{duracao(totalMin)}</p>
            </div>
            <div className="summary-box" style={{ background: 'rgba(16,185,129,0.08)' }}>
              <p className="summary-box-label">Próximo Evento</p><p className="summary-box-value small">{proximoTexto}</p>
            </div>
            <button className="btn btn-primary" style={{ marginTop: '8px' }} onClick={() => setModal(true)}><Icon name="plus" size={18} /> Novo Agendamento</button>
          </div>
        </div>

        <div className="grid-2-eq">
          <div className="card">
            <div className="card-header"><h2 className="card-title">{tituloDia}</h2></div>
            {doDia.length === 0 && <p style={{ color: 'var(--color-text-muted)' }}>Nenhum agendamento neste dia.</p>}
            {doDia.map((a) => (
              <div className="appointment-card today-card" style={{ background: 'rgba(124,58,237,0.06)' }} key={a.id}>
                <div className="appointment-header">
                  <p className="appointment-title">{a.titulo}</p>
                  <span className={`status-badge ${statusClass[a.status]}`}>{a.status}</span>
                </div>
                <div className="appointment-detail"><Icon name="clock" size={15} /> {a.horario}</div>
                <div className="appointment-detail"><Icon name="video" size={15} /> {a.local}</div>
                {a.participantes && <div className="appointment-detail"><Icon name="users" size={15} /> {a.participantes}</div>}
              </div>
            ))}
          </div>
          <div className="card">
            <div className="card-header"><h2 className="card-title">Próximos Agendamentos</h2></div>
            {proximos.length === 0 && <p style={{ color: 'var(--color-text-muted)' }}>Nenhum agendamento futuro.</p>}
            {proximos.map((a) => (
              <div className="appointment-card upcoming-card" key={a.id}>
                <div className="appointment-header">
                  <p className="appointment-title">{a.titulo}</p>
                  <span className={`status-badge ${statusClass[a.status]}`}>{a.status}</span>
                </div>
                <div className="appointment-detail"><Icon name="calendar" size={15} /> {formatarData(a.data)} - {a.horario}</div>
                <div className="appointment-detail"><Icon name="map-pin" size={15} /> {a.local}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {modal && <NovoAgendamento dataInicial={selecionado} onSalvar={salvar} onFechar={() => setModal(false)} />}
    </>
  );
}
