// ============================================================================
// API DE DEMONSTRAÇÃO: autenticação, plano/pagamento (Gratuito x Premium) e painel do administrador.
// Reproduz AuthController, PlanoController, PagamentoController, AdminController e AdminPainelController (limites/métricas/mapa de calor).
//
// TABELAS QUE ESTE MÓDULO É DONO (nome da tabela JPA; campos = campos da entidade Java):
//   assinaturas    { id, usuarioId, usuarioNome, usuarioEmail, ciclo:'MENSAL'|'ANUAL', forma:'PIX'|'BOLETO'|'CREDIT_CARD',
//                    status:'PENDENTE'|'ATIVA'|'INADIMPLENTE'|'SUSPENSA'|'CANCELADA', valor:number, simulada:true, asaasCustomerId,
//                    asaasSubscriptionId, asaasPaymentId, linkPagamento, vencimento:'YYYY-MM-DD', pagoAte:'YYYY-MM-DD',
//                    criadoEm, atualizadoEm }
//   movimentacoes  { id, tipo, descricao, usuarioId|null, usuarioNome, usuarioEmail, criadoEm:'YYYY-MM-DDTHH:mm:ss' }
//                  (log de ações; outros módulos podem registrar com db.inserir('movimentacoes', {...}))
//   configuracoes  { id, chave, valor:string }  chaves: limite_agendamentos_mes, limite_estoque_gratuito, preco_mensal,
//                  preco_anual, take_rate_pct  (outros módulos podem ler o limite do plano gratuito daqui)
// Também ESCREVE na tabela 'usuarios' (do núcleo): cadastros, troca de senha, plano/planoCiclo/planoDesde, exclusão pelo admin.
// LÊ (defensivo, tabela inexistente = []): clientes, tickets, nps, vendas_afiliado e as tabelas apagadas em cascata na exclusão.
// ============================================================================
import { semear, db, rota, erro, resposta, emitirToken, usuarioResposta, agora, dataHora, hoje, dias, diasHora } from './nucleo.js';
import { ID } from './usuarios-seed.js';

// ---------------------------------------------------------------- utilidades
const norm = (v) => String(v == null ? '' : v);
const normalizarEmail = (e) => norm(e).trim().toLowerCase();
const soDigitos = (v) => norm(v).replace(/\D/g, '');
const bytesUtf8 = (s) => new TextEncoder().encode(s).length;
const arred2 = (v) => Math.round((Number(v) + 1e-9) * 100) / 100;

const EMAIL_PERMITIDO = /^[a-z0-9._%+\-]+@(gmail\.com|yahoo\.com|outlook\.com|hotmail\.com)$/;

function validarEmail(e) {
  if (!EMAIL_PERMITIDO.test(e)) throw erro(400, 'E-mail inválido. Use um e-mail @gmail.com, @yahoo.com, @outlook.com ou @hotmail.com.');
}
function validarSenha(s) {
  if (s == null || String(s).length < 8) throw erro(400, 'A senha deve ter no mínimo 8 caracteres.');
  if (bytesUtf8(String(s)) > 72) throw erro(400, 'A senha é muito longa (máximo de 72 bytes).');
}
export function cpfValido(cpf) {
  if (!cpf || cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(cpf[i]) * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(cpf[t])) return false;
  }
  return true;
}

