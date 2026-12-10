import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { perfilInfluenciador, salvarPerfilInfluenciador } from '../api.js';

const VAZIO = { nome: '', nicho: '', plataforma: 'Instagram', seguidores: '', engajamento: '', alcance: '', ticketMin: '', ticketMax: '', email: '', telefone: '' };
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.')));
const ESTADOS = {
  PENDENTE: ['Em revisão', '#f59e0b', 'A equipe Interllix está revisando o seu perfil. Ele aparece para os MEIs assim que for aprovado.'],
  ATIVO: ['Publicado', '#10b981', 'Seu perfil está visível no diretório que os MEIs consultam. Se você editar, ele volta para revisão.'],
  OCULTO: ['Oculto', '#ef4444', 'A equipe Interllix ocultou o seu perfil do diretório. Abra um chamado no Suporte para entender o motivo.'],
};

// Área do INFLUENCIADOR: monta o próprio perfil do diretório. Novo perfil e edições passam por aprovação do admin.
export default function PerfilInfluenciador() {
  const { usuario } = useContext(AppContext);
  const [f, setF] = useState({ ...VAZIO, nome: usuario.nome || '', email: usuario.email || '', telefone: usuario.telefone || '' });
  const [status, setStatus] = useState(null);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    perfilInfluenciador(usuario.id).then((p) => {
      if (p.existe) {
        setStatus(p.status);
        setF({ nome: p.nome, nicho: p.nicho, plataforma: p.plataforma, seguidores: p.seguidores ?? '', engajamento: p.engajamento ?? '', alcance: p.alcance ?? '',
          ticketMin: p.ticketMin ?? '', ticketMax: p.ticketMax ?? '', email: p.email || '', telefone: p.telefone || '' });
      }
    }).catch((e) => setErro(e.message)).finally(() => setCarregado(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function salvar(e) {
    e.preventDefault(); setErro(''); setMsg(''); setSalvando(true);
    try {
      const p = await salvarPerfilInfluenciador({
        usuarioId: usuario.id, nome: f.nome, nicho: f.nicho, plataforma: f.plataforma, seguidores: num(f.seguidores), engajamento: num(f.engajamento),
        alcance: num(f.alcance), ticketMin: num(f.ticketMin), ticketMax: num(f.ticketMax), email: f.email, telefone: f.telefone,
      });
      setStatus(p.status);
      setMsg('Perfil enviado para revisão da equipe Interllix.');
    } catch (x) { setErro(x.message); } finally { setSalvando(false); }
  }
  const [rot, cor, texto] = ESTADOS[status] || [];

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Meu Perfil no Diretório</h1>
        <p className="page-subtitle">É assim que os MEIs encontram e contatam você</p>
      </div>
      <div className="page-content">
        {status && (
          <div className="card" role="status">
            <div className="tk-top"><strong>Situação do perfil</strong><span className="adm-tag" style={{ background: cor }}>{rot}</span></div>
            <p className="tk-texto">{texto}</p>
          </div>
        )}
        {carregado && !status && <div className="insight-box"><h4>Você ainda não está no diretório</h4><p>Preencha os dados abaixo e envie. A equipe Interllix revisa antes de publicar.</p></div>}
        <div className="card">
          {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          <form onSubmit={salvar} aria-label="Perfil do influenciador">
            <div className="adm-bar">
              <input className="adm-in" placeholder="Nome artístico" aria-label="Nome" maxLength={120} value={f.nome} onChange={set('nome')} required />
              <input className="adm-in" placeholder="Nicho (ex.: Beleza)" aria-label="Nicho" maxLength={60} value={f.nicho} onChange={set('nicho')} required />
              <select className="adm-in" aria-label="Plataforma" value={f.plataforma} onChange={set('plataforma')}>
                {['Instagram', 'TikTok', 'YouTube', 'Facebook', 'Outra'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="adm-bar">
              <input className="adm-in" type="number" min="0" placeholder="Seguidores" aria-label="Seguidores" value={f.seguidores} onChange={set('seguidores')} required />
              <input className="adm-in" type="number" min="0" max="100" step="0.1" placeholder="Engajamento %" aria-label="Engajamento" value={f.engajamento} onChange={set('engajamento')} required />
              <input className="adm-in" type="number" min="0" placeholder="Alcance mensal" aria-label="Alcance" value={f.alcance} onChange={set('alcance')} required />
            </div>
            <div className="adm-bar">
              <input className="adm-in" type="number" min="0" placeholder="Ticket mín. (R$)" aria-label="Ticket mínimo" value={f.ticketMin} onChange={set('ticketMin')} />
              <input className="adm-in" type="number" min="0" placeholder="Ticket máx. (R$)" aria-label="Ticket máximo" value={f.ticketMax} onChange={set('ticketMax')} />
            </div>
            <div className="adm-bar">
              <input className="adm-in" type="email" placeholder="E-mail de contato" aria-label="E-mail de contato" value={f.email} onChange={set('email')} />
              <input className="adm-in" placeholder="WhatsApp (DDD + número)" aria-label="WhatsApp" value={f.telefone} onChange={set('telefone')} />
              <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} type="submit" disabled={salvando}><Icon name="save" size={16} /> {salvando ? 'Enviando...' : 'Salvar e enviar para revisão'}</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
