import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import AdminInfluenciadores from './AdminInfluenciadores.jsx';
import AdminAnuncios from './AdminAnuncios.jsx';
import AdminMetricas from './AdminMetricas.jsx';
import AdminLimites from './AdminLimites.jsx';
import AdminSuporte from './AdminSuporte.jsx';
import { formatarCnpj, mascararCpf, formatarTelefone } from '../utils/validacao.js';

// CPF (11 dígitos) ou CNPJ (14) do afiliado, no formato certo
const formatarDoc = (u) => (u.cnpj ? formatarCnpj(u.cnpj) : u.cpf ? mascararCpf(u.cpf) : '-');
import {
  adminClientes, adminExcluirCliente, adminExcluirUsuario, adminMovimentacoes, adminResumo, adminUsuarios,
} from '../api.js';

const ABAS = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'metricas', label: 'Métricas' },
  { id: 'usuarios', label: 'MEIs' },
  { id: 'contas', label: 'Contas de Cliente' },
  { id: 'afiliados', label: 'Contas de Afiliado' },
  { id: 'clientes', label: 'Clientes dos MEIs' },
  { id: 'influenciadores', label: 'Influenciadores' },
  { id: 'anuncios', label: 'Anúncios' },
  { id: 'suporte', label: 'Suporte' },
  { id: 'limites', label: 'Limites e preços' },
  { id: 'movimentacoes', label: 'Movimentações' },
];

// Tipos de movimentação: rótulo + cor
const TIPOS = {
  LOGIN: ['Login', '#10b981'],
  LOGIN_FALHA: ['Login falhou', '#ef4444'],
  CADASTRO: ['Cadastro', '#7c3aed'],
  SENHA_REDEFINIDA: ['Senha redefinida', '#f59e0b'],
  TEMPLATE: ['Template', '#ec4899'],
  AGENDA: ['Agenda', '#3b82f6'],
  CAMPANHA: ['Campanha', '#06b6d4'],
  PLANO: ['Plano', '#f59e0b'],
  RESERVA: ['Reserva', '#0891b2'],
  SMS: ['SMS', '#16a34a'],
  WHATSAPP: ['WhatsApp', '#25d366'],
  COMPRA: ['Compra', '#ea580c'],
  AFILIADO: ['Afiliado', '#0d9488'],
  PROPOSTA_ENVIADA: ['Proposta enviada', '#a855f7'],
  ESTOQUE: ['Estoque', '#8b5cf6'],
  CAIXA: ['Caixa', '#059669'],
  COTACAO: ['Cotação', '#0ea5e9'],
  RODA_VIDA: ['Roda da Vida', '#db2777'],
  TICKET: ['Chamado', '#f97316'],
  NPS: ['NPS', '#14b8a6'],
  INFLUENCIADOR: ['Influenciador', '#d946ef'],
  ADMIN_CONFIG: ['Config (admin)', '#6366f1'],
  ADMIN_EXCLUSAO: ['Exclusão (admin)', '#dc2626'],
};

const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR') : '-');
const dia = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '-');

function Tag({ tipo }) {
  const [rotulo, cor] = TIPOS[tipo] || [tipo, '#64748b'];
  return <span className="adm-tag" style={{ background: cor }}>{rotulo}</span>;
}

