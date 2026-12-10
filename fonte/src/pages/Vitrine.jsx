import { useContext, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import { criarProduto, excluirProduto, listarProdutos } from '../api.js';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const vazio = { nome: '', descricao: '', preco: '' };

// Vitrine do MEI: os produtos cadastrados aqui aparecem na Vitrine Digital dos clientes.
export default function Vitrine() {
  const { usuario } = useContext(AppContext);
  const [lista, setLista] = useState(null);
  const [f, setF] = useState(vazio);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = () => listarProdutos(usuario.id).then((d) => { setLista(d); setErro(''); }).catch((e) => { setErro(e.message); setLista([]); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(e) {
    e.preventDefault();
    const preco = Number(String(f.preco).replace(',', '.'));
    if (!f.nome.trim()) { setErro('Informe o nome do produto.'); return; }
    if (!Number.isFinite(preco) || preco < 0) { setErro('Informe um preço válido.'); return; }
    setSalvando(true); setErro('');
    try {
      await criarProduto({ usuarioId: usuario.id, nome: f.nome.trim(), descricao: f.descricao.trim(), preco });
      setF(vazio);
      await carregar();
    } catch (err) { setErro(err.message); }
    setSalvando(false);
  }

  async function remover(p) {
    if (!window.confirm(`Remover "${p.nome}" da vitrine?`)) return;
    try { await excluirProduto(p.id, usuario.id); await carregar(); } catch (err) { setErro(err.message); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Vitrine Digital</h1>
        <p className="page-subtitle">Cadastre os produtos que seus clientes veem no catálogo</p>
      </div>
      <div className="page-content">
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header"><h2 className="card-title">Novo produto</h2><Icon name="plus" /></div>
          <form onSubmit={salvar}>
            <div className="grid-2-eq" style={{ marginBottom: 0 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-nome">Nome</label>
                <input id="p-nome" className="form-input" style={{ paddingLeft: '16px' }} maxLength={120} placeholder="Ex: Shampoo hidratante" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-preco">Preço (R$)</label>
                <input id="p-preco" className="form-input" style={{ paddingLeft: '16px' }} inputMode="decimal" placeholder="0,00" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="p-desc">Descrição (opcional)</label>
              <textarea id="p-desc" className="form-input" style={{ paddingLeft: '16px', paddingTop: '12px', minHeight: '80px', resize: 'vertical' }} maxLength={300} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" style={{ width: 'auto', padding: '12px 24px' }} disabled={salvando}>{salvando ? 'Salvando...' : 'Adicionar à vitrine'}</button>
            </div>
          </form>
        </div>

        {lista !== null && lista.length === 0 && <p style={{ color: 'var(--color-text-muted)' }}>Sua vitrine está vazia. Adicione o primeiro produto.</p>}
        <div className="cl-produtos">
          {(lista || []).map((p) => (
            <article className="cl-produto" key={p.id}>
              <div className="cl-produto-img" aria-hidden="true">{p.nome.trim().charAt(0).toUpperCase()}</div>
              <h3>{p.nome}</h3>
              {p.descricao && <p className="cl-produto-desc">{p.descricao}</p>}
              <div className="cl-produto-rodape">
                <strong>{moeda(p.preco)}</strong>
                <button className="adm-del" onClick={() => remover(p)}><Icon name="trash-2" size={14} /> Remover</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
