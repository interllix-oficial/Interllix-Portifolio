// ============================================================================
// API simulada: COMUNIDADE (influenciadores, anúncios, suporte e NPS), lados MEI/usuário e administrador.
// Reproduz InfluenciadorController, InfluenciadorPortalController, InfluenciadorService, AnuncioController, AdminCatalogoController,
// TicketController, NpsController e a parte de tickets/NPS do AdminPainelController.
//
// TABELAS QUE ESTE MÓDULO É DONO (nome = @Table do backend; campos = campos da entidade Java)
//   influenciadores { id, nome, nicho, plataforma, seguidores, engajamento, alcance, ticketMin|null, ticketMax|null, email|null,
//                     telefone|null (só dígitos), status:'ATIVO'|'PENDENTE'|'OCULTO', usuarioId|null (conta do próprio influenciador), criadoEm }
//   anuncios        { id, anunciante, titulo, texto, link|null, valorContratado|null, ativo, segmento:'TODOS'|'NOVOS'|'VETERANOS'|'COM_ESTOQUE'|'SEM_ESTOQUE',
//                     inicio|null, fim|null ('YYYY-MM-DD'), impressoes, cliques, criadoEm }
//   tickets         { id, usuarioId, usuarioNome, usuarioEmail, perfil, categoria:'DUVIDA'|'PROBLEMA'|'SUGESTAO'|'DENUNCIA', assunto, mensagem,
//                     status:'ABERTO'|'EM_ANDAMENTO'|'RESOLVIDO', resposta|null, criadoEm, atualizadoEm ('YYYY-MM-DDTHH:mm:ss') }
//   nps             { id, usuarioId, usuarioNome, nota (0..10), comentario|null, criadoEm }
// LÊ (defensivo): usuarios, estoque_itens (usuarioId). ESCREVE (defensivo) em 'movimentacoes' (log de atividades).
// No seed, ajusta usuarios.criadoEm de Studio Bela e Barbearia do Zé (só se ainda estiverem como "conta de hoje"), para que o NPS
// pendente (conta com mais de 7 dias) e os segmentos NOVOS/VETERANOS dos anúncios se comportem como numa conta antiga.
// ============================================================================
import { semear, db, rota, erro, resposta, agora, hoje, dias, diasHora } from './nucleo.js';
import { ID } from './usuarios-seed.js';

