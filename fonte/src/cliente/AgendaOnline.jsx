import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { portalEntrarFila, portalHorarios, portalMeis, portalReservar } from '../api.js';
import { dataBr, diaSemana, hojeIso } from './util.js';

// Agenda Inteligente Online: o cliente escolhe o profissional, o dia e o horário e reserva.
// Horário lotado -> pode entrar na Fila de Espera (e recebe WhatsApp se alguém cancelar).
export default function AgendaOnline({ onIr }) {
  const { usuario } = useContext(AppContext);
  const [meis, setMeis] = useState(null);
  const [meiId, setMeiId] = useState('');
  const [data, setData] = useState(hojeIso());
  const [horarios, setHorarios] = useState([]);
  const [hora, setHora] = useState('');
  const [servico, setServico] = useState('');
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState(null); // { tipo: 'ok'|'info', texto }
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    portalMeis().then((d) => { setMeis(d); if (d.length) setMeiId(String(d[0].id)); }).catch((e) => { setErro(e.message); setMeis([]); });
  }, []);

  const carregar = () => {
    if (!meiId || !data) return Promise.resolve();
    return portalHorarios(meiId, data).then((d) => { setHorarios(d); setErro(''); }).catch((e) => setErro(e.message));
  };
  useEffect(() => { setHora(''); carregar(); }, [meiId, data]); // eslint-disable-line react-hooks/exhaustive-deps

  // hora que já passou hoje não é "lotada": simplesmente não dá mais para reservar
  const agora = new Date();
  const passou = (h) => data === hojeIso() && Number(h.slice(0, 2)) * 60 <= agora.getHours() * 60 + agora.getMinutes();
  const temLivre = horarios.some((h) => h.livre);
  const diaLotado = horarios.length > 0 && !temLivre && horarios.some((h) => !passou(h.hora));
  const profissional = (meis || []).find((m) => String(m.id) === meiId);

  async function reservar() {
    if (!hora) { setErro('Escolha um horário.'); return; }
    if (!servico.trim()) { setErro('Informe o serviço desejado.'); return; }
    setEnviando(true); setErro(''); setMsg(null);
    try {
      const r = await portalReservar({ clienteId: usuario.id, meiId: Number(meiId), data, hora, servico: servico.trim() });
      setMsg({
        tipo: 'ok',
        texto: r.emailEnviado
          ? `Reserva feita! Enviamos o link de confirmação para ${usuario.email}.`
          : 'Reserva feita! O e-mail de confirmação não pôde ser enviado agora. Confirme por "Meus Agendamentos" ou pelo WhatsApp.',
      });
      setServico(''); setHora('');
      await carregar();
    } catch (e) { setErro(e.message); await carregar(); }
    setEnviando(false);
  }

  async function filaDoHorario(h) {
    const alvo = h || null;
    const txt = alvo ? `às ${alvo}` : 'do dia';
    if (!window.confirm(`Entrar na fila de espera ${txt} de ${dataBr(data)} com ${profissional?.nome}?\nSe alguém cancelar, você recebe um aviso no WhatsApp.`)) return;
    setErro(''); setMsg(null);
    try {
      await portalEntrarFila({ clienteId: usuario.id, meiId: Number(meiId), data, hora: alvo });
      setMsg({ tipo: 'ok', texto: 'Você entrou na fila de espera. Avisaremos pelo WhatsApp se uma vaga abrir.' });
    } catch (e) { setErro(e.message); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Agenda Inteligente Online</h1>
        <p className="page-subtitle">Reserve seu horário de atendimento com poucos cliques</p>
      </div>
      <div className="page-content">
        {meis !== null && meis.length === 0 && !erro && <p className="cl-vazio">Nenhum profissional cadastrado ainda. Volte em breve!</p>}
        {msg && <div className="auth-msg auth-msg-ok" role="status">{msg.texto} <button type="button" className="cl-link" onClick={() => onIr('agendamentos')}>Ver meus agendamentos</button></div>}
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

        {meis && meis.length > 0 && (
          <div className="card">
            <div className="card-header"><h2 className="card-title">Reservar horário</h2><Icon name="calendar" /></div>
            <div className="grid-2-eq" style={{ marginBottom: 0 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="cl-mei">Profissional</label>
                <select id="cl-mei" className="form-input" style={{ paddingLeft: '16px' }} value={meiId} onChange={(e) => setMeiId(e.target.value)}>
                  {meis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cl-data">Data</label>
                <input id="cl-data" type="date" className="form-input" style={{ paddingLeft: '16px' }} min={hojeIso()} value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
              </div>
            </div>

            <p className="form-label" style={{ marginBottom: '8px' }}>Horários de {diaSemana(data)}, {dataBr(data)}</p>
            <div className="cl-slots">
              {horarios.map((h) => {
                const indisponivel = !h.livre && passou(h.hora);
                if (h.livre) {
                  return <button key={h.hora} type="button" className={`cl-slot ${hora === h.hora ? 'sel' : ''}`} onClick={() => setHora(h.hora)}>{h.hora}</button>;
                }
                if (indisponivel) return <button key={h.hora} type="button" className="cl-slot off" disabled>{h.hora}</button>;
                return (
                  <button key={h.hora} type="button" className="cl-slot busy" title="Horário lotado: clique para entrar na fila de espera" onClick={() => filaDoHorario(h.hora)}>
                    {h.hora}<small>Lotado · fila</small>
                  </button>
                );
              })}
            </div>
            {diaLotado && (
              <p className="cl-aviso">Todos os horários deste dia estão lotados. <button type="button" className="cl-link" onClick={() => filaDoHorario(null)}>Entrar na fila de espera do dia</button></p>
            )}

            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label" htmlFor="cl-servico">Serviço desejado</label>
              <input id="cl-servico" className="form-input" style={{ paddingLeft: '16px' }} maxLength={120} placeholder="Ex: Corte de cabelo, Manicure, Consulta..." value={servico} onChange={(e) => setServico(e.target.value)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" style={{ width: 'auto', padding: '12px 24px' }} disabled={enviando || !hora} onClick={reservar}>
                {enviando ? 'Reservando...' : hora ? `Reservar às ${hora}` : 'Escolha um horário'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
