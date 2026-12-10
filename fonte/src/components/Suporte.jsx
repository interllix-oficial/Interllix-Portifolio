import { useContext, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';
import { abrirTicket, meusTickets } from '../api.js';

const TIPOS = { DUVIDA: 'Dúvida', PROBLEMA: 'Problema', SUGESTAO: 'Sugestão', DENUNCIA: 'Denúncia' };
const STATUS = { ABERTO: ['Aberto', '#f59e0b'], EM_ANDAMENTO: ['Em andamento', '#3b82f6'], RESOLVIDO: ['Resolvido', '#10b981'] };
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Suporte: vale para todos os perfis (MEI, cliente, afiliado, influenciador). Abre chamado e mostra a resposta do admin.
export default function Suporte() {
  const { usuario } = useContext(AppContext);
  const [lista, setLista] = useState(null);
  const [f, setF] = useState({ categoria: 'DUVIDA', assunto: '', mensagem: '' });
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [enviando, setEnviando] = useState(false);

  const carregar = () => meusTickets(usuario.id).then(setLista).catch((e) => { setErro(e.message); setLista([]); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function enviar(e) {
    e.preventDefault(); setErro(''); setMsg(''); setEnviando(true);
    try {
      const t = await abrirTicket({ usuarioId: usuario.id, ...f });
      setF({ categoria: 'DUVIDA', assunto: '', mensagem: '' });
      setMsg(`Chamado #${t.id} aberto. Você vê a resposta aqui e recebe um aviso por e-mail.`);
      await carregar();
    } catch (x) { setErro(x.message); } finally { setEnviando(false); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Suporte</h1>
        <p className="page-subtitle">Tire dúvidas, relate problemas ou envie sugestões para a equipe Interllix</p>
      </div>
      <div className="page-content">
        <div className="card">
          <div className="card-header"><h2 className="card-title">Abrir chamado</h2><Icon name="message-circle" /></div>
          {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          <form onSubmit={enviar} aria-label="Abrir chamado">
            <div className="adm-bar">
              <select className="adm-in" aria-label="Tipo do chamado" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
                {['DUVIDA', 'PROBLEMA', 'SUGESTAO'].map((k) => <option key={k} value={k}>{TIPOS[k]}</option>)}
              </select>
              <input className="adm-in" style={{ flex: 1, minWidth: 200 }} placeholder="Assunto" aria-label="Assunto" maxLength={120} value={f.assunto} onChange={(e) => setF({ ...f, assunto: e.target.value })} required />
            </div>
            <textarea className="adm-in" style={{ width: '100%', minHeight: 110, marginBottom: 12 }} placeholder="Descreva com detalhes" aria-label="Mensagem" maxLength={2000} value={f.mensagem} onChange={(e) => setF({ ...f, mensagem: e.target.value })} required />
            <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} type="submit" disabled={enviando}><Icon name="send" size={16} /> {enviando ? 'Enviando...' : 'Enviar chamado'}</button>
          </form>
        </div>
        <div className="card">
          <div className="card-header"><h2 className="card-title">Meus chamados</h2></div>
          {lista && lista.length === 0 && <p className="cl-vazio">Você ainda não abriu nenhum chamado.</p>}
          {(lista || []).map((t) => {
            const [rot, cor] = STATUS[t.status] || [t.status, '#64748b'];
            return (
              <div className="tk-item" key={t.id}>
                <div className="tk-top">
                  <strong>#{t.id} · {t.assunto}</strong>
                  <span className="adm-tag" style={{ background: cor }}>{rot}</span>
                </div>
                <small className="tk-meta">{TIPOS[t.categoria] || t.categoria} · {quando(t.criadoEm)}</small>
                <p className="tk-texto">{t.mensagem}</p>
                {t.resposta && <div className="tk-resposta"><strong>Resposta da equipe</strong><p>{t.resposta}</p></div>}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
