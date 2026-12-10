import { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';
import { templatesPropostas } from '../data/dados.js';
import { AppContext } from '../contexto.js';
import { alterarTemplate, criarTemplate, enviarProposta, excluirTemplate, listarTemplates } from '../api.js';

const CORES = [
  'linear-gradient(135deg, #ec4899, #db2777)', 'linear-gradient(135deg, #3b82f6, #2563eb)',
  'linear-gradient(135deg, #a855f7, #9333ea)', 'linear-gradient(135deg, #06b6d4, #0891b2)',
];
const CATEGORIAS = ['Influencer Marketing', 'Afiliados', 'Co-marketing', 'B2B'];

function Editor({ template: t, abrirEnvio, onSalvar, onFechar }) {
  const { usuario } = useContext(AppContext);
  const [envioAberto, setEnvioAberto] = useState(!!abrirEnvio);
  const [para, setPara] = useState('');
  const [assuntoEmail, setAssuntoEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [okEnvio, setOkEnvio] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [conteudo, setConteudo] = useState(t ? t.conteudo : '');
  const [titulo, setTitulo] = useState(t ? t.nome : '');
  const [empresa, setEmpresa] = useState('');
  const [categoria, setCategoria] = useState(t ? t.categoria : 'Influencer Marketing');
  const palavras = conteudo.trim() ? conteudo.trim().split(/\s+/).length : 0;
  const editandoProprio = !!(t && t.proprio);

  // Envia a proposta por e-mail (backend -> Resend). As respostas voltam para o e-mail do usuário logado.
  async function enviarPorEmail() {
    setErro(''); setOkEnvio('');
    setEnviando(true);
    try {
      const r = await enviarProposta({
        usuarioId: usuario.id, destinatario: para, assunto: (assuntoEmail || titulo).trim(), conteudo,
      });
      setOkEnvio(r.mensagem);
    } catch (e) { setErro(e.message); }
    setEnviando(false);
  }

  // Grava o template no banco (altera se já é seu; cria uma cópia se veio dos modelos padrão).
  async function salvarNoBanco() {
    if (!titulo.trim()) { setErro('Informe o título do template.'); return; }
    if (!conteudo.trim()) { setErro('O conteúdo do template não pode ficar vazio.'); return; }
    setSalvando(true); setErro('');
    try {
      await onSalvar({
        id: editandoProprio ? t.id : null, nome: titulo.trim(), categoria, conteudo,
        descricao: t && t.descricao ? t.descricao : `Template personalizado de ${categoria}.`,
        tags: t && t.tags ? t.tags : [categoria], cor: t && t.cor ? t.cor : CORES[Math.floor(Math.random() * CORES.length)],
      });
    } catch (e) { setErro(e.message); setSalvando(false); }
  }

  // Gera um arquivo .txt com o template e baixa no computador do usuário.
  function baixarTemplate() {
    const texto = `${titulo}\nCategoria: ${categoria}\n${empresa ? `Empresa destinatária: ${empresa}\n` : ''}\n${conteudo}\n`;
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const nomeArquivo = titulo.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'template';
    link.href = url;
    link.download = `${nomeArquivo}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return createPortal(
    <div id="editor-overlay" className="fg-overlay">
      <div className="fg-modal">
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: t ? t.cor : 'linear-gradient(135deg,#a855f7,#ec4899)' }}>
              <Icon name="file-text" size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: 'calc(20px * var(--a11y-fs, 1))', fontWeight: 500, lineHeight: 1.5 }}>Editor de Proposta</h2>
              <p style={{ fontSize: 'calc(14px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{editandoProprio ? 'Editando seu template' : t ? 'Baseado em um modelo' : 'Novo template'}</p>
            </div>
          </div>
          <button className="fg-close" onClick={onFechar}><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">
          <div className="fg-stack">
            <div>
              <label className="fg-label">Título da Proposta</label>
              <input type="text" className="fg-input" id="ed-titulo" placeholder="Ex: Proposta de parceria Black Friday" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </div>
            <div className="fg-two">
              <div>
                <label className="fg-label">Empresa Destinatária</label>
                <input type="text" className="fg-input" placeholder="Nome da empresa parceira" value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
              </div>
              <div>
                <label className="fg-label">Categoria</label>
                <select className="fg-input" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                  {CATEGORIAS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <label className="fg-label" style={{ marginBottom: 0 }}>Conteúdo da Proposta</label>
            </div>
            <textarea
              className="fg-input fg-textarea"
              id="ed-conteudo"
              rows={22}
              placeholder="Digite sua proposta aqui... Use [colchetes] para campos que serão preenchidos depois."
              value={conteudo}
              onChange={(e) => setConteudo(e.target.value)}
            ></textarea>
          </div>
          <div className="fg-two" style={{ marginTop: '24px' }}>
            <div className="fg-box purple">
              <h4>💡 Dicas para uma proposta eficaz:</h4>
              <ul>
                <li>• Seja claro e objetivo sobre os benefícios mútuos</li>
                <li>• Inclua dados e métricas concretas</li>
                <li>• Defina prazos e expectativas realistas</li>
                <li>• Personalize o conteúdo para cada parceiro</li>
              </ul>
            </div>
            <div className="fg-box blue">
              <h4>📊 Estatísticas da proposta:</h4>
              <div className="fg-stat-list">
                <div><span>Palavras:</span><span style={{ fontWeight: 600 }} id="ed-palavras">{palavras}</span></div>
                <div><span>Tempo de leitura:</span><span style={{ fontWeight: 600 }} id="ed-tempo">{Math.ceil(palavras / 200) + ' min'}</span></div>
                <div><span>Nível:</span><span style={{ fontWeight: 600 }}>Profissional</span></div>
              </div>
            </div>
          </div>
        </div>
        {envioAberto && (
          <div style={{ padding: '16px 24px', borderTop: '1px solid var(--color-border, #e5e7eb)', display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '12px', alignItems: 'end' }}>
            <div>
              <label className="fg-label" htmlFor="ed-para">Enviar para (e-mail)</label>
              <input type="email" className="fg-input" id="ed-para" placeholder="parceiro@empresa.com" value={para} onChange={(e) => setPara(e.target.value)} />
            </div>
            <div>
              <label className="fg-label" htmlFor="ed-assunto">Assunto</label>
              <input type="text" className="fg-input" id="ed-assunto" placeholder={titulo || 'Proposta de parceria'} value={assuntoEmail} onChange={(e) => setAssuntoEmail(e.target.value)} />
            </div>
            <button className="fg-foot-btn" style={{ background: 'var(--g-purple)', opacity: enviando ? 0.6 : 1 }} disabled={enviando} onClick={enviarPorEmail}>
              <Icon name="send" size={20} /> {enviando ? 'Enviando...' : 'Enviar agora'}
            </button>
          </div>
        )}
        <div className="fg-modal-foot">
          {okEnvio && <span style={{ color: '#16a34a', fontSize: 'calc(14px * var(--a11y-fs, 1))', marginRight: 'auto' }}>{okEnvio}</span>}
          {erro && <span style={{ color: '#dc2626', fontSize: 'calc(14px * var(--a11y-fs, 1))', marginRight: 'auto' }}>{erro}</span>}
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={onFechar}>Cancelar</button>
          <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={baixarTemplate}>Baixar .txt</button>
          <button className="fg-foot-btn" style={{ background: 'var(--color-accent)', opacity: salvando ? 0.6 : 1 }} disabled={salvando} onClick={salvarNoBanco}><Icon name="save" size={20} /> {salvando ? 'Salvando...' : 'Salvar Template'}</button>
          <button className="fg-foot-btn" style={{ background: 'var(--g-purple)' }} onClick={() => setEnvioAberto((v) => !v)}><Icon name="send" size={20} /> Enviar Proposta</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function Propostas() {
  const { usuario } = useContext(AppContext);
  const [editando, setEditando] = useState(null); // { template } quando o editor está aberto (template null = novo)
  const [meus, setMeus] = useState([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    listarTemplates(usuario.id)
      .then((d) => { if (ativo) setMeus(d.map((t) => ({ ...t, proprio: true }))); })
      .catch((e) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [usuario.id]);

  async function salvar(dados) {
    const corpo = { ...dados, usuarioId: usuario.id };
    const salvo = dados.id ? await alterarTemplate(dados.id, corpo) : await criarTemplate(corpo);
    const novo = { ...salvo, proprio: true };
    setMeus((l) => (dados.id ? l.map((t) => (t.id === novo.id ? novo : t)) : [novo, ...l]));
    setEditando(null);
  }

  async function duplicar(t) {
    try {
      const salvo = await criarTemplate({ ...t, id: undefined, nome: `${t.nome} (cópia)`, usuarioId: usuario.id });
      setMeus((l) => [{ ...salvo, proprio: true }, ...l]);
    } catch (e) { alert(e.message); }
  }

  async function remover(t) {
    if (!window.confirm(`Excluir o template "${t.nome}"?`)) return;
    try {
      await excluirTemplate(t.id, usuario.id);
      setMeus((l) => l.filter((x) => x.id !== t.id));
    } catch (e) { alert(e.message); }
  }

  const todos = [...meus, ...templatesPropostas];

  return (
    <>
      <div className="page-header">
        <h2 className="page-title">Templates de Propostas</h2>
        <p className="page-subtitle">Modelos profissionais para acelerar suas negociações</p>
      </div>
      <div className="page-content">
        <div className="fg-top-actions">
          <button className="fg-btn-top primary" onClick={() => setEditando({ template: null })}><Icon name="file-text" size={20} /> Novo Template</button>
        </div>
        {erro && <p style={{ color: '#dc2626', marginBottom: '16px' }}>{erro}</p>}
        <div className="fg-grid-2">
          {todos.map((t) => (
            <div className="fg-card" key={(t.proprio ? 'u' : 'p') + t.id}>
              <div className="fg-row-between">
                <div className="fg-row">
                  <div className="fg-tpl-icon" style={{ background: t.cor }}><Icon name="file-text" size={24} /></div>
                  <div>
                    <h3 className="fg-h3">{t.nome}</h3>
                    <p className="fg-muted13">{t.categoria}{t.proprio ? ' · Meu template' : ''}</p>
                  </div>
                </div>
              </div>
              <p className="fg-desc">{t.descricao}</p>
              <div className="fg-tags">{t.tags.map((tag) => <span className="fg-tag" key={tag}>{tag}</span>)}</div>
              <div className="fg-actions">
                <button className="fg-btn grow" style={{ background: t.cor }} onClick={() => setEditando({ template: t })}>
                  <Icon name="square-pen" size={18} /> Usar Template
                </button>
                <button className="fg-btn pink" title="Duplicar" onClick={() => duplicar(t)}><Icon name="copy" size={18} /></button>
                {t.proprio && <button className="fg-btn" title="Excluir" style={{ background: '#dc2626' }} onClick={() => remover(t)}><Icon name="trash-2" size={18} /></button>}
                <button className="fg-btn blue" title="Enviar por e-mail" onClick={() => setEditando({ template: t, envio: true })}><Icon name="send" size={18} /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {editando && <Editor template={editando.template} abrirEnvio={editando.envio} onSalvar={salvar} onFechar={() => setEditando(null)} />}
    </>
  );
}
