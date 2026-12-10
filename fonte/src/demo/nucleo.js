// ============================================================================
// API DE DEMONSTRAÇÃO (substitui o backend Spring Boot + MySQL no site estático)
//
// Tudo roda no navegador: o fetch('/api/...') é interceptado (ver instalar() no fim do arquivo) e respondido por
// handlers registrados com rota(). Os dados ficam em localStorage ('interllix-demo-db'), então o que a pessoa
// cadastra/edita continua lá ao recarregar a página. "Restaurar dados" (banner no rodapé) volta ao estado inicial.
//
// Como escrever um handler:
//   rota('GET', '/api/estoque', (c) => db.filtrar('estoque', (i) => i.usuarioId === c.usuarioIdParam()))
//   rota('POST', '/api/estoque/:id/ajuste', (c) => { ... c.params.id ... c.corpo ... })
//   rota('GET', '/api/plano/precos', handler, { publica: true })      // sem exigir login
//   rota('GET', '/api/admin/resumo', handler, { admin: true })        // exige o token do administrador
// - c.params: parâmetros do caminho (:id)       - c.query: query string como objeto (valores string)
// - c.corpo: JSON do corpo (ou {})              - c.usuario: usuário logado (linha da tabela 'usuarios') ou null
// - retorne o objeto/array (vira JSON 200). Para outro status: return resposta(201, obj) ou resposta(204).
// - para erro: throw erro(400, 'Mensagem em português')  -> o front mostra a mensagem (corpo { erro }).
// ============================================================================

const CHAVE = 'interllix-demo-db';
const VERSAO = 1; // aumente para descartar bancos salvos de uma versão antiga

// ---------- banco (tabelas = arrays de objetos com id numérico) ----------
let estado = null;
const semeadores = [];

/** Registra uma função que preenche tabelas na criação do banco (e em "Restaurar dados"). Roda na ordem do registro. */
export function semear(fn) { semeadores.push(fn); }

function vazio() { return { versao: VERSAO, seq: {}, t: {} }; }

function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (bruto) {
      const e = JSON.parse(bruto);
      if (e && e.versao === VERSAO && e.t) return e;
    }
  } catch { /* sem storage ou JSON ruim: recomeça */ }
  return null;
}

let gravarAgendado = false;
function salvar() {
  if (gravarAgendado) return;
  gravarAgendado = true;
  setTimeout(() => {
    gravarAgendado = false;
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch { /* cota cheia / modo privado: segue em memória */ }
  }, 50);
}

function garantir() {
  if (estado) return estado;
  estado = carregar();
  if (!estado) { estado = vazio(); semeadores.forEach((fn) => fn()); salvar(); }
  return estado;
}

export const db = {
  /** Linhas da tabela (o próprio array: se alterar objetos direto, chame db.gravar()). */
  tabela(nome) { const e = garantir(); return e.t[nome] || (e.t[nome] = []); },
  /** Insere e devolve o objeto com id novo (ou o id que já veio, se informado). */
  inserir(nome, obj) {
    const e = garantir();
    const lista = this.tabela(nome);
    let id = obj.id;
    if (id == null) id = (e.seq[nome] = (e.seq[nome] || lista.reduce((m, l) => Math.max(m, l.id || 0), 0)) + 1);
    else e.seq[nome] = Math.max(e.seq[nome] || 0, id);
    const novo = { ...obj, id };
    lista.push(novo);
    salvar();
    return novo;
  },
  buscar(nome, id) { return this.tabela(nome).find((l) => l.id === Number(id)) || null; },
  filtrar(nome, fn) { return this.tabela(nome).filter(fn); },
  /** Mescla campos no objeto de id dado e devolve o objeto (null se não existir). */
  atualizar(nome, id, campos) {
    const l = this.buscar(nome, id);
    if (!l) return null;
    Object.assign(l, campos);
    salvar();
    return l;
  },
  remover(nome, id) {
    const lista = this.tabela(nome);
    const i = lista.findIndex((l) => l.id === Number(id));
    if (i < 0) return false;
    lista.splice(i, 1);
    salvar();
    return true;
  },
  /** Remove todas as linhas que casam com o filtro; devolve quantas saíram. */
  removerOnde(nome, fn) {
    const lista = this.tabela(nome);
    let n = 0;
    for (let i = lista.length - 1; i >= 0; i--) if (fn(lista[i])) { lista.splice(i, 1); n++; }
    if (n) salvar();
    return n;
  },
  gravar() { salvar(); },
  /** Apaga tudo e recria os dados de exemplo. */
  restaurar() {
    estado = vazio();
    semeadores.forEach((fn) => fn());
    salvar();
  },
};

// ---------- erros e respostas ----------
export class ApiErro extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}
export const erro = (status, mensagem) => new ApiErro(status, mensagem);

const RESPOSTA = Symbol('resposta');
/** resposta(201, corpo) / resposta(204). */
export const resposta = (status, corpo) => ({ [RESPOSTA]: true, status, corpo });