// ---------------------------------------------------------------- utilidades
const tabela = (n) => { try { return db.tabela(n); } catch { return []; } };
const txt = (v) => (v == null ? '' : String(v));
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const msAtras = (n) => new Date(Date.now() - n * 86400000);
const iso = (d) => { const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const apos = (criadoEm, dMenos) => String(criadoEm) > iso(msAtras(dMenos)); // criadoEm mais recente que "agora - dMenos dias"
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

function registrar(tipo, descricao, u) {
  try {
    db.inserir('movimentacoes', { tipo, descricao, usuarioId: u ? u.id : null, usuarioNome: u ? u.nome : null, usuarioEmail: u ? u.email : null, criadoEm: agora() });
  } catch { /* log é um extra */ }
}

function usuarioPorId(id) {
  if (id == null || id === '') throw erro(400, 'Informe o usuário.');
  const u = db.buscar('usuarios', id);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  return u;
}
const ehInfluenciador = (u) => u.perfil === 'INFLUENCER';
const ehProfissional = (u) => !['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(u.perfil || 'MEI');
const ehPremium = (u) => u.plano === 'PREMIUM';

function profissional(id) {
  const u = usuarioPorId(id);
  if (!ehProfissional(u)) throw erro(403, 'Recurso exclusivo de profissionais.');
  return u;
}

// ---------------------------------------------------------------- influenciadores
function limpo(v, max, campo, obrigatorio) {
  const t = txt(v).trim();
  if (!t) {
    if (obrigatorio) throw erro(400, `Informe ${campo}.`);
    return null;
  }
  if (t.length > max) throw erro(400, `${maiuscula(campo)} deve ter no máximo ${max} caracteres.`);
  return t;
}
const numOuNull = (v) => (v == null || v === '' ? null : (typeof v === 'boolean' || !Number.isFinite(Number(v)) ? NaN : Number(v)));

/** InfluenciadorService.preencher: valida e devolve os campos limpos (lança erro 400 em português). */
function validarPerfil(r) {
  const nome = limpo(r.nome, 120, 'o nome', true);
  const nicho = limpo(r.nicho, 60, 'o nicho', true);
  const plataforma = limpo(r.plataforma, 40, 'a plataforma', true);
  const seguidores = numOuNull(r.seguidores), engajamento = numOuNull(r.engajamento), alcance = numOuNull(r.alcance);
  if (seguidores == null || Number.isNaN(seguidores) || seguidores < 0 || seguidores > 2000000000) throw erro(400, 'Informe o número de seguidores.');
  if (engajamento == null || Number.isNaN(engajamento) || engajamento < 0 || engajamento > 100) throw erro(400, 'O engajamento deve ficar entre 0 e 100%.');
  if (alcance == null || Number.isNaN(alcance) || alcance < 0 || alcance > 2000000000) throw erro(400, 'Informe o alcance mensal.');
  const min = numOuNull(r.ticketMin), max = numOuNull(r.ticketMax);
  if ((min != null && (Number.isNaN(min) || min < 0)) || (max != null && (Number.isNaN(max) || max < 0)) || (min != null && max != null && min > max)) {
    throw erro(400, 'Confira a faixa de preço: o mínimo não pode passar do máximo.');
  }
  const email = limpo(r.email, 225, 'o e-mail', false);
  if (email != null && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erro(400, 'E-mail inválido.');
  const tel = txt(r.telefone).replace(/\D/g, '');
  if (tel && (tel.length < 10 || tel.length > 11)) throw erro(400, 'O telefone deve ter 10 ou 11 dígitos.');
  if (email == null && !tel) throw erro(400, 'Informe ao menos um contato (e-mail ou WhatsApp) para os MEIs poderem falar com o influenciador.');
  return {
    nome, nicho, plataforma, seguidores: Math.trunc(seguidores), engajamento: Math.round(engajamento * 10) / 10, alcance: Math.trunc(alcance),
    ticketMin: min == null ? null : Math.trunc(min), ticketMax: max == null ? null : Math.trunc(max), email, telefone: tel || null,
  };
}

const infAdmin = (i) => ({
  id: i.id, nome: i.nome, nicho: i.nicho, plataforma: i.plataforma, seguidores: i.seguidores, engajamento: i.engajamento, alcance: i.alcance,
  ticketMin: i.ticketMin ?? null, ticketMax: i.ticketMax ?? null, email: i.email ?? null, telefone: i.telefone ?? null, status: i.status, usuarioId: i.usuarioId ?? null,
});
const infPublico = (i) => ({
  id: i.id, nome: i.nome, nicho: i.nicho, plataforma: i.plataforma, seguidores: i.seguidores, engajamento: i.engajamento, alcance: i.alcance,
  ticketMin: i.ticketMin ?? null, ticketMax: i.ticketMax ?? null, email: i.email ?? null, telefone: i.telefone ?? null,
});

// diretório que o MEI consulta (só perfis ATIVO)
rota('GET', '/api/influenciadores', (c) => {
  profissional(c.usuarioIdParam());
  return db.filtrar('influenciadores', (i) => i.status === 'ATIVO').sort(porNome).map(infPublico);
});

// portal da conta INFLUENCER
function contaInfluenciador(id) {
  const u = usuarioPorId(id);
  if (!ehInfluenciador(u)) throw erro(403, 'Esta área é só para contas de influenciador.');
  return u;
}
const perfilResposta = (i) => ({
  existe: true, status: i.status, nome: i.nome, nicho: i.nicho, plataforma: i.plataforma, seguidores: i.seguidores, engajamento: i.engajamento,
  alcance: i.alcance, ticketMin: i.ticketMin ?? null, ticketMax: i.ticketMax ?? null, email: i.email ?? null, telefone: i.telefone ?? null,
});

rota('GET', '/api/influenciador-portal', (c) => {
  const u = contaInfluenciador(c.usuarioIdParam());
  const i = tabela('influenciadores').find((x) => x.usuarioId === u.id);
  return i ? perfilResposta(i) : {
    existe: false, status: null, nome: null, nicho: null, plataforma: null, seguidores: null, engajamento: null, alcance: null,
    ticketMin: null, ticketMax: null, email: null, telefone: null,
  };
});

rota('POST', '/api/influenciador-portal', (c) => {
  const u = contaInfluenciador(c.corpo.usuarioId);
  let i = tabela('influenciadores').find((x) => x.usuarioId === u.id);
  const novo = !i;
  const campos = validarPerfil(c.corpo);
  if (novo) i = db.inserir('influenciadores', { ...campos, status: 'PENDENTE', usuarioId: u.id, criadoEm: agora() });
  else {
    Object.assign(i, campos);
    if (i.status !== 'OCULTO') i.status = 'PENDENTE';
    db.gravar();
  }
  registrar('INFLUENCIADOR', (novo ? 'Enviou o perfil para o diretório: ' : 'Atualizou o perfil do diretório: ') + i.nome + ' (aguarda revisão)', u);
  return perfilResposta(i);
});

// admin: catálogo de influenciadores
rota('GET', '/api/admin/influenciadores', () => tabela('influenciadores').slice().sort(porNome).map(infAdmin), { admin: true });

rota('POST', '/api/admin/influenciadores', (c) => {
  const campos = validarPerfil(c.corpo);
  const i = db.inserir('influenciadores', { ...campos, status: 'ATIVO', usuarioId: null, criadoEm: agora() });
  return resposta(201, infAdmin(i));
}, { admin: true });

rota('POST', '/api/admin/influenciadores/:id/status', (c) => {
  const i = db.buscar('influenciadores', c.params.id);
  if (!i) throw erro(404, 'Influenciador não encontrado.');
  const st = txt(c.corpo.status).trim().toUpperCase();
  if (!['ATIVO', 'PENDENTE', 'OCULTO'].includes(st)) throw erro(400, 'Status inválido.');
  i.status = st;
  db.gravar();
  return infAdmin(i);
}, { admin: true });

rota('DELETE', '/api/admin/influenciadores/:id', (c) => {
  if (!db.remover('influenciadores', c.params.id)) throw erro(404, 'Influenciador não encontrado.');
  return resposta(204);
}, { admin: true });

// ---------------------------------------------------------------- anúncios
const SEGMENTOS = ['TODOS', 'NOVOS', 'VETERANOS', 'COM_ESTOQUE', 'SEM_ESTOQUE'];
function segmentoValido(s) {
  const v = txt(s).trim() === '' ? 'TODOS' : txt(s).trim().toUpperCase();
  if (!SEGMENTOS.includes(v)) throw erro(400, 'Segmento inválido.');
  return v;
}

function serve(a, u, temEstoque) {
  const novo = apos(u.criadoEm || agora(), 30);
  switch (a.segmento) {
    case 'NOVOS': return novo;
    case 'VETERANOS': return !novo;
    case 'COM_ESTOQUE': return temEstoque;
    case 'SEM_ESTOQUE': return !temEstoque;
    default: return true;
  }
}
function elegiveis(u) {
  const h = hoje();
  const temEstoque = tabela('estoque_itens').some((e) => e.usuarioId === u.id);
  return tabela('anuncios').filter((a) => a.ativo && (!a.inicio || a.inicio <= h) && (!a.fim || a.fim >= h) && serve(a, u, temEstoque));
}
const anuncioPublico = (a) => ({ id: a.id, anunciante: a.anunciante, titulo: a.titulo, texto: a.texto, link: a.link ?? null });
const embaralhar = (l) => { const r = l.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

rota('GET', '/api/anuncios/ativos', (c) => {
  const u = profissional(c.usuarioIdParam());
  if (ehPremium(u)) return [];
  return embaralhar(elegiveis(u)).map(anuncioPublico);
});

rota('GET', '/api/anuncios/exibir', (c) => {
  const u = profissional(c.usuarioIdParam());
  if (ehPremium(u)) return resposta(204);
  const validos = elegiveis(u);
  if (!validos.length) return resposta(204);
  const a = validos[Math.floor(Math.random() * validos.length)];
  a.impressoes += 1;
  db.gravar();
  return anuncioPublico(a);
});

rota('POST', '/api/anuncios/:id/impressao', (c) => {
  const a = db.buscar('anuncios', c.params.id);
  if (a) { a.impressoes += 1; db.gravar(); }
  return resposta(204);
});
rota('POST', '/api/anuncios/:id/clique', (c) => {
  const a = db.buscar('anuncios', c.params.id);
  if (a) { a.cliques += 1; db.gravar(); }
  return resposta(204);
});

const anuncioAdmin = (a) => ({
  id: a.id, anunciante: a.anunciante, titulo: a.titulo, texto: a.texto, link: a.link ?? null, valorContratado: a.valorContratado ?? null, ativo: !!a.ativo,
  inicio: a.inicio ?? null, fim: a.fim ?? null, impressoes: a.impressoes, cliques: a.cliques,
  ctr: a.impressoes === 0 ? 0 : Math.round((a.cliques * 10000) / a.impressoes) / 100, segmento: a.segmento,
});
function dataOpcional(v, campo) {
  if (v == null || String(v).trim() === '') return null;
  const s = String(v).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : null;
  if (!d || Number.isNaN(d.getTime()) || iso(d).slice(0, 10) !== s) throw erro(400, `Data de ${campo} inválida.`);
  return s;
}

rota('GET', '/api/admin/anuncios', () => tabela('anuncios').slice().sort((a, b) => b.id - a.id).map(anuncioAdmin), { admin: true });

rota('POST', '/api/admin/anuncios', (c) => {
  const r = c.corpo;
  const anunciante = limpo(r.anunciante, 120, 'o anunciante', true);
  const titulo = limpo(r.titulo, 80, 'o título', true);
  const texto = limpo(r.texto, 200, 'o texto', true);
  const link = limpo(r.link, 300, 'o link', false);
  if (link != null && !/^https?:\/\/\S+$/.test(link)) throw erro(400, 'O link deve começar com http:// ou https://.');
  let valor = null;
  if (r.valorContratado != null && r.valorContratado !== '') {
    const v = Number(r.valorContratado);
    if (!Number.isFinite(v) || v < 0 || v >= 10000000) throw erro(400, 'Informe um valor contratado válido.');
    valor = Math.round(v * 100) / 100;
  }
  const inicio = dataOpcional(r.inicio, 'início'), fim = dataOpcional(r.fim, 'fim');
  if (inicio && fim && fim < inicio) throw erro(400, 'O fim não pode ser antes do início.');
  const segmento = segmentoValido(r.segmento);
  const a = db.inserir('anuncios', { anunciante, titulo, texto, link, valorContratado: valor, ativo: true, segmento, inicio, fim, impressoes: 0, cliques: 0, criadoEm: agora() });
  return resposta(201, anuncioAdmin(a));
}, { admin: true });

rota('POST', '/api/admin/anuncios/:id/ativo', (c) => {
  const a = db.buscar('anuncios', c.params.id);
  if (!a) throw erro(404, 'Anúncio não encontrado.');
  if (c.corpo.ativo == null) throw erro(400, 'Informe se o anúncio fica ativo.');
  a.ativo = !!c.corpo.ativo;
  db.gravar();
  return anuncioAdmin(a);
}, { admin: true });

rota('DELETE', '/api/admin/anuncios/:id', (c) => {
  if (!db.remover('anuncios', c.params.id)) throw erro(404, 'Anúncio não encontrado.');
  return resposta(204);
}, { admin: true });

// ---------------------------------------------------------------- suporte (tickets)
const CATEGORIAS = ['DUVIDA', 'PROBLEMA', 'SUGESTAO'];
const MAX_ABERTOS = 5;
const STATUS_TICKET = ['ABERTO', 'EM_ANDAMENTO', 'RESOLVIDO'];

function contaTicket(id) {
  const u = usuarioPorId(id);
  if (u.admin) throw erro(403, 'O administrador responde chamados pelo painel.');
  return u;
}
function texto(v, max, campo) {
  const t = txt(v).trim();
  if (!t) throw erro(400, `Informe ${campo}.`);
  if (t.length > max) throw erro(400, `${maiuscula(campo)} deve ter no máximo ${max} caracteres.`);
  return t;
}
function abrir(u, categoria, assunto, mensagem) {
  const abertos = tabela('tickets').filter((t) => t.usuarioId === u.id && t.status !== 'RESOLVIDO').length;
  if (abertos >= MAX_ABERTOS) throw erro(429, `Você já tem ${MAX_ABERTOS} chamados em aberto. Aguarde a resposta do suporte.`);
  const t = db.inserir('tickets', {
    usuarioId: u.id, usuarioNome: u.nome, usuarioEmail: u.email, perfil: u.perfil || 'MEI', categoria, assunto, mensagem,
    status: 'ABERTO', resposta: null, criadoEm: agora(), atualizadoEm: agora(),
  });
  registrar('TICKET', `Abriu o chamado #${t.id} (${categoria.toLowerCase()}): ${assunto}`, u);
  return t;
}
const ticketResposta = (t) => ({
  id: t.id, categoria: t.categoria, assunto: t.assunto, mensagem: t.mensagem, status: t.status, resposta: t.resposta ?? null, criadoEm: t.criadoEm, atualizadoEm: t.atualizadoEm,
});
const ticketAdmin = (t) => ({
  id: t.id, usuarioId: t.usuarioId, usuarioNome: t.usuarioNome ?? null, usuarioEmail: t.usuarioEmail ?? null, perfil: t.perfil ?? null, categoria: t.categoria,
  assunto: t.assunto, mensagem: t.mensagem, status: t.status, resposta: t.resposta ?? null, criadoEm: t.criadoEm, atualizadoEm: t.atualizadoEm,
});
const maisRecentes = (a, b) => b.id - a.id;

rota('GET', '/api/tickets', (c) => {
  const u = contaTicket(c.usuarioIdParam());
  return tabela('tickets').filter((t) => t.usuarioId === u.id).sort(maisRecentes).map(ticketResposta);
});

rota('POST', '/api/tickets', (c) => {
  const u = contaTicket(c.corpo.usuarioId);
  const cat = txt(c.corpo.categoria).trim().toUpperCase();
  if (!CATEGORIAS.includes(cat)) throw erro(400, 'Escolha o tipo do chamado.');
  const assunto = texto(c.corpo.assunto, 120, 'o assunto');
  const mensagem = texto(c.corpo.mensagem, 2000, 'a mensagem');
  return resposta(201, ticketResposta(abrir(u, cat, assunto, mensagem)));
});

rota('POST', '/api/tickets/denuncia', (c) => {
  const u = contaTicket(c.corpo.usuarioId);
  if (!ehProfissional(u)) throw erro(403, 'Só profissionais denunciam perfis do diretório.');
  const inf = db.buscar('influenciadores', c.corpo.influenciadorId == null ? -1 : c.corpo.influenciadorId);
  if (!inf) throw erro(404, 'Influenciador não encontrado.');
  const motivo = texto(c.corpo.motivo, 1500, 'o motivo da denúncia');
  const t = abrir(u, 'DENUNCIA', `Denúncia: ${inf.nome} (perfil #${inf.id})`, motivo);
  return resposta(201, ticketResposta(t));
});

rota('GET', '/api/admin/tickets', (c) => {
  const st = txt(c.query.status).trim().toUpperCase();
  return tabela('tickets').filter((t) => !st || t.status === st).sort(maisRecentes).slice(0, 300).map(ticketAdmin);
}, { admin: true });

rota('POST', '/api/admin/tickets/:id', (c) => {
  const t = db.buscar('tickets', c.params.id);
  if (!t) throw erro(404, 'Chamado não encontrado.');
  const st = c.corpo.status == null ? t.status : txt(c.corpo.status).trim().toUpperCase();
  if (!STATUS_TICKET.includes(st)) throw erro(400, 'Status inválido.');
  const resp = txt(c.corpo.resposta).trim();
  if (resp.length > 2000) throw erro(400, 'A resposta deve ter no máximo 2000 caracteres.');
  if (resp && resp !== t.resposta) t.resposta = resp;
  t.status = st;
  t.atualizadoEm = agora();
  db.gravar();
  return ticketAdmin(t);
}, { admin: true });

// ---------------------------------------------------------------- NPS
function contaNps(id) {
  const u = usuarioPorId(id);
  if (u.admin) throw erro(403, 'O administrador não responde a pesquisa.');
  return u;
}
function respondeuRecentemente(usuarioId) {
  const ult = tabela('nps').filter((n) => n.usuarioId === usuarioId).sort((a, b) => b.id - a.id)[0];
  return !!ult && apos(ult.criadoEm, 90);
}

rota('GET', '/api/nps/pendente', (c) => {
  const u = contaNps(c.usuarioIdParam());
  if (apos(u.criadoEm || agora(), 7)) return { perguntar: false };
  return { perguntar: !respondeuRecentemente(u.id) };
});

rota('POST', '/api/nps', (c) => {
  const u = contaNps(c.corpo.usuarioId);
  const nota = c.corpo.nota;
  if (nota == null || typeof nota === 'boolean' || !Number.isInteger(Number(nota)) || Number(nota) < 0 || Number(nota) > 10) throw erro(400, 'A nota deve ficar entre 0 e 10.');
  const com = txt(c.corpo.comentario).trim();
  if (com.length > 500) throw erro(400, 'O comentário deve ter no máximo 500 caracteres.');
  if (respondeuRecentemente(u.id)) throw erro(409, 'Você já respondeu à pesquisa recentemente.');
  db.inserir('nps', { usuarioId: u.id, usuarioNome: u.nome, nota: Number(nota), comentario: com || null, criadoEm: agora() });
  registrar('NPS', `Respondeu a pesquisa de satisfação (nota ${Number(nota)})`, u);
  return resposta(201);
});

function calcularNps(notas) {
  const total = notas.length;
  const prom = notas.filter((n) => n >= 9).length;
  const det = notas.filter((n) => n <= 6).length;
  return { nps: total === 0 ? null : Math.round(((prom - det) * 100) / total), respostas: total, promotores: prom, neutros: total - prom - det, detratores: det };
}

rota('GET', '/api/admin/nps', () => {
  const corte = iso(msAtras(90));
  const todas = tabela('nps');
  const resumo = calcularNps(todas.filter((n) => n.criadoEm >= corte).map((n) => n.nota));
  const ultimas = todas.slice().sort((a, b) => b.id - a.id).slice(0, 50)
    .map((n) => ({ id: n.id, usuarioNome: n.usuarioNome ?? null, nota: n.nota, comentario: n.comentario ?? null, criadoEm: n.criadoEm }));
  return { resumo, ultimas };
}, { admin: true });

// ---------------------------------------------------------------- dados de exemplo
semear(() => {
  // contas antigas: NPS pendente só vale para contas com mais de 7 dias; segmentos de anúncio dependem da idade da conta
  const envelhecer = (id, nDias) => {
    const u = db.buscar('usuarios', id);
    if (u && String(u.criadoEm) > iso(msAtras(8))) db.atualizar('usuarios', id, { criadoEm: diasHora(-nDias, '10:00') });
  };
  envelhecer(ID.MEI_PREMIUM, 150);
  envelhecer(ID.MEI_GRATIS, 45);

  // --- influenciadores
  const inf = (o) => db.inserir('influenciadores', { ticketMin: null, ticketMax: null, email: null, telefone: null, status: 'ATIVO', usuarioId: null, criadoEm: diasHora(-60, '09:00'), ...o });
  inf({ nome: 'Julia Mendes', nicho: 'Beleza e estética', plataforma: 'Instagram', seguidores: 84500, engajamento: 5.8, alcance: 210000, ticketMin: 400, ticketMax: 1500,
    email: 'influenciador@interllix.demo', telefone: '71994567890', usuarioId: ID.INFLUENCIADOR_JULIA, criadoEm: diasHora(-40, '11:20') });
  inf({ nome: 'Pedro Alves', nicho: 'Empreendedorismo', plataforma: 'YouTube', seguidores: 126000, engajamento: 4.1, alcance: 340000, ticketMin: 800, ticketMax: 3000,
    email: 'pedro@interllix.demo', telefone: '71995678901', usuarioId: ID.INFLUENCIADOR_PEDRO, status: 'PENDENTE', criadoEm: diasHora(-2, '15:45') });
  inf({ nome: 'Camila Rocha', nicho: 'Gastronomia e confeitaria', plataforma: 'Instagram', seguidores: 52300, engajamento: 7.2, alcance: 128000, ticketMin: 250, ticketMax: 900,
    email: 'camila.rocha@gmail.com', telefone: '11987654321' });
  inf({ nome: 'Thiago Barbosa', nicho: 'Moda masculina e barbearia', plataforma: 'TikTok', seguidores: 210000, engajamento: 9.4, alcance: 680000, ticketMin: 1200, ticketMax: 4500,
    email: 'thiago.barbosa@outlook.com', telefone: '21991234567' });
  inf({ nome: 'Larissa Duarte', nicho: 'Pet e vida animal', plataforma: 'Instagram', seguidores: 38900, engajamento: 6.5, alcance: 91000, ticketMin: 200, ticketMax: 700,
    email: 'larissa.pets@gmail.com', telefone: '31988776655' });
  inf({ nome: 'Marcos Vinícius', nicho: 'Finanças para MEI', plataforma: 'YouTube', seguidores: 97800, engajamento: 3.7, alcance: 255000, ticketMin: 700, ticketMax: 2500,
    email: 'marcos.financas@gmail.com' });
  inf({ nome: 'Bianca Nogueira', nicho: 'Moda e lifestyle', plataforma: 'TikTok', seguidores: 143000, engajamento: 8.1, alcance: 410000, ticketMin: 900, ticketMax: 3200,
    telefone: '85996543210' });
  inf({ nome: 'Rodrigo Teles', nicho: 'Fitness e bem-estar', plataforma: 'Instagram', seguidores: 61200, engajamento: 4.9, alcance: 147000, ticketMin: 300, ticketMax: 1100,
    email: 'rodrigo.teles@hotmail.com', telefone: '62992345678', status: 'OCULTO' });

  // --- anúncios (impressões/cliques variados para o painel do admin)
  const an = (o) => db.inserir('anuncios', { link: null, valorContratado: null, ativo: true, segmento: 'TODOS', inicio: null, fim: null, impressoes: 0, cliques: 0, criadoEm: diasHora(-30, '10:00'), ...o });
  an({ anunciante: 'Maquininha Flex', titulo: 'Taxa zero no débito por 30 dias', texto: 'Receba suas vendas no mesmo dia e acompanhe tudo pelo app. Peça a sua maquininha sem mensalidade.',
    link: 'https://exemplo.com.br/maquininha-flex', valorContratado: 1800, segmento: 'TODOS', inicio: dias(-45), fim: dias(40), impressoes: 4820, cliques: 196, criadoEm: diasHora(-46, '09:30') });
  an({ anunciante: 'Contabilize MEI', titulo: 'Declaração anual do MEI a partir de R$ 39', texto: 'Contador online especializado em microempreendedor. Regularize o CNPJ sem sair de casa.',
    link: 'https://exemplo.com.br/contabilize-mei', valorContratado: 1200, segmento: 'VETERANOS', inicio: dias(-30), fim: dias(60), impressoes: 3105, cliques: 87, criadoEm: diasHora(-31, '14:10') });
  an({ anunciante: 'Embalagens Bahia', titulo: 'Caixas e sacolas personalizadas', texto: 'Pedido mínimo de 50 unidades e entrega em todo o estado. Dê cara de marca ao seu negócio.',
    link: 'https://exemplo.com.br/embalagens-bahia', valorContratado: 650, segmento: 'COM_ESTOQUE', inicio: dias(-20), fim: dias(25), impressoes: 1740, cliques: 63, criadoEm: diasHora(-21, '16:00') });
  an({ anunciante: 'CredMei', titulo: 'Capital de giro com juros baixos', texto: 'Simule em 2 minutos um crédito para comprar estoque e fazer seu negócio crescer.',
    link: 'https://exemplo.com.br/credmei', valorContratado: 2500, ativo: false, segmento: 'NOVOS', inicio: dias(-60), fim: dias(30), impressoes: 2210, cliques: 41, criadoEm: diasHora(-61, '11:00') });
  an({ anunciante: 'Sebrae Cursos Online', titulo: 'Curso gratuito de gestão financeira', texto: 'Aprenda a separar as contas pessoais das do negócio. Vagas abertas, certificado incluso.',
    link: 'https://exemplo.com.br/cursos-gestao', valorContratado: 0, segmento: 'TODOS', inicio: dias(-90), fim: dias(-5), impressoes: 5530, cliques: 340, criadoEm: diasHora(-91, '08:30') });

  // --- tickets de suporte
  const U = (id) => db.buscar('usuarios', id);
  const tk = (uid, categoria, assunto, mensagem, status, resp, criado, atual) => {
    const u = U(uid);
    db.inserir('tickets', {
      usuarioId: uid, usuarioNome: u ? u.nome : 'Usuário', usuarioEmail: u ? u.email : null, perfil: u ? u.perfil || 'MEI' : 'MEI', categoria, assunto, mensagem,
      status, resposta: resp || null, criadoEm: criado, atualizadoEm: atual || criado,
    });
  };
  tk(ID.MEI_PREMIUM, 'DUVIDA', 'Como emitir relatório mensal em PDF?', 'Queria exportar o fluxo de caixa do mês para enviar ao meu contador. Existe essa opção?',
    'RESOLVIDO', 'Olá! No Fluxo de Caixa, use o botão "Exportar" no topo da tabela e escolha o período. Se preferir, também dá para imprimir a tela em PDF. Qualquer dúvida, é só chamar!', diasHora(-18, '10:12'), diasHora(-17, '09:05'));
  tk(ID.MEI_PREMIUM, 'SUGESTAO', 'Lembrete automático por WhatsApp', 'Seria ótimo se a plataforma enviasse um lembrete para as clientes um dia antes do agendamento, com botão de confirmar.',
    'EM_ANDAMENTO', 'Ótima sugestão, obrigado! Já levamos para a equipe de produto e estamos avaliando para as próximas versões. Vamos te avisar por aqui.', diasHora(-6, '16:40'), diasHora(-4, '11:30'));
  tk(ID.MEI_PREMIUM, 'DENUNCIA', 'Denúncia: Rodrigo Teles (perfil #8)', 'O perfil informa um alcance muito acima do real e não respondeu minhas mensagens após o pagamento adiantado.',
    'RESOLVIDO', 'Analisamos a denúncia e o perfil foi ocultado do diretório enquanto aguarda regularização. Obrigado por nos avisar.', diasHora(-12, '13:20'), diasHora(-10, '17:00'));
  tk(ID.MEI_GRATIS, 'PROBLEMA', 'Não consigo cadastrar mais itens no estoque', 'Aparece uma mensagem dizendo que cheguei no limite. Já apaguei alguns itens antigos e continua igual.',
    'ABERTO', null, diasHora(-1, '18:25'));
  tk(ID.MEI_GRATIS, 'DUVIDA', 'Quanto custa o plano Premium?', 'Estou pensando em assinar, mas queria saber se tem desconto no plano anual.',
    'RESOLVIDO', 'Oi, Zé! O plano anual sai com desconto em relação ao mensal. Veja os valores atualizados em "Planos" no menu. Se quiser, pode testar o mensal primeiro.', diasHora(-9, '08:50'), diasHora(-9, '14:15'));
  tk(ID.MEI_DOCES, 'PROBLEMA', 'Pedido de compra sumiu da lista', 'Registrei uma compra de farinha e açúcar ontem e ela não aparece mais na tela de Suprimentos.',
    'EM_ANDAMENTO', 'Estamos verificando o que aconteceu com o registro. Pode nos dizer o fornecedor e o valor aproximado?', diasHora(-3, '09:40'), diasHora(-2, '10:20'));
  tk(ID.CLIENTE_ANA, 'DUVIDA', 'Como cancelar um agendamento?', 'Preciso remarcar minha limpeza de pele, mas não encontrei o botão de cancelar.',
    'ABERTO', null, diasHora(0, '07:55'));
  tk(ID.INFLUENCIADOR_JULIA, 'SUGESTAO', 'Mostrar quantos MEIs visualizaram meu perfil', 'Seria legal ter um contador de visitas ao perfil no diretório para eu saber se está dando resultado.',
    'ABERTO', null, diasHora(-2, '20:10'));

  // --- NPS: ~30 respostas espalhadas pelos últimos 90 dias (+ algumas mais antigas, fora da janela do admin)
  const np = (usuarioId, usuarioNome, nota, comentario, d, hora) => db.inserir('nps', { usuarioId, usuarioNome, nota, comentario: comentario || null, criadoEm: diasHora(-d, hora) });
  np(ID.MEI_PREMIUM, 'Studio Bela', 9, 'A agenda e o fluxo de caixa me poupam horas toda semana.', 20, '10:15');
  np(ID.MEI_GRATIS, 'Barbearia do Zé', 8, 'Fácil de usar, só queria um pouco mais de espaço no estoque.', 55, '17:40');
  np(ID.MEI_DOCES, 'Doce Sabor Confeitaria', 10, 'Controlar os fornecedores e as compras ficou muito mais simples.', 33, '09:05');
  np(ID.MEI_PET, 'PetCare Banho & Tosa', 7, 'Bom, mas o painel poderia carregar mais rápido no celular.', 47, '14:20');
  np(ID.CLIENTE_ANA, 'Ana Lima', 10, 'Agendar pelo app é prático demais.', 21, '19:30');
  np(ID.CLIENTE_CARLOS, 'Carlos Pereira', 9, 'Gosto de ver os horários livres sem precisar mandar mensagem.', 14, '12:00');
  np(ID.AFILIADO, 'Rafael Costa', 8, 'Os links de afiliado são claros e as comissões aparecem rápido.', 26, '16:10');
  np(ID.INFLUENCIADOR_JULIA, 'Julia Mendes', 9, 'Adorei o diretório, já recebi dois contatos de MEIs.', 18, '11:50');
  const extras = [
    ['Studio Glow Estética', 10, 'Melhor ferramenta que já usei para organizar a agenda.', 2, '08:30'],
    ['Mercadinho da Vila', 9, 'Controle de estoque salvou meu mês.', 4, '10:45'],
    ['Oficina do Marcão', 6, 'Falta integrar com a minha maquininha.', 5, '13:15'],
    ['Cantinho do Açaí', 10, null, 7, '15:20'],
    ['Lavanderia Express', 8, 'Ótimo custo-benefício.', 9, '09:10'],
    ['Ateliê Fio de Ouro', 9, 'As campanhas ajudaram a trazer clientes novas.', 11, '18:00'],
    ['Clínica Sorriso Fácil', 5, 'Achei confuso o início. Demorei para achar os relatórios.', 13, '11:25'],
    ['Marmitaria da Dona Lu', 10, 'Atendimento do suporte foi rápido e educado.', 16, '12:40'],
    ['Nail Designer Paty', 9, null, 19, '17:55'],
    ['Studio Fitness Vida', 7, 'Bom, mas queria mais opções de relatório.', 23, '07:50'],
    ['Eletro Ponto Certo', 3, 'Tive problemas para importar o extrato do banco.', 25, '14:35'],
    ['Floricultura Pétala', 9, 'Visual bonito e fácil de mexer.', 28, '10:05'],
    ['Padaria Pão Quente', 10, 'O alerta de estoque baixo é perfeito para mim.', 31, '08:15'],
    ['Auto Peças Nordeste', 4, 'O plano gratuito limita demais o meu estoque.', 36, '16:45'],
    ['Studio Make Up Day', 8, null, 40, '19:10'],
    ['Pet Amigo Banho e Tosa', 9, 'Os lembretes de agendamento reduziram as faltas.', 44, '09:35'],
    ['Costura Criativa', 6, 'Faltam tutoriais para quem está começando.', 52, '13:50'],
    ['Cafeteria Grão Dourado', 10, 'Recomendo para todo MEI que conheço.', 58, '11:15'],
    ['Barbearia Navalha', 2, 'O sistema travou duas vezes na hora do atendimento.', 63, '18:25'],
    ['Doces da Vovó Lia', 9, 'Os cálculos de custo me mostraram onde estava perdendo dinheiro.', 70, '10:30'],
    ['Personal Trainer Caio', 8, null, 78, '07:20'],
    ['Mecânica Rápida 24h', 7, 'Atende bem, só falta app próprio.', 85, '15:00'],
    ['Studio Pilates Flow', 10, 'Equipe de suporte nota 10.', 93, '12:10'],
    ['Hortifruti Sabor da Terra', 5, 'Esperava mais integrações.', 104, '09:55'],
  ];
  extras.forEach(([nome, nota, com, d, h], i) => np(100 + i, nome, nota, com, d, h));
});
