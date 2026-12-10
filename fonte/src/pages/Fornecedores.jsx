import { useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import {
  adicionarProdutoFornecedor, alterarFornecedor, criarFornecedor, criarProduto, excluirCompra, excluirFornecedor,
  listarCompras, listarFornecedores, registrarCompra, removerProdutoFornecedor,
} from '../api.js';
import { formatarCnpj, formatarTelefone, soDigitos } from '../utils/validacao.js';
import { hojeIso, dataBr, linkWhatsApp } from '../cliente/util.js';
import MatrizCustoQualidade from '../components/MatrizCustoQualidade.jsx';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (txt) => Number(String(txt).replace(',', '.'));
const campo = { paddingLeft: '16px' };
const botao = { width: 'auto', padding: '12px 20px' };
const vazioForn = { nome: '', cnpj: '', pix: '', telefone: '' };

// Estrelas de avaliação (1 a 5): o MEI avalia pontualidade e qualidade do fornecedor
function Estrelas({ valor, onChange }) {
  return (
    <div className="fo-estrelas" role="group" aria-label="Avaliação do fornecedor">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= (valor || 0) ? 'on' : ''} onClick={() => onChange(n === valor ? null : n)}
          aria-label={`${n} estrela${n > 1 ? 's' : ''}`} title={`${n} estrela${n > 1 ? 's' : ''}`}>★</button>
      ))}
    </div>
  );
}

function Modal({ titulo, subtitulo, onFechar, children, rodape }) {
  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }}><Icon name="link" size={24} /></div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 500, lineHeight: 1.5 }}>{titulo}</h2>
              {subtitulo && <p style={{ fontSize: '14px', color: 'var(--color-text-muted)' }}>{subtitulo}</p>}
            </div>
          </div>
          <button className="fg-close" onClick={onFechar} aria-label="Fechar"><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">{children}</div>
        <div className="fg-modal-foot">{rodape}</div>
      </div>
    </div>,
    document.body
  );
}

// Registro de compra: fica no histórico e alimenta a variação de preço de cada produto
function CompraModal({ fornecedores, preset, onSalvar, onFechar }) {
  const [f, setF] = useState({ fornecedorId: String(preset.fornecedorId || fornecedores[0]?.id || ''), produto: preset.produto || '', quantidade: '1', preco: preset.preco ? String(preset.preco).replace('.', ',') : '', data: hojeIso() });
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const forn = fornecedores.find((x) => String(x.id) === f.fornecedorId);
  const qtd = Math.floor(numero(f.quantidade));
  const preco = numero(f.preco);
  const total = Number.isFinite(qtd) && Number.isFinite(preco) ? qtd * preco : 0;

  async function salvar() {
    if (!f.produto.trim()) { setErro('Informe o produto comprado.'); return; }
    if (!(qtd >= 1)) { setErro('Informe uma quantidade válida.'); return; }
    if (!(preco > 0)) { setErro('Informe o valor unitário.'); return; }
    setAguarde(true); setErro('');
    try { await onSalvar({ fornecedorId: Number(f.fornecedorId), produto: f.produto.trim(), quantidade: qtd, precoUnitario: preco, data: f.data }); }
    catch (e) { setErro(e.message); setAguarde(false); }
  }

  return (
    <Modal titulo="Registrar compra" subtitulo="Guarde o valor pago para negociar melhor depois" onFechar={onFechar}
      rodape={<>
        <button className="fg-foot-btn" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={aguarde} onClick={salvar}>{aguarde ? 'Salvando...' : 'Registrar compra'}</button>
        <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Cancelar</button>
      </>}>
      <div className="form-group">
        <label className="form-label" htmlFor="c-forn">Fornecedor</label>
        <select id="c-forn" className="form-input" style={campo} value={f.fornecedorId} onChange={(e) => setF({ ...f, fornecedorId: e.target.value })}>
          {fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="c-prod">Produto</label>
        <input id="c-prod" className="form-input" style={campo} list="c-prod-lista" maxLength={120} placeholder="Ex: Shampoo 5L" value={f.produto} onChange={(e) => setF({ ...f, produto: e.target.value })} />
        <datalist id="c-prod-lista">{(forn?.produtos || []).map((p) => <option key={p.id} value={p.nome} />)}</datalist>
      </div>
      <div className="grid-2-eq" style={{ marginBottom: 0 }}>
        <div className="form-group"><label className="form-label" htmlFor="c-qtd">Quantidade</label>
          <input id="c-qtd" className="form-input" style={campo} inputMode="numeric" value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: e.target.value })} /></div>
        <div className="form-group"><label className="form-label" htmlFor="c-preco">Valor unitário (R$)</label>
          <input id="c-preco" className="form-input" style={campo} inputMode="decimal" placeholder="0,00" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} /></div>
      </div>
      <div className="form-group"><label className="form-label" htmlFor="c-data">Data da compra</label>
        <input id="c-data" type="date" className="form-input" style={campo} max={hojeIso()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></div>
      <p className="fo-total">Total: <strong>{moeda(total)}</strong></p>
      {erro && <p style={{ color: '#dc2626' }}>{erro}</p>}
    </Modal>
  );
}

