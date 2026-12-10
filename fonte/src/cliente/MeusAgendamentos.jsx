import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { portalCancelarReserva, portalConfirmar, portalReenviar, portalReservas } from '../api.js';
import { classeStatus, dataBr, linkWhatsApp, tokenDoLink } from './util.js';

// Confirmação de agendamentos: o cliente confirma pelo link recebido (e-mail/WhatsApp) ou direto aqui.
export default function MeusAgendamentos() {
  const { usuario } = useContext(AppContext);
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');

  const carregar = () => portalReservas(usuario.id).then((d) => { setLista(d); setErro(''); }).catch((e) => { setErro(e.message); setLista([]); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function acao(fn, ok) {
    setErro(''); setMsg('');
    try { const r = await fn(); if (ok) setMsg(typeof ok === 'function' ? ok(r) : ok); await carregar(); }
    catch (e) { setErro(e.message); }
  }

  const textoWhats = (r) => `Olá, ${usuario.nome}! Confirme seu agendamento de "${r.servico}" com ${r.meiNome} em ${dataBr(r.data)} às ${r.hora}: ${r.link}`;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Meus Agendamentos</h1>
        <p className="page-subtitle">Confirme, acompanhe ou cancele suas reservas</p>
      </div>
      <div className="page-content">
        {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {lista !== null && lista.length === 0 && !erro && <p className="cl-vazio">Você ainda não tem agendamentos. Reserve um horário na Agenda Online.</p>}
        <div className="cl-lista">
          {(lista || []).map((r) => (
            <div className="card cl-reserva" key={r.id}>
              <div className="cl-reserva-topo">
                <div>
                  <p className="cl-reserva-titulo">{r.servico}</p>
                  <p className="cl-reserva-sub">com {r.meiNome}</p>
                </div>
                <span className={`status-badge ${classeStatus[r.status] || ''}`}>{r.status}</span>
              </div>
              <p className="cl-reserva-quando"><Icon name="calendar" size={16} /> {dataBr(r.data)} às {r.hora}</p>
              {(r.status === 'Pendente' || r.status === 'Confirmado') && (
                <div className="cl-acoes">
                  {r.status === 'Pendente' && (
                    <button className="btn-manage" style={{ background: '#10b981' }} onClick={() => acao(() => portalConfirmar(tokenDoLink(r.link)), 'Agendamento confirmado!')}>Confirmar</button>
                  )}
                  <a className="btn-manage cl-btn-link" style={{ background: '#25d366' }} href={linkWhatsApp(usuario.telefone, textoWhats(r))} target="_blank" rel="noreferrer">Receber no WhatsApp</a>
                  {r.status === 'Pendente' && (
                    <button className="btn-manage" style={{ background: 'var(--color-secondary)' }}
                      onClick={() => acao(() => portalReenviar(r.id, usuario.id), (x) => (x.emailEnviado ? `Link reenviado para ${usuario.email}.` : 'Não foi possível enviar o e-mail agora. Use o WhatsApp.'))}>
                      Reenviar e-mail
                    </button>
                  )}
                  <button className="btn-manage" style={{ background: '#dc2626' }}
                    onClick={() => window.confirm('Cancelar este agendamento?') && acao(() => portalCancelarReserva(r.id, usuario.id), 'Agendamento cancelado.')}>
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
