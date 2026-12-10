import { useContext, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Grafico from '../components/Grafico.jsx';
import { AppContext } from '../contexto.js';
import { historicoRoda, salvarRoda } from '../api.js';
import { areasRodaVida } from '../data/dados.js';

const NEUTRO = Object.fromEntries(areasRodaVida.map((a) => [a.key, 5]));

// '2026-Q4' -> 'Q4 2026'
const nomeTri = (t) => { const [a, q] = String(t).split('-'); return `${q} ${a}`; };
const proximoTri = (t) => { const [a, q] = String(t).split('-Q'); return Number(q) === 4 ? `Q1 ${Number(a) + 1}` : `Q${Number(q) + 1} ${a}`; };
function haQuanto(iso) {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (dias <= 0) return 'Hoje';
  if (dias < 30) return `Há ${dias} dia${dias === 1 ? '' : 's'}`;
  const m = Math.floor(dias / 30);
  return `Há ${m} ${m === 1 ? 'mês' : 'meses'}`;
}
const soNotas = (a) => Object.fromEntries(areasRodaVida.map((x) => [x.key, a[x.key]]));

export default function RodaDaVida() {
  const { refazer, usuario } = useContext(AppContext);
  const [hist, setHist] = useState(null); // { trimestreAtual, avaliacoes } | null = carregando
  const [avaliacao, setAvaliacao] = useState({ ...NEUTRO });
  const salvo = useRef({ ...NEUTRO }); // o que está gravado (ou o ponto de partida), para o "Resetar"
  const [descricao, setDescricao] = useState('');
  const descSalva = useRef(''); // descrição gravada, para o "Resetar" e para saber se houve alteração
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);

  const carregar = (aplicar) => historicoRoda(usuario.id).then((h) => {
    setHist(h);
    if (aplicar) {
      // parte da avaliação deste trimestre; se ainda não existe, da última feita (para evoluir a partir dela)
      const base = h.avaliacoes.find((a) => a.trimestre === h.trimestreAtual) || h.avaliacoes[0];
      const notas = base ? soNotas(base) : { ...NEUTRO };
      salvo.current = notas;
      setAvaliacao({ ...notas });
      // a descrição só vem junto se a avaliação base é a do trimestre atual (a de um trimestre antigo não se aplica ao novo)
      const d = base && base.trimestre === h.trimestreAtual ? (base.descricao || '') : '';
      descSalva.current = d;
      setDescricao(d);
    }
  }).catch((e) => setErro(e.message));
  useEffect(() => { carregar(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const valores = Object.values(avaliacao);
  const media = valores.reduce((a, b) => a + b, 0) / valores.length;
  const mediaLabel = media >= 8 ? 'Excelente!' : media >= 6 ? 'Bom desempenho' : 'Precisa de atenção';
  const mediaCor = media >= 8 ? '#10b981' : media >= 6 ? '#f59e0b' : '#ef4444';
  const fortes = areasRodaVida.filter((a) => avaliacao[a.key] >= 8).map((a) => a.nome).join(', ') || 'Continue desenvolvendo';
  const fracas = areasRodaVida.filter((a) => avaliacao[a.key] < 6).map((a) => a.nome).join(', ') || 'Todas as áreas estão bem';

  const lista = hist ? hist.avaliacoes : [];
  const ultima = lista[0];
  const anterior = lista[1];
  const evolucao = ultima && anterior && anterior.media > 0 ? ((ultima.media - anterior.media) / anterior.media) * 100 : null;
  const jaSalvouAtual = hist && lista.some((a) => a.trimestre === hist.trimestreAtual);
  const alterado = JSON.stringify(avaliacao) !== JSON.stringify(salvo.current) || descricao !== descSalva.current;

  const mudar = (key, valor) => { setMsg(''); setAvaliacao({ ...avaliacao, [key]: Number(valor) }); };
  const resetar = () => { setMsg(''); setAvaliacao({ ...salvo.current }); setDescricao(descSalva.current); refazer(); };
  async function salvar() {
    setErro(''); setMsg(''); setAguarde(true);
    try {
      const r = await salvarRoda(usuario.id, avaliacao, descricao.trim());
      await carregar(false);
      salvo.current = { ...avaliacao };
      descSalva.current = descricao.trim();
      setDescricao(descricao.trim());
      setMsg(`Avaliação de ${nomeTri(r.trimestre)} salva (média ${String(r.media).replace('.', ',')}).`);
    } catch (e) { setErro(e.message); } finally { setAguarde(false); }
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Roda da Vida do Empreendedor</h1>
        <p className="page-subtitle">Avalie sua satisfação com as ferramentas e processos da plataforma</p>
      </div>
      <div className="page-content">
        <div className="grid-3">
          <div className="stat-card" style={{ cursor: 'default' }}>
            <div className="stat-icon purple"><Icon name="pie-chart" size={24} /></div>
            <p className="stat-label">Pontuação Média</p>
            <p className="stat-value" id="rv-media">{media.toFixed(1)}/10</p>
            <span className="stat-change" id="rv-media-label" style={{ background: 'none', padding: 0, color: mediaCor }}>{mediaLabel}</span>
          </div>
          <div className="stat-card" style={{ cursor: 'default' }}>
            <div className="stat-icon blue"><Icon name="trending-up" size={24} /></div>
            <p className="stat-label">Evolução Trimestral</p>
            <p className="stat-value">{evolucao === null ? '—' : `${evolucao > 0 ? '+' : ''}${evolucao.toFixed(0)}%`}</p>
            <span className={`stat-change ${evolucao !== null && evolucao < 0 ? 'negative' : evolucao !== null ? 'positive' : ''}`}
              style={evolucao === null ? { background: 'none', padding: 0, color: 'var(--color-text-muted)' } : undefined}>
              {evolucao === null ? 'Salve dois trimestres para comparar' : evolucao >= 0 ? 'Crescimento em relação ao trimestre anterior' : 'Queda em relação ao trimestre anterior'}
            </span>
          </div>
          <div className="stat-card" style={{ cursor: 'default' }}>
            <div className="stat-icon pink"><Icon name="calendar" size={24} /></div>
            <p className="stat-label">Última Avaliação</p>
            <p className="stat-value" style={{ fontSize: 'calc(22px * var(--a11y-fs, 1))' }}>{ultima ? nomeTri(ultima.trimestre) : 'Nenhuma ainda'}</p>
            <span className="stat-change" style={{ background: 'none', padding: 0, color: 'var(--color-text-muted)' }}>{ultima ? haQuanto(ultima.atualizadoEm) : 'Salve a primeira avaliação'}</span>
          </div>
        </div>

        <div className="grid-2-eq">
          <div className="card">
            <div className="card-header"><h2 className="card-title">Visualização da Roda da Vida</h2></div>
            <div className="chart-container" style={{ height: '380px' }}><Grafico id="rodaVidaChart" avaliacao={avaliacao} descricao="Radar com as 8 áreas da Roda da Vida" /></div>
          </div>
          <div className="card">
            <div className="card-header"><h2 className="card-title">Histórico de Avaliações</h2><Icon name="calendar" /></div>
            {hist && lista.length === 0 && <p className="cl-vazio">Nenhuma avaliação salva ainda. Ajuste as notas e clique em Salvar Avaliação.</p>}
            {lista.map((h) => (
              <div className="history-item" key={h.trimestre}>
                <div><p className="history-quarter">{nomeTri(h.trimestre)}</p><p className="history-time">{h.trimestre === hist.trimestreAtual ? 'Trimestre atual' : haQuanto(h.atualizadoEm)}</p></div>
                <div><p className="history-score">{String(h.media).replace('.', ',')}</p><p className="history-max">de 10</p></div>
                {h.descricao && <p className="history-desc">{h.descricao}</p>}
              </div>
            ))}
            {hist && (
              <div className="insight-box" style={{ background: 'rgba(59,130,246,0.08)', borderColor: 'rgba(59,130,246,0.2)' }}>
                <h4>Próxima Avaliação Sugerida</h4>
                <p>{jaSalvouAtual
                  ? `${proximoTri(hist.trimestreAtual)} - Faça uma nova avaliação trimestral para acompanhar sua evolução`
                  : `${nomeTri(hist.trimestreAtual)} - Você ainda não avaliou este trimestre. Ajuste as notas e salve.`}</p>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Avaliação Detalhada por Área</h2>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button className="btn btn-secondary" style={{ width: 'auto', padding: '10px 18px' }} disabled={!alterado} onClick={resetar}><Icon name="rotate-ccw" size={18} /> Resetar</button>
              <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} disabled={aguarde || hist === null} onClick={salvar}><Icon name="save" size={18} /> {aguarde ? 'Salvando...' : 'Salvar Avaliação'}</button>
            </div>
          </div>
          {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          <div className="grid-2-eq" style={{ marginBottom: 0 }}>
            {areasRodaVida.map((area) => {
              const v = avaliacao[area.key];
              return (
                <div className="life-wheel-area" key={area.key}>
                  <div className="life-wheel-area-header">
                    <div>
                      <p className="life-wheel-area-name">{area.nome}</p>
                      <p className="life-wheel-area-desc">{area.descricao}</p>
                    </div>
                    <div className="life-wheel-badge" style={{ background: area.cor }} id={`rv-valor-${area.key}`}>{v}</div>
                  </div>
                  <input
                    type="range" min="0" max="10" value={v} aria-label={`Nota de ${area.nome}`}
                    className="life-wheel-slider" id={`rv-slider-${area.key}`}
                    style={{ background: `linear-gradient(to right, #7c3aed 0%, #7c3aed ${v * 10}%, var(--color-border) ${v * 10}%, var(--color-border) 100%)` }}
                    onChange={(e) => mudar(area.key, e.target.value)}
                  />
                  <div className="life-wheel-scale"><span>0 - Insatisfeito</span><span>10 - Muito Satisfeito</span></div>
                </div>
              );
            })}
          </div>
          <div className="form-group" style={{ marginTop: '20px' }}>
            <label className="form-label" htmlFor="rv-descricao">Descrição da avaliação <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>(opcional)</span></label>
            <textarea id="rv-descricao" className="form-input" style={{ paddingLeft: '16px', paddingTop: '12px', minHeight: '90px' }} maxLength={500}
              placeholder="Ex: o que mudou neste trimestre, o que você quer melhorar, metas para o próximo..."
              value={descricao} onChange={(e) => { setMsg(''); setDescricao(e.target.value); }} />
            <p className="cl-nota" style={{ margin: '4px 0 0' }}>Preencha só se quiser: serve de anotação para você e aparece no Histórico de Avaliações. {descricao.length}/500</p>
          </div>
          <div className="insight-box" id="rv-insight-box">
            <h4>Insights e Recomendações</h4>
            <div id="rv-insights">
              <p><strong>Pontos Fortes:</strong> {fortes}</p>
              <p><strong>Áreas de Melhoria:</strong> {fracas}</p>
              <p><strong>Próximos Passos:</strong> Foque nas áreas com menor pontuação para equilibrar sua roda da vida</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
