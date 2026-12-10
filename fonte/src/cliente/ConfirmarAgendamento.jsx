import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { portalConfirmar } from '../api.js';
import { dataBr } from './util.js';

// Página aberta pelo link do e-mail/WhatsApp (/?confirmar=TOKEN). Não exige login.
export default function ConfirmarAgendamento({ token, logado, onSair }) {
  const [estado, setEstado] = useState('carregando'); // carregando | ok | erro
  const [reserva, setReserva] = useState(null);
  const [erro, setErro] = useState('');
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return; // StrictMode chama o efeito duas vezes
    feito.current = true;
    portalConfirmar(token).then((r) => { setReserva(r); setEstado('ok'); }).catch((e) => { setErro(e.message); setEstado('erro'); });
  }, [token]);

  return (
    <div className="cl-confirma">
      <div className="card cl-confirma-card">
        <div className="auth-logo" style={{ justifyContent: 'center' }}>
          <div className="auth-logo-icon"></div>
          <div className="auth-logo-text">Interllix</div>
        </div>
        {estado === 'carregando' && <p>Confirmando seu agendamento...</p>}
        {estado === 'ok' && (
          <>
            <div className="cl-confirma-ok"><Icon name="check" size={32} /></div>
            <h1 className="auth-title" style={{ fontSize: '26px' }}>Agendamento confirmado!</h1>
            <p className="auth-subtitle" style={{ marginBottom: '8px' }}>{reserva.servico} com {reserva.meiNome}</p>
            <p><strong>{dataBr(reserva.data)} às {reserva.hora}</strong></p>
          </>
        )}
        {estado === 'erro' && (
          <>
            <div className="cl-confirma-erro"><Icon name="x" size={32} /></div>
            <h1 className="auth-title" style={{ fontSize: '26px' }}>Não foi possível confirmar</h1>
            <p className="auth-subtitle">{erro}</p>
          </>
        )}
        <button className="btn btn-primary" style={{ marginTop: '24px' }} onClick={onSair}>{logado ? 'Voltar ao Interllix' : 'Ir para o login'}</button>
      </div>
    </div>
  );
}
