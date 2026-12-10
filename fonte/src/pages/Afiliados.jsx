import Icon from '../components/Icon.jsx';
import Grafico from '../components/Grafico.jsx';
import { useContext, useEffect, useState } from 'react';
import useSessao from '../hooks/useSessao.js';
import useAfiliados, { LINK_BASE, comissaoDe, iniciais, moeda } from '../hooks/useAfiliados.js';
import { AppContext } from '../contexto.js';
import { painelResumo, listarVendasAfiliados } from '../api.js';
import { classeComissao, copiar, dataHora } from '../afiliado/util.js';
import { rotuloMes } from '../utils/painel.js';
import { niveisAfiliados } from '../data/dados.js';
import VendasAfiliados from '../components/VendasAfiliados.jsx';

function nivelCor(nivel) {
  return (
    {
      Diamante: 'linear-gradient(135deg, #06b6d4, #2563eb)',
      Ouro: 'linear-gradient(135deg, #facc15, #ca8a04)',
      Prata: 'linear-gradient(135deg, #d1d5db, #6b7280)',
    }[nivel] || 'linear-gradient(135deg, #a855f7, #db2777)'
  );
}

const rotulo = { fontSize: 'calc(11px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)', marginBottom: '4px' };

export default function Afiliados() {
  const { refazer, temaEscuro, usuario } = useContext(AppContext);
  const [comissoes, setComissoes] = useState(null);
  useEffect(() => { painelResumo(usuario.id).then((r) => setComissoes(r.meses)).catch(() => setComissoes([])); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [mostrarForm, setMostrarForm] = useSessao('mostrarFormAfiliado', false);
  const { lista, erro: erroLista, adicionar } = useAfiliados();
  const afiliados = lista || [];

  // "Detalhes": abre/fecha o painel de um afiliado; as vendas são buscadas uma vez, na primeira abertura
  const [detalhe, setDetalhe] = useState(null);
  const [vendasMei, setVendasMei] = useState(null);
  const [copiado, setCopiado] = useState(null);
  function alternarDetalhe(id) {
    setDetalhe((atual) => (atual === id ? null : id));
    if (vendasMei === null) listarVendasAfiliados(usuario.id).then(setVendasMei).catch(() => setVendasMei([]));
  }
  async function copiarLink(a) {
    if (await copiar(`${LINK_BASE}${a.codigoCupom}`)) { setCopiado(a.id); setTimeout(() => setCopiado(null), 2000); }
  }

  // formulário "Novo Afiliado"
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [nivel, setNivel] = useState('Bronze');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function cadastrar(e) {
    e.preventDefault();
    setErro('');
    setSucesso('');
    setEnviando(true);
    try {
      const novo = await adicionar({ nome: nome.trim(), email: email.trim(), nivel });
      setSucesso(`Afiliado cadastrado! Link: ${LINK_BASE}${novo.codigoCupom}`);
      setNome('');
      setEmail('');
      setNivel('Bronze');
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  // números dos cartões, calculados a partir do banco
  const totalVendas = afiliados.reduce((t, a) => t + Number(a.totalVendas || 0), 0);
  const totalComissoes = afiliados.reduce((t, a) => t + comissaoDe(a), 0);
  const qtdPorNivel = (n) => afiliados.filter((a) => a.nivel === n).length;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Gestão de Afiliados</h1>
        <p className="page-subtitle">Gerencie seu programa de afiliados e maximize resultados</p>
      </div>
      <div className="page-content">
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon purple"><Icon name="users" size={24} /></div>
            <p className="stat-label">Total Afiliados</p>
            <p className="stat-value">{afiliados.length}</p>
            <span className="stat-change positive">cadastrados no sistema</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon blue"><Icon name="trending-up" size={24} /></div>
            <p className="stat-label">Vendas Geradas</p>
            <p className="stat-value">{moeda(totalVendas)}</p>
            <span className="stat-change positive">total em vendas</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon pink"><Icon name="dollar-sign" size={24} /></div>
            <p className="stat-label">Comissões Pagas</p>
            <p className="stat-value">{moeda(totalComissoes)}</p>
            <span className="stat-change positive">calculadas pelo nível</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon cyan"><Icon name="bar-chart" size={24} /></div>
            <p className="stat-label">Taxa Conversão</p>
            <p className="stat-value">—</p>
            <span className="stat-change positive">sem dados ainda</span>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header"><h2 className="card-title">Performance de Comissões</h2></div>
            {comissoes && comissoes.every((m) => !m.comissoes)
              ? <p className="cl-vazio">Ainda não há comissões registradas.</p>
              : <div className="chart-container"><Grafico id="afComissoes" tipo="linha" descricao="Comissões por mês" dados={comissoes ? { labels: comissoes.map((m) => rotuloMes(m.mes)), series: [{ label: 'Comissões', data: comissoes.map((m) => m.comissoes), cor: '#7c3aed' }], moeda: true, legenda: false } : { labels: [], series: [] }} /></div>}
          </div>
          <div className="card">
            <div className="card-header"><h2 className="card-title">Níveis de Afiliados</h2></div>
            {niveisAfiliados.map((n) => (
              <div
                key={n.nivel}
                className="nivel-row"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', borderRadius: '16px', marginBottom: '12px', '--nivel-fundo': n.fundo, '--nivel-fundo-escuro': n.fundoEscuro, '--nivel-texto': n.texto, '--nivel-texto-escuro': n.textoEscuro }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Icon name="award" size={24} color={temaEscuro ? n.textoEscuro : n.texto} />
                  <span className="nivel-nome" style={{ fontWeight: 600 }}>{n.nivel}</span>
                </div>
                <span className="nivel-qtd" style={{ fontSize: 'calc(18px * var(--a11y-fs, 1))', fontWeight: 700 }}>{qtdPorNivel(n.nivel)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <h2 className="card-title">Afiliados Cadastrados</h2>
            <button className="btn btn-primary" style={{ width: 'auto', padding: '12px 20px' }} onClick={() => { setMostrarForm(!mostrarForm); refazer(); }}>
              <Icon name="plus" size={20} /> Novo Afiliado
            </button>
          </div>

          {mostrarForm && (
            <div
              style={{
                marginBottom: '24px', padding: '24px',
                background: 'linear-gradient(to right, rgba(124,58,237,0.06), rgba(236,72,153,0.06))',
                border: '1px solid rgba(124,58,237,0.2)', borderRadius: '16px',
              }}
            >
              <h4 style={{ marginBottom: '16px' }}>Cadastrar Novo Afiliado</h4>
              {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
              {sucesso && <div className="auth-msg auth-msg-ok" role="status">{sucesso}</div>}
              <form className="grid-2-eq" style={{ marginBottom: 0 }} onSubmit={cadastrar}>
                <input
                  type="text" placeholder="Nome completo" className="form-input" style={{ paddingLeft: '16px' }}
                  value={nome} onChange={(e) => setNome(e.target.value)} maxLength={100} required
                />
                <input
                  type="email" placeholder="E-mail" className="form-input" style={{ paddingLeft: '16px' }}
                  value={email} onChange={(e) => setEmail(e.target.value)} required
                />
                <select className="form-input" style={{ paddingLeft: '16px' }} value={nivel} onChange={(e) => setNivel(e.target.value)}>
                  <option value="Bronze">Nível - Bronze</option>
                  <option value="Prata">Nível - Prata</option>
                  <option value="Ouro">Nível - Ouro</option>
                  <option value="Diamante">Nível - Diamante</option>
                </select>
                <button type="submit" className="btn" disabled={enviando} style={{ background: 'linear-gradient(to right,#3b82f6,#06b6d4)', color: '#fff' }}>
                  {enviando ? 'Cadastrando...' : 'Cadastrar e Gerar Link'}
                </button>
              </form>
            </div>
          )}

          {erroLista && <div className="auth-msg auth-msg-erro" role="alert">{erroLista}</div>}
          {lista !== null && afiliados.length === 0 && !erroLista && (
            <p style={{ color: 'var(--color-text-muted)', padding: '16px 0' }}>
              Nenhum afiliado cadastrado ainda. Clique em "Novo Afiliado" para adicionar o primeiro.
            </p>
          )}

          <div>
            {afiliados.map((a) => {
              const aberto = detalhe === a.id;
              const minhas = (vendasMei || []).filter((v) => String(v.afiliado).trim().toLowerCase() === String(a.nome).trim().toLowerCase());
              return (
                <div key={a.id} className={`ag-item ${aberto ? 'aberto' : ''}`}>
                  <div className="ag-linha">
                    <div className="ag-quem">
                      <div className="ag-avatar" style={{ background: nivelCor(a.nivel) }}>{iniciais(a.nome)}</div>
                      <div className="ag-nome-bloco">
                        <div className="ag-nome-linha">
                          <p className="ag-nome">{a.nome}</p>
                          <span className="ag-nivel" style={{ background: nivelCor(a.nivel) }}>{a.nivel}</span>
                        </div>
                        <div className="ag-link"><Icon name="link" size={14} /> <span>{LINK_BASE}{a.codigoCupom}</span></div>
                      </div>
                    </div>
                    <div className="ag-metricas">
                      <div><p style={rotulo}>Vendas</p><p className="ag-valor">{moeda(a.totalVendas)}</p></div>
                      <div><p style={rotulo}>Comissão</p><p className="ag-valor" style={{ color: '#10b981' }}>{moeda(comissaoDe(a))}</p></div>
                      <div><p style={rotulo}>Taxa</p><p className="ag-valor" style={{ color: '#3b82f6' }}>{Number(a.taxaComissao)}%</p></div>
                    </div>
                    <button type="button" className="btn btn-secondary ag-btn" aria-expanded={aberto} aria-controls={`ag-det-${a.id}`} onClick={() => alternarDetalhe(a.id)}>
                      {aberto ? 'Ocultar' : 'Detalhes'}
                    </button>
                  </div>
                  {aberto && (
                    <div className="ag-detalhes" id={`ag-det-${a.id}`} role="region" aria-label={`Detalhes de ${a.nome}`}>
                      <dl className="ag-dl">
                        <div><dt>E-mail</dt><dd>{a.email || '—'}</dd></div>
                        <div><dt>Nível</dt><dd>{a.nivel}</dd></div>
                        <div><dt>Código do cupom</dt><dd>{a.codigoCupom}</dd></div>
                        <div><dt>Taxa de comissão</dt><dd>{Number(a.taxaComissao)}% sobre cada venda</dd></div>
                        <div><dt>Total vendido</dt><dd>{moeda(a.totalVendas)}</dd></div>
                        <div><dt>Comissão acumulada</dt><dd>{moeda(comissaoDe(a))}</dd></div>
                      </dl>
                      <div className="ag-acoes">
                        <button type="button" className="btn-manage" style={{ background: 'var(--color-secondary)' }} onClick={() => copiarLink(a)}>
                          <Icon name="copy" size={14} /> {copiado === a.id ? 'Link copiado!' : 'Copiar link'}
                        </button>
                        {a.email && <a className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)', textDecoration: 'none' }} href={`mailto:${a.email}`}><Icon name="mail" size={14} /> Enviar e-mail</a>}
                      </div>
                      <h4 className="ag-sub-titulo">Vendas feitas pelos links dele</h4>
                      {vendasMei === null && <p className="cl-vazio">Carregando...</p>}
                      {vendasMei !== null && minhas.length === 0 && <p className="cl-vazio">Nenhuma venda registrada para este afiliado ainda.</p>}
                      {minhas.length > 0 && (
                        <div style={{ overflowX: 'auto' }}>
                          <table className="table">
                            <thead><tr><th>Data</th><th>Produto</th><th>Valor</th><th>Comissão</th><th>Status</th></tr></thead>
                            <tbody>
                              {minhas.slice(0, 8).map((v) => (
                                <tr key={v.id}>
                                  <td style={{ whiteSpace: 'nowrap' }}>{dataHora(v.data)}</td>
                                  <td>{v.produto}</td>
                                  <td>{moeda(v.valor)}</td>
                                  <td>{moeda(v.comissao)}</td>
                                  <td><span className={`status-badge ${classeComissao[v.status] || ''}`}>{v.status}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <VendasAfiliados />
      </div>
    </>
  );
}
