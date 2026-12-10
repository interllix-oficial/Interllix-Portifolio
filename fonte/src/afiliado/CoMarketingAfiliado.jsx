import { useContext, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { afBase, afCampanhas, afDisparar, afLinks } from '../api.js';
import { dataHora } from './util.js';

const campo = { paddingLeft: '16px' };
const vazio = { nome: '', assunto: '', mensagem: '', contatos: '' };

// Automação de Co-marketing: disparo conjunto de e-mails para a base combinada
// (os seus contatos + os clientes do profissional parceiro).
export default function CoMarketingAfiliado() {
  const { usuario } = useContext(AppContext);
  const [links, setLinks] = useState(null);
  const [lista, setLista] = useState([]);
  const [linkId, setLinkId] = useState('');
  const [f, setF] = useState(vazio);
  const [base, setBase] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [enviando, setEnviando] = useState(false);
  const avisos = useRef(null);

  const carregar = () => Promise.all([afLinks(usuario.id), afCampanhas(usuario.id)])
    .then(([l, c]) => { const ativos = l.filter((x) => x.ativo); setLinks(ativos); setLista(c); setLinkId((id) => id || (ativos[0] ? String(ativos[0].id) : '')); })
    .catch((e) => { setErro(e.message); setLinks((x) => x || []); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setBase(null);
    if (linkId) afBase(usuario.id, linkId).then(setBase).catch(() => {});
  }, [linkId]); // eslint-disable-line react-hooks/exhaustive-deps

  const meus = f.contatos.split(/[\s,;]+/).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).length;

  async function enviar(e) {
    e.preventDefault();
    setErro(''); setMsg(''); setEnviando(true);
    try {
      const c = await afDisparar({ afiliadoId: usuario.id, linkId: Number(linkId), ...f });
      if (c.enviados === 0) {
        // a campanha foi registrada (aparece abaixo), mas nenhum e-mail saiu: mostra o motivo
        setErro(`Nenhum e-mail foi enviado. ${c.erro || ''}`.trim());
      } else {
        setMsg(`Campanha enviada: ${c.enviados} e-mail(s) entregues ao provedor${c.falhas ? ` e ${c.falhas} falha(s)` : ''}.`);
        setF(vazio);
      }
      await carregar();
    } catch (err) { setErro(err.message); }
    setEnviando(false);
    // o aviso fica no topo da página: leva a tela até ele, senão parece que o botão não fez nada
    setTimeout(() => { if (avisos.current) avisos.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Co-marketing</h1>
        <p className="page-subtitle">Dispare e-mails conjuntos com um profissional parceiro para uma base de contatos combinada</p>
      </div>
      <div className="page-content">
        <div ref={avisos}>
          {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        </div>

        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header"><h2 className="card-title">Nova campanha conjunta</h2><Icon name="send" /></div>
          {links !== null && links.length === 0 ? (
            <p className="cl-vazio">Para criar uma campanha conjunta, gere antes um link em "Meus Links": o profissional daquela oferta é o seu parceiro.</p>
          ) : (
            <form onSubmit={enviar}>
              <div className="grid-2-eq" style={{ marginBottom: 0 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="cm-link">Parceiro e oferta</label>
                  <select id="cm-link" className="form-input" style={campo} value={linkId} onChange={(e) => setLinkId(e.target.value)}>
                    {(links || []).map((l) => <option key={l.id} value={l.id}>{l.meiNome} — {l.produtoNome}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="cm-nome">Nome da campanha</label>
                  <input id="cm-nome" className="form-input" style={campo} maxLength={150} placeholder="Ex: Promoção de novembro" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cm-assunto">Assunto do e-mail</label>
                <input id="cm-assunto" className="form-input" style={campo} maxLength={200} value={f.assunto} onChange={(e) => setF({ ...f, assunto: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cm-msg">Mensagem</label>
                <textarea id="cm-msg" className="form-input" style={{ ...campo, minHeight: '120px', paddingTop: '12px' }} maxLength={2000} value={f.mensagem} onChange={(e) => setF({ ...f, mensagem: e.target.value })} required />
                <p className="cl-nota" style={{ margin: '4px 0 0' }}>O seu link exclusivo e a assinatura "em parceria com o profissional" são adicionados ao final do e-mail.</p>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cm-contatos">Seus contatos (opcional)</label>
                <textarea id="cm-contatos" className="form-input" style={{ ...campo, minHeight: '80px', paddingTop: '12px' }} placeholder="um e-mail por linha, ou separados por vírgula" value={f.contatos} onChange={(e) => setF({ ...f, contatos: e.target.value })} />
              </div>
              <div className="af-base">
                <strong>Base combinada:</strong> {meus} contato(s) seus{base ? ` + até ${base.clientesDoParceiro} cliente(s) do parceiro` : ''}, no máximo {base ? base.limite : 40} e-mails por disparo.
                <span> Os endereços do parceiro não são mostrados para você.</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto', padding: '12px 24px' }} disabled={enviando || !linkId}>{enviando ? 'Enviando...' : 'Enviar campanha'}</button>
              </div>
            </form>
          )}
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">Campanhas enviadas</h2><Icon name="clock" /></div>
          {lista.length === 0 ? <p className="cl-vazio">Nenhuma campanha enviada ainda.</p> : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>Data</th><th>Campanha</th><th>Parceiro</th><th>Destinatários</th><th>Enviados</th><th>Falhas</th><th>Situação</th></tr></thead>
                <tbody>
                  {lista.map((c) => (
                    <tr key={c.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dataHora(c.data)}</td>
                      <td><strong>{c.nome}</strong><div className="af-sub">{c.assunto}</div></td>
                      <td>{c.parceiro}<div className="af-sub">{c.produto}</div></td>
                      <td>{c.destinatarios}</td>
                      <td>{c.enviados}</td>
                      <td>{c.falhas}</td>
                      <td title={c.erro || ''}>{c.enviados === 0 ? 'Não enviada' : c.falhas ? 'Parcial' : 'Enviada'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
