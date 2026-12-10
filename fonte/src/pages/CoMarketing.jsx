import Icon from '../components/Icon.jsx';
import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import useSessao from '../hooks/useSessao.js';
import { AppContext } from '../contexto.js';
import ImagemCampanha from '../components/ImagemCampanha.jsx';
import { criarCampanha, listarCampanhas, mudarStatusCampanha } from '../api.js';

const statusClass = { Ativa: 'ativa', Planejamento: 'planejamento', Concluída: 'concluida', Cancelada: 'cancelada' };
const botao = { width: 'auto', padding: '12px 20px' };
const campo = { paddingLeft: '16px' };

const tipos = {
  Webinar: { icon: 'calendar', cor: 'linear-gradient(135deg, #7c3aed, #a855f7)' },
  'E-mail Marketing': { icon: 'mail', cor: 'linear-gradient(135deg, #ec4899, #f472b6)' },
  'Landing Page': { icon: 'file-text', cor: 'linear-gradient(135deg, #06b6d4, #22d3ee)' },
};
const formVazio = { nome: '', parceiro: '', tipo: '', inicio: '', descricao: '' };
// Visual dos cartões para tipos livres (digitados pelo usuário): cor/ícone escolhidos pelo texto
const visuais = Object.values(tipos);
function visualDoTipo(tipo) {
  if (tipos[tipo]) return tipos[tipo];
  let h = 0;
  for (const ch of tipo || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return visuais[h % visuais.length];
}

function formatarData(iso) {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

// Campanha vinda do banco -> formato usado pelos cards (métricas ainda não são rastreadas: começam em zero)
function paraCard(c) {
  const t = visualDoTipo(c.tipo);
  return {
    id: c.id, nome: c.nome, parceiro: c.parceiro, tipo: c.tipo, status: c.status, icon: t.icon, cor: t.cor,
    alcanceN: c.alcance ?? 0, conversaoN: c.conversao ?? 0,
    descricao: c.descricao || '', inicio: formatarData(c.inicio), alcance: (c.alcance ?? 0).toLocaleString('pt-BR'), conversao: `${String(c.conversao ?? 0).replace('.', ',')}%`,
    investimento: `R$ ${(c.investimento ?? 0).toLocaleString('pt-BR')}`,
  };
}

function Detalhes({ c, onFechar, onStatus }) {
  const [aguarde, setAguarde] = useState(false);
  const finalizada = c.status === 'Concluída' || c.status === 'Cancelada';
  async function mudar(novo) {
    const acao = novo === 'Concluída' ? 'concluir' : 'cancelar';
    if (!window.confirm(`Deseja ${acao} a campanha "${c.nome}"? Essa ação não pode ser desfeita.`)) return;
    setAguarde(true);
    try { await onStatus(c, novo); } catch (e) { alert(e.message); }
    setAguarde(false);
  }
  const linhas = [
    ['Parceiro', c.parceiro], ['Tipo', c.tipo || '—'], ['Status', c.status], ['Início', c.inicio], ['Alcance', c.alcance],
    ['Conversão', c.conversao], ['Investimento', c.investimento],
  ];
  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: c.cor }}><Icon name={c.icon} size={24} /></div>
            <div>
              <h2 style={{ fontSize: 'calc(20px * var(--a11y-fs, 1))', fontWeight: 500, lineHeight: 1.5 }}>{c.nome}</h2>
              <p style={{ fontSize: 'calc(14px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>Detalhes da campanha</p>
            </div>
          </div>
          <button className="fg-close" onClick={onFechar}><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">
          <div className="fg-box blue">
            <h4>📋 Informações da campanha</h4>
            <div className="fg-stat-list">
              {linhas.map(([rotulo, valor]) => (
                <div key={rotulo}><span>{rotulo}:</span><span style={{ fontWeight: 600 }}>{valor}</span></div>
              ))}
            </div>
          </div>
          {c.descricao && (
            <div className="fg-box blue" style={{ marginTop: '16px' }}>
              <h4>📝 Descrição</h4>
              <p style={{ fontSize: 'calc(14px * var(--a11y-fs, 1))', whiteSpace: 'pre-wrap' }}>{c.descricao}</p>
            </div>
          )}
        </div>
        <div className="fg-modal-foot">
          {!finalizada && (
            <>
              <button className="fg-foot-btn" style={{ background: '#dc2626' }} disabled={aguarde} onClick={() => mudar('Cancelada')}>Cancelar campanha</button>
              <button className="fg-foot-btn" style={{ background: '#10b981' }} disabled={aguarde} onClick={() => mudar('Concluída')}>Concluir campanha</button>
            </>
          )}
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function CoMarketing() {
  const { refazer, usuario } = useContext(AppContext);
  const [formAberto, setFormAberto] = useSessao('formNovaCampanha', false);
  const alternar = () => { setFormAberto(!formAberto); refazer(); };
  const [criadas, setCriadas] = useSessao(`campanhas-${usuario.id}`, []);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    listarCampanhas(usuario.id)
      .then((d) => { if (ativo) { setCriadas(d.map(paraCard)); setErro(''); } })
      .catch((e) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [usuario.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(formVazio);
  const [detalhe, setDetalhe] = useState(null);
  const [imagem, setImagem] = useState(null);
  async function mudarStatus(c, novo) {
    const salva = await mudarStatusCampanha(c.id, usuario.id, novo);
    const atualizada = paraCard(salva);
    setCriadas(criadas.map((x) => (x.id === c.id ? atualizada : x)));
    setDetalhe(atualizada);
    refazer();
  }
  const atualizar = (campoNome) => (e) => setForm({ ...form, [campoNome]: e.target.value });

  async function criarCampanhaNova() {
    if (!form.nome.trim()) { alert('Informe o nome da campanha.'); return; }
    if (!form.parceiro.trim()) { alert('Informe a empresa parceira.'); return; }
    if (!form.tipo.trim()) { alert('Informe o tipo da campanha.'); return; }
    if (!form.inicio) { alert('Informe a data de início.'); return; }
    setSalvando(true);
    try {
      const salva = await criarCampanha({ usuarioId: usuario.id, nome: form.nome.trim(), parceiro: form.parceiro.trim(), tipo: form.tipo.trim(), inicio: form.inicio, descricao: form.descricao.trim() });
      setCriadas([paraCard(salva), ...criadas]);
      setForm(formVazio);
      setFormAberto(false);
      refazer();
    } catch (e) { alert(e.message); }
    setSalvando(false);
  }

  // Estatísticas calculadas a partir das campanhas reais (canceladas não entram em alcance/conversão)
  const emAndamento = criadas.filter((c) => c.status !== 'Concluída' && c.status !== 'Cancelada');
  const validas = criadas.filter((c) => c.status !== 'Cancelada');
  const alcanceTotal = validas.reduce((t, c) => t + c.alcanceN, 0);
  const convMedia = validas.length ? validas.reduce((t, c) => t + c.conversaoN, 0) / validas.length : 0;
  const concluidas = criadas.filter((c) => c.status === 'Concluída').length;
  const stats = [
    { label: 'Campanhas Ativas', value: String(emAndamento.length), icon: 'rocket', color: 'purple', change: `${concluidas} concluída${concluidas === 1 ? '' : 's'}` },
    { label: 'Alcance Total', value: alcanceTotal.toLocaleString('pt-BR'), icon: 'eye', color: 'blue', change: `em ${validas.length} campanha${validas.length === 1 ? '' : 's'}` },
    { label: 'Taxa Conversão', value: `${convMedia.toFixed(1).replace('.', ',')}%`, icon: 'trending-up', color: 'cyan', change: 'média das campanhas' },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Automação de Co-marketing</h1>
        <p className="page-subtitle">Crie e gerencie campanhas colaborativas com parceiros</p>
      </div>
      <div className="page-content">
        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {stats.map((s) => (
            <div className="stat-card" key={s.label}>
              <div className={`stat-icon ${s.color}`}><Icon name={s.icon} size={24} /></div>
              <p className="stat-label">{s.label}</p>
              <p className="stat-value">{s.value}</p>
              <span className="stat-change positive">{s.change}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
          <button className="btn btn-primary" style={botao} onClick={alternar}><Icon name="plus" size={18} /> Nova Campanha</button>
          <button className="btn btn-secondary" style={botao}>Templates</button>
        </div>

        {formAberto && (
          <div className="card" style={{ marginBottom: '24px' }}>
            <div className="card-header"><h2 className="card-title">Criar Nova Campanha de Co-marketing</h2></div>
            <div className="grid-2-eq" style={{ marginBottom: 0 }}>
              <div className="form-group">
                <label className="form-label">Nome da Campanha</label>
                <input type="text" className="form-input" style={campo} placeholder="Ex: Webinar sobre Marketing Digital" value={form.nome} onChange={atualizar('nome')} />
              </div>
              <div className="form-group">
                <label className="form-label">Empresa Parceira</label>
                <input type="text" className="form-input" style={campo} maxLength={120} placeholder="Ex: Café Central" value={form.parceiro} onChange={atualizar('parceiro')} />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo de Campanha</label>
                <input type="text" className="form-input" style={campo} maxLength={60} placeholder="Ex: Webinar, Sorteio, Live, Promoção..." value={form.tipo} onChange={atualizar('tipo')} />
              </div>
              <div className="form-group">
                <label className="form-label">Data de Início</label>
                <input type="date" className="form-input" style={campo} value={form.inicio} onChange={atualizar('inicio')} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Descrição (opcional)</label>
                <textarea className="form-input" style={{ ...campo, paddingTop: '12px', minHeight: '90px', resize: 'vertical' }} maxLength={500} placeholder="Descreva o objetivo e os detalhes da campanha antes de publicar" value={form.descricao} onChange={atualizar('descricao')} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button className="btn btn-secondary" style={botao} onClick={alternar}>Cancelar</button>
              <button className="btn btn-primary" style={botao} disabled={salvando} onClick={criarCampanhaNova}>{salvando ? 'Salvando...' : 'Criar Campanha'}</button>
            </div>
          </div>
        )}

        {erro && <p style={{ color: '#dc2626', marginBottom: '16px' }}>{erro}</p>}
        {!erro && criadas.length === 0 && <p style={{ color: 'var(--color-text-muted)', marginBottom: '16px' }}>Nenhuma campanha ainda. Clique em "Nova Campanha" para criar a primeira.</p>}
        <div className="grid-2-eq">
          {criadas.map((c) => (
            <div className="campaign-card" key={c.id}>
              <div className="campaign-header">
                <div className="campaign-top">
                  <div className="campaign-icon" style={{ background: c.cor }}><Icon name={c.icon} size={24} /></div>
                  <div>
                    <p className="campaign-title">{c.nome}</p>
                    <p className="campaign-partner">com {c.parceiro}</p>
                  </div>
                </div>
                <span className={`status-badge ${statusClass[c.status]}`}>{c.status}</span>
              </div>
              <div className="campaign-metrics" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))" }}>
                <div className="campaign-metric"><p className="campaign-metric-label">Alcance</p><p className="campaign-metric-value" style={{ color: '#7c3aed' }}>{c.alcance}</p></div>
                <div className="campaign-metric"><p className="campaign-metric-label">Conversão</p><p className="campaign-metric-value" style={{ color: '#ec4899' }}>{c.conversao}</p></div>
                <div className="campaign-metric"><p className="campaign-metric-label">Investimento</p><p className="campaign-metric-value" style={{ color: '#06b6d4' }}>{c.investimento}</p></div>
              </div>
              <div className="campaign-footer">
                <div className="campaign-date"><Icon name="calendar" size={15} /> Início: {c.inicio}</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} onClick={() => setImagem(c)}>Gerar imagem</button>
                  <button className="btn-manage" style={{ background: c.cor }} onClick={() => setDetalhe(c)}>Gerenciar</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {detalhe && <Detalhes c={detalhe} onFechar={() => setDetalhe(null)} onStatus={mudarStatus} />}
      {imagem && <ImagemCampanha c={imagem} onFechar={() => setImagem(null)} />}
    </>
  );
}
