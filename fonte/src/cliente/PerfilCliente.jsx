import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { portalPerfil } from '../api.js';
import { mascararCpf, formatarTelefone } from '../utils/validacao.js';
import { dataBr } from './util.js';

// Atualização de Perfil Automática: calculado sozinho a partir do histórico de serviços e da frequência.
export default function PerfilCliente() {
  const { usuario } = useContext(AppContext);
  const [p, setP] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => { portalPerfil(usuario.id).then(setP).catch((e) => setErro(e.message)); }, [usuario.id]);

  const iniciais = usuario.nome.trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  const maxServ = p && p.servicos.length ? Math.max(...p.servicos.map((s) => s.total)) : 1;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Meu Perfil</h1>
        <p className="page-subtitle">Seus dados e o perfil que o Interllix monta a partir do seu histórico</p>
      </div>
      <div className="page-content">
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        <div className="card cl-perfil-topo">
          <div className="affiliate-avatar cl-avatar">{iniciais}</div>
          <div>
            <h2 className="cl-perfil-nome">{usuario.nome}</h2>
            <p className="cl-reserva-sub">{usuario.email}</p>
            <p className="cl-reserva-sub">{usuario.telefone ? formatarTelefone(usuario.telefone) : '—'} · CPF {usuario.cpf ? mascararCpf(usuario.cpf) : '—'}</p>
          </div>
          {p && <span className="cl-nivel">{p.nivel}</span>}
        </div>

        {p && (
          <>
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="stat-card"><div className="stat-icon purple"><Icon name="calendar" size={24} /></div><p className="stat-label">Agendamentos</p><p className="stat-value">{p.total}</p></div>
              <div className="stat-card"><div className="stat-icon blue"><Icon name="check" size={24} /></div><p className="stat-label">Realizados</p><p className="stat-value">{p.realizados}</p></div>
              <div className="stat-card"><div className="stat-icon pink"><Icon name="clock" size={24} /></div><p className="stat-label">Próximos</p><p className="stat-value">{p.proximos}</p></div>
            </div>
            <div className="grid-2-eq">
              <div className="card">
                <div className="card-header"><h2 className="card-title">Seu histórico</h2><Icon name="users" /></div>
                <div className="cl-linhas">
                  <div><span>Última visita</span><strong>{p.ultimaVisita ? dataBr(p.ultimaVisita) : 'ainda não houve'}</strong></div>
                  <div><span>Profissional favorito</span><strong>{p.meiFavorito || '—'}</strong></div>
                  <div><span>Frequência</span><strong>{p.frequencia || 'precisa de 2 visitas'}</strong></div>
                </div>
              </div>
              <div className="card">
                <div className="card-header"><h2 className="card-title">Serviços mais contratados</h2><Icon name="award" /></div>
                {p.servicos.length === 0 && <p className="cl-vazio">Nenhum serviço contratado ainda.</p>}
                {p.servicos.map((s) => (
                  <div className="cl-barra-linha" key={s.nome}>
                    <span>{s.nome}</span>
                    <div className="cl-barra"><div style={{ width: `${(s.total / maxServ) * 100}%` }} /></div>
                    <strong>{s.total}</strong>
                  </div>
                ))}
              </div>
            </div>
            <p className="cl-nota">Este perfil se atualiza sozinho a cada reserva: você não precisa preencher nada.</p>
          </>
        )}
      </div>
    </>
  );
}
