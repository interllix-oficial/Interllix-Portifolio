import { useContext, useEffect, useRef, useState } from 'react';
import { AppContext } from '../contexto.js';
import { anuncioClicado, anuncioMostrado, anunciosAtivos } from '../api.js';

const TROCA_MS = 12000; // com 2+ anúncios, a faixa sorteia outro a cada 12 s

// Anúncios B2B do plano Gratuito: vêm do que o administrador cadastrou (sem anúncio ativo, a faixa não aparece).
// Todos os anúncios ativos concorrem pelo mesmo espaço: a cada exibição um deles é sorteado (nunca repete o anterior
// quando há mais de um). A impressão é contada quando o anúncio realmente aparece; o clique, ao abrir o link.
export default function Anuncio({ onAssinar }) {
  const { usuario } = useContext(AppContext);
  const [lista, setLista] = useState([]);
  const [atual, setAtual] = useState(null);
  const ultimo = useRef(null);

  useEffect(() => {
    if (!usuario) return undefined;
    let vivo = true;
    anunciosAtivos(usuario.id).then((r) => { if (vivo) setLista(Array.isArray(r) ? r : []); }).catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [usuario && usuario.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // sorteia o próximo anúncio (diferente do anterior, se houver mais de um)
  const sortear = (itens) => {
    const opcoes = itens.length > 1 ? itens.filter((x) => x.id !== ultimo.current) : itens;
    return opcoes[Math.floor(Math.random() * opcoes.length)] || null;
  };

  useEffect(() => {
    if (lista.length === 0) { setAtual(null); return undefined; }
    setAtual(sortear(lista));
    if (lista.length < 2) return undefined;
    const t = setInterval(() => setAtual(sortear(lista)), TROCA_MS);
    return () => clearInterval(t);
  }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // contabiliza cada exibição
    if (!atual) return;
    ultimo.current = atual.id;
    anuncioMostrado(atual.id).catch(() => {});
  }, [atual]);

  if (!atual) return null;
  const a = atual;
  const linkOk = typeof a.link === 'string' && /^https?:\/\//i.test(a.link); // nunca renderiza esquemas como javascript:
  return (
    <aside className="anuncio" aria-label="Publicidade" key={a.id}>
      <span className="anuncio-tag">Publicidade</span>
      <div className="anuncio-corpo">
        <strong>{a.titulo}</strong>
        <span>{a.texto}</span>
        <small>{linkOk
          ? <a href={a.link} target="_blank" rel="noopener noreferrer sponsored" onClick={() => anuncioClicado(a.id).catch(() => {})}>{a.anunciante}</a>
          : a.anunciante}</small>
      </div>
      {lista.length > 1 && <span className="anuncio-pontos" aria-hidden="true">{lista.map((x) => <i key={x.id} className={x.id === a.id ? 'on' : ''} />)}</span>}
      <button className="anuncio-remover" onClick={onAssinar}>Remover anúncios</button>
    </aside>
  );
}
