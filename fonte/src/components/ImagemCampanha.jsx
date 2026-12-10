import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';

// Formatos de arte (px): post quadrado, story vertical e banner horizontal
const FORMATOS = {
  'Post quadrado (1080×1080)': [1080, 1080],
  'Story (1080×1920)': [1080, 1920],
  'Banner (1200×630)': [1200, 630],
};
// Temas de cor, todos da paleta Interllix
const TEMAS = {
  'Roxo → Rosa': ['#7c3aed', '#ec4899'],
  'Roxo → Ciano': ['#7c3aed', '#06b6d4'],
  'Azul → Ciano': ['#3b82f6', '#06b6d4'],
  'Rosa → Laranja': ['#ec4899', '#f59e0b'],
};
const FONTE = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

// Quebra o texto em linhas que caibam na largura máxima
function quebrar(ctx, texto, larguraMax) {
  const linhas = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const teste = atual ? `${atual} ${palavra}` : palavra;
    if (ctx.measureText(teste).width > larguraMax && atual) { linhas.push(atual); atual = palavra; } else { atual = teste; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function pilula(ctx, x, y, texto, tam) {
  ctx.font = `600 ${tam}px ${FONTE}`;
  const padX = tam * 0.9;
  const w = ctx.measureText(texto).width + padX * 2;
  const h = tam * 2;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.fillText(texto, x + padX, y + h / 2 + 1);
  return w;
}

function desenhar(canvas, { c, chamada, tema, formato }) {
  const [W, H] = FORMATOS[formato];
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const u = Math.min(W, H) / 1080; // unidade de escala
  const [c1, c2] = TEMAS[tema];

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // formas decorativas
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath(); ctx.arc(W * 0.92, H * 0.10, 260 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath(); ctx.arc(W * 0.05, H * 0.95, 320 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.beginPath(); ctx.arc(W * 0.85, H * 0.88, 150 * u, 0, Math.PI * 2); ctx.fill();

  const m = 80 * u; // margem
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  // marca
  ctx.fillStyle = '#fff'; ctx.font = `800 ${44 * u}px ${FONTE}`;
  ctx.fillText('Interllix', m, m + 36 * u);
  // tipo da campanha
  if (c.tipo) pilula(ctx, m, m + 80 * u, c.tipo.toUpperCase(), 26 * u);

  // título (nome da campanha), ajustando o tamanho até caber em no máximo 4 linhas
  const larg = W - m * 2;
  let tam = (H > W ? 120 : 110) * u;
  let linhas;
  for (;;) {
    ctx.font = `800 ${tam}px ${FONTE}`;
    linhas = quebrar(ctx, c.nome, larg);
    if (linhas.length <= 4 || tam <= 40 * u) break;
    tam -= 4 * u;
  }
  const alturaLinha = tam * 1.12;
  const blocoTitulo = linhas.length * alturaLinha;
  let y = H * 0.5 - blocoTitulo / 2 - (chamada ? 30 * u : 0);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
  ctx.font = `800 ${tam}px ${FONTE}`;
  for (const l of linhas) { ctx.fillText(l, m, y); y += alturaLinha; }

  // chamada
  if (chamada.trim()) {
    y += 28 * u;
    const t = 42 * u;
    ctx.font = `400 ${t}px ${FONTE}`; ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const l of quebrar(ctx, chamada.trim(), larg).slice(0, 3)) { ctx.fillText(l, m, y); y += t * 1.35; }
  }

  // rodapé: parceiro + data
  ctx.textBaseline = 'alphabetic';
  const base = H - m;
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = `500 ${28 * u}px ${FONTE}`;
  ctx.fillText('em parceria com', m, base - 52 * u);
  ctx.fillStyle = '#fff'; ctx.font = `700 ${50 * u}px ${FONTE}`;
  ctx.fillText(c.parceiro, m, base);
  if (c.inicio && c.inicio !== '—') {
    ctx.textAlign = 'right'; ctx.font = `600 ${30 * u}px ${FONTE}`;
    ctx.fillText(`Início: ${c.inicio}`, W - m, base);
  }
}

export default function ImagemCampanha({ c, onFechar }) {
  const canvasRef = useRef(null);
  const [formato, setFormato] = useState(Object.keys(FORMATOS)[0]);
  const [tema, setTema] = useState(Object.keys(TEMAS)[0]);
  const [chamada, setChamada] = useState('Uma parceria que impulsiona resultados');

  useEffect(() => {
    if (canvasRef.current) desenhar(canvasRef.current, { c, chamada, tema, formato });
  }, [c, chamada, tema, formato]);

  const slug = c.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campanha';

  function baixar() {
    canvasRef.current.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `campanha-${slug}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  }

  function imprimir() {
    const url = canvasRef.current.toDataURL('image/png');
    const w = window.open('', '_blank');
    if (!w) { alert('O navegador bloqueou a janela de impressão. Permita pop-ups para este site ou use "Baixar PNG".'); return; }
    w.document.write(`<!doctype html><title>${slug}</title><style>@page{margin:0}body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh}img{max-width:100%;max-height:100vh}</style><img src="${url}">`);
    w.document.close();
    const img = w.document.querySelector('img');
    img.onload = () => { w.focus(); w.print(); };
  }

  const rotulo = { fontSize: 'calc(13px * var(--a11y-fs, 1))', fontWeight: 600, marginBottom: '6px', display: 'block' };
  const campo = { width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--color-border)', background: 'var(--color-input-bg)', color: 'var(--color-foreground)' };

  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '960px' }} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: c.cor }}><Icon name={c.icon} size={24} /></div>
            <div>
              <h2 style={{ fontSize: 'calc(20px * var(--a11y-fs, 1))', fontWeight: 500, lineHeight: 1.5 }}>Imagem da campanha</h2>
              <p style={{ fontSize: 'calc(14px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{c.nome}</p>
            </div>
          </div>
          <button className="fg-close" onClick={onFechar}><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: '24px', alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: '16px' }}>
            <div>
              <label style={rotulo} htmlFor="img-formato">Formato</label>
              <select id="img-formato" style={campo} value={formato} onChange={(e) => setFormato(e.target.value)}>
                {Object.keys(FORMATOS).map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label style={rotulo} htmlFor="img-tema">Cores</label>
              <select id="img-tema" style={campo} value={tema} onChange={(e) => setTema(e.target.value)}>
                {Object.keys(TEMAS).map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={rotulo} htmlFor="img-chamada">Frase de chamada</label>
              <textarea id="img-chamada" rows={3} style={campo} maxLength={140} value={chamada} onChange={(e) => setChamada(e.target.value)} />
            </div>
            <p style={{ fontSize: 'calc(12px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>A arte usa o nome, o tipo, o parceiro e a data da campanha.</p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--color-background)', borderRadius: '12px', padding: '12px' }}>
            <canvas ref={canvasRef} style={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '58vh', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,.18)' }} />
          </div>
        </div>
        <div className="fg-modal-foot">
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Fechar</button>
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={imprimir}>Imprimir</button>
          <button className="fg-foot-btn" style={{ background: 'var(--color-accent)' }} onClick={baixar}>Baixar PNG</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