const usuarioPorEmail = (e) => db.tabela('usuarios').find((u) => normalizarEmail(u.email) === e) || null;
const usuarioPorCampo = (campo, valor) => db.tabela('usuarios').find((u) => u[campo] && String(u[campo]).replace(/\D/g, '') === valor) || null;
const ehMei = (u) => !u.admin && (!u.perfil || u.perfil === 'MEI');
const ehProfissional = (u) => !['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(u.perfil || 'MEI');

/** 403 se uma conta comum tenta mexer nos dados de outra (AuthWebFilter do backend). O admin passa. */
function exigirDono(c, id, noCorpo) {
  if (c.usuario && !c.usuario.admin && id != null && !Number.isNaN(id) && Number(id) !== c.usuario.id)
    throw erro(403, noCorpo ? 'Você não tem permissão para agir em nome de outro usuário.' : 'Você não tem permissão para acessar os dados de outro usuário.');
}

// ---------------------------------------------------------------- movimentações (log)
export function registrarMov(tipo, descricao, u, extra = {}) {
  db.inserir('movimentacoes', {
    tipo, descricao: String(descricao).slice(0, 500),
    usuarioId: u ? u.id : (extra.usuarioId ?? null),
    usuarioNome: u ? u.nome : (extra.usuarioNome ?? null),
    usuarioEmail: u ? u.email : (extra.usuarioEmail ?? null),
    criadoEm: agora(),
  });
}

// ---------------------------------------------------------------- configuração (limites e preços)
const CFG = { LIMITE_AG: 'limite_agendamentos_mes', LIMITE_EST: 'limite_estoque_gratuito', PRECO_M: 'preco_mensal', PRECO_A: 'preco_anual', TAKE: 'take_rate_pct' };
function cfgNum(chave, padrao) {
  const l = db.tabela('configuracoes').find((x) => x.chave === chave);
  const n = l ? parseFloat(l.valor) : NaN;
  return Number.isFinite(n) ? n : padrao;
}
function cfgSet(chave, valor) {
  const l = db.tabela('configuracoes').find((x) => x.chave === chave);
  if (l) { l.valor = String(valor); db.gravar(); } else db.inserir('configuracoes', { chave, valor: String(valor) });
}
const precoMensal = () => cfgNum(CFG.PRECO_M, 49.9);
const precoAnual = () => cfgNum(CFG.PRECO_A, 478.8);

// ---------------------------------------------------------------- limite de tentativas de login (LoginLimiter, em memória)
const falhas = new Map();
const JANELA = 15 * 60 * 1000;
function falhasVivas(chave) {
  const q = (falhas.get(chave) || []).filter((t) => t >= Date.now() - JANELA);
  if (q.length) falhas.set(chave, q); else falhas.delete(chave);
  return q;
}
function exigirLivre(chave) {
  const q = falhasVivas(chave);
  if (q.length >= 5) {
    const min = Math.max(1, Math.floor((q[0] + JANELA - Date.now()) / 60000) + 1);
    throw erro(429, `Muitas tentativas de login. Tente de novo em ${min} minuto(s) ou recupere a senha.`);
  }
}
function registrarFalha(chave) { const q = falhasVivas(chave); q.push(Date.now()); falhas.set(chave, q); }

// ================================================================ AUTH
rota('POST', '/api/auth/login', (c) => {
  const email = normalizarEmail(c.corpo.email);
  exigirLivre(email);
  const senha = c.corpo.senha;
  let u;
  if (!email || senha == null || senha === '') throw erro(400, 'Informe e-mail e senha.');
  if (bytesUtf8(String(senha)) > 72) u = null;
  else { u = usuarioPorEmail(email); if (u && u.senha !== senha) u = null; }
  if (!u) {
    registrarFalha(email);
    registrarMov('LOGIN_FALHA', 'Tentativa de login com e-mail ou senha incorretos', null, { usuarioEmail: email });
    throw erro(401, 'E-mail ou senha incorretos.');
  }
  falhas.delete(email);
  registrarMov('LOGIN', u.admin ? 'Administrador entrou no painel' : 'Entrou no sistema', u);
  return usuarioResposta(u, emitirToken(u));
}, { publica: true });

function novoUsuario(campos) {
  return db.inserir('usuarios', { senha: null, admin: false, plano: 'GRATUITO', planoCiclo: null, planoDesde: null, perfil: 'MEI', cnpj: null, cpf: null, telefone: null, tipoNegocio: null, ...campos, criadoEm: agora() });
}
const exigirEmailLivre = (e) => { if (usuarioPorEmail(e)) throw erro(409, 'Já existe uma conta cadastrada com este e-mail.'); };

rota('POST', '/api/auth/cadastro', (c) => {
  const { nome, cnpj, email, senha } = c.corpo;
  const e = normalizarEmail(email), cnpjN = soDigitos(cnpj);
  if (!nome || !String(nome).trim()) throw erro(400, 'Informe o nome da empresa.');
  if (String(nome).trim().length > 225) throw erro(400, 'O nome da empresa é muito longo.');
  if (cnpjN.length !== 14) throw erro(400, 'O CNPJ deve ter 14 dígitos.');
  validarEmail(e);
  validarSenha(senha);
  exigirEmailLivre(e);
  if (usuarioPorCampo('cnpj', cnpjN)) throw erro(409, 'Já existe uma conta cadastrada com este CNPJ.');
  const u = novoUsuario({ nome: String(nome).trim(), cnpj: cnpjN, email: e, senha: String(senha), perfil: 'MEI' });
  registrarMov('CADASTRO', `Criou a conta "${u.nome}"`, u);
  return resposta(201, usuarioResposta(u));
}, { publica: true });

rota('POST', '/api/auth/cadastro-cliente', (c) => {
  const { nome, email, telefone, cpf, senha } = c.corpo;
  const e = normalizarEmail(email), cpfN = soDigitos(cpf), tel = soDigitos(telefone);
  if (!nome || !String(nome).trim()) throw erro(400, 'Informe o seu nome.');
  if (String(nome).trim().length > 225) throw erro(400, 'O nome é muito longo.');
  validarEmail(e);
  if (tel.length < 10 || tel.length > 11) throw erro(400, 'Informe o telefone com DDD (10 ou 11 dígitos).');
  if (!cpfValido(cpfN)) throw erro(400, 'CPF inválido.');
  validarSenha(senha);
  exigirEmailLivre(e);
  if (usuarioPorCampo('cpf', cpfN)) throw erro(409, 'Já existe uma conta cadastrada com este CPF.');
  const u = novoUsuario({ nome: String(nome).trim(), email: e, telefone: tel, cpf: cpfN, senha: String(senha), perfil: 'CLIENTE' });
  registrarMov('CADASTRO', `Cliente criou a conta "${u.nome}"`, u);
  return resposta(201, usuarioResposta(u));
}, { publica: true });

function validarDocumento(doc) {
  if (doc.length === 11) { if (!cpfValido(doc)) throw erro(400, 'CPF inválido.'); }
  else if (doc.length !== 14) throw erro(400, 'Informe um CPF (11 dígitos) ou um CNPJ (14 dígitos).');
}
function exigirDocumentoLivre(doc) {
  const pf = doc.length === 11;
  if (usuarioPorCampo(pf ? 'cpf' : 'cnpj', doc)) throw erro(409, `Já existe uma conta cadastrada com este ${pf ? 'CPF.' : 'CNPJ.'}`);
}

rota('POST', '/api/auth/cadastro-afiliado', (c) => {
  const { nome, documento, email, tipoNegocio, telefone, senha } = c.corpo;
  const e = normalizarEmail(email), doc = soDigitos(documento), tel = soDigitos(telefone), negocio = norm(tipoNegocio).trim();
  if (!nome || !String(nome).trim()) throw erro(400, 'Informe o seu nome.');
  if (String(nome).trim().length > 225) throw erro(400, 'O nome é muito longo.');
  validarDocumento(doc);
  validarEmail(e);
  if (!negocio) throw erro(400, 'Informe o tipo de negócio.');
  if (negocio.length > 80) throw erro(400, 'O tipo de negócio deve ter no máximo 80 caracteres.');
  if (tel.length < 10 || tel.length > 11) throw erro(400, 'Informe o telefone com DDD (10 ou 11 dígitos).');
  validarSenha(senha);
  exigirEmailLivre(e);
  exigirDocumentoLivre(doc);
  const pf = doc.length === 11;
  const u = novoUsuario({ nome: String(nome).trim(), email: e, [pf ? 'cpf' : 'cnpj']: doc, tipoNegocio: negocio, telefone: tel, senha: String(senha), perfil: 'AFILIADO' });
  registrarMov('CADASTRO', `Afiliado criou a conta "${u.nome}"`, u);
  return resposta(201, usuarioResposta(u));
}, { publica: true });

rota('POST', '/api/auth/cadastro-influenciador', (c) => {
  const { nome, documento, email, telefone, senha } = c.corpo;
  const e = normalizarEmail(email), doc = soDigitos(documento), tel = soDigitos(telefone);
  if (!nome || !String(nome).trim()) throw erro(400, 'Informe o seu nome.');
  if (String(nome).trim().length > 120) throw erro(400, 'O nome deve ter no máximo 120 caracteres.');
  validarDocumento(doc);
  validarEmail(e);
  if (tel.length < 10 || tel.length > 11) throw erro(400, 'Informe o telefone com DDD (10 ou 11 dígitos).');
  validarSenha(senha);
  exigirEmailLivre(e);
  exigirDocumentoLivre(doc);
  const pf = doc.length === 11;
  const u = novoUsuario({ nome: String(nome).trim(), email: e, [pf ? 'cpf' : 'cnpj']: doc, telefone: tel, senha: String(senha), perfil: 'INFLUENCER' });
  registrarMov('CADASTRO', `Influenciador criou a conta "${u.nome}"`, u);
  return resposta(201, usuarioResposta(u));
}, { publica: true });

// ---- recuperação de senha (token demo, 30 min, uso único: amarrado a uma "marca" da senha atual)
const marcaSenha = (u) => { let h = 5381; const s = String(u.senha || ''); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const TOKEN_RESET = 'demo-reset.';
function emitirReset(u) { return TOKEN_RESET + btoa(JSON.stringify({ id: u ? u.id : 0, marca: u ? marcaSenha(u) : '', exp: Date.now() + 30 * 60 * 1000 })); }
function lerReset(token) {
  const t = norm(token).trim();
  const invalido = erro(401, 'Sua sessão expirou ou é inválida. Entre novamente.');
  if (!t.startsWith(TOKEN_RESET)) throw invalido;
  let d; try { d = JSON.parse(atob(t.slice(TOKEN_RESET.length))); } catch { throw invalido; }
  if (!d || !d.exp || d.exp < Date.now()) throw invalido;
  return d;
}

rota('POST', '/api/auth/esqueci-senha', (c) => {
  const texto = 'Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha. Ele vale por 30 minutos.';
  const u = usuarioPorEmail(normalizarEmail(c.corpo.email));
  const conta = u && !u.admin ? u : null;
  if (conta) registrarMov('SENHA_PEDIDO', 'Pediu o link de recuperação de senha', conta);
  // sem e-mail de verdade: o link vai na resposta (a tela mostra "Abrir link"), igual ao modo desenvolvimento do backend
  const base = window.location.href.split(/[?#]/)[0]; // funciona também em file://
  return { mensagem: texto, linkDev: `${base}?redefinir=${emitirReset(conta)}` };
}, { publica: true });

rota('POST', '/api/auth/redefinir-senha', (c) => {
  const d = lerReset(c.corpo.token);
  const u = db.buscar('usuarios', d.id);
  if (!u) throw erro(401, 'Link inválido ou já utilizado.');
  if (marcaSenha(u) !== d.marca) throw erro(401, 'Link inválido ou já utilizado. Peça um novo.');
  validarSenha(c.corpo.novaSenha);
  if (u.admin) throw erro(403, 'A senha do administrador não pode ser redefinida por aqui.');
  db.atualizar('usuarios', u.id, { senha: String(c.corpo.novaSenha) });
  falhas.delete(normalizarEmail(u.email));
  registrarMov('SENHA_REDEFINIDA', 'Redefiniu a senha da conta', u);
  return usuarioResposta(u);
}, { publica: true });

rota('GET', '/api/sessao', () => resposta(204));

// ================================================================ PLANO
rota('GET', '/api/plano/precos', () => ({ mensal: precoMensal(), anual: precoAnual() }), { publica: true });

function buscarUsuario(id) {
  if (id == null || Number.isNaN(id)) throw erro(400, 'Informe o usuário.');
  const u = db.buscar('usuarios', id);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  return u;
}

rota('GET', '/api/plano', (c) => {
  const id = c.usuarioIdParam();
  exigirDono(c, id, false);
  return usuarioResposta(buscarUsuario(id));
});

const assinaturaAtual = (usuarioId) => db.tabela('assinaturas').filter((a) => a.usuarioId === usuarioId).reduce((m, a) => (!m || a.id > m.id ? a : m), null);
const ehPremium = (u) => u.plano === 'PREMIUM';

function cancelarPlano(id) {
  const u = buscarUsuario(id);
  db.tabela('assinaturas').forEach((a) => {
    if (a.usuarioId === id && a.status !== 'CANCELADA' && a.status !== 'SUSPENSA') { a.status = 'CANCELADA'; a.atualizadoEm = agora(); }
  });
  db.atualizar('usuarios', u.id, { plano: 'GRATUITO', planoCiclo: null, planoDesde: null });
  registrarMov('PLANO', 'Cancelou o plano Premium (voltou ao Gratuito)', u);
  return u;
}
rota('POST', '/api/plano/cancelar', (c) => {
  const id = c.corpo.usuarioId != null ? Number(c.corpo.usuarioId) : null;
  exigirDono(c, id, true);
  return usuarioResposta(cancelarPlano(id));
});

// ================================================================ PAGAMENTO (modo SIMULADO)
const rotuloForma = (f) => (f === 'PIX' ? 'Pix' : f === 'BOLETO' ? 'boleto' : 'cartão');
const FORMAS = ['PIX', 'BOLETO', 'CREDIT_CARD'];

function statusResposta(a) {
  if (!a) return { modo: 'SIMULADO', status: 'NENHUMA', ciclo: null, forma: null, valor: null, linkPagamento: null, vencimento: null, pagoAte: null, assinaturaId: null };
  return { modo: 'SIMULADO', status: a.status, ciclo: a.ciclo, forma: a.forma, valor: a.valor, linkPagamento: a.linkPagamento || null, vencimento: a.vencimento || null, pagoAte: a.pagoAte || null, assinaturaId: a.id };
}

/** Soma meses a uma data ISO (se o dia não existir no mês de destino, vai para o último dia, como LocalDate.plusMonths). */
function somarMeses(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const alvo = new Date(y, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

function confirmarPagamento(a) {
  const pagoEm = hoje();
  const base = a.pagoAte && a.pagoAte > pagoEm ? a.pagoAte : pagoEm; // pagar adiantado não perde dias
  a.pagoAte = somarMeses(base, a.ciclo === 'MENSAL' ? 1 : 12);
  a.status = 'ATIVA';
  a.atualizadoEm = agora();
  db.gravar();
  const u = db.buscar('usuarios', a.usuarioId);
  if (u) {
    if (u.admin) throw erro(400, 'O administrador não tem plano.');
    const jaEra = ehPremium(u);
    db.atualizar('usuarios', u.id, { plano: 'PREMIUM', planoCiclo: a.ciclo, planoDesde: (!jaEra || !u.planoDesde) ? agora() : u.planoDesde });
    registrarMov('PLANO', `Pagamento do Premium confirmado (${a.ciclo.toLowerCase()}, ${rotuloForma(a.forma)}) - Premium até ${a.pagoAte}`, u);
  }
  return a;
}

rota('GET', '/api/pagamento/assinatura', (c) => {
  const id = c.usuarioIdParam();
  exigirDono(c, id, false);
  return statusResposta(assinaturaAtual(id));
});

rota('POST', '/api/pagamento/assinar', (c) => {
  const id = c.corpo.usuarioId != null ? Number(c.corpo.usuarioId) : null;
  exigirDono(c, id, true);
  const { ciclo, forma } = c.corpo;
  if (ciclo !== 'MENSAL' && ciclo !== 'ANUAL') throw erro(400, 'Escolha o plano Mensal ou Anual.');
  if (!forma || !FORMAS.includes(forma)) throw erro(400, 'Escolha a forma de pagamento: Pix, boleto ou cartão.');
  const u = buscarUsuario(id);
  if (!ehProfissional(u) || u.admin) throw erro(403, 'O plano Premium é para contas de profissional (MEI).');
  const ultima = assinaturaAtual(id);
  if (ehPremium(u) && ultima && ultima.status === 'ATIVA') throw erro(409, 'Você já é Premium. Para mudar o plano, cancele e assine de novo.');
  db.tabela('assinaturas').forEach((v) => { if (v.usuarioId === id && v.status === 'PENDENTE') { v.status = 'CANCELADA'; v.atualizadoEm = agora(); } });
  const rnd = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
  const a = db.inserir('assinaturas', {
    usuarioId: u.id, usuarioNome: u.nome, usuarioEmail: u.email, ciclo, forma, status: 'PENDENTE',
    valor: ciclo === 'MENSAL' ? precoMensal() : precoAnual(), simulada: true,
    asaasCustomerId: null, asaasSubscriptionId: 'sim_' + rnd(), asaasPaymentId: 'sim_pay_' + rnd(), linkPagamento: null,
    vencimento: dias(1), pagoAte: null, criadoEm: agora(), atualizadoEm: agora(),
  });
  registrarMov('PLANO', `Iniciou a assinatura Premium (${ciclo.toLowerCase()}, ${rotuloForma(forma)}) [simulada]`, u);
  return statusResposta(a);
});

/** A cobrança em aberto do usuário na forma pedida (Pix ou boleto). */
function emAberto(c, forma) {
  const id = c.usuarioIdParam();
  exigirDono(c, id, false);
  const a = assinaturaAtual(id);
  if (!a) throw erro(404, 'Nenhuma cobrança pendente.');
  if (!['PENDENTE', 'INADIMPLENTE', 'SUSPENSA'].includes(a.status)) throw erro(409, 'Não há cobrança em aberto.');
  if (a.forma !== forma) throw erro(409, 'A cobrança em aberto não é do tipo escolhido.');
  return a;
}

const PIX_CHAVE = 'pagamentos@interllix.demo', PIX_NOME = 'INTERLLIX DEMO', PIX_CIDADE = 'SALVADOR';

rota('GET', '/api/pagamento/pix', (c) => {
  const a = emAberto(c, 'PIX');
  let payload;
  try { payload = pixPayload(PIX_CHAVE, a.valor, PIX_NOME, PIX_CIDADE, 'INTX' + a.id, 'Interllix Premium'); } catch (e) { throw erro(400, e.message); }
  return { modo: 'SIMULADO', copiaECola: payload, qrCodePng: bytesParaBase64(qrPng(payload)), valor: valorDecimal(a.valor).toFixed(2) };
});

function boletoDados(a) {
  try { return boletoGerar(a.id, a.valor, a.vencimento || dias(3)); } catch (e) { throw erro(400, e.message); }
}
rota('GET', '/api/pagamento/boleto', (c) => {
  const d = boletoDados(emAberto(c, 'BOLETO'));
  return { modo: 'SIMULADO', codigoBarras: d.codigoBarras, linhaDigitavel: d.linhaDigitavel, nossoNumero: d.nossoNumero, valor: d.valor, vencimento: d.vencimento };
});
rota('GET', '/api/pagamento/boleto.pdf', (c) => {
  const a = emAberto(c, 'BOLETO');
  const d = boletoDados(a);
  const u = db.buscar('usuarios', a.usuarioId);
  const doc = u ? (u.cnpj || u.cpf || '') : '';
  const pdf = boletoPdf(d, a.usuarioNome, doc, 'Interllix Premium');
  return new Response(pdf, { status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="boleto-${d.nossoNumero}.pdf"`, 'Cache-Control': 'no-store' } });
});

rota('POST', '/api/pagamento/simular-pagamento', (c) => {
  const id = c.corpo.usuarioId != null ? Number(c.corpo.usuarioId) : null;
  exigirDono(c, id, true);
  const a = assinaturaAtual(id);
  if (!a) throw erro(404, 'Nenhuma cobrança pendente.');
  if (!['PENDENTE', 'INADIMPLENTE', 'SUSPENSA'].includes(a.status)) throw erro(409, 'Não há cobrança em aberto.');
  return statusResposta(confirmarPagamento(a));
});

// ================================================================ ADMIN
const mascararCpf = (cpf) => { const d = norm(cpf); return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : null; };
const comecoDoDia = () => `${hoje()}T00:00:00`;

rota('GET', '/api/admin/resumo', () => {
  const us = db.tabela('usuarios'), movs = db.tabela('movimentacoes'), d0 = comecoDoDia();
  const meis = us.filter(ehMei);
  const premium = meis.filter(ehPremium).length;
  const desde7 = dataHora(new Date(Date.now() - 7 * 86400000));
  const hojeMovs = movs.filter((m) => m.criadoEm > d0);
  return {
    totalUsuarios: meis.length, premium, gratuito: meis.length - premium,
    novosUltimos7Dias: meis.filter((u) => u.criadoEm > desde7).length,
    totalClientes: db.tabela('clientes').length,
    movimentacoesHoje: hojeMovs.length,
    loginsHoje: hojeMovs.filter((m) => m.tipo === 'LOGIN').length,
    loginsFalhosHoje: hojeMovs.filter((m) => m.tipo === 'LOGIN_FALHA').length,
    propostasEnviadasHoje: hojeMovs.filter((m) => m.tipo === 'PROPOSTA_ENVIADA').length,
    contasCliente: us.filter((u) => !u.admin && u.perfil === 'CLIENTE').length,
    contasAfiliado: us.filter((u) => !u.admin && u.perfil === 'AFILIADO').length,
  };
}, { admin: true });

const clienteNome = (x) => x.nome ?? x.nomeClientes ?? null;
const clienteEmail = (x) => x.email ?? x.emailClientes ?? null;

rota('GET', '/api/admin/usuarios', (c) => {
  const q = norm(c.query.busca).trim().toLowerCase(), qd = q.replace(/\D/g, ''), perfil = norm(c.query.perfil).trim().toLowerCase();
  const clientes = db.tabela('clientes');
  return db.tabela('usuarios').filter((u) => !u.admin)
    .filter((u) => !perfil || (u.perfil || 'MEI').toLowerCase() === perfil)
    .filter((u) => !q || norm(u.nome).toLowerCase().includes(q) || norm(u.email).includes(q)
      || (qd && ((u.cnpj && soDigitos(u.cnpj).includes(qd)) || (u.cpf && soDigitos(u.cpf).includes(qd)))))
    .sort((a, b) => b.id - a.id)
    .map((u) => ({
      id: u.id, nome: u.nome, email: u.email, cnpj: u.cnpj ? soDigitos(u.cnpj) : null, tipo: ehPremium(u) ? 'Premium' : 'Gratuito', planoCiclo: u.planoCiclo || null,
      criadoEm: u.criadoEm, totalClientes: clientes.filter((x) => x.usuarioId === u.id).length, perfil: u.perfil || 'MEI',
      telefone: u.telefone || null, cpf: mascararCpf(u.cpf), tipoNegocio: u.tipoNegocio || null,
    }));
}, { admin: true });

/** Exclusão em cascata do que depende da conta (o backend apaga tudo antes por causa das chaves estrangeiras). */
const TABELAS_DO_USUARIO = ['avaliacoes_roda', 'influenciadores', 'tickets', 'nps', 'estoque_itens', 'linhas_extrato', 'lancamentos_caixa', 'compras',
  'parcerias_afiliadas', 'templates_propostas', 'compromissos', 'campanhas', 'produtos_vitrine', 'notificacoes', 'transacoes_financeiras', 'agendamentos'];
function apagarCliente(cl) {
  db.removerOnde('transacoes_financeiras', (t) => t.clienteId === cl.id);
  db.removerOnde('agendamentos', (a) => a.clienteId === cl.id);
  db.remover('clientes', cl.id);
}
function excluirUsuario(id) {
  const u = db.buscar('usuarios', id);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (u.admin) throw erro(403, 'O administrador não pode ser excluído.');
  // reservas (como cliente ou como profissional): as feitas por esta conta saem também da agenda do MEI
  db.tabela('reservas').filter((r) => r.clienteId === id && r.compromissoId != null).forEach((r) => db.remover('compromissos', r.compromissoId));
  db.removerOnde('reservas', (r) => r.clienteId === id || r.meiId === id);
  db.removerOnde('fila_espera', (r) => r.clienteId === id || r.meiId === id);
  db.removerOnde('notificacoes', (n) => n.usuarioId === id);
  // links de afiliado (da conta ou dos produtos dela) com campanhas e vendas
  const links = db.tabela('links_afiliado').filter((l) => l.afiliadoId === id || l.meiId === id).map((l) => l.id);
  db.removerOnde('campanhas_afiliado', (x) => links.includes(x.linkId));
  db.removerOnde('vendas_afiliado', (x) => links.includes(x.linkId) || x.afiliadoId === id || x.meiId === id);
  db.removerOnde('links_afiliado', (l) => links.includes(l.id));
  const forn = db.tabela('fornecedores').filter((f) => f.usuarioId === id).map((f) => f.id);
  db.removerOnde('produtos_fornecedor', (p) => forn.includes(p.fornecedorId));
  db.tabela('clientes').filter((cl) => cl.usuarioId === id).forEach(apagarCliente);
  for (const t of ['fornecedores', ...TABELAS_DO_USUARIO]) db.removerOnde(t, (x) => x.usuarioId === id);
  db.remover('usuarios', id);
  registrarMov('ADMIN_EXCLUSAO', `Administrador excluiu a conta "${u.nome}" (${u.email})`, null, { usuarioId: u.id, usuarioNome: u.nome, usuarioEmail: u.email });
}
rota('DELETE', '/api/admin/usuarios/:id', (c) => { excluirUsuario(Number(c.params.id)); return resposta(204); }, { admin: true });

rota('GET', '/api/admin/clientes', (c) => {
  const q = norm(c.query.busca).trim().toLowerCase();
  return db.tabela('clientes')
    .filter((x) => !q || norm(clienteNome(x)).toLowerCase().includes(q) || norm(clienteEmail(x)).toLowerCase().includes(q))
    .map((x) => { const dono = db.buscar('usuarios', x.usuarioId); return { id: x.id, nome: clienteNome(x), email: clienteEmail(x), telefone: x.telefone || null, donoId: x.usuarioId, donoNome: dono ? dono.nome : null, donoEmail: dono ? dono.email : null }; });
}, { admin: true });

rota('DELETE', '/api/admin/clientes/:id', (c) => {
  const cl = db.buscar('clientes', c.params.id);
  if (!cl) throw erro(404, 'Cliente não encontrado.');
  const dono = db.buscar('usuarios', cl.usuarioId);
  apagarCliente(cl);
  registrarMov('ADMIN_EXCLUSAO', `Administrador excluiu o cliente "${clienteNome(cl)}" de ${dono ? dono.nome : '-'}`, dono || null);
  return resposta(204);
}, { admin: true });

rota('GET', '/api/admin/movimentacoes', (c) => {
  const tipo = norm(c.query.tipo).trim();
  return db.tabela('movimentacoes').filter((m) => !tipo || m.tipo === tipo).sort((a, b) => b.id - a.id).slice(0, 300)
    .map((m) => ({ id: m.id, tipo: m.tipo, descricao: m.descricao, usuarioNome: m.usuarioNome || null, usuarioEmail: m.usuarioEmail || null, criadoEm: m.criadoEm }));
}, { admin: true });

/** Atividade (usuário, momento) dos últimos n dias, sem o admin e sem logins falhos. */
function atividade(n) {
  const desde = `${dias(-(n - 1))}T00:00:00`;
  return db.tabela('movimentacoes').filter((m) => m.criadoEm >= desde && m.usuarioId != null && m.tipo !== 'LOGIN_FALHA' && m.usuarioId !== ID.ADMIN);
}

rota('GET', '/api/admin/metricas', () => {
  const ativ = atividade(30);
  const porDia = new Map();
  const mau = new Set();
  ativ.forEach((m) => { const d = m.criadoEm.slice(0, 10); if (!porDia.has(d)) porDia.set(d, new Set()); porDia.get(d).add(m.usuarioId); mau.add(m.usuarioId); });
  const serie = [];
  for (let i = 29; i >= 0; i--) { const d = dias(-i); serie.push({ dia: d, usuarios: porDia.has(d) ? porDia.get(d).size : 0 }); }
  const dau = serie[29].usuarios;
  const prem = db.tabela('usuarios').filter((u) => !u.admin && ehPremium(u));
  const mensal = prem.filter((u) => u.planoCiclo === 'MENSAL').length, anual = prem.filter((u) => u.planoCiclo === 'ANUAL').length;
  const mrr = arred2(precoMensal() * mensal + arred2(precoAnual() * anual / 12));
  const d30 = dataHora(new Date(Date.now() - 30 * 86400000));
  const cancel = db.tabela('movimentacoes').filter((m) => m.tipo === 'PLANO' && norm(m.descricao).startsWith('Cancelou') && m.criadoEm > d30).length;
  const base = mensal + anual + cancel;
  const churn = base === 0 ? null : Math.round(cancel * 1000 / base) / 10;
  const notas = db.tabela('nps').filter((n) => n.criadoEm >= dataHora(new Date(Date.now() - 90 * 86400000))).map((n) => Number(n.nota));
  const total = notas.length, prom = notas.filter((n) => n >= 9).length, det = notas.filter((n) => n <= 6).length;
  const vendas = db.tabela('vendas_afiliado').filter((v) => norm(v.criadoEm) > d30);
  return {
    dau, mau: mau.size, stickiness: mau.size === 0 ? 0 : Math.round(dau * 1000 / mau.size) / 10, serie,
    mrr, arr: arred2(mrr * 12), premiumMensal: mensal, premiumAnual: anual,
    novosPremium30d: prem.filter((u) => u.planoDesde && u.planoDesde > d30).length, cancelamentos30d: cancel, churn30d: churn,
    nps: { nps: total === 0 ? null : Math.round((prom - det) * 100 / total), respostas: total, promotores: prom, neutros: total - prom - det, detratores: det },
    ticketsAbertos: db.tabela('tickets').filter((t) => t.status === 'ABERTO').length,
    gmvAfiliados30d: arred2(vendas.reduce((s, v) => s + (Number(v.valor) || 0), 0)),
    takeRate30d: arred2(vendas.reduce((s, v) => s + (Number(v.taxaPlataforma) || 0), 0)),
    takeRatePct: arred2(cfgNum(CFG.TAKE, 0)),
  };
}, { admin: true });

rota('GET', '/api/admin/mapa-calor', (c) => {
  const d = Math.max(7, Math.min(parseInt(c.query.dias, 10) || 30, 90));
  const matriz = Array.from({ length: 7 }, () => new Array(24).fill(0));
  let max = 0;
  const ativ = atividade(d);
  ativ.forEach((m) => {
    const dt = new Date(m.criadoEm);
    const dia = (dt.getDay() + 6) % 7; // segunda = 0
    const v = ++matriz[dia][dt.getHours()];
    if (v > max) max = v;
  });
  return { dias: d, matriz, max, eventos: ativ.length };
}, { admin: true });

const limitesAtuais = () => ({
  limiteAgendamentosMes: Math.trunc(cfgNum(CFG.LIMITE_AG, 50)), limiteEstoque: Math.trunc(cfgNum(CFG.LIMITE_EST, 10)),
  precoMensal: precoMensal(), precoAnual: precoAnual(), takeRatePct: arred2(cfgNum(CFG.TAKE, 0)),
});
rota('GET', '/api/admin/limites', () => limitesAtuais(), { admin: true });
rota('POST', '/api/admin/limites', (c) => {
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const la = num(c.corpo.limiteAgendamentosMes), le = num(c.corpo.limiteEstoque), pm = num(c.corpo.precoMensal), pa = num(c.corpo.precoAnual);
  const tr = num(c.corpo.takeRatePct) ?? 0;
  if (la == null || Math.trunc(la) < 1 || Math.trunc(la) > 100000) throw erro(400, 'O limite de agendamentos por mês deve ficar entre 1 e 100000.');
  if (le == null || Math.trunc(le) < 1 || Math.trunc(le) > 100000) throw erro(400, 'O limite de produtos no estoque deve ficar entre 1 e 100000.');
  if (pm == null || pa == null || pm <= 0 || pa <= 0 || pm > 100000 || pa > 1000000) throw erro(400, 'Informe preços válidos para o plano mensal e o anual.');
  if (tr < 0 || tr > 30) throw erro(400, 'O take rate deve ficar entre 0% e 30%.');
  cfgSet(CFG.TAKE, arred2(tr).toFixed(2));
  cfgSet(CFG.LIMITE_AG, Math.trunc(la));
  cfgSet(CFG.LIMITE_EST, Math.trunc(le));
  cfgSet(CFG.PRECO_M, arred2(pm).toFixed(2));
  cfgSet(CFG.PRECO_A, arred2(pa).toFixed(2));
  registrarMov('ADMIN_CONFIG', 'Administrador alterou limites e preços dos planos', null, { usuarioNome: 'Administrador' });
  return limitesAtuais();
}, { admin: true });

// ================================================================ SEED
semear(() => {
  const dtAdm = (n) => `${dias(n)}T10:00:00`;
  // datas de cadastro escalonadas para as contas fixas
  const criado = { [ID.MEI_PREMIUM]: -95, [ID.MEI_GRATIS]: -40, [ID.MEI_DOCES]: -22, [ID.MEI_PET]: -9, [ID.CLIENTE_ANA]: -60, [ID.CLIENTE_CARLOS]: -15,
    [ID.AFILIADO]: -50, [ID.INFLUENCIADOR_JULIA]: -30, [ID.INFLUENCIADOR_PEDRO]: -5, [ID.ADMIN]: -200 };
  Object.entries(criado).forEach(([id, n]) => db.atualizar('usuarios', Number(id), { criadoEm: dtAdm(n) }));
  db.atualizar('usuarios', ID.MEI_PREMIUM, { planoDesde: dtAdm(-12) });

  // contas extras só para o painel do administrador parecer vivo (sem dados nas outras telas)
  const extra = (o) => db.inserir('usuarios', { senha: 'Demo@1234', admin: false, plano: 'GRATUITO', planoCiclo: null, planoDesde: null, perfil: 'MEI', cnpj: null, cpf: null, telefone: null, tipoNegocio: null, ...o });
  const zen = extra({ nome: 'Espaço Zen Massoterapia', email: 'zen.massoterapia@gmail.com', cnpj: '56789012000134', telefone: '71988112233', tipoNegocio: 'Saúde e bem-estar', plano: 'PREMIUM', planoCiclo: 'ANUAL', planoDesde: dtAdm(-21), criadoEm: dtAdm(-70) });
  const oficina = extra({ nome: 'Oficina Mecânica Ribeiro', email: 'oficinaribeiro@hotmail.com', cnpj: '67890123000145', telefone: '71987223344', tipoNegocio: 'Automotivo', criadoEm: dtAdm(-33) });
  const mercado = extra({ nome: 'Mercadinho da Vila', email: 'mercadinhodavila@outlook.com', cnpj: '78901234000156', telefone: '71986334455', tipoNegocio: 'Comércio', plano: 'PREMIUM', planoCiclo: 'MENSAL', planoDesde: dtAdm(-6), criadoEm: dtAdm(-18) });
  const fit = extra({ nome: 'Studio Fit Personal', email: 'studiofit.personal@gmail.com', cnpj: '89012345000167', telefone: '71985445566', tipoNegocio: 'Fitness', criadoEm: dtAdm(-3) });
  const odonto = extra({ nome: 'Clínica Sorriso Odonto', email: 'clinicasorriso@yahoo.com', cnpj: '90123456000178', telefone: '71984556677', tipoNegocio: 'Odontologia', criadoEm: dtAdm(-1) });
  const maria = extra({ nome: 'Maria Souza', email: 'maria.souza@gmail.com', perfil: 'CLIENTE', cpf: '52998224725', telefone: '71983667788', criadoEm: dtAdm(-26) });
  const lucas = extra({ nome: 'Lucas Ferreira', email: 'lucas.ferreira@gmail.com', perfil: 'AFILIADO', cpf: '11144477735', telefone: '71982778899', tipoNegocio: 'Marketing digital', criadoEm: dtAdm(-11) });

  // assinaturas
  const assin = (u, ciclo, forma, status, valor, venc, pagoAte, criadoDias) => db.inserir('assinaturas', {
    usuarioId: u.id, usuarioNome: u.nome, usuarioEmail: u.email, ciclo, forma, status, valor, simulada: true, asaasCustomerId: null,
    asaasSubscriptionId: 'sim_' + u.id + '_' + ciclo.toLowerCase(), asaasPaymentId: 'sim_pay_' + u.id + '_' + ciclo.toLowerCase(), linkPagamento: null,
    vencimento: venc, pagoAte, criadoEm: dtAdm(criadoDias), atualizadoEm: dtAdm(criadoDias),
  });
  const premium = db.buscar('usuarios', ID.MEI_PREMIUM);
  assin(premium, 'MENSAL', 'PIX', 'ATIVA', 49.9, dias(-12), dias(18), -12);
  assin(zen, 'ANUAL', 'CREDIT_CARD', 'ATIVA', 478.8, dias(-21), dias(344), -21);
  assin(mercado, 'MENSAL', 'BOLETO', 'ATIVA', 49.9, dias(-6), dias(24), -6);
  assin(oficina, 'MENSAL', 'PIX', 'CANCELADA', 49.9, dias(-48), dias(-18), -50);

  // configuração do plano gratuito e preços
  [[CFG.LIMITE_AG, 50], [CFG.LIMITE_EST, 10], [CFG.PRECO_M, '49.90'], [CFG.PRECO_A, '478.80'], [CFG.TAKE, '5.00']].forEach(([chave, valor]) => db.inserir('configuracoes', { chave, valor: String(valor) }));

  // movimentações dos últimos 30 dias (cadastros, logins, ações) + algumas de hoje
  let s = 20240611;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const horas = [8, 9, 9, 10, 10, 10, 11, 11, 12, 13, 14, 14, 15, 15, 16, 16, 17, 18, 19, 20, 21];
  const hhmm = () => `${String(pick(horas)).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`;
  const U = (id) => db.buscar('usuarios', id);
  const meis = [premium, U(ID.MEI_GRATIS), U(ID.MEI_DOCES), U(ID.MEI_PET), zen, mercado, oficina];
  const pesos = [premium, premium, premium, premium, U(ID.MEI_GRATIS), U(ID.MEI_GRATIS), U(ID.MEI_DOCES), U(ID.MEI_PET), zen, mercado, oficina];
  const acoes = [
    ['AGENDA', (u) => `Agendou um compromisso na agenda`], ['AGENDA', (u) => 'Concluiu um atendimento'], ['CAIXA', () => 'Lançou uma entrada no fluxo de caixa'],
    ['CAIXA', () => 'Lançou uma despesa no fluxo de caixa'], ['ESTOQUE', () => 'Ajustou a quantidade de um item do estoque'], ['PROPOSTA_ENVIADA', () => 'Enviou uma proposta por e-mail'],
    ['CAMPANHA', () => 'Criou uma campanha de marketing'], ['COMPRA', () => 'Registrou uma compra de fornecedor'], ['TEMPLATE', () => 'Salvou um modelo de proposta'],
    ['WHATSAPP', () => 'Enviou mensagem de lembrete pelo WhatsApp'], ['RESERVA', () => 'Confirmou uma reserva do portal do cliente'], ['RODA_VIDA', () => 'Avaliou a Roda da Vida do negócio'],
  ];
  const lista = [];
  const add = (n, hora, tipo, descricao, u, extraCampos = {}) => lista.push({ dt: diasHora(n, hora), tipo, descricao, u, ...extraCampos });

  // cadastros nos dias de criação das contas
  [[ID.MEI_PREMIUM, 'Criou a conta'], [ID.MEI_GRATIS, 'Criou a conta'], [ID.MEI_DOCES, 'Criou a conta'], [ID.MEI_PET, 'Criou a conta']].forEach(([id, t]) => { const u = U(id); if (criado[id] >= -30) add(criado[id], '09:20', 'CADASTRO', `${t} "${u.nome}"`, u); });
  add(-26, '15:42', 'CADASTRO', 'Cliente criou a conta "Maria Souza"', maria);
  add(-15, '19:05', 'CADASTRO', 'Cliente criou a conta "Carlos Pereira"', U(ID.CLIENTE_CARLOS));
  add(-30, '11:10', 'CADASTRO', 'Influenciador criou a conta "Julia Mendes"', U(ID.INFLUENCIADOR_JULIA));
  add(-18, '10:33', 'CADASTRO', 'Criou a conta "Mercadinho da Vila"', mercado);
  add(-11, '14:08', 'CADASTRO', 'Afiliado criou a conta "Lucas Ferreira"', lucas);
  add(-5, '16:51', 'CADASTRO', 'Influenciador criou a conta "Pedro Alves"', U(ID.INFLUENCIADOR_PEDRO));
  add(-3, '08:47', 'CADASTRO', 'Criou a conta "Studio Fit Personal"', fit);
  add(-1, '17:15', 'CADASTRO', 'Criou a conta "Clínica Sorriso Odonto"', odonto);
  // planos
  add(-12, '10:12', 'PLANO', 'Iniciou a assinatura Premium (mensal, Pix) [simulada]', premium);
  add(-12, '10:14', 'PLANO', `Pagamento do Premium confirmado (mensal, Pix) - Premium até ${dias(18)}`, premium);
  add(-21, '13:30', 'PLANO', `Pagamento do Premium confirmado (anual, cartão) - Premium até ${dias(344)}`, zen);
  add(-6, '09:55', 'PLANO', `Pagamento do Premium confirmado (mensal, boleto) - Premium até ${dias(24)}`, mercado);
  add(-18, '18:20', 'PLANO', 'Cancelou o plano Premium (voltou ao Gratuito)', oficina);
  add(-9, '11:00', 'ADMIN_CONFIG', 'Administrador alterou limites e preços dos planos', null, { nome: 'Administrador' });
  add(-14, '20:12', 'SENHA_PEDIDO', 'Pediu o link de recuperação de senha', U(ID.MEI_GRATIS));
  add(-14, '20:19', 'SENHA_REDEFINIDA', 'Redefiniu a senha da conta', U(ID.MEI_GRATIS));
  add(-7, '08:02', 'LOGIN_FALHA', 'Tentativa de login com e-mail ou senha incorretos', null, { email: 'contato@gmail.com' });
  add(-2, '22:41', 'LOGIN_FALHA', 'Tentativa de login com e-mail ou senha incorretos', null, { email: 'admin@gmail.com' });
  add(-2, '22:42', 'LOGIN_FALHA', 'Tentativa de login com e-mail ou senha incorretos', null, { email: 'admin@gmail.com' });
  // atividade espalhada
  for (let i = 0; i < 24; i++) {
    const n = -Math.floor(rnd() * rnd() * 30 * 1.0) - (rnd() < 0.2 ? 1 : 0); // mais recente pesa mais
    const dia = Math.max(-29, n);
    const u = pick(pesos);
    if (i % 3 === 0) add(dia, hhmm(), 'LOGIN', 'Entrou no sistema', u);
    else { const [tipo, f] = pick(acoes); add(dia, hhmm(), tipo, f(u), u); }
  }
  [ID.CLIENTE_ANA, ID.CLIENTE_CARLOS, ID.AFILIADO, ID.INFLUENCIADOR_JULIA].forEach((id) => { const u = U(id); add(-Math.floor(rnd() * 6), hhmm(), 'LOGIN', 'Entrou no sistema', u); });
  add(-1, '09:10', 'LOGIN', 'Administrador entrou no painel', U(ID.ADMIN));
  // hoje
  add(0, '07:58', 'LOGIN', 'Entrou no sistema', premium);
  add(0, '08:03', 'AGENDA', 'Agendou um compromisso na agenda', premium);
  add(0, '08:20', 'PROPOSTA_ENVIADA', 'Enviou uma proposta por e-mail', premium);
  add(0, '08:41', 'LOGIN', 'Entrou no sistema', U(ID.MEI_DOCES));
  add(0, '08:55', 'CAIXA', 'Lançou uma entrada no fluxo de caixa', U(ID.MEI_DOCES));
  add(0, '09:12', 'LOGIN', 'Entrou no sistema', U(ID.CLIENTE_ANA));
  add(0, '09:14', 'RESERVA', 'Fez uma reserva no portal do cliente', U(ID.CLIENTE_ANA));
  add(0, '09:30', 'LOGIN_FALHA', 'Tentativa de login com e-mail ou senha incorretos', null, { email: 'maria@gmail.com' });
  add(0, '09:48', 'PROPOSTA_ENVIADA', 'Enviou uma proposta por e-mail', U(ID.MEI_PET));

  lista.sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0)).forEach((m) => db.inserir('movimentacoes', {
    tipo: m.tipo, descricao: m.descricao, usuarioId: m.u ? m.u.id : null, usuarioNome: m.u ? m.u.nome : (m.nome || null),
    usuarioEmail: m.u ? m.u.email : (m.email || null), criadoEm: m.dt,
  }));
});

// ================================================================ Pix BR Code (porta de PixBrCode.java)
function crc16(texto) {
  let crc = 0xFFFF;
  for (const b of new TextEncoder().encode(texto)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
const semAcento = (t) => String(t).normalize('NFKD').replace(/[^\x00-\x7F]/g, '');
function campoEmv(id, valor) {
  if (valor.length > 99) throw new Error(`campo ${id} grande demais`);
  return id + String(valor.length).padStart(2, '0') + valor;
}
function valorDecimal(v) {
  if (v == null || Number.isNaN(Number(v))) throw new Error('Valor inválido.');
  const d = arred2(v);
  if (d <= 0 || d >= 100000000) throw new Error('Valor deve ser maior que zero.');
  return d;
}
function pixPayload(chave, valor, nome, cidade, txid, descricao) {
  const lim = (t, max) => (t.length <= max ? t : t.slice(0, max));
  chave = norm(chave).trim();
  if (!chave) throw new Error('Chave Pix não informada.');
  let n = lim(semAcento(nome || 'INTERLLIX').toUpperCase().trim(), 25); if (!n) n = 'INTERLLIX';
  let c = lim(semAcento(cidade || 'SALVADOR').toUpperCase().trim(), 15); if (!c) c = 'SALVADOR';
  let t = lim(norm(txid).replace(/[^A-Za-z0-9]/g, ''), 25); if (!t) t = '***';
  let conta = campoEmv('00', 'br.gov.bcb.pix') + campoEmv('01', chave);
  if (descricao) conta += campoEmv('02', lim(semAcento(descricao), Math.max(0, 99 - conta.length - 4 - 4)));
  const corpo = campoEmv('00', '01') + campoEmv('01', '12') + campoEmv('26', conta) + campoEmv('52', '0000') + campoEmv('53', '986')
    + campoEmv('54', valorDecimal(valor).toFixed(2)) + campoEmv('58', 'BR') + campoEmv('59', n) + campoEmv('60', c) + campoEmv('62', campoEmv('05', t)) + '6304';
  return corpo + crc16(corpo);
}

// ================================================================ boleto simulado (porta de BoletoSimulado.java)
const FATOR_BASE = Date.UTC(2025, 1, 22);
function fatorVencimento(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const f = Math.round((Date.UTC(y, m - 1, d) - FATOR_BASE) / 86400000) + 1000;
  if (f < 1000 || f > 9999) throw new Error('Vencimento fora do intervalo suportado.');
  return f;
}
function mod10(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) { const p = Number(num[i]) * peso; soma += Math.floor(p / 10) + (p % 10); peso = peso === 2 ? 1 : 2; }
  return (10 - soma % 10) % 10;
}
function mod11(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) { soma += Number(num[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
  const dv = 11 - soma % 11;
  return (dv === 0 || dv === 10 || dv === 11) ? 1 : dv;
}
const zeros = (s, n) => (s.length >= n ? s.slice(s.length - n) : '0'.repeat(n - s.length) + s);
function boletoGerar(idCobranca, valor, vencimento) {
  const v = valorDecimal(valor);
  const centavos = zeros(String(Math.round(v * 100)), 10);
  const nosso = zeros(String(idCobranca), 11);
  const livre = zeros('0001', 4) + '09' + zeros('0000001', 7) + nosso + '0';
  const semDv = '999' + '9' + fatorVencimento(vencimento) + centavos + livre;
  const dv = mod11(semDv);
  const barras = semDv.slice(0, 4) + dv + semDv.slice(4);
  const c1 = barras.slice(0, 4) + barras.slice(19, 24), c2 = barras.slice(24, 34), c3 = barras.slice(34, 44);
  const campos = [c1 + mod10(c1), c2 + mod10(c2), c3 + mod10(c3)];
  const linha = `${campos[0].slice(0, 5)}.${campos[0].slice(5)} ${campos[1].slice(0, 5)}.${campos[1].slice(5)} ${campos[2].slice(0, 5)}.${campos[2].slice(5)} ${barras[4]} ${barras.slice(5, 19)}`;
  return { codigoBarras: barras, linhaDigitavel: linha, nossoNumero: nosso, valor: v.toFixed(2), vencimento };
}
const PADRAO_ITF = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];
function barrasItf(dig) {
  const r = [[1, 1], [1, 0], [1, 1], [1, 0]];
  for (let i = 0; i < dig.length; i += 2) {
    const a = PADRAO_ITF[Number(dig[i])], b = PADRAO_ITF[Number(dig[i + 1])];
    for (let k = 0; k < 5; k++) { r.push([a[k] === 'w' ? 3 : 1, 1]); r.push([b[k] === 'w' ? 3 : 1, 0]); }
  }
  r.push([3, 1], [1, 0], [1, 1]);
  return r;
}

// ================================================================ boleto em PDF (porta de BoletoPdf.java)
const MM = 72 / 25.4, LARGURA = 595.28, ALTURA = 841.89;
const n2 = (v) => v.toFixed(2);
function escaparPdf(t) {
  let sb = '';
  for (const ch of String(t)) {
    const c = ch.codePointAt(0);
    if (ch === '\\' || ch === '(' || ch === ')') sb += '\\' + ch;
    else if (c < 32) sb += ' ';
    else if (c < 127) sb += ch;
    else if (c <= 0xFF) sb += '\\' + c.toString(8).padStart(3, '0');
    else sb += '?';
  }
  return sb;
}
function larguraNegrito(t, tam) {
  let soma = 0;
  for (const ch of t) {
    soma += 'ABCDHNRUÇÃ'.includes(ch) ? 722 : 'EPSVXYÊ'.includes(ch) ? 667 : 'FLTZ'.includes(ch) ? 611 : 'GOQ'.includes(ch) ? 778
      : ch === 'I' ? 278 : ch === 'J' ? 556 : ch === 'M' ? 833 : ch === 'W' ? 944 : ch === ' ' ? 278 : ch === '-' ? 333 : 556;
  }
  return soma * tam / 1000;
}
function boletoPdf(b, nome, doc, descricao) {
  let s = '';
  const cor = (r, g, bl) => { s += `${n2(r)} ${n2(g)} ${n2(bl)} rg ${n2(r)} ${n2(g)} ${n2(bl)} RG\n`; };
  const ret = (x, y, w, h, preencher) => { s += `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re ${preencher ? 'f' : 'S'}\n`; };
  const texto = (fonte, tam, x, y, t) => { s += `BT /${fonte} ${n2(tam)} Tf ${n2(x)} ${n2(y)} Td (${escaparPdf(t)}) Tj ET\n`; };
  const caixa = (y, altura, x, largura, rotulo, valor, negrito) => {
    ret(x, y, largura, altura, false);
    texto('F1', 7, x + 2 * MM, y + altura - 3.5 * MM, rotulo);
    texto(negrito ? 'F2' : 'F1', 11, x + 2 * MM, y + 2.5 * MM, valor.slice(0, 60));
  };
  const x0 = 15 * MM, larg = LARGURA - 30 * MM, topo = ALTURA - 20 * MM;
  cor(0.72, 0.11, 0.11);
  ret(x0, topo - 9 * MM, larg, 9 * MM, true);
  cor(1, 1, 1);
  const aviso = 'BOLETO SIMULADO - DEMONSTRAÇÃO ACADÊMICA - SEM VALOR DE PAGAMENTO';
  texto('F2', 11, LARGURA / 2 - larguraNegrito(aviso, 11) / 2, topo - 6 * MM, aviso);
  cor(0, 0, 0);
  const [yy, mm, dd] = b.vencimento.split('-');
  const venc = `${dd}/${mm}/${yy}`;
  let y = topo - 9 * MM - 12 * MM;
  caixa(y, 12 * MM, x0, larg * 0.7, 'Beneficiário', 'Interllix (demonstração)', true);
  caixa(y, 12 * MM, x0 + larg * 0.7, larg * 0.3, 'Vencimento', venc, true);
  y -= 12 * MM;
  const pagador = (!nome || !String(nome).trim() ? '-' : nome) + (!doc || !String(doc).trim() ? '' : '  ' + doc);
  caixa(y, 12 * MM, x0, larg * 0.7, 'Pagador', pagador, true);
  caixa(y, 12 * MM, x0 + larg * 0.7, larg * 0.3, 'Valor do documento', 'R$ ' + b.valor.replace('.', ','), true);
  y -= 12 * MM;
  caixa(y, 12 * MM, x0, larg * 0.7, 'Descrição', descricao, false);
  caixa(y, 12 * MM, x0 + larg * 0.7, larg * 0.3, 'Nosso número', b.nossoNumero, false);
  y -= 14 * MM;
  ret(x0, y, larg, 14 * MM, false);
  texto('F1', 7, x0 + 2 * MM, y + 10.5 * MM, 'Linha digitável');
  texto('F3', 13, x0 + 2 * MM, y + 3.5 * MM, b.linhaDigitavel);
  y -= 22 * MM;
  ret(x0, y, larg, 22 * MM, false);
  let x = x0 + 4 * MM;
  const yb = y + 3.5 * MM, estreito = 0.33 * MM;
  cor(0, 0, 0);
  for (const [lg, cheio] of barrasItf(b.codigoBarras)) { const w = estreito * lg; if (cheio) ret(x, yb, w, 15 * MM, true); x += w; }
  texto('F1', 7, x0, y - 6 * MM, 'Documento gerado para demonstração. Nenhum valor é cobrado e este boleto não existe em nenhum banco.');

  const stream = s; // só ASCII (acentos viram \ooo)
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title (${escaparPdf('Boleto simulado ' + b.nossoNumero)}) /Producer (Interllix) >>`,
  ];
  let out = '%PDF-1.4\n';
  const pos = [];
  objetos.forEach((o, i) => {
    pos.push(out.length);
    out += `${i + 1} 0 obj\n`;
    out += o === null ? `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream` : o;
    out += '\nendobj\n';
  });
  const xref = out.length;
  out += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pos.forEach((p) => { out += String(p).padStart(10, '0') + ' 00000 n \n'; });
  out += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 8 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
  return bytes;
}

// ================================================================ QR Code (porta de QrCode.java: modo byte, ECC M, versões 1 a 20) + PNG à mão
const QR_ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const QR_BLOCOS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
function modulosBrutos(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
  return r;
}
const dadosDisponiveis = (v) => Math.floor(modulosBrutos(v) / 8) - QR_ECC[v] * QR_BLOCOS[v];

function gfMult(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
  return z;
}
function geradorRs(grau) {
  const r = new Array(grau).fill(0);
  r[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = gfMult(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    raiz = gfMult(raiz, 2);
  }
  return r;
}
function restoRs(dados, gerador) {
  const r = new Array(gerador.length).fill(0);
  for (const b of dados) {
    const f = (b ^ r[0]) & 0xFF;
    r.shift(); r.push(0);
    for (let i = 0; i < r.length; i++) r[i] ^= gfMult(gerador[i], f);
  }
  return r;
}
function comCorrecao(dados, v) {
  const nBlocos = QR_BLOCOS[v], eccLen = QR_ECC[v];
  const bruto = Math.floor(modulosBrutos(v) / 8);
  const nCurtos = nBlocos - bruto % nBlocos, tamCurto = Math.floor(bruto / nBlocos);
  const gerador = geradorRs(eccLen);
  const blocos = [];
  for (let i = 0, k = 0; i < nBlocos; i++) {
    const n = tamCurto - eccLen + (i < nCurtos ? 0 : 1);
    const d = Array.from(dados.slice(k, k + n));
    k += n;
    const bloco = d.concat(new Array(tamCurto + 1 - d.length).fill(0));
    const ecc = restoRs(d, gerador);
    for (let e = 0; e < eccLen; e++) bloco[bloco.length - eccLen + e] = ecc[e];
    blocos.push(bloco);
  }
  const res = [];
  for (let i = 0; i < blocos[0].length; i++)
    for (let j = 0; j < nBlocos; j++) if (i !== tamCurto - eccLen || j >= nCurtos) res.push(blocos[j][i]);
  return res;
}

function qrMatriz(texto) {
  if (!texto) throw new Error('Texto vazio para o QR Code.');
  const dados = new TextEncoder().encode(texto);
  let v = 1;
  while (v <= 20 && 4 + (v < 10 ? 8 : 16) + 8 * dados.length > dadosDisponiveis(v) * 8) v++;
  if (v > 20) throw new Error('Texto grande demais para o QR Code.');
  const cap = dadosDisponiveis(v) * 8;
  const bits = [];
  const anexar = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  anexar(4, 4);
  anexar(dados.length, v < 10 ? 8 : 16);
  dados.forEach((b) => anexar(b, 8));
  anexar(0, Math.min(4, cap - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) anexar(pad, 8);
  const finais = new Array(bits.length / 8).fill(0);
  bits.forEach((b, i) => { if (b) finais[i >>> 3] |= 1 << (7 - (i & 7)); });
  return qrConstruir(v, comCorrecao(finais, v));
}

function qrConstruir(versao, codewords) {
  const tam = versao * 4 + 17;
  const mod = Array.from({ length: tam }, () => new Array(tam).fill(false));
  const fixo = Array.from({ length: tam }, () => new Array(tam).fill(false));
  const def = (x, y, escuro) => { mod[y][x] = escuro; fixo[y][x] = true; };
  const bit = (val, i) => ((val >>> i) & 1) !== 0;

  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < tam && y >= 0 && y < tam) def(x, y, d !== 2 && d !== 4);
    }
  };
  const alinhamento = (cx, cy) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) def(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); };
  const posAlinh = () => {
    if (versao === 1) return [];
    const n = Math.floor(versao / 7) + 2;
    const passo = versao === 32 ? 26 : Math.floor((versao * 4 + n * 2 + 1) / (n * 2 - 2)) * 2;
    const r = new Array(n).fill(0);
    r[0] = 6;
    for (let i = n - 1, p = tam - 7; i >= 1; i--, p -= passo) r[i] = p;
    return r;
  };
  const formato = (mascara) => {
    const dados = mascara; // nível M = 00
    let rem = dados;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((dados << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) def(8, i, bit(bits, i));
    def(8, 7, bit(bits, 6)); def(8, 8, bit(bits, 7)); def(7, 8, bit(bits, 8));
    for (let i = 9; i < 15; i++) def(14 - i, 8, bit(bits, i));
    for (let i = 0; i < 8; i++) def(tam - 1 - i, 8, bit(bits, i));
    for (let i = 8; i < 15; i++) def(8, tam - 15 + i, bit(bits, i));
    def(8, tam - 8, true);
  };

  // desenho fixo
  for (let i = 0; i < tam; i++) { def(6, i, i % 2 === 0); def(i, 6, i % 2 === 0); }
  finder(3, 3); finder(tam - 4, 3); finder(3, tam - 4);
  const pos = posAlinh(), n = pos.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0))) alinhamento(pos[i], pos[j]);
  formato(0);
  if (versao >= 7) {
    let rem = versao;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const bits = (versao << 12) | rem;
    for (let i = 0; i < 18; i++) { const b = bit(bits, i), a = tam - 11 + i % 3, c = Math.floor(i / 3); def(a, c, b); def(c, a, b); }
  }
  // dados em zigue-zague
  let idx = 0;
  for (let dir = tam - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let vert = 0; vert < tam; vert++) for (let j = 0; j < 2; j++) {
      const x = dir - j, subindo = ((dir + 1) & 2) === 0, y = subindo ? tam - 1 - vert : vert;
      if (!fixo[y][x] && idx < codewords.length * 8) { mod[y][x] = bit(codewords[idx >>> 3], 7 - (idx & 7)); idx++; }
    }
  }
  const mascara = (m) => {
    for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) {
      let inv;
      switch (m) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = (x * y) % 2 + (x * y) % 3 === 0; break;
        case 6: inv = ((x * y) % 2 + (x * y) % 3) % 2 === 0; break;
        default: inv = (((x + y) % 2) + (x * y) % 3) % 2 === 0;
      }
      if (inv && !fixo[y][x]) mod[y][x] = !mod[y][x];
    }
  };
  const PA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], PB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const penLinha = (l) => {
    let p = 0, seq = 1;
    for (let i = 1; i < l.length; i++) { if (l[i] === l[i - 1]) seq++; else { if (seq >= 5) p += seq - 2; seq = 1; } }
    if (seq >= 5) p += seq - 2;
    for (let i = 0; i + 11 <= l.length; i++) {
      let a = true, b = true;
      for (let k = 0; k < 11 && (a || b); k++) { const e = l[i + k] ? 1 : 0; if (e !== PA[k]) a = false; if (e !== PB[k]) b = false; }
      if (a) p += 40;
      if (b) p += 40;
    }
    return p;
  };
  const penalidade = () => {
    let r = 0;
    for (let y = 0; y < tam; y++) r += penLinha(mod[y]);
    for (let x = 0; x < tam; x++) { const col = new Array(tam); for (let y = 0; y < tam; y++) col[y] = mod[y][x]; r += penLinha(col); }
    for (let y = 0; y + 1 < tam; y++) for (let x = 0; x + 1 < tam; x++) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) r += 3; }
    let escuros = 0; const total = tam * tam;
    mod.forEach((l) => l.forEach((b) => { if (b) escuros++; }));
    const k = Math.floor((Math.abs(escuros * 20 - total * 10) + total - 1) / total) - 1;
    return r + Math.max(0, k) * 10;
  };
  let melhor = 0, menor = Infinity;
  for (let m = 0; m < 8; m++) {
    mascara(m); formato(m);
    const p = penalidade();
    if (p < menor) { menor = p; melhor = m; }
    mascara(m);
  }
  mascara(melhor); formato(melhor);
  return mod;
}

