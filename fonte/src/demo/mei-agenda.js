// ============================================================================
// API simulada: agenda do MEI, templates de proposta, campanhas de co-marketing, afiliados do MEI, vitrine e PORTAL DO CLIENTE.
//
// TABELAS QUE ESTE MÓDULO É DONO (nome = @Table do backend; chaves estrangeiras numéricas)
//   compromissos         { id, usuarioId, titulo, data:'YYYY-MM-DD', inicio:'HH:mm', fim:'HH:mm', local, participantes, status }
//   templates_propostas  { id, usuarioId, nome, categoria, descricao, conteudo, tags:'a,b' (string), cor, criadoEm }
//   campanhas            { id, usuarioId, nome, parceiro, tipo, status, inicio, descricao, alcance, conversao, investimento }
//   parcerias_afiliadas  { id, usuarioId, nomeAfiliado, emailAfiliado, nivel:'Bronze|Prata|Ouro|Diamante', taxaComissao, totalVendas, codigoCupom }
//   produtos_vitrine     { id, usuarioId, nome, descricao, preco }          (entidade Produto; o front de afiliados/portal lê esta tabela)
//   reservas             { id, clienteId, meiId, data, hora:'HH:00', servico, status:'Pendente|Confirmado|Cancelado', token, compromissoId, criadoEm }
//   fila_espera          { id, clienteId, meiId, data, hora|null, status:'Aguardando|Avisado', criadoEm }
//   notificacoes         { id, usuarioId, canal, telefone, texto, criadoEm }
// Também escreve (defensivo) em 'movimentacoes' (log) e lê 'links_afiliado' (produtoId) ao excluir produto.
// ============================================================================
import { semear, db, rota, erro, resposta, dias, diasHora, agora, hoje, data as fmtData } from './nucleo.js';
import { ID } from './usuarios-seed.js';

const LIMITE_AGENDAMENTOS_MES = 50;
const HORA_INICIO = 8, HORA_FIM = 18;
const NIVEIS = { Bronze: 5.0, Prata: 7.5, Ouro: 10.0, Diamante: 12.5 };

