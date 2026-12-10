import { useContext, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import ModalIx from '../../components/ModalIx.jsx';
import { AppContext } from '../../contexto.js';
import { ajustarEstoque, alterarItemEstoque, criarItemEstoque, excluirItemEstoque } from '../../api.js';
import { moeda } from '../../cliente/util.js';

const campo = { paddingLeft: '16px' };
const botao = { width: 'auto', padding: '12px 20px' };
const numero = (t) => Number(String(t).replace(',', '.'));
const vazio = { nome: '', quantidade: '0', estoqueMinimo: '0', qtdReposicao: '10', custo: '', fornecedorId: '' };
const ROTULO = { OK: 'Em dia', BAIXO: 'Baixo', ZERADO: 'Zerado' };

export default function ItensEstoque({ dados, fornecedores, recarregar }) {
  const { usuario, abrirPlanos } = useContext(AppContext);
  const [form, setForm] = useState(vazio);
  const [editando, setEditando] = useState(null); // id | null
  const [formAberto, setFormAberto] = useState(false);
  const [ajuste, setAjuste] = useState(null); // item
  const [ajF, setAjF] = useState({ tipo: 'ENTRADA', qtd: '1', motivo: '' });
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [aguarde, setAguarde] = useState(false);

  const itens = dados.itens;
  const baixos = itens.filter((i) => i.situacao !== 'OK').length;
  const valorTotal = itens.reduce((s, i) => s + Number(i.valorEmEstoque || 0), 0);
  const noLimite = !dados.premium && itens.length >= dados.limite;

  function abrirNovo() { setEditando(null); setForm(vazio); setErro(''); setFormAberto(true); }
  function abrirEdicao(i) {
    setEditando(i.id); setErro(''); setFormAberto(true);
    setForm({ nome: i.nome, quantidade: String(i.quantidade), estoqueMinimo: String(i.estoqueMinimo), qtdReposicao: String(i.qtdReposicao),
      custo: i.custoUnitario == null ? '' : String(i.custoUnitario).replace('.', ','), fornecedorId: i.fornecedorId ? String(i.fornecedorId) : '' });
  }

  async function salvar(e) {
    e.preventDefault();
    setErro(''); setMsg('');
    const qtd = Math.floor(numero(form.quantidade)), min = Math.floor(numero(form.estoqueMinimo)), rep = Math.floor(numero(form.qtdReposicao));
    const custo = form.custo.trim() === '' ? null : numero(form.custo);
    if (!form.nome.trim()) return setErro('Informe o nome do produto.');
    if (!Number.isFinite(qtd) || qtd < 0) return setErro('Informe uma quantidade válida.');
    if (!Number.isFinite(min) || min < 0) return setErro('Informe um estoque mínimo válido.');
    if (!Number.isFinite(rep) || rep < 1) return setErro('A quantidade de reposição deve ser de pelo menos 1.');
    if (custo !== null && (!Number.isFinite(custo) || custo < 0)) return setErro('Informe um custo válido.');
    const corpo = { usuarioId: usuario.id, nome: form.nome.trim(), quantidade: qtd, estoqueMinimo: min, qtdReposicao: rep, custoUnitario: custo, fornecedorId: form.fornecedorId ? Number(form.fornecedorId) : null };
    setAguarde(true);
    try {
      if (editando) await alterarItemEstoque(editando, corpo); else await criarItemEstoque(corpo);
      setMsg(editando ? 'Produto atualizado.' : 'Produto adicionado ao estoque.');
      setFormAberto(false);
      await recarregar();
    } catch (err) { setErro(err.message); } finally { setAguarde(false); }
  }

  async function confirmarAjuste() {
    setErro('');
    const q = Math.floor(numero(ajF.qtd));
    if (!Number.isFinite(q) || q < 1) return setErro('Informe a quantidade.');
    setAguarde(true);
    try {
      await ajustarEstoque(ajuste.id, { usuarioId: usuario.id, delta: ajF.tipo === 'ENTRADA' ? q : -q, motivo: ajF.motivo });
      setAjuste(null); setMsg('Estoque atualizado.');
      await recarregar();
    } catch (err) { setErro(err.message); } finally { setAguarde(false); }
  }

  async function remover(i) {
    if (!window.confirm(`Remover "${i.nome}" do estoque?`)) return;
    setErro('');
    try { await excluirItemEstoque(i.id, usuario.id); setMsg('Produto removido.'); await recarregar(); } catch (err) { setErro(err.message); }
  }

  return (
    <>
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="stat-card"><div className="stat-icon purple"><Icon name="package" size={24} /></div><p className="stat-label">Produtos no estoque</p>
          <p className="stat-value">{itens.length}{!dados.premium && <span className="es-limite"> / {dados.limite}</span>}</p></div>
        <div className="stat-card"><div className="stat-icon pink"><Icon name="alert-triangle" size={24} /></div><p className="stat-label">Abaixo do mínimo</p><p className="stat-value">{baixos}</p></div>
        <div className="stat-card"><div className="stat-icon blue"><Icon name="dollar-sign" size={24} /></div><p className="stat-label">Valor em estoque</p><p className="stat-value">{moeda(valorTotal)}</p></div>
      </div>

      {!dados.premium && (
        <div className={`es-limite-box ${noLimite ? 'cheio' : ''}`} role="status">
          <div className="es-barra" aria-hidden="true"><div style={{ width: `${Math.min(100, (itens.length / dados.limite) * 100)}%` }} /></div>
          <p>
            {noLimite ? `Você usou os ${dados.limite} produtos do plano Gratuito. ` : `Plano Gratuito: ${itens.length} de ${dados.limite} produtos. `}
            <button className="es-link" onClick={abrirPlanos}>Premium libera estoque sem limite e a reposição automática.</button>
          </p>
        </div>
      )}

      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" style={botao} disabled={noLimite} onClick={abrirNovo}><Icon name="plus" size={18} /> Novo produto</button>
      </div>

      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && !ajuste && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

      {formAberto && (
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header"><h2 className="card-title">{editando ? 'Editar produto' : 'Cadastrar produto'}</h2></div>
          <form onSubmit={salvar}>
            <div className="grid-2-eq" style={{ marginBottom: 0 }}>
              <div className="form-group"><label className="form-label" htmlFor="e-nome">Produto</label>
                <input id="e-nome" className="form-input" style={campo} maxLength={120} placeholder="Ex: Shampoo profissional 1L" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="e-forn">Fornecedor preferido (opcional)</label>
                <select id="e-forn" className="form-input" style={campo} value={form.fornecedorId} onChange={(e) => setForm({ ...form, fornecedorId: e.target.value })}>
                  <option value="">Nenhum</option>
                  {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select></div>
              <div className="form-group"><label className="form-label" htmlFor="e-qtd">Quantidade em estoque</label>
                <input id="e-qtd" className="form-input" style={campo} inputMode="numeric" value={form.quantidade} onChange={(e) => setForm({ ...form, quantidade: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="e-min">Estoque mínimo (avisa ao chegar aqui)</label>
                <input id="e-min" className="form-input" style={campo} inputMode="numeric" value={form.estoqueMinimo} onChange={(e) => setForm({ ...form, estoqueMinimo: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="e-rep">Quanto repor de cada vez</label>
                <input id="e-rep" className="form-input" style={campo} inputMode="numeric" value={form.qtdReposicao} onChange={(e) => setForm({ ...form, qtdReposicao: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="e-custo">Custo unitário R$ (opcional)</label>
                <input id="e-custo" className="form-input" style={campo} inputMode="decimal" placeholder="0,00" value={form.custo} onChange={(e) => setForm({ ...form, custo: e.target.value })} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button type="button" className="btn btn-secondary" style={botao} onClick={() => setFormAberto(false)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" style={botao} disabled={aguarde}>{aguarde ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="card-title">Seu estoque</h2><Icon name="package" /></div>
        {itens.length === 0 ? <p className="cl-vazio">Nenhum produto no estoque ainda. Cadastre o primeiro para acompanhar as quantidades.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Produto</th><th>Qtd</th><th>Mínimo</th><th>Situação</th><th>Custo un.</th><th>Fornecedor</th><th></th></tr></thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.id}>
                    <td><strong>{i.nome}</strong></td>
                    <td>{i.quantidade}</td>
                    <td>{i.estoqueMinimo}</td>
                    <td><span className={`es-chip ${i.situacao.toLowerCase()}`}>{ROTULO[i.situacao]}</span></td>
                    <td>{i.custoUnitario == null ? '—' : moeda(i.custoUnitario)}</td>
                    <td>{i.fornecedorNome || '—'}</td>
                    <td>
                      <div className="es-acoes">
                        <button className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} onClick={() => { setAjuste(i); setAjF({ tipo: 'ENTRADA', qtd: '1', motivo: '' }); setErro(''); }}>Ajustar</button>
                        <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} onClick={() => abrirEdicao(i)}>Editar</button>
                        <button className="cl-link" aria-label={`Remover ${i.nome}`} onClick={() => remover(i)}>×</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="fo-nota">Quando você registra uma compra em Fornecedores de um produto com o mesmo nome, as unidades entram no estoque sozinhas.</p>
      </div>

      {ajuste && (
        <ModalIx titulo={`Ajustar "${ajuste.nome}"`} subtitulo={`Hoje há ${ajuste.quantidade} unidade(s).`} onFechar={() => setAjuste(null)}
          rodape={<>
            <button className="fg-foot-btn" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={aguarde} onClick={confirmarAjuste}>{aguarde ? 'Salvando...' : 'Confirmar'}</button>
            <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={() => setAjuste(null)}>Cancelar</button>
          </>}>
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          <div className="es-seg" role="group" aria-label="Tipo de ajuste">
            <button type="button" className={ajF.tipo === 'ENTRADA' ? 'on' : ''} onClick={() => setAjF({ ...ajF, tipo: 'ENTRADA' })}>Entrada (+)</button>
            <button type="button" className={ajF.tipo === 'SAIDA' ? 'on' : ''} onClick={() => setAjF({ ...ajF, tipo: 'SAIDA' })}>Saída (−)</button>
          </div>
          <div className="form-group"><label className="form-label" htmlFor="aj-qtd">Quantidade</label>
            <input id="aj-qtd" className="form-input" style={campo} inputMode="numeric" value={ajF.qtd} onChange={(e) => setAjF({ ...ajF, qtd: e.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="aj-mot">Motivo (opcional)</label>
            <input id="aj-mot" className="form-input" style={campo} maxLength={100} placeholder="Ex: usado em atendimento, perda, inventário" value={ajF.motivo} onChange={(e) => setAjF({ ...ajF, motivo: e.target.value })} /></div>
        </ModalIx>
      )}
    </>
  );
}
