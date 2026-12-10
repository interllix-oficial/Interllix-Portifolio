import { useContext, useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { AppContext } from '../../contexto.js';
import { criarLancamento, excluirLancamento, listarLancamentos, realizarLancamento } from '../../api.js';
import { dataBr, hojeIso, moeda } from '../../cliente/util.js';
import { CATEGORIAS } from './categorias.js';

const campo = { paddingLeft: '16px' };
const botao = { width: 'auto', padding: '12px 20px' };
const numero = (t) => Number(String(t).replace(',', '.'));
const vazio = () => ({ tipo: 'ENTRADA', descricao: '', categoria: 'Vendas', valor: '', data: hojeIso(), realizado: true });

export default function LancamentosCaixa() {
  const { usuario } = useContext(AppContext);
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(vazio);
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [aguarde, setAguarde] = useState(false);

  const carregar = () => listarLancamentos(usuario.id).then(setLista).catch((e) => setErro(e.message));
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(e) {
    e.preventDefault();
    setErro(''); setMsg('');
    const valor = numero(form.valor);
    if (!form.descricao.trim()) return setErro('Informe a descrição.');
    if (!Number.isFinite(valor) || valor <= 0) return setErro('Informe um valor maior que zero.');
    if (!form.data) return setErro('Informe a data.');
    if (form.realizado && form.data > hojeIso()) return setErro('Um lançamento com data futura só pode ser previsto.');
    setAguarde(true);
    try {
      await criarLancamento({ usuarioId: usuario.id, ...form, descricao: form.descricao.trim(), valor });
      setMsg('Lançamento salvo.'); setForm(vazio()); setAberto(false);
      await carregar();
    } catch (err) { setErro(err.message); } finally { setAguarde(false); }
  }

  async function agir(fn, ok) {
    setErro(''); setMsg('');
    try { await fn(); if (ok) setMsg(ok); await carregar(); } catch (err) { setErro(err.message); }
  }

  return (
    <>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" style={botao} onClick={() => { setAberto(!aberto); setErro(''); }}><Icon name="plus" size={18} /> Novo lançamento</button>
      </div>
      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

      {aberto && (
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header"><h2 className="card-title">Novo lançamento</h2></div>
          <form onSubmit={salvar}>
            <div className="es-seg" role="group" aria-label="Tipo">
              <button type="button" className={form.tipo === 'ENTRADA' ? 'on' : ''} onClick={() => setForm({ ...form, tipo: 'ENTRADA', categoria: 'Vendas' })}>Entrada</button>
              <button type="button" className={form.tipo === 'SAIDA' ? 'on' : ''} onClick={() => setForm({ ...form, tipo: 'SAIDA', categoria: 'Fornecedores' })}>Saída</button>
            </div>
            <div className="grid-2-eq" style={{ marginBottom: 0 }}>
              <div className="form-group"><label className="form-label" htmlFor="l-desc">Descrição</label>
                <input id="l-desc" className="form-input" style={campo} maxLength={150} placeholder="Ex: Corte + escova da Maria" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="l-cat">Categoria</label>
                <input id="l-cat" className="form-input" style={campo} list="cx-cats" maxLength={40} value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
                <datalist id="cx-cats">{CATEGORIAS.map((c) => <option key={c} value={c} />)}</datalist></div>
              <div className="form-group"><label className="form-label" htmlFor="l-val">Valor R$</label>
                <input id="l-val" className="form-input" style={campo} inputMode="decimal" placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="l-data">Data</label>
                <input id="l-data" type="date" className="form-input" style={campo} value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
            </div>
            <label className="es-check"><input type="checkbox" checked={form.realizado} onChange={(e) => setForm({ ...form, realizado: e.target.checked })} /> Já aconteceu (desmarque para lançar como previsto)</label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
              <button type="button" className="btn btn-secondary" style={botao} onClick={() => setAberto(false)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" style={botao} disabled={aguarde}>{aguarde ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="card-title">Lançamentos</h2><Icon name="wallet" /></div>
        {lista !== null && lista.length === 0 && <p className="cl-vazio">Nenhum lançamento ainda. Lance suas vendas e despesas, realizadas ou previstas, para ver a projeção do caixa.</p>}
        {lista && lista.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Valor</th><th>Situação</th><th></th></tr></thead>
              <tbody>
                {lista.map((l) => (
                  <tr key={l.id}>
                    <td>{dataBr(l.data)}</td>
                    <td>{l.descricao}</td>
                    <td>{l.categoria}</td>
                    <td className={l.tipo === 'ENTRADA' ? 'cx-pos' : 'cx-neg'}>{l.tipo === 'ENTRADA' ? '+' : '−'} {moeda(l.valor)}</td>
                    <td>
                      <span className={`es-chip ${l.realizado ? 'ok' : 'baixo'}`}>{l.realizado ? 'Realizado' : 'Previsto'}</span>
                      {l.conciliado && <span className="es-chip conc"> Conciliado</span>}
                    </td>
                    <td>
                      <div className="es-acoes">
                        {!l.realizado && <button className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} onClick={() => agir(() => realizarLancamento(l.id, usuario.id), 'Lançamento marcado como realizado.')}>Realizar</button>}
                        <button className="cl-link" aria-label="Excluir lançamento" onClick={() => window.confirm('Excluir este lançamento?') && agir(() => excluirLancamento(l.id, usuario.id))}>×</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="fo-nota">As compras que você registra em Fornecedores já entram no caixa como saídas: não lance de novo.</p>
      </div>
    </>
  );
}