// ---------- utilidades ----------
const usuario = (id) => db.buscar('usuarios', id);
const ehPremium = (u) => !!u && u.plano === 'PREMIUM';
const ehCliente = (u) => !!u && u.perfil === 'CLIENTE';
const ehProfissional = (u) => !!u && !['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(u.perfil);
const ehMei = (u) => !!u && !u.admin && ehProfissional(u);
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const pad2 = (n) => String(n).padStart(2, '0');
const padHora = (h) => `${pad2(h)}:00`;
const dataBr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dataBrAno = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const dataValida = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00`);
  return !Number.isNaN(d.getTime()) && fmtData(d) === s;
};
const passou = (d, hora) => `${d}T${hora}:00` < agora();
const cmpDesc = (a, b) => b.id - a.id;

function exigirPremium(usuarioId, recurso) {
  if (usuarioId == null) throw erro(400, 'Informe o usuário.');
  const u = usuario(usuarioId);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (!ehPremium(u)) throw erro(403, `${recurso} é um recurso do plano Premium. Assine para liberar.`);
}

function mov(tipo, descricao, u) {
  try {
    db.inserir('movimentacoes', { tipo, descricao, usuarioId: u ? u.id : null, usuarioNome: u ? u.nome : null, usuarioEmail: u ? u.email : null, criadoEm: agora() });
  } catch { /* log é opcional */ }
}

function aviso(cliente, texto) {
  db.inserir('notificacoes', { usuarioId: cliente.id, canal: cliente.telefone ? 'WhatsApp' : 'SMS', telefone: cliente.telefone || null, texto, criadoEm: agora() });
}

// ---------- agenda do MEI ----------
const compRes = (c) => ({ id: c.id, titulo: c.titulo, data: c.data, inicio: c.inicio, fim: c.fim, local: c.local, participantes: c.participantes, status: c.status });

rota('GET', '/api/compromissos', (c) => {
  const uid = c.usuarioIdParam();
  return db.filtrar('compromissos', (x) => x.usuarioId === uid).sort(cmpDesc).map(compRes);
});

rota('POST', '/api/compromissos', (c) => {
  const r = c.corpo;
  const uid = num(r.usuarioId);
  if (uid == null) throw erro(400, 'Informe o usuário.');
  if (!r.titulo || !String(r.titulo).trim()) throw erro(400, 'Informe o título do agendamento.');
  if (!r.inicio || !r.fim || String(r.inicio) >= String(r.fim)) throw erro(400, 'O horário de término deve ser depois do início.');
  const u = usuario(uid);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (!dataValida(r.data)) throw erro(400, 'Data inválida.');
  if (!ehPremium(u)) {
    const mes = r.data.slice(0, 7);
    const usados = db.filtrar('compromissos', (x) => x.usuarioId === uid && x.data.slice(0, 7) === mes).length;
    if (usados >= LIMITE_AGENDAMENTOS_MES)
      throw erro(403, `Você atingiu o limite de ${LIMITE_AGENDAMENTOS_MES} agendamentos por mês do plano Gratuito. Assine o Premium para agendar sem limite.`);
  }
  const salvo = db.inserir('compromissos', {
    usuarioId: uid, titulo: String(r.titulo).trim(), data: r.data, inicio: r.inicio, fim: r.fim,
    local: !r.local || !String(r.local).trim() ? 'A definir' : String(r.local).trim(),
    participantes: r.participantes == null ? '' : String(r.participantes).trim(),
    status: !r.status || !String(r.status).trim() ? 'Confirmado' : r.status,
  });
  mov('AGENDA', `Agendou "${salvo.titulo}" para ${salvo.data}`, u);
  return resposta(201, compRes(salvo));
});

rota('DELETE', '/api/compromissos/:id', (c) => {
  const x = db.buscar('compromissos', c.params.id);
  if (!x) throw erro(404, 'Agendamento não encontrado.');
  if (num(c.query.usuarioId) !== x.usuarioId) throw erro(403, 'Este agendamento pertence a outro usuário.');
  mov('AGENDA', `Excluiu o agendamento "${x.titulo}"`, usuario(x.usuarioId));
  aoExcluirCompromisso(x.id);
  db.remover('compromissos', x.id);
  return resposta(204);
});

// ---------- templates de proposta ----------
const tplRes = (t) => ({
  id: t.id, nome: t.nome, categoria: t.categoria, descricao: t.descricao, conteudo: t.conteudo,
  tags: !t.tags ? [] : String(t.tags).split(',').map((s) => s.trim()).filter(Boolean), cor: t.cor == null ? null : t.cor,
});
function preencherTemplate(t, r) {
  if (!r.nome || !String(r.nome).trim()) throw erro(400, 'Informe o título do template.');
  if (String(r.nome).trim().length > 120) throw erro(400, 'O título deve ter no máximo 120 caracteres.');
  if (!r.conteudo || !String(r.conteudo).trim()) throw erro(400, 'O conteúdo do template não pode ficar vazio.');
  t.nome = String(r.nome).trim();
  t.categoria = !r.categoria || !String(r.categoria).trim() ? 'B2B' : String(r.categoria).trim();
  t.descricao = r.descricao == null ? '' : String(r.descricao).trim();
  t.conteudo = r.conteudo;
  t.tags = Array.isArray(r.tags) ? r.tags.join(',') : '';
  t.cor = r.cor == null ? null : r.cor;
}

rota('GET', '/api/templates', (c) => {
  const uid = c.usuarioIdParam();
  return db.filtrar('templates_propostas', (t) => t.usuarioId === uid).sort(cmpDesc).map(tplRes);
});
rota('POST', '/api/templates', (c) => {
  const uid = num(c.corpo.usuarioId);
  if (uid == null) throw erro(400, 'Informe o usuário.');
  const u = usuario(uid);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  const t = { usuarioId: uid, criadoEm: agora() };
  preencherTemplate(t, c.corpo);
  const salvo = db.inserir('templates_propostas', t);
  mov('TEMPLATE', `Criou o template "${salvo.nome}"`, u);
  return resposta(201, tplRes(salvo));
});
rota('PUT', '/api/templates/:id', (c) => {
  const t = db.buscar('templates_propostas', c.params.id);
  if (!t) throw erro(404, 'Template não encontrado.');
  const uid = num(c.corpo.usuarioId);
  if (uid == null || uid !== t.usuarioId) throw erro(403, 'Este template pertence a outro usuário.');
  preencherTemplate(t, c.corpo);
  db.gravar();
  return tplRes(t);
});
rota('DELETE', '/api/templates/:id', (c) => {
  const t = db.buscar('templates_propostas', c.params.id);
  if (!t) throw erro(404, 'Template não encontrado.');
  if (num(c.query.usuarioId) !== t.usuarioId) throw erro(403, 'Este template pertence a outro usuário.');
  mov('TEMPLATE', `Excluiu o template "${t.nome}"`, usuario(t.usuarioId));
  db.remover('templates_propostas', t.id);
  return resposta(204);
});

// ---------- envio de proposta por e-mail (fingido) ----------
rota('POST', '/api/propostas/enviar', (c) => {
  const r = c.corpo;
  const uid = num(r.usuarioId);
  if (uid == null) throw erro(400, 'Informe o usuário.');
  const u = usuario(uid);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  const para = r.destinatario == null ? '' : String(r.destinatario).trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) throw erro(400, 'Informe um e-mail de destinatário válido.');
  if (!r.assunto || !String(r.assunto).trim()) throw erro(400, 'Informe o assunto do e-mail.');
  if (String(r.assunto).length > 200) throw erro(400, 'O assunto deve ter no máximo 200 caracteres.');
  if (!r.conteudo || !String(r.conteudo).trim()) throw erro(400, 'A proposta está vazia.');
  if (String(r.conteudo).length > 50000) throw erro(400, 'A proposta é grande demais para enviar por e-mail.');
  mov('PROPOSTA_ENVIADA', `Enviou a proposta "${String(r.assunto).trim()}" para ${para}`, u);
  const id = 'demo-' + Math.random().toString(16).slice(2, 10) + Date.now().toString(16);
  return { id, mensagem: `Proposta enviada para ${para}.` };
});

// ---------- campanhas de co-marketing (Premium) ----------
const campRes = (c) => ({
  id: c.id, nome: c.nome, parceiro: c.parceiro, tipo: c.tipo, status: c.status, inicio: c.inicio, descricao: c.descricao == null ? null : c.descricao,
  alcance: c.alcance, conversao: c.conversao, investimento: c.investimento,
});
const sorteio = (min, max) => Math.floor(Math.random() * (max - min)) + min;
const RECURSO_CAMPANHA = 'A Automação de Co-marketing';

rota('GET', '/api/campanhas', (c) => {
  const uid = c.usuarioIdParam();
  exigirPremium(uid, RECURSO_CAMPANHA);
  return db.filtrar('campanhas', (x) => x.usuarioId === uid).sort(cmpDesc).map(campRes);
});
rota('POST', '/api/campanhas', (c) => {
  const r = c.corpo;
  const uid = num(r.usuarioId);
  if (uid == null) throw erro(400, 'Informe o usuário.');
  exigirPremium(uid, RECURSO_CAMPANHA);
  const nome = r.nome == null ? '' : String(r.nome).trim();
  if (!nome) throw erro(400, 'Informe o nome da campanha.');
  if (nome.length > 150) throw erro(400, 'O nome da campanha deve ter no máximo 150 caracteres.');
  const parceiro = r.parceiro == null ? '' : String(r.parceiro).trim();
  if (!parceiro) throw erro(400, 'Informe a empresa parceira.');
  if (parceiro.length > 120) throw erro(400, 'O nome do parceiro deve ter no máximo 120 caracteres.');
  const tipo = r.tipo == null ? '' : String(r.tipo).trim();
  if (!tipo) throw erro(400, 'Informe o tipo da campanha.');
  if (tipo.length > 60) throw erro(400, 'O tipo da campanha deve ter no máximo 60 caracteres.');
  if (r.descricao != null && String(r.descricao).trim().length > 500) throw erro(400, 'A descrição deve ter no máximo 500 caracteres.');
  if (!dataValida(r.inicio)) throw erro(400, 'Data de início inválida.');
  const salva = db.inserir('campanhas', {
    usuarioId: uid, nome, parceiro, tipo, status: 'Planejamento', inicio: r.inicio,
    descricao: r.descricao == null || !String(r.descricao).trim() ? null : String(r.descricao).trim(),
    alcance: sorteio(30, 2001), conversao: Math.round((1 + Math.random() * 99) * 10) / 10, investimento: sorteio(50, 1601),
  });
  mov('CAMPANHA', `Criou a campanha "${salva.nome}" com ${salva.parceiro}`, usuario(uid));
  return resposta(201, campRes(salva));
});
rota('PATCH', '/api/campanhas/:id/status', (c) => {
  const x = db.buscar('campanhas', c.params.id);
  if (!x) throw erro(404, 'Campanha não encontrada.');
  const uid = num(c.corpo.usuarioId);
  exigirPremium(uid, RECURSO_CAMPANHA);
  if (uid !== x.usuarioId) throw erro(403, 'Esta campanha pertence a outro usuário.');
  const st = c.corpo.status;
  if (st !== 'Concluída' && st !== 'Cancelada') throw erro(400, 'Status inválido. Use Concluída ou Cancelada.');
  if (x.status === 'Concluída' || x.status === 'Cancelada') throw erro(409, `Esta campanha já foi ${x.status === 'Concluída' ? 'concluída.' : 'cancelada.'}`);
  x.status = st;
  db.gravar();
  mov('CAMPANHA', `${st === 'Concluída' ? 'Concluiu' : 'Cancelou'} a campanha "${x.nome}"`, usuario(uid));
  return campRes(x);
});
rota('DELETE', '/api/campanhas/:id', (c) => {
  const x = db.buscar('campanhas', c.params.id);
  if (!x) throw erro(404, 'Campanha não encontrada.');
  if (num(c.query.usuarioId) !== x.usuarioId) throw erro(403, 'Esta campanha pertence a outro usuário.');
  mov('CAMPANHA', `Excluiu a campanha "${x.nome}"`, usuario(x.usuarioId));
  db.remover('campanhas', x.id);
  return resposta(204);
});

// ---------- afiliados do MEI (Premium) ----------
const afRes = (p) => ({ id: p.id, nome: p.nomeAfiliado, email: p.emailAfiliado, nivel: p.nivel, codigoCupom: p.codigoCupom, taxaComissao: p.taxaComissao, totalVendas: p.totalVendas });
const RECURSO_AFILIADOS = 'A Gestão de Afiliados';

function gerarCupom(nome) {
  const primeiro = String(nome).trim().split(/\s+/)[0];
  let base = primeiro.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!base) base = 'afiliado';
  base = base.slice(0, 20);
  for (let i = 0; i < 20; i++) {
    const cupom = base + sorteio(100, 1000);
    if (!db.tabela('parcerias_afiliadas').some((p) => p.codigoCupom === cupom)) return cupom;
  }
  return base + sorteio(100000, 1000000);
}

rota('GET', '/api/afiliados', (c) => {
  const uid = c.usuarioIdParam();
  exigirPremium(uid, RECURSO_AFILIADOS);
  return db.filtrar('parcerias_afiliadas', (p) => p.usuarioId === uid).sort(cmpDesc).map(afRes);
});
rota('POST', '/api/afiliados', (c) => {
  const r = c.corpo;
  const uid = num(r.usuarioId);
  exigirPremium(uid, RECURSO_AFILIADOS);
  if (!r.nome || !String(r.nome).trim()) throw erro(400, 'Informe o nome do afiliado.');
  if (String(r.nome).trim().length > 100) throw erro(400, 'O nome do afiliado deve ter no máximo 100 caracteres.');
  const email = r.email == null ? '' : String(r.email).trim().toLowerCase();
  if (email.length > 225 || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) throw erro(400, 'Informe um e-mail válido para o afiliado.');
  const nivel = Object.keys(NIVEIS).find((n) => r.nivel != null && n.toLowerCase() === String(r.nivel).trim().toLowerCase());
  if (!nivel) throw erro(400, 'Nível inválido. Use Bronze, Prata, Ouro ou Diamante.');
  if (db.tabela('parcerias_afiliadas').some((p) => p.usuarioId === uid && String(p.emailAfiliado).toLowerCase() === email))
    throw erro(409, 'Já existe um afiliado cadastrado com este e-mail.');
  const salvo = db.inserir('parcerias_afiliadas', {
    usuarioId: uid, nomeAfiliado: String(r.nome).trim(), emailAfiliado: email, nivel, taxaComissao: NIVEIS[nivel], totalVendas: 0, codigoCupom: gerarCupom(r.nome),
  });
  return resposta(201, afRes(salvo));
});

// ---------- vitrine do MEI ----------
const prodRes = (p) => ({ id: p.id, nome: p.nome, descricao: p.descricao == null ? null : p.descricao, preco: p.preco });

rota('GET', '/api/produtos', (c) => {
  const uid = c.usuarioIdParam();
  return db.filtrar('produtos_vitrine', (p) => p.usuarioId === uid).sort(cmpDesc).map(prodRes);
});
rota('POST', '/api/produtos', (c) => {
  const r = c.corpo;
  const uid = num(r.usuarioId);
  if (uid == null) throw erro(400, 'Informe o usuário.');
  const dono = usuario(uid);
  if (!dono) throw erro(404, 'Usuário não encontrado.');
  if (!ehProfissional(dono)) throw erro(403, 'Só profissionais cadastram produtos.');
  if (!r.nome || !String(r.nome).trim()) throw erro(400, 'Informe o nome do produto.');
  if (String(r.nome).trim().length > 120) throw erro(400, 'O nome deve ter no máximo 120 caracteres.');
  if (r.descricao != null && String(r.descricao).trim().length > 300) throw erro(400, 'A descrição deve ter no máximo 300 caracteres.');
  const preco = r.preco === null || r.preco === undefined || r.preco === '' || typeof r.preco === 'boolean' ? NaN : Number(r.preco);
  if (!Number.isFinite(preco) || preco < 0 || preco >= 1000000) throw erro(400, 'Informe um preço válido.');
  const salvo = db.inserir('produtos_vitrine', {
    usuarioId: uid, nome: String(r.nome).trim(), descricao: r.descricao == null || !String(r.descricao).trim() ? null : String(r.descricao).trim(),
    preco: Math.round(preco * 100) / 100,
  });
  return resposta(201, prodRes(salvo));
});
rota('DELETE', '/api/produtos/:id', (c) => {
  const p = db.buscar('produtos_vitrine', c.params.id);
  if (!p) throw erro(404, 'Produto não encontrado.');
  if (num(c.query.usuarioId) !== p.usuarioId) throw erro(403, 'Este produto pertence a outro usuário.');
  db.tabela('links_afiliado').filter((l) => l.produtoId === p.id).forEach((l) => { l.produtoId = null; });
  db.remover('produtos_vitrine', p.id);
  return resposta(204);
});

// ============================================================================
// PORTAL DO CLIENTE
// ============================================================================
function clienteOu(id) {
  if (id == null) throw erro(400, 'Informe o cliente.');
  const u = usuario(id);
  if (!u) throw erro(404, 'Cliente não encontrado.');
  if (!ehCliente(u)) throw erro(403, 'Esta área é só para contas de cliente.');
  return u;
}
function meiOu(id) {
  if (id == null) throw erro(400, 'Escolha o profissional.');
  const u = usuario(id);
  if (!ehMei(u)) throw erro(404, 'Profissional não encontrado.');
  return u;
}
function statusExibido(r) {
  if (r.status === 'Cancelado') return 'Cancelado';
  const p = passou(r.data, r.hora);
  if (r.status === 'Confirmado') return p ? 'Concluído' : 'Confirmado';
  return p ? 'Expirado' : 'Pendente';
}
const linkConfirmacao = (r) => `${window.location.href.split(/[?#]/)[0]}?confirmar=${r.token}`;
function reservaRes(r) {
  const m = usuario(r.meiId);
  return { id: r.id, meiId: r.meiId, meiNome: m ? m.nome : '', data: r.data, hora: r.hora, servico: r.servico, status: statusExibido(r), link: linkConfirmacao(r) };
}
function esperaRes(e) {
  const m = usuario(e.meiId);
  return { id: e.id, meiId: e.meiId, meiNome: m ? m.nome : '', data: e.data, hora: e.hora == null ? null : e.hora, status: e.status };
}

function horariosDe(meiId, dataTxt) {
  const ocupadas = db.filtrar('reservas', (r) => r.meiId === meiId && r.data === dataTxt && r.status !== 'Cancelado');
  const agenda = db.filtrar('compromissos', (x) => x.usuarioId === meiId && x.data === dataTxt);
  const lista = [];
  for (let h = HORA_INICIO; h < HORA_FIM; h++) {
    const ini = padHora(h), fim = padHora(h + 1);
    const ocupado = ocupadas.some((r) => r.hora === ini) || agenda.some((x) => x.inicio < fim && x.fim > ini);
    lista.push({ hora: ini, livre: !ocupado && !passou(dataTxt, ini) });
  }
  return lista;
}

function liberarVaga(meiId, d, hora) {
  if (passou(d, hora)) return;
  const fila = db.filtrar('fila_espera', (e) => e.meiId === meiId && e.data === d && e.status === 'Aguardando').sort((a, b) => a.id - b.id);
  for (const e of fila) {
    if (e.hora == null || e.hora === hora) {
      const cli = usuario(e.clienteId), m = usuario(meiId);
      if (cli) aviso(cli, `Interllix: abriu uma vaga com ${m ? m.nome : 'o profissional'} em ${dataBr(d)} às ${hora}. Acesse o Interllix e reserve agora!`);
      e.status = 'Avisado';
      db.gravar();
      return;
    }
  }
}

function aoExcluirCompromisso(compromissoId) {
  const r = db.tabela('reservas').find((x) => x.compromissoId === compromissoId);
  if (!r || r.status === 'Cancelado') return;
  r.status = 'Cancelado';
  db.gravar();
  const cli = usuario(r.clienteId);
  mov('RESERVA', `O profissional cancelou o agendamento de ${cli ? cli.nome : 'cliente'} em ${dataBr(r.data)} às ${r.hora}`, usuario(r.meiId));
  liberarVaga(r.meiId, r.data, r.hora);
}

function reservaDoCliente(id, clienteId) {
  const r = db.buscar('reservas', id);
  if (!r) throw erro(404, 'Agendamento não encontrado.');
  if (clienteId == null || clienteId !== r.clienteId) throw erro(403, 'Este agendamento pertence a outro usuário.');
  return r;
}

function enviarConfirmacao(r) {
  const cli = usuario(r.clienteId);
  return !!(cli && cli.email); // e-mail/WhatsApp de mentira: sempre "enviado"
}

rota('GET', '/api/portal/meis', () =>
  db.tabela('usuarios').filter(ehMei).sort((a, b) => a.id - b.id).map((u) => ({ id: u.id, nome: u.nome })));

rota('GET', '/api/portal/horarios', (c) => {
  const meiId = num(c.query.meiId);
  meiOu(meiId);
  if (!dataValida(c.query.data)) throw erro(400, 'Data inválida.');
  return horariosDe(meiId, c.query.data);
});

rota('POST', '/api/portal/reservas', (c) => {
  const r = c.corpo;
  const cli = clienteOu(num(r.clienteId));
  const m = meiOu(num(r.meiId));
  if (!dataValida(r.data)) throw erro(400, 'Data inválida.');
  if (r.servico == null || !String(r.servico).trim()) throw erro(400, 'Informe o serviço desejado.');
  const servico = String(r.servico).trim();
  if (servico.length > 120) throw erro(400, 'O serviço deve ter no máximo 120 caracteres.');
  if (typeof r.hora !== 'string' || !/^\d{2}:00$/.test(r.hora)) throw erro(400, 'Escolha um horário.');
  if (!horariosDe(m.id, r.data).some((h) => h.hora === r.hora && h.livre))
    throw erro(409, 'Este horário não está mais disponível. Escolha outro ou entre na fila de espera.');
  const comp = db.inserir('compromissos', {
    usuarioId: m.id, titulo: `Reserva: ${servico}`, data: r.data, inicio: r.hora, fim: padHora(Number(r.hora.slice(0, 2)) + 1),
    local: 'A definir', participantes: `${cli.nome} · ${cli.telefone || ''}`, status: 'Pendente',
  });
  const res = db.inserir('reservas', {
    clienteId: cli.id, meiId: m.id, data: r.data, hora: r.hora, servico, status: 'Pendente',
    token: Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(''), compromissoId: comp.id, criadoEm: agora(),
  });
  mov('RESERVA', `Reservou ${servico} com ${m.nome} em ${dataBr(r.data)} às ${r.hora}`, cli);
  return resposta(201, { reserva: reservaRes(res), emailEnviado: enviarConfirmacao(res) });
});

rota('GET', '/api/portal/reservas', (c) => {
  const cid = num(c.query.clienteId);
  return db.filtrar('reservas', (r) => r.clienteId === cid)
    .sort((a, b) => (a.data === b.data ? (a.hora < b.hora ? 1 : a.hora > b.hora ? -1 : 0) : a.data < b.data ? 1 : -1)).map(reservaRes);
});

rota('POST', '/api/portal/reservas/confirmar', (c) => {
  const tk = c.corpo.token == null ? '' : String(c.corpo.token);
  const r = db.tabela('reservas').find((x) => x.token === tk);
  if (!r) throw erro(404, 'Link de confirmação inválido.');
  if (r.status === 'Cancelado') throw erro(409, 'Este agendamento foi cancelado.');
  if (passou(r.data, r.hora)) throw erro(409, 'Este horário já passou.');
  if (r.status !== 'Confirmado') {
    r.status = 'Confirmado';
    const comp = r.compromissoId != null ? db.buscar('compromissos', r.compromissoId) : null;
    if (comp) comp.status = 'Confirmado';
    db.gravar();
    const m = usuario(r.meiId);
    mov('RESERVA', `Confirmou o agendamento com ${m ? m.nome : 'o profissional'} em ${dataBr(r.data)} às ${r.hora}`, usuario(r.clienteId));
  }
  return reservaRes(r);
}, { publica: true });

rota('POST', '/api/portal/reservas/:id/cancelar', (c) => {
  const r = reservaDoCliente(c.params.id, num(c.corpo.clienteId));
  if (r.status === 'Cancelado') return reservaRes(r);
  if (passou(r.data, r.hora)) throw erro(409, 'Este horário já passou.');
  r.status = 'Cancelado';
  if (r.compromissoId != null) db.remover('compromissos', r.compromissoId);
  db.gravar();
  const m = usuario(r.meiId);
  mov('RESERVA', `Cancelou o agendamento com ${m ? m.nome : 'o profissional'} em ${dataBr(r.data)} às ${r.hora}`, usuario(r.clienteId));
  liberarVaga(r.meiId, r.data, r.hora);
  return reservaRes(r);
});

rota('POST', '/api/portal/reservas/:id/reenviar', (c) => {
  const r = reservaDoCliente(c.params.id, num(c.corpo.clienteId));
  return { reserva: reservaRes(r), emailEnviado: enviarConfirmacao(r) };
});

rota('GET', '/api/portal/espera', (c) => {
  const cid = num(c.query.clienteId);
  return db.filtrar('fila_espera', (e) => e.clienteId === cid).sort(cmpDesc).map(esperaRes);
});

rota('POST', '/api/portal/espera', (c) => {
  const r = c.corpo;
  const cli = clienteOu(num(r.clienteId));
  const m = meiOu(num(r.meiId));
  if (!dataValida(r.data)) throw erro(400, 'Data inválida.');
  if (r.data < hoje()) throw erro(400, 'Escolha uma data de hoje em diante.');
  const h = r.hora == null || String(r.hora).trim() === '' ? null : r.hora;
  const grade = horariosDe(m.id, r.data);
  if (h == null) {
    if (grade.some((x) => x.livre)) throw erro(409, 'Ainda há horários livres neste dia. Faça a reserva direto.');
  } else {
    if (!grade.some((x) => x.hora === h)) throw erro(400, 'Horário inválido.');
    if (grade.some((x) => x.hora === h && x.livre)) throw erro(409, 'Este horário está livre. Faça a reserva direto.');
  }
  if (db.tabela('fila_espera').some((e) => e.clienteId === cli.id && e.status === 'Aguardando' && e.meiId === m.id && e.data === r.data && (e.hora ?? null) === h))
    throw erro(409, 'Você já está nesta fila de espera.');
  const e = db.inserir('fila_espera', { clienteId: cli.id, meiId: m.id, data: r.data, hora: h, status: 'Aguardando', criadoEm: agora() });
  mov('RESERVA', `Entrou na fila de espera de ${m.nome} para ${dataBr(r.data)}${h == null ? '' : ' às ' + h}`, cli);
  return resposta(201, esperaRes(e));
});

rota('DELETE', '/api/portal/espera/:id', (c) => {
  const e = db.buscar('fila_espera', c.params.id);
  if (!e) throw erro(404, 'Item da fila não encontrado.');
  const cid = num(c.query.clienteId);
  if (cid == null || cid !== e.clienteId) throw erro(403, 'Este item pertence a outro usuário.');
  db.remover('fila_espera', e.id);
  return resposta(204);
});

rota('GET', '/api/portal/vitrine', (c) => {
  const meiId = num(c.query.meiId);
  return db.filtrar('produtos_vitrine', (p) => meiId == null || p.usuarioId === meiId).sort(cmpDesc).map((p) => {
    const m = usuario(p.usuarioId);
    return { id: p.id, meiId: p.usuarioId, meiNome: m ? m.nome : '', nome: p.nome, descricao: p.descricao == null ? null : p.descricao, preco: p.preco };
  });
});

rota('GET', '/api/portal/avisos', (c) => {
  const cid = num(c.query.clienteId);
  return db.filtrar('notificacoes', (n) => n.usuarioId === cid).sort(cmpDesc)
    .map((n) => ({ id: n.id, canal: n.canal, telefone: n.telefone == null ? null : n.telefone, texto: n.texto, criadoEm: n.criadoEm }));
});

rota('GET', '/api/portal/perfil', (c) => {
  const cid = num(c.query.clienteId);
  clienteOu(cid);
  const todas = db.filtrar('reservas', (r) => r.clienteId === cid && r.status !== 'Cancelado');
  const realizadas = todas.filter((r) => statusExibido(r) === 'Concluído').sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  const proximos = todas.filter((r) => !passou(r.data, r.hora)).length;
  const ultima = realizadas.length ? realizadas[realizadas.length - 1].data : null;
  const porMei = {};
  realizadas.forEach((r) => { const m = usuario(r.meiId); const n = m ? m.nome : ''; porMei[n] = (porMei[n] || 0) + 1; });
  const fav = Object.entries(porMei).sort((a, b) => b[1] - a[1])[0];
  const porServ = {};
  todas.forEach((r) => { const s = r.servico.trim(); porServ[s] = (porServ[s] || 0) + 1; });
  const servicos = Object.entries(porServ).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, total]) => ({ nome, total }));
  let frequencia = null;
  if (realizadas.length >= 2) {
    const d0 = new Date(`${realizadas[0].data}T00:00:00`), d1 = new Date(`${ultima}T00:00:00`);
    const dif = Math.round((d1 - d0) / 86400000);
    frequencia = `A cada ${Math.max(1, Math.floor(dif / (realizadas.length - 1)))} dias, em média`;
  }
  const n = realizadas.length;
  const nivel = n >= 5 ? 'Cliente fiel' : n >= 2 ? 'Cliente frequente' : 'Cliente novo';
  return { nivel, total: todas.length, realizados: n, proximos, ultimaVisita: ultima, meiFavorito: fav ? fav[0] : null, frequencia, servicos };
});

// ============================================================================
// DADOS DE EXEMPLO
// ============================================================================
semear(() => {
  const criadoEm = agora();
  const tel = (id) => (usuario(id) || {}).telefone || '';
  const comp = (uid, n, ini, fim, titulo, local, part, status = 'Confirmado') =>
    db.inserir('compromissos', { usuarioId: uid, titulo, data: dias(n), inicio: ini, fim, local, participantes: part, status });

  // ---- agenda do Studio Bela ----
  const SB = ID.MEI_PREMIUM;
  const agendaSB = [
    [-20, '09:00', '10:30', 'Corte e escova', 'Studio Bela - Cadeira 1', 'Mariana Souza'],
    [-19, '14:00', '15:00', 'Manicure e pedicure', 'Studio Bela - Bancada', 'Fernanda Lopes'],
    [-17, '10:00', '12:00', 'Coloração e mechas', 'Studio Bela - Cadeira 2', 'Patrícia Gomes'],
    [-15, '15:00', '16:00', 'Limpeza de pele', 'Studio Bela - Sala de estética', 'Juliana Prado'],
    [-13, '09:00', '10:00', 'Design de sobrancelhas', 'Studio Bela - Sala de estética', 'Renata Dias'],
    [-11, '16:00', '17:30', 'Hidratação profunda', 'Studio Bela - Cadeira 1', 'Camila Torres'],
    [-9, '11:00', '12:00', 'Massagem relaxante', 'Studio Bela - Sala de massagem', 'Luciana Matos'],
    [-7, '13:00', '14:30', 'Escova progressiva', 'Studio Bela - Cadeira 2', 'Débora Nunes'],
    [-5, '09:00', '10:00', 'Manicure em gel', 'Studio Bela - Bancada', 'Aline Ribeiro'],
    [-3, '14:00', '15:30', 'Corte e escova', 'Studio Bela - Cadeira 1', 'Sandra Vieira'],
    [-2, '10:00', '11:00', 'Depilação a laser', 'Studio Bela - Sala de estética', 'Bianca Freitas'],
    [-1, '15:00', '16:00', 'Reunião com fornecedor de cosméticos', 'Studio Bela - Recepção', 'Representante Cosmética Viva', 'Pendente'],
    [0, '08:00', '09:00', 'Design de sobrancelhas', 'Studio Bela - Sala de estética', 'Larissa Campos'],
    [0, '10:00', '11:30', 'Coloração', 'Studio Bela - Cadeira 2', 'Mônica Barros'],
    [0, '15:00', '16:00', 'Manicure e pedicure', 'Studio Bela - Bancada', 'Tatiane Rocha', 'Pendente'],
    [1, '09:00', '10:00', 'Limpeza de pele', 'Studio Bela - Sala de estética', 'Vanessa Cardoso'],
    [1, '13:00', '14:00', 'Massagem modeladora', 'Studio Bela - Sala de massagem', 'Cláudia Pires'],
    [2, '10:00', '11:30', 'Corte e escova', 'Studio Bela - Cadeira 1', 'Priscila Moura'],
    [2, '14:00', '15:00', 'Hidratação e finalização', 'Studio Bela - Cadeira 2', 'Elaine Santos'],
    [3, '11:00', '12:00', 'Manicure em gel', 'Studio Bela - Bancada', 'Gabriela Leite', 'Pendente'],
    [4, '09:00', '11:00', 'Mechas e tonalização', 'Studio Bela - Cadeira 2', 'Rosana Almeida'],
    [5, '16:00', '17:00', 'Design de sobrancelhas', 'Studio Bela - Sala de estética', 'Simone Farias'],
    [7, '09:30', '10:30', 'Alinhamento de campanha com influenciadora', 'Studio Bela - Recepção', 'Julia Mendes'],
    [8, '14:00', '15:30', 'Escova progressiva', 'Studio Bela - Cadeira 1', 'Adriana Melo', 'Pendente'],
    [10, '10:00', '11:00', 'Limpeza de pele', 'Studio Bela - Sala de estética', 'Kelly Andrade'],
    [12, '15:00', '16:00', 'Massagem relaxante', 'Studio Bela - Sala de massagem', 'Helena Prado'],
    [14, '09:00', '10:30', 'Corte e escova', 'Studio Bela - Cadeira 1', 'Isabela Cruz'],
  ];
  agendaSB.forEach(([n, i, f, t, l, p, s]) => comp(SB, n, i, f, t, l, p, s));

  // ---- agendas dos outros MEIs ----
  const BZ = ID.MEI_GRATIS;
  [[-6, '09:00', '10:00', 'Corte masculino', 'Barbearia do Zé', 'Roberto Alves'],
    [-3, '10:00', '11:00', 'Barba completa', 'Barbearia do Zé', 'Marcos Vinícius'],
    [0, '14:00', '15:00', 'Corte e barba', 'Barbearia do Zé', 'Eduardo Lima'],
    [1, '10:00', '11:00', 'Corte degradê', 'Barbearia do Zé', 'Thiago Souza'],
    [2, '16:00', '17:00', 'Barba e sobrancelha', 'Barbearia do Zé', 'Gustavo Reis'],
    [6, '09:00', '10:00', 'Corte masculino', 'Barbearia do Zé', 'Henrique Dias', 'Pendente'],
  ].forEach(([n, i, f, t, l, p, s]) => comp(BZ, n, i, f, t, l, p, s));
  [[-4, '10:00', '12:00', 'Encomenda: bolo de aniversário 3 andares', 'Doce Sabor - Ateliê', 'Sra. Márcia'],
    [1, '08:00', '10:00', 'Produção de 200 brigadeiros gourmet', 'Doce Sabor - Ateliê', 'Evento corporativo'],
    [3, '14:00', '15:00', 'Degustação de bolo de casamento', 'Doce Sabor - Ateliê', 'Noivos Paula e Diego'],
  ].forEach(([n, i, f, t, l, p, s]) => comp(ID.MEI_DOCES, n, i, f, t, l, p, s));
  [[-2, '09:00', '10:30', 'Banho e tosa - Golden Retriever', 'PetCare - Banho', 'Tutor: Fábio'],
    [0, '11:00', '12:00', 'Banho - Shih-tzu', 'PetCare - Banho', 'Tutora: Helena'],
    [2, '15:00', '16:30', 'Tosa higiênica e hidratação', 'PetCare - Tosa', 'Tutor: Leandro'],
  ].forEach(([n, i, f, t, l, p, s]) => comp(ID.MEI_PET, n, i, f, t, l, p, s));

  // ---- reservas do portal (cada uma futura com seu compromisso, como no backend) ----
  let seqTk = 0;
  const reserva = (cli, mei, n, hora, servico, status, comCompromisso = true) => {
    let compromissoId = null;
    if (comCompromisso && status !== 'Cancelado') {
      const fim = padHora(Number(hora.slice(0, 2)) + 1);
      compromissoId = comp(mei, n, hora, fim, `Reserva: ${servico}`, 'A definir', `${(usuario(cli) || {}).nome} · ${tel(cli)}`, status === 'Confirmado' ? 'Confirmado' : 'Pendente').id;
    }
    seqTk += 1;
    return db.inserir('reservas', {
      clienteId: cli, meiId: mei, data: dias(n), hora, servico, status,
      token: `demo${String(seqTk).padStart(2, '0')}a1b2c3d4e5f60718293a4b5c6d7e8f90`.slice(0, 32), compromissoId, criadoEm: diasHora(n - 5, '10:00'),
    });
  };
  // Ana: histórico no Studio Bela (cliente frequente) + próximos
  reserva(ID.CLIENTE_ANA, SB, -42, '10:00', 'Corte e escova', 'Confirmado', false);
  reserva(ID.CLIENTE_ANA, SB, -28, '15:00', 'Manicure em gel', 'Confirmado', false);
  reserva(ID.CLIENTE_ANA, SB, -16, '16:00', 'Hidratação profunda', 'Confirmado', false);
  reserva(ID.CLIENTE_ANA, SB, -8, '09:00', 'Corte e escova', 'Confirmado', false);
  reserva(ID.CLIENTE_ANA, SB, -5, '11:00', 'Massagem relaxante', 'Cancelado');
  reserva(ID.CLIENTE_ANA, SB, 4, '14:00', 'Manicure e pedicure', 'Confirmado');
  reserva(ID.CLIENTE_ANA, SB, 9, '11:00', 'Design de sobrancelhas', 'Pendente');
  reserva(ID.CLIENTE_ANA, ID.MEI_PET, -12, '14:00', 'Banho e tosa - Thor', 'Confirmado', false);
  // Carlos
  reserva(ID.CLIENTE_CARLOS, BZ, -21, '11:00', 'Corte masculino', 'Confirmado', false);
  reserva(ID.CLIENTE_CARLOS, BZ, -7, '15:00', 'Corte e barba', 'Confirmado', false);
  reserva(ID.CLIENTE_CARLOS, BZ, 5, '11:00', 'Corte e barba', 'Pendente');
  reserva(ID.CLIENTE_CARLOS, ID.MEI_PET, 3, '10:00', 'Banho - Rex', 'Confirmado');
  reserva(ID.CLIENTE_CARLOS, ID.MEI_DOCES, -3, '16:00', 'Retirada de encomenda: torta de limão', 'Confirmado', false);

  // ---- fila de espera (horários escolhidos já estão ocupados na agenda) ----
  const fila = (cli, mei, n, hora, status) => db.inserir('fila_espera', { clienteId: cli, meiId: mei, data: dias(n), hora, status, criadoEm: diasHora(-1, '18:20') });
  fila(ID.CLIENTE_ANA, SB, 2, '14:00', 'Aguardando');
  fila(ID.CLIENTE_ANA, SB, 1, '09:00', 'Avisado');
  fila(ID.CLIENTE_CARLOS, BZ, 1, '10:00', 'Aguardando');
  fila(ID.CLIENTE_CARLOS, SB, 0, '10:00', 'Aguardando');

  // ---- avisos (notificações) ----
  const av = (cli, canal, texto, quando) => db.inserir('notificacoes', { usuarioId: cli, canal, telefone: tel(cli) || null, texto, criadoEm: quando });
  av(ID.CLIENTE_ANA, 'WhatsApp', `Interllix: abriu uma vaga com Studio Bela em ${dataBr(dias(1))} às 09:00. Acesse o Interllix e reserve agora!`, diasHora(-1, '09:42'));
  av(ID.CLIENTE_ANA, 'WhatsApp', `Olá, Ana! Confirme seu agendamento de "Manicure e pedicure" com Studio Bela em ${dataBrAno(dias(4))} às 14:00.`, diasHora(-3, '16:05'));
  av(ID.CLIENTE_ANA, 'SMS', 'Interllix: seu agendamento com Studio Bela foi cancelado conforme solicitado.', diasHora(-5, '08:30'));
  av(ID.CLIENTE_CARLOS, 'WhatsApp', `Olá, Carlos! Seu agendamento de "Banho - Rex" com PetCare Banho & Tosa em ${dataBrAno(dias(3))} às 10:00 está confirmado.`, diasHora(-2, '11:15'));

  // ---- produtos / serviços da vitrine ----
  const prod = (uid, nome, descricao, preco) => db.inserir('produtos_vitrine', { usuarioId: uid, nome, descricao, preco });
  [['Corte e escova', 'Corte personalizado com lavagem, escova modeladora e finalização.', 120],
    ['Coloração completa', 'Coloração com produtos sem amônia, inclui hidratação pós-química.', 280],
    ['Mechas e luzes', 'Técnica de mechas com tonalização para um loiro natural e luminoso.', 450],
    ['Manicure e pedicure', 'Cutilagem, esmaltação em gel e hidratação das mãos e dos pés.', 90],
    ['Limpeza de pele profunda', 'Higienização, extração, máscara calmante e proteção solar.', 150],
    ['Massagem relaxante 60 min', 'Massagem corporal com óleos essenciais para aliviar o estresse.', 180],
    ['Kit Cuidados em Casa', 'Shampoo, condicionador e máscara de hidratação para manter o brilho.', 139.9],
    ['Design de sobrancelhas com henna', 'Design personalizado com henna para preencher falhas.', 65],
  ].forEach((p) => prod(SB, ...p));
  [['Corte masculino', 'Corte na tesoura ou máquina, com acabamento na navalha.', 40],
    ['Barba completa', 'Barba com toalha quente, óleo e finalização.', 35]].forEach((p) => prod(BZ, ...p));
  [['Bolo de pote (unidade)', 'Camadas de bolo e recheio cremoso: brigadeiro, ninho com morango ou limão.', 12],
    ['Caixa com 12 brigadeiros gourmet', 'Sabores sortidos: tradicional, beijinho, café e pistache.', 54],
    ['Bolo de aniversário 1,5 kg', 'Bolo decorado sob encomenda, com recheio à sua escolha.', 160],
    ['Torta de limão inteira', 'Massa crocante, creme de limão siciliano e merengue maçaricado.', 85],
    ['Kit festa 50 doces', 'Brigadeiros, cajuzinhos e olhos de sogra para festas.', 140]].forEach((p) => prod(ID.MEI_DOCES, ...p));
  [['Banho - porte pequeno', 'Banho com shampoo hipoalergênico, secagem e perfume.', 50],
    ['Banho e tosa - porte médio', 'Banho completo com tosa higiênica ou na tesoura.', 90],
    ['Banho e tosa - porte grande', 'Banho completo e tosa para cães de porte grande.', 130],
    ['Hidratação de pelos', 'Máscara de hidratação profunda para pelos ressecados.', 45],
    ['Corte de unhas e limpeza de ouvidos', 'Cuidados de higiene rápidos, sem agendamento de banho.', 30]].forEach((p) => prod(ID.MEI_PET, ...p));

  // ---- templates de proposta do Studio Bela ----
  const tpl = (nome, categoria, descricao, tags, cor, conteudo) =>
    db.inserir('templates_propostas', { usuarioId: SB, nome, categoria, descricao, conteudo, tags: tags.join(','), cor, criadoEm });
  tpl('Parceria com influenciadora local', 'Influencer Marketing', 'Proposta de permuta com divulgação em redes sociais.', ['Instagram', 'Permuta'], 'linear-gradient(135deg, #ec4899, #db2777)',
    'Olá, [Nome]!\n\nSou do Studio Bela e acompanho o seu conteúdo. Gostaríamos de convidar você para uma parceria: oferecemos um pacote de serviços (corte, hidratação e escova) em troca de 3 stories e 1 reels sobre a experiência.\n\nPodemos conversar sobre datas e entregas?\n\nAbraços,\nStudio Bela');
  tpl('Co-marketing com loja de cosméticos', 'Co-marketing', 'Ação conjunta de divulgação com cupom compartilhado.', ['Cosméticos', 'Cupom'], 'linear-gradient(135deg, #a855f7, #9333ea)',
    'Prezados,\n\nO Studio Bela propõe uma campanha conjunta: nossos clientes recebem 10% de desconto na loja de vocês e, em contrapartida, indicamos seus produtos durante os atendimentos.\n\nVigência: 30 dias. Podemos marcar uma conversa rápida?\n\nAtenciosamente,\nStudio Bela');
  tpl('Pacote corporativo de bem-estar', 'B2B', 'Atendimentos mensais para equipes de empresas.', ['Empresas', 'Bem-estar'], 'linear-gradient(135deg, #3b82f6, #2563eb)',
    'Prezado(a) [Nome],\n\nApresentamos o Pacote Corporativo de Bem-estar do Studio Bela: sessões de massagem relaxante e cuidados pessoais para colaboradores, com horários reservados e valor especial para grupos acima de 8 pessoas.\n\nPosso enviar a tabela de valores?\n\nStudio Bela');
  tpl('Programa de afiliados', 'Afiliados', 'Convite para divulgar o Studio Bela e ganhar comissão.', ['Afiliados', 'Comissão'], 'linear-gradient(135deg, #06b6d4, #0891b2)',
    'Olá, [Nome]!\n\nQueremos você como afiliado(a) do Studio Bela. Você recebe um cupom exclusivo e ganha comissão em cada venda realizada com o seu código, com pagamento mensal.\n\nQuer saber mais sobre os níveis Bronze, Prata, Ouro e Diamante?\n\nEquipe Studio Bela');

  // ---- campanhas de co-marketing do Studio Bela ----
  const camp = (nome, parceiro, tipo, status, n, descricao, alcance, conversao, investimento) =>
    db.inserir('campanhas', { usuarioId: SB, nome, parceiro, tipo, status, inicio: dias(n), descricao, alcance, conversao, investimento });
  camp('Verão Radiante', 'Cosmética Viva', 'E-mail Marketing', 'Ativa', -12, 'Cupom de 10% em produtos capilares para clientes do salão, com divulgação em newsletter conjunta.', 1840, 18.5, 620);
  camp('Dia da Noiva em Dobro', 'Ateliê Flor de Lis', 'Webinar', 'Planejamento', 9, 'Webinar sobre preparação de noivas, com sorteio de um pacote de beleza e um arranjo floral.', 420, 6.2, 350);
  camp('Beleza & Sabor', 'Doce Sabor Confeitaria', 'Landing Page', 'Concluída', -45, 'Página conjunta: ao agendar um serviço, a cliente ganha uma caixa de brigadeiros.', 1250, 31.4, 480);

  // ---- parcerias de afiliado do Studio Bela ----
  const af = (nome, email, nivel, total, cupom) =>
    db.inserir('parcerias_afiliadas', { usuarioId: SB, nomeAfiliado: nome, emailAfiliado: email, nivel, taxaComissao: NIVEIS[nivel], totalVendas: total, codigoCupom: cupom });
  af('Beatriz Nunes', 'beatriz.nunes@exemplo.com', 'Diamante', 18740.9, 'beatriz512');
  af('Camila Rocha', 'camila.rocha@exemplo.com', 'Ouro', 6850.4, 'camila482');
  af('Lucas Ferreira', 'lucas.ferreira@exemplo.com', 'Prata', 2310, 'lucas731');
  af('Rafael Costa', 'afiliado@interllix.demo', 'Bronze', 480, 'rafael204');
});
