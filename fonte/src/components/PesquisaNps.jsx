import { useContext, useEffect, useState } from 'react';
import ModalIx from './ModalIx.jsx';
import { AppContext } from '../contexto.js';
import { npsPendente, npsResponder } from '../api.js';

const chave = (id) => `interllix-nps-${id}`;

// Pesquisa NPS: aparece uma vez (no máximo a cada 90 dias, confirmado no servidor) para qualquer conta que não seja o admin.
// "Agora não" some até o próximo login (sessionStorage).
export default function PesquisaNps() {
  const { usuario } = useContext(AppContext);
  const [aberta, setAberta] = useState(false);
  const [nota, setNota] = useState(null);
  const [comentario, setComentario] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let adiada = false;
    try { adiada = sessionStorage.getItem(chave(usuario.id)) === '1'; } catch { /* sem storage */ }
    if (adiada) return;
    npsPendente(usuario.id).then((r) => setAberta(!!(r && r.perguntar))).catch(() => {});
  }, [usuario.id]);

  if (!aberta) return null;
  const fechar = () => { try { sessionStorage.setItem(chave(usuario.id), '1'); } catch { /* sem storage */ } setAberta(false); };
  async function enviar() {
    if (nota === null) { setErro('Escolha uma nota de 0 a 10.'); return; }
    setErro(''); setEnviando(true);
    try { await npsResponder({ usuarioId: usuario.id, nota, comentario }); setAberta(false); } catch (e) { setErro(e.message); setEnviando(false); }
  }

  return (
    <ModalIx titulo="Sua opinião importa" subtitulo="De 0 a 10, o quanto você recomendaria o Interllix a um amigo ou colega?" icone="sparkles" onFechar={fechar}
      rodape={<>
        <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={fechar}>Agora não</button>
        <button className="fg-foot-btn" style={{ background: 'var(--g-purple)' }} onClick={enviar} disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar'}</button>
      </>}>
      <div className="nps-escala" role="radiogroup" aria-label="Nota de 0 a 10">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" role="radio" aria-checked={nota === n} className={`nps-nota ${nota === n ? 'on' : ''}`} onClick={() => setNota(n)}>{n}</button>
        ))}
      </div>
      <div className="nps-legenda"><span>Nada provável</span><span>Muito provável</span></div>
      <textarea className="adm-in" style={{ width: '100%', minHeight: 80, marginTop: 14 }} placeholder="Quer comentar algo? (opcional)" aria-label="Comentário" maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      {erro && <div className="auth-msg auth-msg-erro" role="alert" style={{ marginTop: 10 }}>{erro}</div>}
    </ModalIx>
  );
}
