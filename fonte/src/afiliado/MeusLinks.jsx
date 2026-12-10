import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { afCriarLink, afExcluirLink, afLinks, afOfertas } from '../api.js';
import { copiar, moeda, pct } from './util.js';

// Plataforma de Gestão de Afiliados: o parceiro escolhe o que divulgar, captura o link exclusivo
// e abre a landing page compartilhada (https://site/?ref=CODIGO).
export default function MeusLinks() {
  const { usuario } = useContext(AppContext);
  const [ofertas, setOfertas] = useState(null);
  const [links, setLinks] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(null); // id do produto cujo link está sendo gerado

  const carregar = () => Promise.all([afOfertas(usuario.id), afLinks(usuario.id)])
    .then(([o, l]) => { setOfertas(o); setLinks(l); setErro(''); })
    .catch((e) => { setErro(e.message); setOfertas((x) => x || []); setLinks((x) => x || []); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function gerar(o) {
    setErro(''); setMsg(''); setOcupado(o.produtoId);
    try { await afCriarLink(usuario.id, o.produtoId); setMsg('Link exclusivo gerado! Copie e divulgue.'); await carregar(); }
    catch (e) { setErro(e.message); }
    setOcupado(null);
  }
  async function copia(link) { setMsg((await copiar(link)) ? 'Link copiado!' : 'Não foi possível copiar. Selecione o link e copie manualmente.'); }
  async function excluir(l) {
    if (!window.confirm(`Excluir o link de "${l.produtoNome}"?`)) return;
    setErro(''); setMsg('');
    try { await afExcluirLink(l.id, usuario.id); setMsg('Link excluído.'); await carregar(); } catch (e) { setErro(e.message); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Plataforma de Afiliados</h1>
        <p className="page-subtitle">Capture seus links exclusivos e divulgue as ofertas dos profissionais parceiros</p>
      </div>
      <div className="page-content">
        {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header"><h2 className="card-title">Meus links exclusivos</h2><Icon name="link" /></div>
          {links !== null && links.length === 0 && <p className="cl-vazio">Você ainda não tem links. Escolha uma oferta abaixo e clique em "Gerar meu link".</p>}
          {links !== null && links.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>Oferta</th><th>Seu link</th><th>Cliques</th><th>Vendas</th><th>Conversão</th><th>Comissão</th><th></th></tr></thead>
                <tbody>
                  {links.map((l) => (
                    <tr key={l.id}>
                      <td><strong>{l.produtoNome}</strong><div className="af-sub">{l.meiNome}{!l.ativo && ' · indisponível'}</div></td>
                      <td><code className="af-link">{l.link}</code></td>
                      <td>{l.cliques}</td>
                      <td>{l.vendas}</td>
                      <td>{pct(l.conversao)}</td>
                      <td>{moeda(l.comissao)}</td>
                      <td>
                        <div className="af-acoes">
                          <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} onClick={() => copia(l.link)}><Icon name="copy" size={14} /> Copiar</button>
                          {l.ativo && <a className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)', textDecoration: 'none' }} href={l.link} target="_blank" rel="noreferrer">Ver página</a>}
                          <button className="cl-link" aria-label={`Excluir link de ${l.produtoNome}`} onClick={() => excluir(l)}>×</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="cl-nota">A página do link é a landing page do produto: cada visita conta como clique e cada compra vira uma venda com comissão automática.</p>
        </div>

        <div className="card-header" style={{ marginBottom: '12px' }}><h2 className="card-title">Ofertas para divulgar</h2></div>
        {ofertas !== null && ofertas.length === 0 && !erro && (
          <p className="cl-vazio">Ainda não há ofertas. Elas aparecem quando um profissional com plano Premium coloca produtos na sua Vitrine.</p>
        )}
        <div className="cl-produtos">
          {(ofertas || []).map((o) => (
            <article className="cl-produto" key={o.produtoId}>
              <div className="cl-produto-img" aria-hidden="true">{o.nome.trim().charAt(0).toUpperCase()}</div>
              <h3>{o.nome}</h3>
              {o.descricao && <p className="cl-produto-desc">{o.descricao}</p>}
              <div className="cl-produto-rodape"><strong>{moeda(o.preco)}</strong><small>{o.meiNome}</small></div>
              <p className="af-comissao">Você ganha <strong>{moeda(o.comissaoEstimada)}</strong> por venda ({pct(o.comissaoPct)})</p>
              {o.link
                ? <button className="btn btn-secondary" onClick={() => copia(o.link)}><Icon name="copy" size={16} /> Copiar meu link</button>
                : <button className="btn btn-primary" disabled={ocupado === o.produtoId} onClick={() => gerar(o)}>{ocupado === o.produtoId ? 'Gerando...' : 'Gerar meu link'}</button>}
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