// ---------- datas (o backend devolve ISO: 'YYYY-MM-DD' e 'YYYY-MM-DDTHH:mm:ss') ----------
const dois = (n) => String(n).padStart(2, '0');
export const data = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export const dataHora = (d) => `${data(d)}T${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}`;
export const hoje = () => data(new Date());
export const agora = () => dataHora(new Date());
/** Data de hoje deslocada em n dias (negativo = passado). Aceita um Date de base. */
export function dias(n, base = new Date()) { const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n); return data(d); }
export function diasHora(n, hhmm = '09:00') { return `${dias(n)}T${hhmm}:00`; }

// ---------- token da sessão (não é segurança, só leva o id da conta e se é admin) ----------
export function emitirToken(u) {
  return 'demo.' + btoa(JSON.stringify({ id: u.id, admin: !!u.admin, t: Date.now() }));
}
function lerToken(cabecalho) {
  if (!cabecalho) return null;
  const t = String(cabecalho).replace(/^Bearer\s+/i, '');
  if (!t.startsWith('demo.')) return null;
  try { return JSON.parse(atob(t.slice(5))); } catch { return null; }
}

/** Dados do usuário no formato do UsuarioResposta (sem a senha; cpf mascarado). token só se for passado. */
export function usuarioResposta(u, token) {
  const cpf = u.cpf ? String(u.cpf).replace(/\D/g, '').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.$2.$3-**') : null;
  return {
    id: u.id, nome: u.nome, email: u.email, cnpj: u.cnpj || null, tipo: u.plano === 'PREMIUM' ? 'Premium' : 'Gratuito', admin: !!u.admin,
    token: token || null, plano: u.plano || 'GRATUITO', planoCiclo: u.planoCiclo || null, perfil: u.perfil || 'MEI',
    telefone: u.telefone || null, cpf, tipoNegocio: u.tipoNegocio || null,
  };
}

// ---------- rotas ----------
const rotas = [];

/** Registra uma rota. padrao aceita :parametros. opcoes: { publica, admin }. */
export function rota(metodo, padrao, handler, opcoes = {}) {
  const nomes = [];
  const re = new RegExp('^' + padrao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:([a-zA-Z]+)/g, (_, n) => { nomes.push(n); return '([^/]+)'; }) + '/?$');
  rotas.push({ metodo: metodo.toUpperCase(), re, nomes, handler, ...opcoes });
}

function achar(metodo, caminho) {
  for (const r of rotas) {
    if (r.metodo !== metodo) continue;
    const m = r.re.exec(caminho);
    if (m) { const params = {}; r.nomes.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); return { r, params }; }
  }
  return null;
}

function json(status, corpo) {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

async function atender(metodo, url, init) {
  const u = new URL(url, 'http://demo.local'); // base fixa: funciona também ao abrir o index.html direto do disco (file://)
  const caminho = u.pathname;
  const query = Object.fromEntries(u.searchParams.entries());
  const cab = {};
  const h = init && init.headers ? new Headers(init.headers) : new Headers();
  h.forEach((v, k) => { cab[k.toLowerCase()] = v; });
  let corpo = {};
  if (init && typeof init.body === 'string' && init.body) { try { corpo = JSON.parse(init.body); } catch { corpo = {}; } }

  const achada = achar(metodo, caminho);
  // pequena espera para o app parecer falar com um servidor (e os "carregando..." aparecerem de leve)
  await new Promise((r) => setTimeout(r, 60));
  if (!achada) return json(404, { erro: 'Recurso não encontrado (demonstração).' });
  const { r, params } = achada;

  let usuario = null;
  const tk = lerToken(cab.authorization) || lerToken(cab['x-admin-token']);
  if (tk) usuario = db.buscar('usuarios', tk.id);
  if (!r.publica) {
    if (!tk) return json(401, { erro: 'Faça login para continuar.' });
    if (!usuario) return json(401, { erro: 'Esta conta foi excluída. Sua sessão foi encerrada.' });
    if (r.admin && !usuario.admin) return json(403, { erro: 'Acesso restrito ao administrador.' });
  }
  const c = {
    params, query, corpo, usuario, cabecalhos: cab, admin: !!(usuario && usuario.admin),
    /** usuarioId vindo da query (?usuarioId=) ou do corpo, como número; se faltar, usa o do token. */
    usuarioIdParam() { const v = query.usuarioId ?? corpo.usuarioId; return v != null && v !== '' ? Number(v) : (usuario ? usuario.id : null); },
  };
  try {
    const saida = await r.handler(c);
    if (saida instanceof Response) return saida;
    if (saida && saida[RESPOSTA]) return json(saida.status, saida.corpo);
    return json(200, saida === undefined ? null : saida);
  } catch (e) {
    if (e instanceof ApiErro) return json(e.status, { erro: e.message });
    console.error('[demo] erro no handler', metodo, caminho, e);
    return json(500, { erro: 'Erro inesperado na demonstração.' });
  }
}

/** Troca window.fetch: chamadas a /api/... vão para os handlers; o resto passa para o fetch de verdade. */
export function instalar() {
  const original = window.fetch.bind(window);
  window.fetch = (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada.url;
    const metodo = ((init && init.method) || (typeof entrada !== 'string' && entrada.method) || 'GET').toUpperCase();
    if (/^(https?:\/\/[^/]+)?\/api\//.test(url)) return atender(metodo, url, init);
    return original(entrada, init);
  };
  window.interllixDemoRestaurar = () => { db.restaurar(); };
}
