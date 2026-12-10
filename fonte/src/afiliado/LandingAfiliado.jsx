import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { refClique, refComprar, refLanding } from '../api.js';
import { formatarTelefone, soDigitos } from '../utils/validacao.js';
import { moeda } from './util.js';

// Landing page pública do link de afiliado (/?ref=CODIGO): mostra a oferta e registra o clique e a compra.
export default function LandingAfiliado({ codigo, onSair }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [f, setF] = useState({ nome: '', telefone: '', email: '' });
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(null);

  useEffect(() => {
    refLanding(codigo).then((d) => {
      setDados(d);
      // conta o clique uma vez por visita (recarregar a página na mesma sessão não conta de novo)
      let jaContou = false;
      const chave = `interllix-clique-${codigo}`;
      try { jaContou = sessionStorage.getItem(chave) === '1'; } catch { /* sem storage */ }
      if (!jaContou) {
        refClique(codigo).catch(() => {});
        try { sessionStorage.setItem(chave, '1'); } catch { /* sem storage */ }
      }
    }).catch((e) => setErro(e.message));
  }, [codigo]);

  async function comprar(e) {
    e.preventDefault();
    setErro(''); setEnviando(true);
    try { setOk(await refComprar(codigo, { nome: f.nome.trim(), telefone: soDigitos(f.telefone, 11), email: f.email.trim() })); }
    catch (err) { setErro(err.message); }
    setEnviando(false);
  }

  return (
    <div className="cl-confirma">
      <div className="card cl-confirma-card af-landing">
        <div className="auth-logo" style={{ justifyContent: 'center' }}>
          <div className="auth-logo-icon"></div>
          <div className="auth-logo-text">Interllix</div>
        </div>
        {!dados && !erro && <p className="cl-vazio">Carregando oferta...</p>}
        {!dados && erro && (
          <>
            <div className="cl-confirma-erro"><Icon name="x" size={32} /></div>
            <h2>Oferta indisponível</h2>
            <p className="cl-vazio">{erro}</p>
          </>
        )}
        {dados && ok && (
          <>
            <div className="cl-confirma-ok"><Icon name="check" size={32} /></div>
            <h2>Obrigado pela compra!</h2>
            <p className="cl-vazio">{ok.mensagem}</p>
            <p><strong>{ok.produto}</strong> · {moeda(ok.valor)}</p>
          </>
        )}
        {dados && !ok && (
          <>
            <p className="af-landing-parceiro">{dados.meiNome}</p>
            <h2 className="af-landing-titulo">{dados.produto}</h2>
            {dados.descricao && <p className="cl-vazio">{dados.descricao}</p>}
            <p className="af-landing-preco">{moeda(dados.preco)}</p>
            <p className="af-landing-indicado">Indicado por {dados.afiliadoNome}</p>
            {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
            <form onSubmit={comprar} style={{ textAlign: 'left' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="l-nome">Seu nome</label>
                <input id="l-nome" className="form-input" style={{ paddingLeft: '16px' }} maxLength={120} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="l-tel">Telefone com DDD</label>
                <input id="l-tel" className="form-input" style={{ paddingLeft: '16px' }} inputMode="numeric" placeholder="(00) 00000-0000" value={f.telefone} onChange={(e) => setF({ ...f, telefone: formatarTelefone(e.target.value) })} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="l-mail">E-mail (opcional)</label>
                <input id="l-mail" type="email" className="form-input" style={{ paddingLeft: '16px' }} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Enviando...' : `Comprar por ${moeda(dados.preco)}`}</button>
            </form>
            <p className="cl-nota">Pagamento combinado diretamente com o profissional após o contato.</p>
          </>
        )}
        <button type="button" className="cl-link" style={{ marginTop: '16px' }} onClick={onSair}>Ir para o Interllix</button>
      </div>
    </div>
  );
}
