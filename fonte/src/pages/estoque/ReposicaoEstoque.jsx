import { useContext, useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import PremiumInline from '../../components/PremiumInline.jsx';
import { AppContext } from '../../contexto.js';
import { listarReposicao, registrarCompra } from '../../api.js';
import { hojeIso, moeda } from '../../cliente/util.js';

const ORIGEM = {
  MAIS_BARATO: 'Fornecedor mais barato do seu catálogo',
  PREFERIDO: 'Fornecedor preferido do produto',
  SEM_FORNECEDOR: 'Sem fornecedor: cadastre o produto no catálogo de um fornecedor',
};

// Gatilho de reposição (Premium): o que bateu no mínimo, com sugestão de quanto e de quem comprar.
export default function ReposicaoEstoque({ onCotar, recarregar }) {
  const { usuario, premium } = useContext(AppContext);
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [aguarde, setAguarde] = useState(null);

  const carregar = () => listarReposicao(usuario.id).then(setLista).catch((e) => setErro(e.message));
  useEffect(() => { if (premium) carregar(); }, [premium]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!premium) {
    return <PremiumInline titulo="Gatilho de reposição" chamada="Avisamos quando um produto chega ao estoque mínimo, sugerimos quanto repor e de qual fornecedor comprar, e você pede cotação com um clique." />;
  }

  async function comprar(r) {
    const unit = Number(r.precoCusto);
    if (!window.confirm(`Registrar compra de ${r.qtdSugerida}x "${r.nome}" de ${r.fornecedorNome} por ${moeda(unit)} cada (${moeda(unit * r.qtdSugerida)})?`)) return;
    setErro(''); setMsg(''); setAguarde(r.itemId);
    try {
      await registrarCompra({ usuarioId: usuario.id, fornecedorId: r.fornecedorId, produto: r.nome, quantidade: r.qtdSugerida, precoUnitario: unit, data: hojeIso() });
      setMsg(`Compra registrada: ${r.qtdSugerida} un. de "${r.nome}" entraram no estoque.`);
      await carregar();
      await recarregar();
    } catch (e) { setErro(e.message); } finally { setAguarde(null); }
  }

  return (
    <>
      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      {lista !== null && lista.length === 0 && !erro && (
        <div className="card es-ok-box"><div className="stat-icon purple"><Icon name="check" size={24} /></div>
          <div><h3 className="fo-nome">Tudo em dia</h3><p className="cl-vazio" style={{ margin: 0 }}>Nenhum produto está no estoque mínimo. Avisamos por e-mail quando algum chegar lá.</p></div></div>
      )}
      <div className="fo-grid">
        {(lista || []).map((r) => (
          <div className="card fo-card" key={r.itemId}>
            <div className="fo-topo">
              <div>
                <h3 className="fo-nome">{r.nome}</h3>
                <span className={`es-chip ${r.quantidade <= 0 ? 'zerado' : 'baixo'}`}>{r.quantidade <= 0 ? 'Zerado' : `Restam ${r.quantidade}`}</span>
              </div>
              <small className="af-sub">mínimo {r.estoqueMinimo}</small>
            </div>
            <p className="fo-ganho" style={{ marginTop: '12px' }}>Sugestão: repor <strong>{r.qtdSugerida} un.</strong>
              {r.custoEstimado != null && <> · custo estimado <strong>{moeda(r.custoEstimado)}</strong></>}</p>
            <p className="fo-nota" style={{ marginTop: '8px' }}>
              {r.fornecedorNome ? <><strong>{r.fornecedorNome}</strong>{r.precoCusto != null && <> a {moeda(r.precoCusto)}/un.</>} · </> : null}{ORIGEM[r.origemSugestao]}
            </p>
            <div className="es-acoes" style={{ marginTop: '12px' }}>
              <button className="btn btn-secondary" style={{ width: 'auto', padding: '10px 14px' }} onClick={() => onCotar(r)}>
                <Icon name="message-circle" size={16} /> Cotar no WhatsApp
              </button>
              {r.fornecedorId && r.precoCusto != null && (
                <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 14px' }} disabled={aguarde === r.itemId} onClick={() => comprar(r)}>
                  {aguarde === r.itemId ? 'Registrando...' : 'Registrar compra sugerida'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
