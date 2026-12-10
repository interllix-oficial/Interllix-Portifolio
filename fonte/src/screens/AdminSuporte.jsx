import { useCallback, useEffect, useState } from 'react';
import { adminAtualizarTicket, adminNps, adminTickets } from '../api.js';

const TIPOS = { DUVIDA: 'Dúvida', PROBLEMA: 'Problema', SUGESTAO: 'Sugestão', DENUNCIA: 'Denúncia' };
const STATUS = { ABERTO: ['Aberto', '#f59e0b'], EM_ANDAMENTO: ['Em andamento', '#3b82f6'], RESOLVIDO: ['Resolvido', '#10b981'] };
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function Ticket({ t, token, aoSalvar }) {
  const [resp, setResp] = useState(t.resposta || '');
  const [erro, setErro] = useState('');
  const [rot, cor] = STATUS[t.status] || [t.status, '#64748b'];
  async function salvar(status) {
    setErro('');
    try { await adminAtualizarTicket(token, t.id, { status, resposta: resp }); aoSalvar(); } catch (e) { setErro(e.message); }
  }
  return (
    <div className="tk-item">
      <div className="tk-top"><strong>#{t.id} · {t.assunto}</strong><span className="adm-tag" style={{ background: cor }}>{rot}</span></div>
      <small className="tk-meta">{TIPOS[t.categoria] || t.categoria} · {t.usuarioNome} ({t.perfil || 'MEI'}) · {t.usuarioEmail} · {quando(t.criadoEm)}</small>
      <p className="tk-texto">{t.mensagem}</p>
      <textarea className="adm-in" style={{ width: '100%', minHeight: 70 }} placeholder="Resposta ao usuário (ele é avisado por e-mail)" aria-label={`Resposta do chamado ${t.id}`} maxLength={2000} value={resp} onChange={(e) => setResp(e.target.value)} />
      {erro && <p className="adm-erro">{erro}</p>}
      <div className="adm-bar" style={{ marginTop: 8, marginBottom: 0 }}>
        {t.status !== 'EM_ANDAMENTO' && <button className="adm-in" style={{ cursor: 'pointer' }} onClick={() => salvar('EM_ANDAMENTO')}>Em andamento</button>}
        {t.status !== 'RESOLVIDO' && <button className="adm-in" style={{ cursor: 'pointer' }} onClick={() => salvar('RESOLVIDO')}>Responder e resolver</button>}
        {t.status === 'RESOLVIDO' && <button className="adm-in" style={{ cursor: 'pointer' }} onClick={() => salvar('ABERTO')}>Reabrir</button>}
      </div>
    </div>
  );
}

export default function AdminSuporte({ token }) {
  const [status, setStatus] = useState('');
  const [lista, setLista] = useState(null);
  const [nps, setNps] = useState(null);
  const [erro, setErro] = useState('');
  const carregar = useCallback(() => adminTickets(token, status).then(setLista).catch((e) => setErro(e.message)), [token, status]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { adminNps(token).then(setNps).catch(() => {}); }, [token]);

  return (
    <>
      <div className="adm-box">
        <div className="adm-bar">
          <h3 style={{ margin: 0 }}>Chamados de suporte</h3>
          <select className="adm-in" aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option><option value="ABERTO">Abertos</option><option value="EM_ANDAMENTO">Em andamento</option><option value="RESOLVIDO">Resolvidos</option>
          </select>
        </div>
        {erro && <p className="adm-erro">{erro}</p>}
        {lista && lista.length === 0 && <p className="adm-vazio">Nenhum chamado {status ? 'nesse status' : 'ainda'}.</p>}
        {(lista || []).map((t) => <Ticket key={`${t.id}-${t.status}-${t.atualizadoEm}`} t={t} token={token} aoSalvar={carregar} />)}
      </div>
      <div className="adm-box" style={{ marginTop: 24 }}>
        <h3>Últimas respostas do NPS</h3>
        {nps && nps.ultimas.length === 0 && <p className="adm-vazio">Ninguém respondeu à pesquisa ainda.</p>}
        {nps && nps.ultimas.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Quando</th><th>Usuário</th><th>Nota</th><th>Comentário</th></tr></thead>
              <tbody>{nps.ultimas.map((n) => (
                <tr key={n.id}><td style={{ whiteSpace: 'nowrap' }}>{quando(n.criadoEm)}</td><td>{n.usuarioNome}</td>
                  <td><span className="adm-tag" style={{ background: n.nota >= 9 ? '#10b981' : n.nota >= 7 ? '#f59e0b' : '#ef4444' }}>{n.nota}</span></td><td>{n.comentario || '-'}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
