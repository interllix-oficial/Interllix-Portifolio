import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';
import { baixarBoletoPdf, cancelarPlano, consultarPlano, gerarBoleto, gerarPix, iniciarAssinatura, precosPlano, simularPagamento, statusAssinatura } from '../api.js';

// ATENÇÃO: valores de exemplo (o documento não define preços). Ajuste aqui.
export const PRECOS = { MENSAL: 49.9, ANUAL: 478.8 }; // anual = 20% de desconto
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Mesmo conteúdo do documento: o que muda do Gratuito para o Premium
export const RECURSOS_PREMIUM = [
  'Gestão de Afiliados (links, vendas e comissões)',
  'Automação de Co-marketing',
  'Analytics e painéis analíticos',
  'Agendamentos ilimitados (Gratuito: 50 por mês)',
  'Sem anúncios publicitários',
];
const RECURSOS_GRATIS = [
  'Agenda Inteligente (até 50 agendamentos/mês)',
  'Cadastro de clientes',
  'Modelos de Proposta de Parceria',
  'Diretório de Influenciadores',
  'Roda da Vida do Empreendedor',
];

const FORMAS = [['PIX', 'Pix', 'Aprovação na hora'], ['CREDIT_CARD', 'Cartão', 'Página segura do gateway'], ['BOLETO', 'Boleto', 'Compensa em até 3 dias úteis']];
const dataBr = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('pt-BR') : '');
const httpsOk = (u) => typeof u === 'string' && /^https:\/\//i.test(u); // o link de pagamento vem do gateway: só abre se for https

