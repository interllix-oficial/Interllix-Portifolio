import { useContext, useEffect, useState } from 'react';
import ModalIx from '../components/ModalIx.jsx';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';
import useSessao from '../hooks/useSessao.js';
import { AppContext } from '../contexto.js';
import { denunciarInfluenciador, listarInfluenciadores } from '../api.js';
import { abreviar, faixaPreco, gradienteDe, iniciais } from '../utils/painel.js';
import { linkWhatsApp } from '../cliente/util.js';

// Do formato da API para o que as telas mostram
function adaptar(i) {
  return {
    id: i.id, nome: i.nome, nicho: i.nicho, plataforma: i.plataforma,
    seguidores: abreviar(i.seguidores), engajamento: `${String(i.engajamento).replace('.', ',')}%`,
    alcance: abreviar(i.alcance), ticket: faixaPreco(i.ticketMin, i.ticketMax),
    avatar: iniciais(i.nome), cores: gradienteDe(i.nome), email: i.email, telefone: i.telefone,
  };
}

// Abre o WhatsApp do influenciador com a mensagem pronta (ou o e-mail, se ele só tiver e-mail)
function contatar(inf) {
  const texto = `Olá, ${inf.nome}! Vi seu perfil no diretório do Interllix e gostaria de conversar sobre uma parceria.`;
  if (inf.telefone) window.open(linkWhatsApp(inf.telefone, texto), '_blank', 'noopener');
  else if (inf.email) window.location.href = `mailto:${inf.email}?subject=${encodeURIComponent('Parceria via Interllix')}&body=${encodeURIComponent(texto)}`;
}

function IconePlataforma({ plataforma }) {
  if (plataforma === 'Instagram') return <Icon name="instagram" size={24} color="#ec4899" />;
  if (plataforma === 'YouTube') return <Icon name="youtube" size={24} color="#ef4444" />;
  return <Icon name="video" size={24} color="#7c3aed" />;
}

