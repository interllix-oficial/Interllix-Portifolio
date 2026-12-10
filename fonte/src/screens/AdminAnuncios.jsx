import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminAnuncioAtivo, adminAnuncios, adminCriarAnuncio, adminExcluirAnuncio } from '../api.js';

const VAZIO = { anunciante: '', titulo: '', texto: '', link: '', valorContratado: '', inicio: '', fim: '', segmento: 'TODOS' };
const SEGMENTOS = { TODOS: 'Todos os MEIs gratuitos', NOVOS: 'Contas novas (até 30 dias)', VETERANOS: 'Contas com mais de 30 dias', COM_ESTOQUE: 'Quem usa o Estoque', SEM_ESTOQUE: 'Quem ainda não usa o Estoque' };
const dia = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('pt-BR') : '∞');

export default function AdminAnuncios({ token }) {
  const [lista, setLista] = useState([]);
  const [f, setF] = useState(VAZIO);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');

  const carregar = useCallback(() => adminAnuncios(token).then(setLista).catch((e) => setErro(e.message)), [token]);
  useEffect(() => { carregar(); }, [carregar]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function criar(e) {
    e.preventDefault(); setErro(''); setMsg('');
    try {
      await adminCriarAnuncio(token, { ...f, valorContratado: f.valorContratado === '' ? null : Number(f.valorContratado), inicio: f.inicio || null, fim: f.fim || null });
      setF(VAZIO); setMsg('Anúncio cadastrado e ativo. Ele passa a concorrer com os demais anúncios ativos (sorteio a cada exibição).'); carregar();
    } catch (x) { setErro(x.message); }
  }
  const agir = (fn) => async () => { setErro(''); setMsg(''); try { await fn(); carregar(); } catch (x) { setErro(x.message); } };

  return (
    <div className="adm-box">
      <h3>Anúncios do plano Gratuito</h3>
      <form onSubmit={criar} aria-label="Novo anúncio">
        <div className="adm-bar">
          <input className="adm-in" placeholder="Anunciante" aria-label="Anunciante" value={f.anunciante} onChange={set('anunciante')} required />
          <input className="adm-in" placeholder="Título (até 80)" aria-label="Título" maxLength={80} value={f.titulo} onChange={set('titulo')} required />
          <input className="adm-in" placeholder="Link (https://...)" aria-label="Link" value={f.link} onChange={set('link')} />
          <input className="adm-in" type="number" min="0" step="0.01" placeholder="Valor contratado (R$)" aria-label="Valor contratado" value={f.valorContratado} onChange={set('valorContratado')} />
        </div>
        <div className="adm-bar">
          <input className="adm-in" style={{ flex: 1, minWidth: 220 }} placeholder="Texto (até 200)" aria-label="Texto" maxLength={200} value={f.texto} onChange={set('texto')} required />
          <select className="adm-in" aria-label="Público do anúncio" value={f.segmento} onChange={set('segmento')}>
            {Object.entries(SEGMENTOS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
          <label className="adm-in" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Início <input type="date" aria-label="Início" value={f.inicio} onChange={set('inicio')} /></label>
          <label className="adm-in" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Fim <input type="date" aria-label="Fim" value={f.fim} onChange={set('fim')} /></label>
          <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} type="submit"><Icon name="plus" size={16} /> Cadastrar</button>
        </div>
      </form>
      {lista.filter((a) => a.ativo).length > 1 && <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{lista.filter((a) => a.ativo).length} anúncios ativos dividem o espaço: o MEI gratuito vê um deles por vez, sorteado, e a faixa alterna entre eles.</p>}
      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {lista.length === 0 ? <p className="adm-vazio">Nenhum anúncio cadastrado. Usuários do plano Gratuito não veem faixa de publicidade até existir um ativo.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Anunciante</th><th>Título</th><th>Público</th><th>Período</th><th>Valor</th><th>Impressões</th><th>Cliques</th><th>CTR</th><th>Status</th><th>Ação</th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.anunciante}</strong></td><td>{a.titulo}</td><td>{SEGMENTOS[a.segmento] || a.segmento}</td><td>{dia(a.inicio)} – {dia(a.fim)}</td>
                  <td>{a.valorContratado != null ? Number(a.valorContratado).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '-'}</td>
                  <td>{a.impressoes}</td><td>{a.cliques}</td><td>{Number(a.ctr).toFixed(1).replace('.', ',')}%</td>
                  <td>{a.ativo ? 'Ativo' : 'Pausado'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="adm-in" style={{ cursor: 'pointer', marginRight: 6 }} onClick={agir(() => adminAnuncioAtivo(token, a.id, !a.ativo))}>{a.ativo ? 'Pausar' : 'Ativar'}</button>
                    <button className="adm-del" onClick={agir(async () => { if (window.confirm('Excluir este anúncio?')) await adminExcluirAnuncio(token, a.id); })}><Icon name="trash-2" size={14} /> Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
