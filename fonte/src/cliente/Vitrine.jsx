import { useEffect, useState } from 'react';
import { portalMeis, portalVitrine } from '../api.js';
import { moeda } from './util.js';

// Vitrine Digital: catálogo dos produtos que cada profissional (MEI) disponibiliza.
export default function Vitrine() {
  const [meis, setMeis] = useState([]);
  const [meiId, setMeiId] = useState('');
  const [produtos, setProdutos] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => { portalMeis().then(setMeis).catch(() => {}); }, []);
  useEffect(() => {
    setProdutos(null);
    portalVitrine(meiId).then((d) => { setProdutos(d); setErro(''); }).catch((e) => { setErro(e.message); setProdutos([]); });
  }, [meiId]);

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Vitrine Digital</h1>
        <p className="page-subtitle">Veja os produtos disponibilizados pelos profissionais</p>
      </div>
      <div className="page-content">
        <div className="form-group" style={{ maxWidth: '360px' }}>
          <label className="form-label" htmlFor="v-mei">Profissional</label>
          <select id="v-mei" className="form-input" style={{ paddingLeft: '16px' }} value={meiId} onChange={(e) => setMeiId(e.target.value)}>
            <option value="">Todos</option>
            {meis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </div>
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {produtos !== null && produtos.length === 0 && !erro && <p className="cl-vazio">Nenhum produto na vitrine ainda.</p>}
        <div className="cl-produtos">
          {(produtos || []).map((p) => (
            <article className="cl-produto" key={p.id}>
              <div className="cl-produto-img" aria-hidden="true">{p.nome.trim().charAt(0).toUpperCase()}</div>
              <h3>{p.nome}</h3>
              {p.descricao && <p className="cl-produto-desc">{p.descricao}</p>}
              <div className="cl-produto-rodape">
                <strong>{moeda(p.preco)}</strong>
                <small>{p.meiNome}</small>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
