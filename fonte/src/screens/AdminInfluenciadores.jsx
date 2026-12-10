import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminCriarInfluenciador, adminExcluirInfluenciador, adminInfluenciadores, adminModerarInfluenciador } from '../api.js';

const ESTADO = { ATIVO: ['Visível', '#10b981'], PENDENTE: ['Pendente', '#f59e0b'], OCULTO: ['Oculto', '#ef4444'] };

const VAZIO = { nome: '', nicho: '', plataforma: 'Instagram', seguidores: '', engajamento: '', alcance: '', ticketMin: '', ticketMax: '', email: '', telefone: '' };
const num = (v) => (v === '' ? null : Number(String(v).replace(',', '.')));

export default function AdminInfluenciadores({ token }) {
  const [lista, setLista] = useState([]);
  const [f, setF] = useState(VAZIO);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');

  const carregar = useCallback(() => adminInfluenciadores(token).then(setLista).catch((e) => setErro(e.message)), [token]);
  useEffect(() => { carregar(); }, [carregar]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function criar(e) {
    e.preventDefault(); setErro(''); setMsg('');
    try {
      await adminCriarInfluenciador(token, {
        nome: f.nome, nicho: f.nicho, plataforma: f.plataforma, seguidores: num(f.seguidores), engajamento: num(f.engajamento),
        alcance: num(f.alcance), ticketMin: num(f.ticketMin), ticketMax: num(f.ticketMax), email: f.email, telefone: f.telefone,
      });
      setF(VAZIO); setMsg('Influenciador cadastrado.'); carregar();
    } catch (x) { setErro(x.message); }
  }
  async function moderar(i, status) {
    setErro(''); setMsg('');
    try { await adminModerarInfluenciador(token, i.id, status); carregar(); } catch (x) { setErro(x.message); }
  }
  async function excluir(i) {
    if (!window.confirm(`Excluir ${i.nome} do diretório?`)) return;
    setErro(''); setMsg('');
    try { await adminExcluirInfluenciador(token, i.id); carregar(); } catch (x) { setErro(x.message); }
  }

  return (
    <div className="adm-box">
      <h3>Diretório de influenciadores</h3>
      <form onSubmit={criar} aria-label="Novo influenciador">
        <div className="adm-bar">
          <input className="adm-in" placeholder="Nome" aria-label="Nome" value={f.nome} onChange={set('nome')} required />
          <input className="adm-in" placeholder="Nicho" aria-label="Nicho" value={f.nicho} onChange={set('nicho')} required />
          <select className="adm-in" aria-label="Plataforma" value={f.plataforma} onChange={set('plataforma')}>
            {['Instagram', 'TikTok', 'YouTube', 'Facebook', 'Outra'].map((p) => <option key={p}>{p}</option>)}
          </select>
          <input className="adm-in" type="number" min="0" placeholder="Seguidores" aria-label="Seguidores" value={f.seguidores} onChange={set('seguidores')} />
          <input className="adm-in" type="number" min="0" max="100" step="0.1" placeholder="Engajamento %" aria-label="Engajamento" value={f.engajamento} onChange={set('engajamento')} />
          <input className="adm-in" type="number" min="0" placeholder="Alcance" aria-label="Alcance" value={f.alcance} onChange={set('alcance')} />
        </div>
        <div className="adm-bar">
          <input className="adm-in" type="number" min="0" placeholder="Ticket mín. (R$)" aria-label="Ticket mínimo" value={f.ticketMin} onChange={set('ticketMin')} />
          <input className="adm-in" type="number" min="0" placeholder="Ticket máx. (R$)" aria-label="Ticket máximo" value={f.ticketMax} onChange={set('ticketMax')} />
          <input className="adm-in" type="email" placeholder="E-mail de contato" aria-label="E-mail de contato" value={f.email} onChange={set('email')} />
          <input className="adm-in" placeholder="WhatsApp (DDD + número)" aria-label="WhatsApp" value={f.telefone} onChange={set('telefone')} />
          <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} type="submit"><Icon name="plus" size={16} /> Cadastrar</button>
        </div>
      </form>
      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {lista.length === 0 ? <p className="adm-vazio">Nenhum influenciador cadastrado. O diretório dos MEIs fica vazio até você cadastrar.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Nome</th><th>Nicho</th><th>Plataforma</th><th>Seguidores</th><th>Engaj.</th><th>Faixa</th><th>Contato</th><th>Status</th><th>Ação</th></tr></thead>
            <tbody>
              {lista.map((i) => (
                <tr key={i.id}>
                  <td><strong>{i.nome}</strong></td><td>{i.nicho}</td><td>{i.plataforma}</td>
                  <td>{(i.seguidores ?? 0).toLocaleString('pt-BR')}</td><td>{i.engajamento ?? 0}%</td>
                  <td>R$ {i.ticketMin ?? 0} – {i.ticketMax ?? 0}</td><td>{i.telefone || i.email || '-'}</td>
                  <td><span className="adm-tag" style={{ background: (ESTADO[i.status] || ['', '#64748b'])[1] }}>{(ESTADO[i.status] || [i.status])[0]}</span>{i.usuarioId ? <small style={{ display: 'block', color: 'var(--color-text-muted)' }}>própria conta</small> : null}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {i.status !== 'ATIVO' && <button className="adm-in" style={{ cursor: 'pointer', marginRight: 6 }} onClick={() => moderar(i, 'ATIVO')}>Aprovar</button>}
                    {i.status === 'ATIVO' && <button className="adm-in" style={{ cursor: 'pointer', marginRight: 6 }} onClick={() => moderar(i, 'OCULTO')}>Ocultar</button>}
                    <button className="adm-del" onClick={() => excluir(i)}><Icon name="trash-2" size={14} /> Excluir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
