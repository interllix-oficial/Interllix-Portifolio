import { useEffect, useRef, useState } from 'react';

// Painel de acessibilidade (portado do projeto av1). O tema claro/escuro NÃO está aqui:
// ele já existe no menu lateral do Interllix.
const FONTES = [
  { rotulo: 'Padrão do site', valor: '' },
  { rotulo: 'Arial (simples)', valor: 'Arial, sans-serif' },
  { rotulo: 'Georgia (com serifa)', valor: 'Georgia, serif' },
  { rotulo: 'Dyslexic Friendly (Comic Sans)', valor: "'Comic Sans MS', cursive, sans-serif" },
];
const SATURACOES = [
  { rotulo: 'Normal (100%)', valor: '1' },
  { rotulo: 'Escala de cinza (0%)', valor: '0' },
  { rotulo: 'Baixa saturação (50%)', valor: '0.5' },
  { rotulo: 'Saturação alta (150%)', valor: '1.5' },
];
const PADRAO = { fonte: 100, familia: '', saturacao: '1', leitor: false, legenda: false };
const CHAVE = 'interllix-acessibilidade';

function lerSalvo() {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { return PADRAO; }
}

export default function Acessibilidade() {
  const [aberto, setAberto] = useState(false);
  const [cfg, setCfg] = useState(lerSalvo);
  const [dica, setDica] = useState(null); // { texto, x, y }
  const raiz = useRef(null);
  const muda = (parte) => setCfg((c) => ({ ...c, ...parte }));

  // aplica e guarda as configurações
  useEffect(() => {
    const html = document.documentElement;
    html.style.setProperty('--a11y-fs', String(cfg.fonte / 100));
    if (cfg.familia) { html.style.setProperty('--a11y-font', cfg.familia); html.setAttribute('data-a11y-font', ''); }
    else { html.style.removeProperty('--a11y-font'); html.removeAttribute('data-a11y-font'); }
    html.style.filter = cfg.saturacao === '1' ? '' : `saturate(${cfg.saturacao})`;
    try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch { /* sem storage */ }
  }, [cfg]);

  // leitor de texto: lê em voz alta o elemento clicado
  useEffect(() => {
    if (!cfg.leitor) { window.speechSynthesis?.cancel(); return undefined; }
    const aoClicar = (e) => {
      if (raiz.current?.contains(e.target) || !window.speechSynthesis) return;
      const texto = (e.target.innerText || e.target.alt || '').trim();
      if (!texto) return;
      window.speechSynthesis.cancel();
      const fala = new SpeechSynthesisUtterance(texto);
      fala.lang = 'pt-BR';
      window.speechSynthesis.speak(fala);
    };
    document.body.addEventListener('click', aoClicar);
    return () => { document.body.removeEventListener('click', aoClicar); window.speechSynthesis?.cancel(); };
  }, [cfg.leitor]);

  // legenda no mouse: mostra o texto/título do elemento sob o cursor
  useEffect(() => {
    if (!cfg.legenda) { setDica(null); return undefined; }
    const aoMover = (e) => {
      if (raiz.current?.contains(e.target)) { setDica(null); return; }
      const texto = (e.target.title || e.target.alt || (e.target.innerText ? e.target.innerText.substring(0, 80) : '')).trim();
      setDica(texto ? { texto, x: e.clientX + 20, y: e.clientY + 20 } : null);
    };
    const aoSair = () => setDica(null);
    document.body.addEventListener('mousemove', aoMover);
    document.body.addEventListener('mouseleave', aoSair);
    return () => { document.body.removeEventListener('mousemove', aoMover); document.body.removeEventListener('mouseleave', aoSair); setDica(null); };
  }, [cfg.legenda]);

  return (
    <>
      <div id="a11y-widget" ref={raiz}>
        <button className="a11y-btn" aria-label="Menu de acessibilidade" aria-expanded={aberto} title="Acessibilidade" onClick={() => setAberto(!aberto)}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2C13.1 2 14 2.9 14 4C14 5.1 13.1 6 12 6C10.9 6 10 5.1 10 4C10 2.9 10.9 2 12 2ZM21 9H15V22H13V16H11V22H9V9H3V7H21V9Z" />
          </svg>
        </button>
        {aberto && (
          <div className="a11y-menu" role="dialog" aria-label="Opções de acessibilidade">
            <h3>Painel de Acessibilidade</h3>

            <div className="a11y-group">
              <label>Tamanho da fonte: <span>{cfg.fonte}%</span></label>
              <div className="a11y-controls">
                <button title="Diminuir fonte" onClick={() => muda({ fonte: Math.max(60, cfg.fonte - 10) })}>A-</button>
                <button title="Aumentar fonte" onClick={() => muda({ fonte: Math.min(200, cfg.fonte + 10) })}>A+</button>
              </div>
            </div>

            <div className="a11y-group">
              <label htmlFor="a11y-familia">Escolher fonte:</label>
              <select id="a11y-familia" value={cfg.familia} onChange={(e) => muda({ familia: e.target.value })}>
                {FONTES.map((f) => <option key={f.rotulo} value={f.valor}>{f.rotulo}</option>)}
              </select>
            </div>

            <div className="a11y-group">
              <label htmlFor="a11y-saturacao">Saturação da página:</label>
              <select id="a11y-saturacao" value={cfg.saturacao} onChange={(e) => muda({ saturacao: e.target.value })}>
                {SATURACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
              </select>
            </div>

            <div className="a11y-group">
              <button onClick={() => muda({ leitor: !cfg.leitor })}>Leitor de texto: {cfg.leitor ? '🟢 ON' : '🔴 OFF'}</button>
              <button onClick={() => muda({ legenda: !cfg.legenda })}>Legenda no mouse: {cfg.legenda ? '🟢 ON' : '🔴 OFF'}</button>
            </div>

            <button className="a11y-reset" onClick={() => setCfg(PADRAO)}>Restaurar padrão</button>
          </div>
        )}
      </div>
      {dica && <div className="a11y-tooltip" style={{ top: dica.y, left: dica.x }}>{dica.texto}</div>}
    </>
  );
}