function Perfil({ inf, onFechar, onDenunciar }) {
  return createPortal(
    <div id="perfil-overlay" className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: inf.cores }}>{inf.avatar}</div>
            <div>
              <h2 style={{ fontSize: 'calc(20px * var(--a11y-fs, 1))', fontWeight: 500, lineHeight: 1.5 }}>{inf.nome}</h2>
              <p style={{ fontSize: 'calc(14px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{inf.nicho} • {inf.plataforma}</p>
            </div>
          </div>
          <button className="fg-close" onClick={onFechar}><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">
          <div className="fg-tiles" style={{ marginBottom: '24px' }}>
            <div className="fg-tile" style={{ background: '#faf5ff' }}>
              <div className="fg-tile-head"><Icon name="users" size={16} color="#9333ea" /><p>Seguidores</p></div>
              <p className="fg-tile-val" style={{ color: '#9333ea' }}>{inf.seguidores}</p>
            </div>
            <div className="fg-tile" style={{ background: '#eff6ff' }}>
              <div className="fg-tile-head"><Icon name="trending-up" size={16} color="#2563eb" /><p>Engajamento</p></div>
              <p className="fg-tile-val" style={{ color: '#2563eb' }}>{inf.engajamento}</p>
            </div>
          </div>
          <div className="fg-two">
            <div className="fg-box purple">
              <h4>👤 Sobre o criador</h4>
              <ul>
                <li>• Nicho: {inf.nicho}</li>
                <li>• Plataforma principal: {inf.plataforma}</li>
                <li>• Conteúdo focado em {inf.nicho.toLowerCase()} para um público engajado</li>
              </ul>
            </div>
            <div className="fg-box blue">
              <h4>📊 Números e valores</h4>
              <div className="fg-stat-list">
                <div><span>Alcance Mensal:</span><span style={{ fontWeight: 600 }}>{inf.alcance}</span></div>
                <div><span>Ticket Médio:</span><span style={{ fontWeight: 600 }}>{inf.ticket}</span></div>
                <div><span>Engajamento:</span><span style={{ fontWeight: 600 }}>{inf.engajamento}</span></div>
              </div>
            </div>
          </div>
        </div>
        <div className="fg-modal-foot">
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Fechar</button>
          <button className="fg-foot-btn" style={{ background: 'var(--color-danger)' }} onClick={() => onDenunciar(inf)}><Icon name="alert-triangle" size={20} /> Denunciar</button>
          <button className="fg-foot-btn" style={{ background: 'var(--g-purple)' }} onClick={() => { contatar(inf); onFechar(); }}><Icon name="send" size={20} /> Contatar</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Influenciadores() {
  const { usuario } = useContext(AppContext);
  const [perfil, setPerfil] = useState(null);
  const [denuncia, setDenuncia] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [erroDen, setErroDen] = useState('');
  const [avisoDen, setAvisoDen] = useState('');
  const [todos, setTodos] = useState(null); // null = carregando
  const [erro, setErro] = useState('');
  const [filtroNicho, setFiltroNicho] = useSessao('filtroNicho', 'todos');
  const [busca, setBusca] = useSessao('searchTerm', '');

  useEffect(() => {
    listarInfluenciadores(usuario.id).then((l) => setTodos(l.map(adaptar))).catch((e) => setErro(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function enviarDenuncia() {
    setErroDen('');
    try {
      await denunciarInfluenciador({ usuarioId: usuario.id, influenciadorId: denuncia.id, motivo });
      setDenuncia(null);
      setAvisoDen('Denúncia enviada. A equipe Interllix vai analisar.');
      setTimeout(() => setAvisoDen(''), 6000);
    } catch (e) { setErroDen(e.message); }
  }

  const base = todos || [];
  const nichos = ['todos', ...new Set(base.map((i) => i.nicho))];
  const termo = busca.toLowerCase();
  const lista = base.filter(
    (i) =>
      (filtroNicho === 'todos' || i.nicho === filtroNicho) &&
      (i.nome.toLowerCase().includes(termo) || i.nicho.toLowerCase().includes(termo))
  );

  return (
    <>
      <div className="page-header">
        <h2 className="page-title">Diretório de Influenciadores</h2>
        <p className="page-subtitle">Conecte-se com criadores de conteúdo do seu nicho</p>
      </div>
      <div className="page-content">
        <div className="fg-toolbar">
          <div className="fg-toolbar-left">
            <div className="fg-search">
              <Icon name="search" size={20} />
              <input
                type="text"
                id="influ-busca"
                placeholder="Buscar influenciadores..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <button className="fg-btn-outline"><Icon name="filter" size={20} /> Filtros Avançados</button>
          </div>
          <div className="fg-pills" id="influ-pills">
            {nichos.map((n) => (
              <button
                key={n}
                className={`fg-pill ${filtroNicho === n ? 'active' : ''}`}
                onClick={() => setFiltroNicho(n)}
              >
                {n.charAt(0).toUpperCase() + n.slice(1)}
              </button>
            ))}
          </div>
        </div>
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {todos !== null && base.length === 0 && !erro && <p className="cl-vazio">O diretório ainda está vazio. Os perfis entram pela equipe Interllix ou pelos próprios influenciadores, depois de aprovados.</p>}
        {base.length > 0 && lista.length === 0 && <p className="cl-vazio">Nenhum influenciador encontrado para essa busca.</p>}
        <div className="fg-grid-3" id="influ-grid">
          {lista.map((inf) => (
            <div className="fg-card" key={inf.id}>
              <div className="fg-row-between">
                <div className="fg-row">
                  <div className="fg-avatar" style={{ background: inf.cores }}>{inf.avatar}</div>
                  <div>
                    <h3 className="fg-h3">{inf.nome}</h3>
                    <p className="fg-muted13">{inf.nicho}</p>
                  </div>
                </div>
                <IconePlataforma plataforma={inf.plataforma} />
              </div>
              <div className="fg-tiles">
                <div className="fg-tile" style={{ background: '#faf5ff' }}>
                  <div className="fg-tile-head"><Icon name="users" size={16} color="#9333ea" /><p>Seguidores</p></div>
                  <p className="fg-tile-val" style={{ color: '#9333ea' }}>{inf.seguidores}</p>
                </div>
                <div className="fg-tile" style={{ background: '#eff6ff' }}>
                  <div className="fg-tile-head"><Icon name="trending-up" size={16} color="#2563eb" /><p>Engajamento</p></div>
                  <p className="fg-tile-val" style={{ color: '#2563eb' }}>{inf.engajamento}</p>
                </div>
              </div>
              <div className="fg-details">
                <div><span>Alcance Mensal:</span><span>{inf.alcance}</span></div>
                <div><span>Ticket Médio:</span><span>{inf.ticket}</span></div>
              </div>
              <div className="fg-actions">
                <button className="fg-btn grow purple-grad" onClick={() => contatar(inf)}>Contatar</button>
                <button className="fg-btn pink" onClick={() => setPerfil(inf)}>Ver Perfil</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {perfil && <Perfil inf={perfil} onFechar={() => setPerfil(null)} onDenunciar={(i) => { setPerfil(null); setDenuncia(i); setMotivo(''); setErroDen(''); }} />}
      {denuncia && (
        <ModalIx titulo={`Denunciar ${denuncia.nome}`} subtitulo="A equipe Interllix analisa e pode ocultar o perfil" icone="alert-triangle" onFechar={() => setDenuncia(null)}
          rodape={<>
            <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={() => setDenuncia(null)}>Cancelar</button>
            <button className="fg-foot-btn" style={{ background: 'var(--color-danger)' }} onClick={enviarDenuncia}>Enviar denúncia</button>
          </>}>
          <textarea className="adm-in" style={{ width: '100%', minHeight: 110 }} placeholder="Explique o motivo (dados falsos, golpe, conteúdo impróprio...)" aria-label="Motivo da denúncia" maxLength={1500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          {erroDen && <div className="auth-msg auth-msg-erro" role="alert" style={{ marginTop: 10 }}>{erroDen}</div>}
        </ModalIx>
      )}
      {avisoDen && <div className="auth-msg auth-msg-ok" role="status">{avisoDen}</div>}
    </>
  );
}