// ---- PNG à mão: tons de cinza de 1 bit, zlib com blocos "stored" (sem compressão), CRC32 e Adler32
const TABELA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function adler32(bytes) { let a = 1, b = 0; for (let i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function zlibStored(cru) {
  const partes = [0x78, 0x01];
  for (let i = 0; i < cru.length || i === 0; i += 65535) {
    const bloco = cru.subarray(i, Math.min(i + 65535, cru.length)), ultimo = i + 65535 >= cru.length;
    partes.push(ultimo ? 1 : 0, bloco.length & 255, bloco.length >>> 8, (~bloco.length) & 255, ((~bloco.length) >>> 8) & 255);
    for (let k = 0; k < bloco.length; k++) partes.push(bloco[k]);
    if (cru.length === 0) break;
  }
  partes.push(...u32(adler32(cru)));
  return Uint8Array.from(partes);
}
function pngBloco(tipo, dados) {
  const t = Array.from(tipo).map((ch) => ch.charCodeAt(0));
  const corpo = Uint8Array.from([...t, ...dados]);
  return [...u32(dados.length), ...corpo, ...u32(crc32(corpo))];
}
function qrPng(texto, escala = 8, borda = 2) {
  const m = qrMatriz(texto), n = m.length, px = (n + 2 * borda) * escala, linhaBytes = Math.ceil(px / 8);
  const cru = new Uint8Array((linhaBytes + 1) * px);
  for (let y = 0; y < px; y++) {
    const my = Math.floor(y / escala) - borda, base = y * (linhaBytes + 1);
    cru[base] = 0;
    for (let x = 0; x < px; x++) {
      const mx = Math.floor(x / escala) - borda;
      const escuro = mx >= 0 && my >= 0 && mx < n && my < n && m[my][mx];
      if (!escuro) cru[base + 1 + (x >> 3)] |= 0x80 >> (x & 7); // 1 = branco
    }
  }
  const ihdr = [...u32(px), ...u32(px), 1, 0, 0, 0, 0]; // 1 bit, tons de cinza
  return Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ...pngBloco('IHDR', ihdr), ...pngBloco('IDAT', zlibStored(cru)), ...pngBloco('IEND', [])]);
}
function bytesParaBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}

// exportado só para testes
export const _teste = { qrPng, pixPayload, boletoGerar, boletoPdf, crc16 };
