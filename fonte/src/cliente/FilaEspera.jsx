import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { portalAvisos, portalEntrarFila, portalFila, portalMeis, portalSairFila } from '../api.js';
import { classeStatus, dataBr, hojeIso } from './util.js';

const HORAS = Array.from({ length: 10 }, (_, i) => `${String(8 + i).padStart(2, '0')}:00`);

// Fila de Espera Inteligente: quando alguém cancela, o primeiro da fila recebe um aviso no WhatsApp.
export default function FilaEspera() {
  const { usuario } = useContext(AppContext);
  const [meis, setMeis] = useState([]);
  const [fila, setFila] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const [meiId, setMeiId] = useState('');
  const [data, setData] = useState(hojeIso());
  const [hora, setHora] = useState('');
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');

  const carregar = () => Promise.all([portalFila(usuario.id), portalAvisos(usuario.id)])
    .then(([f, a]) => { setFila(f); setAvisos(a); }).catch((e) => { setErro(e.message); setFila([]); });
  useEffect(() => {
    portalMeis().then((d) => { setMeis(d); if (d.length) setMeiId(String(d[0].id)); }).catch(() => {});
    carregar();
    const t = setInterval(carregar, 15000); // avisos novos aparecem sozinhos
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function entrar(e) {
    e.preventDefault();
    setErro(''); setMsg('');
    try {
      await portalEntrarFila({ clienteId: usuario.id, meiId: Number(meiId), data, hora: hora || null });
      setMsg('Você entrou na fila de espera. Avisaremos pelo WhatsApp se uma vaga abrir.');
      await carregar();
    } catch (err) { setErro(err.message); }
  }

  async function sair(id) {
    setErro(''); setMsg('');
    try { await portalSairFila(id, usuario.id); await carregar(); } catch (err) { setErro(err.message); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Fila de Espera Inteligente</h1>
        <p className="page-subtitle">Entre na fila quando o horário estiver lotado e seja avisado pelo WhatsApp</p>
      </div>
      <div className="page-content">
        {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

        <div className="grid-2-eq">
          <div className="card">
            <div className="card-header"><h2 className="card-title">Entrar na fila</h2><Icon name="clock" /></div>
            <form onSubmit={entrar}>
              <div className="form-group">
                <label className="form-label" htmlFor="f-mei">Profissional</label>
                <select id="f-mei" className="form-input" style={{ paddingLeft: '16px' }} value={meiId} onChange={(e) => setMeiId(e.target.value)} required>
                  {meis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="f-data">Data desejada</label>
                <input id="f-data" type="date" className="form-input" style={{ paddingLeft: '16px' }} min={hojeIso()} value={data} onChange={(e) => setData(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="f-hora">Horário</label>
                <select id="f-hora" className="form-input" style={{ paddingLeft: '16px' }} value={hora} onChange={(e) => setHora(e.target.value)}>
                  <option value="">Qualquer horário do dia</option>
                  {HORAS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
              <p className="cl-nota">Só dá para entrar na fila se o horário (ou o dia todo) estiver lotado. Caso contrário, reserve direto na Agenda Online.</p>
              <button type="submit" className="btn btn-primary" disabled={!meiId}>Entrar na fila</button>
            </form>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="card-title">Minhas filas</h2><Icon name="users" /></div>
            {fila !== null && fila.length === 0 && <p className="cl-vazio">Você não está em nenhuma fila.</p>}
            {(fila || []).map((f) => (
              <div className="cl-item" key={f.id}>
                <div>
                  <strong>{f.meiNome}</strong>
                  <p className="cl-reserva-sub">{dataBr(f.data)} · {f.hora || 'qualquer horário'}</p>
                </div>
                <div className="cl-item-fim">
                  <span className={`status-badge ${classeStatus[f.status] || ''}`}>{f.status}</span>
                  <button className="cl-link" onClick={() => sair(f.id)}>Sair da fila</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">Avisos por WhatsApp</h2><Icon name="send" /></div>
          {avisos.length === 0 && <p className="cl-vazio">Nenhum aviso ainda. Quando uma vaga abrir, o aviso aparece aqui.</p>}
          {avisos.map((a) => (
            <div className="cl-aviso-item" key={a.id}>
              <Icon name="mail" size={18} />
              <div>
                <p>{a.texto}</p>
                <small>{a.canal} para {a.telefone} · {new Date(a.criadoEm).toLocaleString('pt-BR')}</small>
              </div>
            </div>
          ))}
          <p className="cl-nota">Enquanto o WhatsApp do sistema não estiver configurado, o envio é simulado: o aviso é gravado e mostrado aqui.</p>
        </div>
      </div>
    </>
  );
}