export default function PlanosModal({ onFechar }) {
  const [precos, setPrecos] = useState(PRECOS); // vale o que o admin definiu; enquanto carrega (ou se falhar), o padrão
  useEffect(() => { precosPlano().then((p) => setPrecos({ MENSAL: Number(p.mensal), ANUAL: Number(p.anual) })).catch(() => {}); }, []);
  const { usuario, atualizarUsuario } = useContext(AppContext);
  const premium = usuario.plano === 'PREMIUM';
  const [ciclo, setCiclo] = useState(usuario.planoCiclo || 'ANUAL');
  const [forma, setForma] = useState('PIX');
  const [aguarde, setAguarde] = useState(false);
  const [erro, setErro] = useState('');
  const [cobranca, setCobranca] = useState(null); // StatusResposta do pagamento: modo REAL/SIMULADO, status, link, vencimento, pagoAte
  const [extra, setExtra] = useState(null); // modo simulado: { pix } ou { boleto } gerados pelo backend (ou { falha })
  const [baixando, setBaixando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  const [dispensada, setDispensada] = useState(false); // "Voltar": esconde a cobrança em aberto para escolher outra opção (a antiga é descartada ao gerar a nova)
  const emAberto = cobranca && cobranca.status === 'PENDENTE' && !dispensada;
  const atrasada = cobranca && (cobranca.status === 'INADIMPLENTE' || cobranca.status === 'SUSPENSA') && cobranca.linkPagamento;

  async function sincronizar() { // o gateway confirmou: traz o plano novo da conta
    atualizarUsuario(await consultarPlano(usuario.id));
  }

  useEffect(() => { statusAssinatura(usuario.id).then((c) => vivo.current && setCobranca(c)).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // com cobrança real aberta, pergunta ao backend a cada 5 s se o webhook do gateway já confirmou
  useEffect(() => {
    if (!emAberto || cobranca.modo !== 'REAL') return undefined;
    const t = setInterval(async () => {
      try {
        const c = await statusAssinatura(usuario.id);
        if (!vivo.current) return;
        setCobranca(c);
        if (c.status === 'ATIVA') await sincronizar();
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 5000);
    return () => clearInterval(t);
  }, [emAberto, cobranca && cobranca.modo]); // eslint-disable-line react-hooks/exhaustive-deps

  // modo simulado: pede ao backend o Pix (QR Code + copia e cola) ou o boleto da cobrança em aberto
  useEffect(() => {
    setExtra(null);
    if (!emAberto || cobranca.modo !== 'SIMULADO' || !cobranca.assinaturaId || cobranca.valor == null) return;
    // resposta vazia ou sem os campos esperados também vira mensagem de erro (antes a tela ficava em branco sem avisar)
    const gerar = cobranca.forma === 'PIX' ? gerarPix(usuario.id).then((pix) => (pix && pix.qrCodePng && pix.copiaECola ? { pix } : { falha: 'Não foi possível gerar o QR Code do Pix.' }))
      : cobranca.forma === 'BOLETO' ? gerarBoleto(usuario.id).then((boleto) => (boleto && boleto.linhaDigitavel ? { boleto } : { falha: 'Não foi possível gerar o boleto.' })) : null;
    if (gerar) gerar.then((r) => vivo.current && setExtra(r)).catch((e) => vivo.current && setExtra({ falha: e.message }));
  }, [emAberto, cobranca && cobranca.assinaturaId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => vivo.current && setCopiado(false), 2000); } catch { /* sem permissão da área de transferência */ }
  }

  async function baixarPdf() {
    setBaixando(true); setErro('');
    try { await baixarBoletoPdf(usuario.id); }
    catch (e) { setErro(e.message); }
    if (vivo.current) setBaixando(false);
  }

  async function pagar() {
    setAguarde(true); setErro(''); setDispensada(false);
    try { setCobranca(await iniciarAssinatura(usuario.id, ciclo, forma)); }
    catch (e) { setErro(e.message); }
    setAguarde(false);
  }
  async function simular() {
    setAguarde(true); setErro('');
    try { setCobranca(await simularPagamento(usuario.id)); await sincronizar(); }
    catch (e) { setErro(e.message); }
    setAguarde(false);
  }
  async function cancelar() {
    if ((!cobranca || cobranca.modo !== 'SIMULADO') && !window.confirm('Cancelar o Premium? A cobrança é encerrada, Afiliados, Co-marketing e Analytics voltam a ficar bloqueados e os anúncios voltam.')) return;
    setAguarde(true); setErro('');
    try { atualizarUsuario(await cancelarPlano(usuario.id)); onFechar(); }
    catch (e) { setErro(e.message); }
    setAguarde(false);
  }

  const opcao = (id, titulo, preco, nota) => (
    <button type="button" className={`plano-opcao ${ciclo === id ? 'sel' : ''}`} onClick={() => setCiclo(id)} disabled={premium || emAberto}>
      <strong>{titulo}</strong>
      <span className="plano-preco">{preco}</span>
      <small>{nota}</small>
    </button>
  );
  const brlOuTrav = (v) => (v == null ? '' : brl(Number(v)));

  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }}><Icon name="sparkles" size={24} /></div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 500, lineHeight: 1.5 }}>{premium ? 'Seu plano Premium' : 'Assine o Interllix Premium'}</h2>
              <p style={{ fontSize: '14px', color: 'var(--color-text-muted)' }}>
                {premium ? `Plano ${usuario.planoCiclo === 'ANUAL' ? 'Anual' : 'Mensal'} ativo${cobranca && cobranca.pagoAte ? ` · pago até ${dataBr(cobranca.pagoAte)}` : ''}` : 'Destrave tudo e remova os anúncios'}
              </p>
            </div>
          </div>
          <button className="fg-close" onClick={onFechar} aria-label="Fechar"><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">
          <div className="plano-colunas">
            <div className="plano-col">
              <h4>Gratuito</h4>
              <ul>{RECURSOS_GRATIS.map((r) => <li key={r}><Icon name="check" size={16} /> {r}</li>)}</ul>
            </div>
            <div className="plano-col premium">
              <h4>Premium <Icon name="sparkles" size={16} /></h4>
              <ul>
                <li><Icon name="check" size={16} /> Tudo do plano Gratuito</li>
                {RECURSOS_PREMIUM.map((r) => <li key={r}><Icon name="check" size={16} /> {r}</li>)}
              </ul>
            </div>
          </div>

          {premium && cobranca && cobranca.status === 'INADIMPLENTE' && (
            <div className="auth-msg auth-msg-erro" role="alert">
              A cobrança do seu Premium venceu. Regularize para não perder o acesso.{' '}
              {httpsOk(cobranca.linkPagamento) && <a href={cobranca.linkPagamento} target="_blank" rel="noopener noreferrer">Abrir a cobrança</a>}
            </div>
          )}

          {!premium && !emAberto && (
            <>
              <div className="plano-opcoes">
                {opcao('MENSAL', 'Mensal', `${brl(precos.MENSAL)}/mês`, 'Cancele quando quiser')}
                {opcao('ANUAL', 'Anual', `${brl(precos.ANUAL / 12)}/mês`, `${brl(precos.ANUAL)} por ano · economize ${Math.max(0, Math.round((1 - precos.ANUAL / (precos.MENSAL * 12)) * 100))}%`)}
              </div>
              <h4 style={{ margin: '16px 0 8px', fontSize: '14px' }}>Forma de pagamento</h4>
              <div className="plano-opcoes" role="radiogroup" aria-label="Forma de pagamento">
                {FORMAS.map(([id, nome, nota]) => (
                  <button key={id} type="button" role="radio" aria-checked={forma === id} className={`plano-opcao ${forma === id ? 'sel' : ''}`} onClick={() => setForma(id)}>
                    <strong>{nome}</strong><small>{nota}</small>
                  </button>
                ))}
              </div>
              {atrasada && httpsOk(cobranca.linkPagamento) && (
                <p style={{ fontSize: '13px', marginTop: '12px' }}>Você tem uma cobrança em atraso: <a href={cobranca.linkPagamento} target="_blank" rel="noopener noreferrer">pagar agora</a> ou assine de novo abaixo.</p>
              )}
            </>
          )}

          {emAberto && (
            <div className="insight-box" role="status" style={{ marginTop: '16px' }}>
              <h4>Cobrança em aberto: {brlOuTrav(cobranca.valor)} ({cobranca.ciclo === 'ANUAL' ? 'anual' : 'mensal'})</h4>
              <button type="button" className="btn" style={{ width: 'auto', padding: '6px 12px', marginBottom: 8 }} onClick={() => setDispensada(true)}>← Voltar e escolher outra opção</button>
              {cobranca.modo === 'REAL' ? (
                <>
                  <p>Pague na página segura do gateway{cobranca.vencimento ? ` até ${dataBr(cobranca.vencimento)}` : ''}. Assim que o pagamento for confirmado, o seu Premium liga sozinho (esta tela confere a cada 5 segundos).</p>
                  {httpsOk(cobranca.linkPagamento)
                    ? <a className="btn btn-primary" style={{ display: 'inline-flex', width: 'auto', padding: '10px 18px', textDecoration: 'none' }} href={cobranca.linkPagamento} target="_blank" rel="noopener noreferrer">Abrir página de pagamento</a>
                    : <p>O link de pagamento ainda não está disponível. Feche e abra esta janela em instantes.</p>}
                </>
              ) : (
                <>
                  <p><strong>Modo demonstração:</strong> o gateway de pagamento não está configurado, então nada é cobrado. {cobranca.forma === 'PIX' ? 'Este QR Code é de exemplo: ' : cobranca.forma === 'BOLETO' ? 'Este boleto é de exemplo: ' : ''}use o botão para simular a confirmação do pagamento.</p>
                  {!extra && (cobranca.forma === 'PIX' || cobranca.forma === 'BOLETO') && <p role="status">{cobranca.forma === 'PIX' ? 'Gerando o QR Code...' : 'Gerando o boleto...'}</p>}
                  {extra && extra.falha && <p style={{ color: '#dc2626' }} role="alert">{extra.falha}</p>}
                  {extra && extra.pix && (
                    <div className="pix-box">
                      <img src={`data:image/png;base64,${extra.pix.qrCodePng}`} alt="QR Code Pix da cobrança" width="200" height="200" />
                      <div>
                        <small>Pix copia e cola</small>
                        <textarea readOnly rows={4} value={extra.pix.copiaECola} aria-label="Código Pix copia e cola" onFocus={(e) => e.target.select()} />
                        <button type="button" className="btn" style={{ width: 'auto', padding: '8px 14px' }} onClick={() => copiar(extra.pix.copiaECola)}>{copiado ? 'Copiado!' : 'Copiar código'}</button>
                      </div>
                    </div>
                  )}
                  {extra && extra.boleto && (
                    <div className="pix-box" style={{ flexDirection: 'column' }}>
                      <div><small>Linha digitável</small><code className="boleto-linha">{extra.boleto.linhaDigitavel}</code></div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn" style={{ width: 'auto', padding: '8px 14px' }} onClick={() => copiar(extra.boleto.linhaDigitavel.replace(/\D/g, ''))}>{copiado ? 'Copiado!' : 'Copiar linha digitável'}</button>
                        <button type="button" className="btn" style={{ width: 'auto', padding: '8px 14px' }} disabled={baixando} onClick={baixarPdf}>{baixando ? 'Baixando...' : 'Baixar boleto (PDF)'}</button>
                      </div>
                    </div>
                  )}
                  <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} disabled={aguarde} onClick={simular}>{aguarde ? 'Confirmando...' : 'Simular pagamento'}</button>
                </>
              )}
            </div>
          )}
          {erro && <p style={{ color: '#dc2626', marginTop: '8px' }} role="alert">{erro}</p>}
        </div>
        <div className="fg-modal-foot">
          {premium
            ? <button className="fg-foot-btn" style={{ background: '#dc2626' }} disabled={aguarde} onClick={cancelar}>Cancelar Premium</button>
            : !emAberto && <button className="fg-foot-btn" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={aguarde} onClick={pagar}>
                {aguarde ? 'Gerando cobrança...' : `Ir para o pagamento (${ciclo === 'ANUAL' ? 'Anual' : 'Mensal'})`}
              </button>}
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