export default function Admin({ usuario, temaEscuro, onToggleTema, onLogout }) {
  const token = usuario.token;
  const [aba, setAba] = useState('geral');
  const [erro, setErro] = useState('');
  const [resumo, setResumo] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [contas, setContas] = useState([]); // contas de CLIENTE (quem reserva horários)
  const [afiliados, setAfiliados] = useState([]); // contas de AFILIADO (quem vende pelos MEIs)
  const [movs, setMovs] = useState([]);
  const [busca, setBusca] = useState('');
  const [tipoMov, setTipoMov] = useState('');

  // Executa uma chamada; se o token venceu (backend reiniciado ou 8h), volta para o login.
  const chamar = useCallback(async (fn) => {
    try {
      setErro('');
      return await fn();
    } catch (e) {
      if (e.status === 401) { alert('Sua sessão de administrador expirou. Entre novamente.'); onLogout(); return undefined; }
      setErro(e.message);
      return undefined;
    }
  }, [onLogout]);

  const carregarResumo = useCallback(async () => {
    const [r, m] = await Promise.all([chamar(() => adminResumo(token)), chamar(() => adminMovimentacoes(token))]);
    if (r) setResumo(r);
    if (m) setMovs(m);
  }, [chamar, token]);
  const carregarUsuarios = useCallback(async () => {
    const d = await chamar(() => adminUsuarios(token, busca, 'MEI'));
    if (d) setUsuarios(d);
  }, [chamar, token, busca]);
  const carregarContas = useCallback(async () => {
    const d = await chamar(() => adminUsuarios(token, busca, 'CLIENTE'));
    if (d) setContas(d);
  }, [chamar, token, busca]);
  const carregarAfiliados = useCallback(async () => {
    const d = await chamar(() => adminUsuarios(token, busca, 'AFILIADO'));
    if (d) setAfiliados(d);
  }, [chamar, token, busca]);
  const carregarClientes = useCallback(async () => {
    const d = await chamar(() => adminClientes(token, busca));
    if (d) setClientes(d);
  }, [chamar, token, busca]);
  const carregarMovs = useCallback(async () => {
    const d = await chamar(() => adminMovimentacoes(token, tipoMov));
    if (d) setMovs(d);
  }, [chamar, token, tipoMov]);

  useEffect(() => { setBusca(''); setErro(''); }, [aba]);
  useEffect(() => {
    if (aba !== 'geral') return undefined;
    carregarResumo();
    const t = setInterval(carregarResumo, 15000); // contagem de planos (Premium/Gratuito) atualiza sozinha
    return () => clearInterval(t);
  }, [aba]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aba === 'usuarios') carregarUsuarios(); }, [aba, busca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aba === 'contas') carregarContas(); }, [aba, busca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aba === 'afiliados') carregarAfiliados(); }, [aba, busca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aba === 'clientes') carregarClientes(); }, [aba, busca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (aba !== 'movimentacoes') return undefined;
    carregarMovs();
    const t = setInterval(carregarMovs, 15000); // atualiza sozinho a cada 15 s
    return () => clearInterval(t);
  }, [aba, tipoMov]); // eslint-disable-line react-hooks/exhaustive-deps

  async function excluirUsuario(u) {
    if (!window.confirm(`Excluir a conta "${u.nome}" (${u.email})?\n\nIsso apaga também os clientes, afiliados, templates, agenda e campanhas dessa conta. Não dá para desfazer.`)) return;
    const ok = await chamar(async () => { await adminExcluirUsuario(token, u.id); return true; });
    if (ok) setUsuarios((l) => l.filter((x) => x.id !== u.id));
  }
  async function excluirConta(u) {
    if (!window.confirm(`Excluir a conta de cliente "${u.nome}" (${u.email})?\n\nIsso apaga também as reservas, a fila de espera e os avisos dessa conta. Não dá para desfazer.`)) return;
    const ok = await chamar(async () => { await adminExcluirUsuario(token, u.id); return true; });
    if (ok) setContas((l) => l.filter((x) => x.id !== u.id));
  }
  async function excluirAfiliado(u) {
    if (!window.confirm(`Excluir a conta de afiliado "${u.nome}" (${u.email})?\n\nIsso apaga também os links, as vendas com comissão e as campanhas dessa conta. Não dá para desfazer.`)) return;
    const ok = await chamar(async () => { await adminExcluirUsuario(token, u.id); return true; });
    if (ok) setAfiliados((l) => l.filter((x) => x.id !== u.id));
  }
  async function excluirCliente(c) {
    if (!window.confirm(`Excluir o cliente "${c.nome}" (de ${c.donoNome})?\n\nOs agendamentos e transações dele também serão apagados.`)) return;
    const ok = await chamar(async () => { await adminExcluirCliente(token, c.id); return true; });
    if (ok) setClientes((l) => l.filter((x) => x.id !== c.id));
  }

  const cartoes = resumo ? [
    ['MEIs cadastrados', resumo.totalUsuarios, 'users', 'purple'],
    ['Contas de cliente', resumo.contasCliente, 'target', 'blue'],
    ['Contas de afiliado', resumo.contasAfiliado, 'link', 'cyan'],
    ['Plano Premium', resumo.premium, 'award', 'pink'],
    ['Plano Gratuito', resumo.gratuito, 'target', 'cyan'],
    ['Novos (7 dias)', resumo.novosUltimos7Dias, 'trending-up', 'green'],
    ['Clientes cadastrados', resumo.totalClientes, 'building-2', 'blue'],
    ['Movimentações hoje', resumo.movimentacoesHoje, 'clock', 'purple'],
    ['Logins hoje', resumo.loginsHoje, 'check', 'green'],
    ['Logins falhos hoje', resumo.loginsFalhosHoje, 'x', 'red'],
    ['Propostas enviadas hoje', resumo.propostasEnviadasHoje, 'send', 'pink'],
  ] : [];

  const tabelaMovs = (lista) => (
    lista.length === 0 ? <p className="adm-vazio">Nenhuma movimentação registrada ainda.</p> : (
      <table className="table">
        <thead><tr><th>Data e hora</th><th>Tipo</th><th>Usuário</th><th>O que aconteceu</th></tr></thead>
        <tbody>
          {lista.map((m) => (
            <tr key={m.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{data(m.criadoEm)}</td>
              <td><Tag tipo={m.tipo} /></td>
              <td>{m.usuarioNome || '-'}<div style={{ fontSize: 'calc(12px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{m.usuarioEmail || ''}</div></td>
              <td>{m.descricao}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  );

  return (
    <div className="adm-wrap">
      <header className="adm-top">
        <div className="adm-brand"><span className="logo-icon" style={{ width: 36, height: 36 }} />Interllix <small>Administrador</small></div>
        <div className="adm-actions">
          <span>{usuario.email}</span>
          <button className="adm-btn" onClick={onToggleTema}><Icon name={temaEscuro ? 'moon' : 'sun'} size={16} /> {temaEscuro ? 'Escuro' : 'Claro'}</button>
          <button className="adm-btn" onClick={onLogout}><Icon name="log-out" size={16} /> Sair</button>
        </div>
      </header>

      <nav className="adm-tabs">
        {ABAS.map((a) => (
          <button key={a.id} className={`adm-tab ${aba === a.id ? 'on' : ''}`} onClick={() => setAba(a.id)}>{a.label}</button>
        ))}
      </nav>

      <main className="adm-body">
        {erro && <p className="adm-erro">{erro}</p>}

        {aba === 'geral' && (
          <>
            <div className="adm-cards">
              {cartoes.map(([l, n, ic, cor]) => (
                <div className="adm-card" key={l}>
                  <div className={`adm-ico ${cor}`}><Icon name={ic} size={24} /></div>
                  <div><div className="n">{n}</div><div className="l">{l}</div></div>
                </div>
              ))}
            </div>
            {resumo && (
              <div className="adm-box">
                <h3>Planos</h3>
                {(() => {
                  const total = resumo.premium + resumo.gratuito;
                  const pct = total ? Math.round((resumo.premium / total) * 100) : 0;
                  return (
                    <>
                      <div className="plano-barra" role="img" aria-label={`${resumo.premium} Premium e ${resumo.gratuito} Gratuito`}>
                        <div className="plano-barra-premium" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="plano-legenda">
                        <span><i className="dot premium" /> Premium: <strong>{resumo.premium}</strong> ({pct}%)</span>
                        <span><i className="dot gratuito" /> Gratuito: <strong>{resumo.gratuito}</strong> ({total ? 100 - pct : 0}%)</span>
                        <span>Total: <strong>{total}</strong></span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
            <div className="adm-box">
              <h3>Últimas movimentações</h3>
              {tabelaMovs(movs.slice(0, 8))}
            </div>
          </>
        )}

        {aba === 'usuarios' && (
          <div className="adm-box">
            <div className="adm-bar">
              <input className="adm-in" placeholder="Buscar por nome, e-mail ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <span style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{usuarios.length} conta(s) · o administrador não aparece na lista e não pode ser excluído</span>
            </div>
            {usuarios.length === 0 ? <p className="adm-vazio">Nenhum usuário encontrado.</p> : (
              <table className="table">
                <thead><tr><th>Empresa / MEI</th><th>E-mail</th><th>CNPJ</th><th>Plano</th><th>Cadastro</th><th>Clientes</th><th>Ação</th></tr></thead>
                <tbody>
                  {usuarios.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.nome}</strong></td>
                      <td>{u.email}</td>
                      <td>{u.cnpj ? formatarCnpj(u.cnpj) : '-'}</td>
                      <td><span className={`plano-badge ${u.tipo === 'Premium' ? 'premium' : ''}`}>{u.tipo}{u.tipo === 'Premium' && u.planoCiclo ? ` · ${u.planoCiclo === 'ANUAL' ? 'Anual' : 'Mensal'}` : ''}</span></td>
                      <td>{dia(u.criadoEm)}</td>
                      <td>{u.totalClientes}</td>
                      <td><button className="adm-del" onClick={() => excluirUsuario(u)}><Icon name="trash-2" size={14} /> Excluir</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {aba === 'contas' && (
          <div className="adm-box">
            <div className="adm-bar">
              <input className="adm-in" placeholder="Buscar por nome, e-mail ou CPF" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <span style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{contas.length} conta(s) de cliente</span>
            </div>
            {contas.length === 0 ? <p className="adm-vazio">Nenhuma conta de cliente encontrada.</p> : (
              <table className="table">
                <thead><tr><th>Nome</th><th>E-mail</th><th>Telefone</th><th>CPF</th><th>Cadastro</th><th>Ação</th></tr></thead>
                <tbody>
                  {contas.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.nome}</strong></td>
                      <td>{u.email}</td>
                      <td>{u.telefone ? formatarTelefone(u.telefone) : '-'}</td>
                      <td>{u.cpf ? mascararCpf(u.cpf) : '-'}</td>
                      <td>{dia(u.criadoEm)}</td>
                      <td><button className="adm-del" onClick={() => excluirConta(u)}><Icon name="trash-2" size={14} /> Excluir</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {aba === 'afiliados' && (
          <div className="adm-box">
            <div className="adm-bar">
              <input className="adm-in" placeholder="Buscar afiliado" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <span style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{afiliados.length} conta(s) de afiliado</span>
            </div>
            {afiliados.length === 0 ? <p className="adm-vazio">Nenhuma conta de afiliado encontrada.</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table className="table">
                  <thead><tr><th>Nome</th><th>CPF / CNPJ</th><th>E-mail</th><th>Tipo de negócio</th><th>Telefone</th><th>Cadastro</th><th>Ação</th></tr></thead>
                  <tbody>
                    {afiliados.map((u) => (
                      <tr key={u.id}>
                        <td><strong>{u.nome}</strong></td>
                        <td>{formatarDoc(u)}</td>
                        <td>{u.email}</td>
                        <td>{u.tipoNegocio || '-'}</td>
                        <td>{u.telefone ? formatarTelefone(u.telefone) : '-'}</td>
                        <td>{dia(u.criadoEm)}</td>
                        <td><button className="adm-del" onClick={() => excluirAfiliado(u)}><Icon name="trash-2" size={14} /> Excluir</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {aba === 'metricas' && <AdminMetricas token={token} />}
        {aba === 'suporte' && <AdminSuporte token={token} />}
        {aba === 'limites' && <AdminLimites token={token} />}
        {aba === 'influenciadores' && <AdminInfluenciadores token={token} />}
        {aba === 'anuncios' && <AdminAnuncios token={token} />}

        {aba === 'clientes' && (
          <div className="adm-box">
            <div className="adm-bar">
              <input className="adm-in" placeholder="Buscar por nome ou e-mail do cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <span style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{clientes.length} cliente(s)</span>
            </div>
            {clientes.length === 0 ? <p className="adm-vazio">Nenhum cliente encontrado.</p> : (
              <table className="table">
                <thead><tr><th>Cliente</th><th>E-mail</th><th>Telefone</th><th>Cadastrado por</th><th>Ação</th></tr></thead>
                <tbody>
                  {clientes.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.nome}</strong></td>
                      <td>{c.email || '-'}</td>
                      <td>{c.telefone || '-'}</td>
                      <td>{c.donoNome}<div style={{ fontSize: 'calc(12px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>{c.donoEmail}</div></td>
                      <td><button className="adm-del" onClick={() => excluirCliente(c)}><Icon name="trash-2" size={14} /> Excluir</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {aba === 'movimentacoes' && (
          <div className="adm-box">
            <div className="adm-bar">
              <select className="adm-in" style={{ minWidth: 200 }} value={tipoMov} onChange={(e) => setTipoMov(e.target.value)}>
                <option value="">Todos os tipos</option>
                {Object.entries(TIPOS).map(([k, [r]]) => <option key={k} value={k}>{r}</option>)}
              </select>
              <button className="adm-ghost" onClick={carregarMovs}>Atualizar agora</button>
              <span style={{ fontSize: 'calc(13px * var(--a11y-fs, 1))', color: 'var(--color-text-muted)' }}>Últimas 300 · atualiza sozinho a cada 15 s</span>
            </div>
            {tabelaMovs(movs)}
          </div>
        )}
      </main>
    </div>
  );
}