// Revender: leva um produto do fornecedor para a Vitrine do MEI (o cliente passa a ver e comprar dele)
function RevenderModal({ produto, fornecedor, onSalvar, onFechar }) {
  const sugerido = Math.round(Number(produto.precoCusto) * 1.5 * 100) / 100;
  const [venda, setVenda] = useState(String(sugerido).replace('.', ','));
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const v = numero(venda);
  const lucro = Number.isFinite(v) ? v - Number(produto.precoCusto) : 0;
  const margem = Number.isFinite(v) && v > 0 ? (lucro / v) * 100 : 0;

  async function salvar() {
    if (!(v > 0)) { setErro('Informe o preço de venda.'); return; }
    setAguarde(true); setErro('');
    try { await onSalvar(v); } catch (e) { setErro(e.message); setAguarde(false); }
  }

  return (
    <Modal titulo="Revender na minha vitrine" subtitulo={`${produto.nome} · ${fornecedor.nome}`} onFechar={onFechar}
      rodape={<>
        <button className="fg-foot-btn" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={aguarde} onClick={salvar}>{aguarde ? 'Adicionando...' : 'Adicionar à vitrine'}</button>
        <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Cancelar</button>
      </>}>
      <p className="fo-resumo">Você paga <strong>{moeda(produto.precoCusto)}</strong> ao fornecedor. Defina por quanto vai vender aos seus clientes.</p>
      <div className="form-group">
        <label className="form-label" htmlFor="r-venda">Preço de venda (R$)</label>
        <input id="r-venda" className="form-input" style={campo} inputMode="decimal" value={venda} onChange={(e) => setVenda(e.target.value)} />
      </div>
      <div className="fo-lucro">
        <div><span>Lucro por unidade</span><strong style={{ color: lucro >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>{moeda(lucro)}</strong></div>
        <div><span>Margem</span><strong>{margem.toFixed(0)}%</strong></div>
      </div>
      <p className="fo-nota">Sugestão: custo + 50%. Você ganha na revenda e o fornecedor ganha a cada reposição que você compra.</p>
      {erro && <p style={{ color: '#dc2626' }}>{erro}</p>}
    </Modal>
  );
}

export default function Fornecedores() {
  const { usuario } = useContext(AppContext);
  const [forns, setForns] = useState(null);
  const [compras, setCompras] = useState([]);
  const [formAberto, setFormAberto] = useState(false);
  const [form, setForm] = useState(vazioForn);
  const [novoProd, setNovoProd] = useState({}); // { [fornecedorId]: { nome, preco } }
  const [modalCompra, setModalCompra] = useState(null); // preset | null
  const [modalVenda, setModalVenda] = useState(null); // { produto, fornecedor } | null
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = () => Promise.all([listarFornecedores(usuario.id), listarCompras(usuario.id)])
    .then(([f, c]) => { setForns(f); setCompras(c); setErro(''); })
    .catch((e) => { setErro(e.message); setForns((x) => x || []); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const executa = async (fn, ok) => {
    setErro(''); setMsg('');
    try { await fn(); if (ok) setMsg(ok); await carregar(); return true; } catch (e) { setErro(e.message); return false; }
  };

  async function criar(e) {
    e.preventDefault();
    if (!form.nome.trim()) { setErro('Informe o nome do fornecedor.'); return; }
    setSalvando(true);
    const ok = await executa(() => criarFornecedor({ usuarioId: usuario.id, ...form, nome: form.nome.trim() }), 'Fornecedor cadastrado.');
    if (ok) { setForm(vazioForn); setFormAberto(false); }
    setSalvando(false);
  }

  const avaliar = (f, nota) => executa(() => alterarFornecedor(f.id, { usuarioId: usuario.id, nome: f.nome, cnpj: f.cnpj, pix: f.pix, telefone: f.telefone, avaliacao: nota }));
  const remover = (f) => window.confirm(`Excluir o fornecedor "${f.nome}"? O histórico de compras dele continua guardado.`) && executa(() => excluirFornecedor(f.id, usuario.id), 'Fornecedor excluído.');

  function addProduto(f) {
    const p = novoProd[f.id] || {};
    const preco = numero(p.preco || '');
    if (!p.nome || !p.nome.trim()) { setErro('Informe o nome do produto.'); return; }
    if (!(preco >= 0) || p.preco === '' || p.preco === undefined) { setErro('Informe o preço de custo.'); return; }
    executa(() => adicionarProdutoFornecedor(f.id, { usuarioId: usuario.id, nome: p.nome.trim(), precoCusto: preco })).then((ok) => {
      if (ok) setNovoProd((s) => ({ ...s, [f.id]: { nome: '', preco: '' } }));
    });
  }

  // Variação do preço unitário em relação à compra anterior do mesmo produto
  const variacoes = useMemo(() => {
    const ordem = [...compras].sort((a, b) => (a.data + String(a.id).padStart(10, '0')).localeCompare(b.data + String(b.id).padStart(10, '0')));
    const ultimo = {}; const out = {};
    for (const c of ordem) {
      const k = c.produto.trim().toLowerCase();
      if (ultimo[k] !== undefined) out[c.id] = ((Number(c.precoUnitario) - ultimo[k]) / ultimo[k]) * 100;
      ultimo[k] = Number(c.precoUnitario);
    }
    return out;
  }, [compras]);

  const totalGasto = compras.reduce((t, c) => t + Number(c.total), 0);
  const lista = forns || [];

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Fornecedores</h1>
        <p className="page-subtitle">Produtos para comprar, usar e revender, com o histórico de preços</p>
      </div>
      <div className="page-content">
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div className="stat-card"><div className="stat-icon purple"><Icon name="link" size={24} /></div><p className="stat-label">Fornecedores</p><p className="stat-value">{lista.length}</p></div>
          <div className="stat-card"><div className="stat-icon pink"><Icon name="dollar-sign" size={24} /></div><p className="stat-label">Total comprado</p><p className="stat-value">{moeda(totalGasto)}</p></div>
          <div className="stat-card"><div className="stat-icon blue"><Icon name="file-text" size={24} /></div><p className="stat-label">Compras registradas</p><p className="stat-value">{compras.length}</p></div>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={botao} onClick={() => setFormAberto(!formAberto)}><Icon name="plus" size={18} /> Novo fornecedor</button>
          <button className="btn btn-secondary" style={botao} disabled={lista.length === 0} onClick={() => setModalCompra({})}>Registrar compra</button>
        </div>

        {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

        {formAberto && (
          <div className="card" style={{ marginBottom: '24px' }}>
            <div className="card-header"><h2 className="card-title">Cadastrar fornecedor</h2></div>
            <form onSubmit={criar}>
              <div className="grid-2-eq" style={{ marginBottom: 0 }}>
                <div className="form-group"><label className="form-label" htmlFor="f-nome">Nome / Razão social</label>
                  <input id="f-nome" className="form-input" style={campo} maxLength={150} placeholder="Ex: Distribuidora Beleza Ltda" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="f-cnpj">CNPJ (opcional)</label>
                  <input id="f-cnpj" className="form-input" style={campo} inputMode="numeric" placeholder="00.000.000/0000-00" value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: formatarCnpj(e.target.value) })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="f-pix">Chave PIX (opcional)</label>
                  <input id="f-pix" className="form-input" style={campo} maxLength={120} value={form.pix} onChange={(e) => setForm({ ...form, pix: e.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="f-tel">WhatsApp / telefone (opcional)</label>
                  <input id="f-tel" className="form-input" style={campo} inputMode="numeric" placeholder="(00) 00000-0000" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: formatarTelefone(e.target.value) })} /></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button type="button" className="btn btn-secondary" style={botao} onClick={() => setFormAberto(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" style={botao} disabled={salvando}>{salvando ? 'Salvando...' : 'Cadastrar'}</button>
              </div>
            </form>
          </div>
        )}

        {forns !== null && lista.length === 0 && !erro && <p className="cl-vazio">Nenhum fornecedor ainda. Cadastre o primeiro para montar o catálogo e registrar suas compras.</p>}
        <div className="fo-grid">
          {lista.map((f) => {
            const np = novoProd[f.id] || { nome: '', preco: '' };
            return (
              <div className="card fo-card" key={f.id}>
                <div className="fo-topo">
                  <div>
                    <h3 className="fo-nome">{f.nome}</h3>
                    <Estrelas valor={f.avaliacao} onChange={(n) => avaliar(f, n)} />
                  </div>
                  <button className="adm-del" onClick={() => remover(f)}><Icon name="trash-2" size={14} /> Excluir</button>
                </div>
                <div className="fo-dados">
                  {f.cnpj && <span>CNPJ {formatarCnpj(f.cnpj)}</span>}
                  {f.pix && <span>PIX: {f.pix}</span>}
                  {f.telefone && (
                    <a href={linkWhatsApp(f.telefone, `Olá, ${f.nome}! Gostaria de fazer uma cotação.`)} target="_blank" rel="noreferrer">WhatsApp {formatarTelefone(f.telefone)}</a>
                  )}
                </div>
                <p className="fo-ganho">Você já comprou <strong>{moeda(f.totalComprado)}</strong> aqui ({f.qtdCompras} compra{f.qtdCompras === 1 ? '' : 's'})</p>

                <p className="form-label" style={{ marginTop: '12px' }}>Catálogo do fornecedor</p>
                {f.produtos.length === 0 && <p className="cl-vazio" style={{ margin: '4px 0 8px' }}>Nenhum produto cadastrado.</p>}
                {f.produtos.map((p) => (
                  <div className="fo-prod" key={p.id}>
                    <div><strong>{p.nome}</strong><small>custo {moeda(p.precoCusto)}</small></div>
                    <div className="fo-prod-acoes">
                      <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} onClick={() => setModalCompra({ fornecedorId: f.id, produto: p.nome, preco: p.precoCusto })}>Comprar</button>
                      <button className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} onClick={() => setModalVenda({ produto: p, fornecedor: f })}>Revender</button>
                      <button className="cl-link" aria-label={`Remover ${p.nome}`} onClick={() => executa(() => removerProdutoFornecedor(f.id, p.id, usuario.id))}>×</button>
                    </div>
                  </div>
                ))}
                <div className="fo-novo-prod">
                  <input className="form-input" style={campo} maxLength={120} placeholder="Produto" aria-label="Nome do produto" value={np.nome} onChange={(e) => setNovoProd({ ...novoProd, [f.id]: { ...np, nome: e.target.value } })} />
                  <input className="form-input" style={campo} inputMode="decimal" placeholder="Custo R$" aria-label="Preço de custo" value={np.preco} onChange={(e) => setNovoProd({ ...novoProd, [f.id]: { ...np, preco: e.target.value } })} />
                  <button className="btn btn-secondary" style={{ width: 'auto', padding: '10px 14px' }} onClick={() => addProduto(f)}>Adicionar</button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card" style={{ marginTop: '24px' }}>
          <div className="card-header"><h2 className="card-title">Histórico de compras</h2><Icon name="clock" /></div>
          {compras.length === 0 ? <p className="cl-vazio">Nenhuma compra registrada ainda.</p> : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>Data</th><th>Fornecedor</th><th>Produto</th><th>Qtd</th><th>Valor unit.</th><th>Total</th><th>Variação</th><th></th></tr></thead>
                <tbody>
                  {compras.map((c) => {
                    const v = variacoes[c.id];
                    return (
                      <tr key={c.id}>
                        <td>{dataBr(c.data)}</td>
                        <td>{c.fornecedorNome}</td>
                        <td>{c.produto}</td>
                        <td>{c.quantidade}</td>
                        <td>{moeda(c.precoUnitario)}</td>
                        <td>{moeda(c.total)}</td>
                        <td>{v === undefined ? '—' : <span className={`fo-var ${v > 0.005 ? 'sobe' : v < -0.005 ? 'desce' : ''}`}>{v > 0.005 ? '▲' : v < -0.005 ? '▼' : '='} {Math.abs(v).toFixed(1).replace('.', ',')}%</span>}</td>
                        <td><button className="cl-link" aria-label="Excluir compra" onClick={() => window.confirm('Excluir este registro de compra?') && executa(() => excluirCompra(c.id, usuario.id))}>×</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="fo-nota">Variação = diferença do valor unitário em relação à compra anterior do mesmo produto: use para negociar contra aumentos.</p>
        </div>

        <MatrizCustoQualidade />
      </div>

      {modalCompra && (
        <CompraModal fornecedores={lista} preset={modalCompra} onFechar={() => setModalCompra(null)}
          onSalvar={async (d) => { await registrarCompra({ usuarioId: usuario.id, ...d }); setModalCompra(null); setMsg('Compra registrada.'); await carregar(); }} />
      )}
      {modalVenda && (
        <RevenderModal produto={modalVenda.produto} fornecedor={modalVenda.fornecedor} onFechar={() => setModalVenda(null)}
          onSalvar={async (preco) => {
            await criarProduto({ usuarioId: usuario.id, nome: modalVenda.produto.nome, descricao: `Fornecido por ${modalVenda.fornecedor.nome}`, preco });
            setModalVenda(null); setMsg('Produto adicionado à sua Vitrine: seus clientes já podem vê-lo.');
          }} />
      )}
    </>
  );
}
