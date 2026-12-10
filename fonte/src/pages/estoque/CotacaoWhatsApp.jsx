import { useContext, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import PremiumInline from '../../components/PremiumInline.jsx';
import { AppContext } from '../../contexto.js';
import { montarCotacao } from '../../api.js';
import { formatarTelefone } from '../../utils/validacao.js';

// Cotação via WhatsApp (Premium): mensagem padrão para vários fornecedores, um link wa.me para cada.
export default function CotacaoWhatsApp({ estoque, fornecedores, linhas, setLinhas }) {
  const { usuario, premium } = useContext(AppContext);
  const [escolhidos, setEscolhidos] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const [copiado, setCopiado] = useState(null);

  if (!premium) {
    return <PremiumInline titulo="Cotação via WhatsApp" chamada="Escolha os produtos, marque os fornecedores e envie a mesma mensagem padrão para todos de uma vez, comparando preço e prazo na própria conversa." />;
  }

  const mudar = (i, parte) => setLinhas(linhas.map((l, k) => (k === i ? { ...l, ...parte } : l)));
  const alternar = (id) => setEscolhidos(escolhidos.includes(id) ? escolhidos.filter((x) => x !== id) : [...escolhidos, id]);

  async function gerar() {
    setErro(''); setResultado(null);
    const itens = linhas.filter((l) => l.produto.trim()).map((l) => ({ produto: l.produto.trim(), quantidade: Math.floor(Number(l.quantidade)) }));
    if (itens.length === 0) return setErro('Informe ao menos um produto para cotar.');
    if (itens.some((i) => !Number.isFinite(i.quantidade) || i.quantidade < 1)) return setErro('Informe a quantidade de cada produto (mínimo 1).');
    if (escolhidos.length === 0) return setErro('Marque ao menos um fornecedor.');
    setAguarde(true);
    try { setResultado(await montarCotacao({ usuarioId: usuario.id, itens, fornecedorIds: escolhidos })); } catch (e) { setErro(e.message); } finally { setAguarde(false); }
  }

  async function copiar(m) {
    try { await navigator.clipboard.writeText(m.mensagem); setCopiado(m.fornecedorId); setTimeout(() => setCopiado(null), 2000); } catch { setErro('Não consegui copiar; selecione o texto e copie.'); }
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '24px' }}>
        <div className="card-header"><h2 className="card-title">1. O que você quer cotar</h2><Icon name="package" /></div>
        <datalist id="es-nomes">{estoque.map((i) => <option key={i.id} value={i.nome} />)}</datalist>
        {linhas.map((l, i) => (
          <div className="es-linha-cot" key={i}>
            <input className="form-input" style={campo} list="es-nomes" maxLength={120} placeholder="Produto" aria-label={`Produto ${i + 1}`} value={l.produto} onChange={(e) => mudar(i, { produto: e.target.value })} />
            <input className="form-input" style={campo} inputMode="numeric" placeholder="Qtd" aria-label={`Quantidade do produto ${i + 1}`} value={l.quantidade} onChange={(e) => mudar(i, { quantidade: e.target.value })} />
            <button className="cl-link" aria-label="Remover linha" disabled={linhas.length === 1} onClick={() => setLinhas(linhas.filter((_, k) => k !== i))}>×</button>
          </div>
        ))}
        <button className="btn btn-secondary" style={{ width: 'auto', padding: '10px 14px', marginTop: '8px' }} disabled={linhas.length >= 10} onClick={() => setLinhas([...linhas, { produto: '', quantidade: '1' }])}>
          <Icon name="plus" size={16} /> Adicionar produto
        </button>
      </div>

      <div className="card" style={{ marginBottom: '24px' }}>
        <div className="card-header"><h2 className="card-title">2. Para quem enviar</h2><Icon name="link" /></div>
        {fornecedores.length === 0 && <p className="cl-vazio">Cadastre fornecedores (com WhatsApp) na página Fornecedores.</p>}
        <div className="es-forns">
          {fornecedores.map((f) => (
            <label key={f.id} className={`es-forn ${escolhidos.includes(f.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={escolhidos.includes(f.id)} onChange={() => alternar(f.id)} />
              <span><strong>{f.nome}</strong><small>{f.telefone ? `WhatsApp ${formatarTelefone(f.telefone)}` : 'Sem WhatsApp cadastrado'}</small></span>
            </label>
          ))}
        </div>
        {erro && <div className="auth-msg auth-msg-erro" role="alert" style={{ marginTop: '12px' }}>{erro}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button className="btn btn-primary" style={{ width: 'auto', padding: '12px 20px' }} disabled={aguarde} onClick={gerar}>
            <Icon name="send" size={18} /> {aguarde ? 'Gerando...' : 'Gerar mensagens'}
          </button>
        </div>
      </div>

      {resultado && (
        <div className="card">
          <div className="card-header"><h2 className="card-title">3. Enviar pelo WhatsApp</h2><Icon name="message-circle" /></div>
          <p className="fo-nota" style={{ marginTop: 0 }}>Cada botão abre o WhatsApp com a mensagem pronta; é só tocar em enviar. Compare as respostas e registre a compra em Fornecedores.</p>
          {resultado.map((m) => (
            <div className="es-cot" key={m.fornecedorId}>
              <div className="fo-topo"><strong>{m.fornecedorNome}</strong>
                <div className="es-acoes">
                  <button className="btn btn-secondary" style={{ width: 'auto', padding: '8px 12px' }} onClick={() => copiar(m)}><Icon name="copy" size={16} /> {copiado === m.fornecedorId ? 'Copiado!' : 'Copiar'}</button>
                  {m.link
                    ? <a className="btn btn-primary" style={{ width: 'auto', padding: '8px 14px', textDecoration: 'none' }} href={m.link} target="_blank" rel="noreferrer"><Icon name="message-circle" size={16} /> Abrir no WhatsApp</a>
                    : <span className="es-chip zerado">Sem WhatsApp cadastrado</span>}
                </div>
              </div>
              <pre className="es-msg">{m.mensagem}</pre>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const campo = { paddingLeft: '16px' };
