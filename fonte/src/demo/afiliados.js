// ============================================================================
// API simulada: PLATAFORMA DO AFILIADO (links, funil, comissões, co-marketing), páginas públicas de referência (/api/ref/...)
// e o lado do MEI das vendas por afiliados (/api/vendas-afiliados).
//
// TABELAS QUE ESTE MÓDULO É DONO (nome = @Table do backend)
//   links_afiliado      { id, afiliadoId, meiId, meiNome (cópia), produtoId|null, produtoNome, produtoDescricao|null, produtoPreco,
//                         codigo (8 chars), cliques, criadoEm:'YYYY-MM-DDTHH:mm:ss', resolver?:boolean (interno: seed ainda sem produtoId) }
//   vendas_afiliado     { id, linkId, afiliadoId, meiId, produtoNome, valor, percentual, comissao, taxaPlataformaPct, taxaPlataforma,
//                         status:'A pagar'|'Paga', compradorNome, compradorTelefone (só dígitos), compradorEmail|null, criadoEm, pagaEm|null }
//   campanhas_afiliado  { id, afiliadoId, linkId, nome, assunto, mensagem, destinatarios, enviados, falhas, erro|null, criadoEm }
//
// LEITURA DEFENSIVA (donos: outros módulos): 'usuarios', 'produtos_vitrine' {id, usuarioId, nome, descricao, preco},
//   'clientes' {usuarioId, emailClientes} (base do parceiro), 'configuracoes' {chave:'take_rate_pct', valor}.
// ESCRITA DEFENSIVA: 'movimentacoes' (log de atividades).
//
// Observações:
// - A comissão fica na linha da venda; a taxa vem do nível do afiliado (Bronze 5%, Prata 7,5%, Ouro 10%, Diamante 12,5%) pelo volume vendido.
// - Seed autossuficiente: os links guardam cópia de nome/preço do produto e só ligam ao produtoId (produtos_vitrine) de forma
//   preguiçosa (por dono + nome), então a ordem dos seeds entre módulos não importa.
// - O seed promove Doce Sabor e PetCare a Premium (só Premium pode ter produtos divulgados por afiliados no backend);
//   para desligar, ponha PROMOVER_PARCEIROS = false.
// - Co-marketing: sem e-mail real; todo destinatário válido conta como enviado.
// ============================================================================
import { semear, db, rota, erro, resposta, dias, diasHora, agora } from './nucleo.js';
import { ID } from './usuarios-seed.js';

const PROMOVER_PARCEIROS = true;
const MAX_DESTINATARIOS = 40;
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NIVEIS = [['Bronze', 5, 0], ['Prata', 7.5, 1000], ['Ouro', 10, 5000], ['Diamante', 12.5, 15000]];

// ---------- utilidades ----------
const usuario = (id) => db.buscar('usuarios', id);
const arred2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
const soma = (lista, f) => arred2(lista.reduce((s, x) => s + Number(f(x) || 0), 0));
const pct = (parte, total) => (total === 0 ? 0 : Math.round((parte * 1000) / total) / 10);
const comissaoDe = (valor, percentual) => Math.round(valor * percentual + 1e-7) / 100;
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const vazioStr = (s) => s == null || String(s).trim() === '';

function mov(descricao, u) {
  try {
    db.inserir('movimentacoes', { tipo: 'AFILIADO', descricao, usuarioId: u ? u.id : null, usuarioNome: u ? u.nome : null, usuarioEmail: u ? u.email : null, criadoEm: agora() });
  } catch { /* log é opcional */ }
}

function nivelDe(volume) {
  let atual = 0;
  NIVEIS.forEach((n, i) => { if (volume >= n[2]) atual = i; });
  return atual;
}
const volumeDe = (afiliadoId) => soma(db.filtrar('vendas_afiliado', (v) => v.afiliadoId === afiliadoId), (v) => v.valor);
const taxaDe = (afiliadoId) => NIVEIS[nivelDe(volumeDe(afiliadoId))][1];

function takeRate() {
  const c = db.tabela('configuracoes').find((x) => x.chave === 'take_rate_pct');
  const v = c ? Number(c.valor) : 0;
  return Number.isFinite(v) ? v : 0;
}

function linkPublico(l) {
  let base = '/';
  try {
    const loc = window.location;
    base = loc.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  } catch { /* fora do navegador */ }
  return `${base}?ref=${l.codigo}`;
}

// ---------- produtos (leitura defensiva) ----------
function resolverProdutos() {
  const pend = db.tabela('links_afiliado').filter((l) => l.resolver && l.produtoId == null);
  if (!pend.length) return;
  const prods = db.tabela('produtos_vitrine');
  let mudou = false;
  pend.forEach((l) => {
    const p = prods.find((x) => x.usuarioId === l.meiId && x.nome === l.produtoNome);
    if (p) { l.produtoId = p.id; l.resolver = false; mudou = true; }
  });
  if (mudou) db.gravar();
}
const todosLinks = () => { resolverProdutos(); return db.tabela('links_afiliado'); };
const produtoDe = (l) => (l.produtoId == null ? null : db.buscar('produtos_vitrine', l.produtoId));

/** O produto só pode ser divulgado se o dono for um MEI Premium (a Gestão de Afiliados é Premium). */
function divulgavel(p) {
  const d = p ? usuario(p.usuarioId) : null;
  return !!d && !['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(d.perfil) && !d.admin && d.plano === 'PREMIUM';
}
const nomeMei = (id, copia) => { const u = usuario(id); return u ? u.nome : copia || ''; };

// ---------- validações de quem chama ----------
function exigirAfiliado(id) {
  if (id == null || Number.isNaN(id)) throw erro(400, 'Informe o afiliado.');
  const u = usuario(id);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (u.perfil !== 'AFILIADO') throw erro(403, 'Esta área é só para contas de afiliado.');
  return u;
}
function doAfiliado(linkId, afiliadoId) {
  exigirAfiliado(afiliadoId);
  resolverProdutos();
  const l = linkId == null ? null : db.buscar('links_afiliado', linkId);
  if (!l) throw erro(404, 'Link não encontrado.');
  if (l.afiliadoId !== afiliadoId) throw erro(403, 'Este link pertence a outro afiliado.');
  return l;
}
function linkAtivo(codigo) {
  const cod = String(codigo == null ? '' : codigo).trim().toUpperCase();
  const l = todosLinks().find((x) => x.codigo === cod);
  if (!l) throw erro(404, 'Link não encontrado.');
  const p = produtoDe(l);
  if (!p || !divulgavel(p)) throw erro(410, 'Esta oferta não está mais disponível.');
  return { l, p };
}
function novoCodigo() {
  for (;;) {
    let s = '';
    for (let i = 0; i < 8; i++) s += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
    if (!db.tabela('links_afiliado').some((l) => l.codigo === s)) return s;
  }
}

// ---------- respostas ----------
function linkRes(l, vs) {
  const p = produtoDe(l);
  return {
    id: l.id, codigo: l.codigo, link: linkPublico(l), produtoNome: l.produtoNome, meiNome: nomeMei(l.meiId, l.meiNome),
    preco: p ? p.preco : null, cliques: l.cliques, vendas: vs.length, conversao: pct(vs.length, l.cliques),
    faturamento: soma(vs, (v) => v.valor), comissao: soma(vs, (v) => v.comissao), ativo: !!p && divulgavel(p), criadoEm: l.criadoEm,
  };
}
const vendasDoAfiliado = (afId) => db.filtrar('vendas_afiliado', (v) => v.afiliadoId === afId).sort((a, b) => b.id - a.id);
const porIdDesc = (a, b) => b.id - a.id;

// ============================================================================
// PLATAFORMA DO AFILIADO
// ============================================================================
rota('GET', '/api/afiliado-portal/ofertas', (c) => {
  const afId = num(c.query.afiliadoId);
  exigirAfiliado(afId);
  const taxa = taxaDe(afId);
  const meus = new Map();
  todosLinks().filter((l) => l.afiliadoId === afId && l.produtoId != null).sort(porIdDesc).forEach((l) => { if (!meus.has(l.produtoId)) meus.set(l.produtoId, l); });
  return db.tabela('produtos_vitrine').filter(divulgavel).sort(porIdDesc).map((p) => {
    const l = meus.get(p.id);
    return {
      produtoId: p.id, nome: p.nome, descricao: p.descricao == null ? null : p.descricao, preco: p.preco, meiId: p.usuarioId, meiNome: nomeMei(p.usuarioId),
      comissaoPct: taxa, comissaoEstimada: comissaoDe(p.preco, taxa), linkCodigo: l ? l.codigo : null, link: l ? linkPublico(l) : null,
    };
  });
});

rota('POST', '/api/afiliado-portal/links', (c) => {
  const afId = num(c.corpo.afiliadoId);
  const produtoId = num(c.corpo.produtoId);
  const af = exigirAfiliado(afId);
  if (produtoId == null) throw erro(400, 'Escolha o produto.');
  const p = db.buscar('produtos_vitrine', produtoId);
  if (!p) throw erro(404, 'Produto não encontrado.');
  if (!divulgavel(p)) throw erro(409, 'Este produto não está disponível para afiliados.');
  const existente = todosLinks().find((l) => l.afiliadoId === afId && l.produtoId === produtoId);
  if (existente) return linkRes(existente, []);
  const mei = usuario(p.usuarioId);
  const l = db.inserir('links_afiliado', {
    afiliadoId: afId, meiId: p.usuarioId, meiNome: mei ? mei.nome : '', produtoId: p.id, produtoNome: p.nome,
    produtoDescricao: p.descricao == null ? null : p.descricao, produtoPreco: p.preco, codigo: novoCodigo(), cliques: 0, criadoEm: agora(),
  });
  mov(`Gerou o link ${l.codigo} para "${p.nome}" de ${l.meiNome}`, af);
  return resposta(201, linkRes(l, []));
});

rota('GET', '/api/afiliado-portal/links', (c) => {
  const afId = num(c.query.afiliadoId);
  exigirAfiliado(afId);
  const vs = vendasDoAfiliado(afId);
  return todosLinks().filter((l) => l.afiliadoId === afId).sort(porIdDesc).map((l) => linkRes(l, vs.filter((v) => v.linkId === l.id)));
});

rota('DELETE', '/api/afiliado-portal/links/:id', (c) => {
  const l = doAfiliado(num(c.params.id), num(c.query.afiliadoId));
  if (db.tabela('vendas_afiliado').some((v) => v.linkId === l.id))
    throw erro(409, 'Este link já tem vendas e não pode ser excluído (elas guardam o histórico das suas comissões).');
  db.removerOnde('campanhas_afiliado', (x) => x.linkId === l.id);
  db.remover('links_afiliado', l.id);
  return resposta(204);
});

rota('GET', '/api/afiliado-portal/resumo', (c) => {
  const afId = num(c.query.afiliadoId);
  exigirAfiliado(afId);
  const ls = todosLinks().filter((l) => l.afiliadoId === afId);
  const vs = vendasDoAfiliado(afId);
  const cliques = ls.reduce((s, l) => s + l.cliques, 0);
  const fat = soma(vs, (v) => v.valor);
  const total = soma(vs, (v) => v.comissao);
  const paga = soma(vs.filter((v) => v.status === 'Paga'), (v) => v.comissao);
  const i = nivelDe(fat);
  const prox = NIVEIS[i + 1] || null;
  return {
    links: ls.length, cliques, vendas: vs.length, conversao: pct(vs.length, cliques), faturamento: fat, comissaoTotal: total,
    aPagar: arred2(total - paga), paga, nivel: NIVEIS[i][0], percentual: NIVEIS[i][1],
    proximoNivel: prox ? prox[0] : null, faltaParaProximo: prox ? arred2(Math.max(prox[2] - fat, 0)) : null,
  };
});

rota('GET', '/api/afiliado-portal/vendas', (c) => {
  const afId = num(c.query.afiliadoId);
  exigirAfiliado(afId);
  return vendasDoAfiliado(afId).map((v) => {
    const l = db.buscar('links_afiliado', v.linkId);
    return {
      id: v.id, data: v.criadoEm, produto: v.produtoNome, meiNome: nomeMei(v.meiId, l && l.meiNome), comprador: v.compradorNome, valor: v.valor,
      percentual: v.percentual, comissao: v.comissao, status: v.status, linkCodigo: l ? l.codigo : null,
    };
  });
});

// ---------- co-marketing ----------
const campRes = (k) => {
  const l = db.buscar('links_afiliado', k.linkId);
  return {
    id: k.id, nome: k.nome, assunto: k.assunto, parceiro: nomeMei(l ? l.meiId : k.meiId, l && l.meiNome), produto: l ? l.produtoNome : '',
    destinatarios: k.destinatarios, enviados: k.enviados, falhas: k.falhas, data: k.criadoEm, erro: k.erro == null ? null : k.erro,
  };
};

rota('GET', '/api/afiliado-portal/campanhas', (c) => {
  const afId = num(c.query.afiliadoId);
  exigirAfiliado(afId);
  return db.filtrar('campanhas_afiliado', (k) => k.afiliadoId === afId).sort(porIdDesc).map(campRes);
});

function extrairEmails(texto) {
  const set = new Set();
  if (texto != null) String(texto).split(/[\s,;]+/).forEach((t) => { const e = t.trim().toLowerCase(); if (EMAIL.test(e) && e.length <= 225) set.add(e); });
  return [...set];
}
/** E-mails dos clientes do MEI parceiro (a base do parceiro). */
function baseDoParceiro(meiId) {
  const set = new Set();
  db.tabela('clientes').filter((cl) => cl.usuarioId === meiId).forEach((cl) => {
    const e = String(cl.emailClientes ?? cl.email ?? '').trim().toLowerCase();
    if (EMAIL.test(e)) set.add(e);
  });
  return [...set];
}

rota('GET', '/api/afiliado-portal/campanhas/base', (c) => {
  const l = doAfiliado(num(c.query.linkId), num(c.query.afiliadoId));
  return { clientesDoParceiro: baseDoParceiro(l.meiId).length, limite: MAX_DESTINATARIOS };
});

rota('POST', '/api/afiliado-portal/campanhas', (c) => {
  const r = c.corpo;
  const afId = num(r.afiliadoId);
  const l = doAfiliado(num(r.linkId), afId);
  if (vazioStr(r.nome)) throw erro(400, 'Informe o nome da campanha.');
  if (String(r.nome).trim().length > 150) throw erro(400, 'O nome da campanha deve ter no máximo 150 caracteres.');
  if (vazioStr(r.assunto)) throw erro(400, 'Informe o assunto do e-mail.');
  if (String(r.assunto).trim().length > 200) throw erro(400, 'O assunto deve ter no máximo 200 caracteres.');
  if (vazioStr(r.mensagem)) throw erro(400, 'Escreva a mensagem do e-mail.');
  if (String(r.mensagem).trim().length > 2000) throw erro(400, 'A mensagem deve ter no máximo 2000 caracteres.');
  const p = produtoDe(l);
  if (!p || !divulgavel(p)) throw erro(409, 'Este link não está mais ativo; escolha outro para a campanha.');

  const base = new Set(extrairEmails(r.contatos));
  if (base.size > MAX_DESTINATARIOS) throw erro(400, `Cada disparo aceita no máximo ${MAX_DESTINATARIOS} e-mails (você informou ${base.size}).`);
  for (const e of baseDoParceiro(l.meiId)) { if (base.size >= MAX_DESTINATARIOS) break; base.add(e); }
  if (base.size === 0) throw erro(400, 'Não há contatos para o disparo: informe e-mails da sua base ou escolha um parceiro que tenha clientes com e-mail.');

  // Sem e-mail real na demonstração: todo destinatário válido conta como enviado. A campanha é sempre registrada.
  const k = db.inserir('campanhas_afiliado', {
    afiliadoId: afId, linkId: l.id, nome: String(r.nome).trim(), assunto: String(r.assunto).trim(), mensagem: String(r.mensagem).trim(),
    destinatarios: base.size, enviados: base.size, falhas: 0, erro: null, criadoEm: agora(),
  });
  mov(`Disparou a campanha "${k.nome}" com ${nomeMei(l.meiId, l.meiNome)} (${k.enviados} de ${k.destinatarios} e-mail(s) enviados)`, usuario(afId));
  return campRes(k);
});

// ============================================================================
// PÁGINAS PÚBLICAS DO LINK (/?ref=CODIGO)
// ============================================================================
rota('GET', '/api/ref/:codigo', (c) => {
  const { l, p } = linkAtivo(c.params.codigo);
  return {
    codigo: l.codigo, produto: p.nome, descricao: p.descricao == null ? null : p.descricao, preco: p.preco,
    meiNome: nomeMei(l.meiId, l.meiNome), afiliadoNome: nomeMei(l.afiliadoId),
  };
}, { publica: true });

rota('POST', '/api/ref/:codigo/clique', (c) => {
  const { l } = linkAtivo(c.params.codigo);
  l.cliques += 1;
  db.gravar();
  return resposta(204);
}, { publica: true });

rota('POST', '/api/ref/:codigo/comprar', (c) => {
  const { l, p } = linkAtivo(c.params.codigo);
  const nome = c.corpo.nome == null ? '' : String(c.corpo.nome).trim();
  const tel = c.corpo.telefone == null ? '' : String(c.corpo.telefone).replace(/\D/g, '');
  const mail = c.corpo.email == null ? '' : String(c.corpo.email).trim();
  if (!nome) throw erro(400, 'Informe o seu nome.');
  if (nome.length > 120) throw erro(400, 'O nome deve ter no máximo 120 caracteres.');
  if (tel.length < 10 || tel.length > 11) throw erro(400, 'Informe o telefone com DDD (10 ou 11 dígitos).');
  if (mail && (!EMAIL.test(mail) || mail.length > 225)) throw erro(400, 'E-mail inválido.');

  const valor = Number(p.preco);
  const percentual = taxaDe(l.afiliadoId);
  const take = takeRate();
  const v = db.inserir('vendas_afiliado', {
    linkId: l.id, afiliadoId: l.afiliadoId, meiId: l.meiId, produtoNome: p.nome, valor, percentual, comissao: comissaoDe(valor, percentual),
    taxaPlataformaPct: take, taxaPlataforma: comissaoDe(valor, take), status: 'A pagar', compradorNome: nome, compradorTelefone: tel,
    compradorEmail: mail || null, criadoEm: agora(), pagaEm: null,
  });
  mov(`Venda de "${v.produtoNome}" pelo link ${l.codigo} (comissão R$ ${v.comissao.toFixed(2)})`, usuario(l.afiliadoId));
  const meiNome = nomeMei(l.meiId, l.meiNome);
  return resposta(201, { mensagem: `Compra registrada! ${meiNome} entrará em contato pelo telefone informado.`, produto: v.produtoNome, valor: v.valor, meiNome });
}, { publica: true });

// ============================================================================
// LADO DO MEI: vendas por afiliados e pagamento de comissões
// ============================================================================
const vendaMei = (v) => {
  const a = usuario(v.afiliadoId);
  return {
    id: v.id, data: v.criadoEm, afiliado: a ? a.nome : '', produto: v.produtoNome, comprador: v.compradorNome, telefone: v.compradorTelefone,
    valor: v.valor, percentual: v.percentual, comissao: v.comissao, status: v.status,
    taxaPlataformaPct: v.taxaPlataformaPct == null ? null : v.taxaPlataformaPct, taxaPlataforma: v.taxaPlataforma == null ? null : v.taxaPlataforma,
  };
};

rota('GET', '/api/vendas-afiliados', (c) => {
  const meiId = num(c.query.meiId);
  if (meiId == null) throw erro(400, 'Informe o usuário.');
  return db.filtrar('vendas_afiliado', (v) => v.meiId === meiId).sort(porIdDesc).map(vendaMei);
});

rota('POST', '/api/vendas-afiliados/:id/pagar', (c) => {
  const v = db.buscar('vendas_afiliado', c.params.id);
  if (!v) throw erro(404, 'Venda não encontrada.');
  const meiId = num(c.corpo.meiId);
  if (meiId == null || meiId !== v.meiId) throw erro(403, 'Esta venda pertence a outro usuário.');
  if (v.status === 'Paga') throw erro(409, 'Esta comissão já foi marcada como paga.');
  v.status = 'Paga';
  v.pagaEm = agora();
  db.gravar();
  const a = usuario(v.afiliadoId);
  mov(`Pagou a comissão de R$ ${v.comissao.toFixed(2)} ao afiliado ${a ? a.nome : ''}`, usuario(v.meiId));
  return vendaMei(v);
});

// ============================================================================
// DADOS DE EXEMPLO (autossuficientes: não dependem de produtos_vitrine existir no momento do seed)
// ============================================================================
semear(() => {
  if (PROMOVER_PARCEIROS) [ID.MEI_DOCES, ID.MEI_PET].forEach((id) => { const u = usuario(id); if (u && u.plano !== 'PREMIUM') { u.plano = 'PREMIUM'; u.planoCiclo = 'MENSAL'; } });
  const AF = ID.AFILIADO;
  const nomeDe = (id, f) => { const u = usuario(id); return u ? u.nome : f; };
  const mk = (codigo, meiId, meiFallback, produtoNome, produtoDescricao, produtoPreco, cliques, criadoDias, hora) => db.inserir('links_afiliado', {
    afiliadoId: AF, meiId, meiNome: nomeDe(meiId, meiFallback), produtoId: null, produtoNome, produtoDescricao, produtoPreco, codigo, cliques,
    criadoEm: diasHora(criadoDias, hora), resolver: true,
  });
  const L = [
    mk('BELA4K9M', ID.MEI_PREMIUM, 'Studio Bela', 'Coloração completa', 'Coloração com produtos sem amônia, inclui hidratação pós-química.', 280, 142, -60, '10:15'),
    mk('KTBL3Z7P', ID.MEI_PREMIUM, 'Studio Bela', 'Kit Cuidados em Casa', 'Shampoo, condicionador e máscara de hidratação para manter o brilho.', 139.9, 71, -41, '15:40'),
    mk('PELE8QXN', ID.MEI_PREMIUM, 'Studio Bela', 'Limpeza de pele profunda', 'Higienização, extração, máscara calmante e proteção solar.', 150, 88, -55, '09:30'),
    mk('DCEG2R5T', ID.MEI_DOCES, 'Doce Sabor Confeitaria', 'Caixa com 12 brigadeiros gourmet', 'Sabores sortidos: tradicional, beijinho, café e pistache.', 54, 54, -54, '14:05'),
    mk('PETB6W4H', ID.MEI_PET, 'PetCare Banho & Tosa', 'Banho e tosa - porte médio', 'Banho completo com tosa higiênica ou na tesoura.', 90, 39, -37, '11:20'),
  ];
  // vendas em ordem cronológica (o percentual segue o nível do afiliado no momento: Bronze até R$ 1.000 de volume, depois Prata)
  const V = [
    [-58, '11:12', 0, 'Patrícia Nogueira', '71988112233', 'patricia.nogueira@email.com', true],
    [-52, '16:48', 3, 'Marcos Teixeira', '71987223344', null, true],
    [-49, '10:05', 2, 'Fernanda Alves', '71999334455', 'fe.alves@email.com', true],
    [-44, '14:30', 0, 'Juliana Prado', '71986445566', 'ju.prado@email.com', true],
    [-39, '09:55', 1, 'Camila Rocha', '71988556677', null, true],
    [-35, '17:20', 4, 'Roberto Dias', '7133445566', null, true],
    [-30, '13:10', 3, 'Larissa Moura', '71991667788', 'larissa.moura@email.com', true],
    [-26, '15:35', 0, 'Beatriz Campos', '71992778899', 'bia.campos@email.com', true],
    [-21, '10:40', 2, 'Aline Freitas', '71993889900', null, true],
    [-16, '12:25', 1, 'Daniela Souza', '71994990011', 'dani.souza@email.com', false],
    [-11, '18:02', 3, 'Thiago Barros', '71995001122', 'thiago.barros@email.com', false],
    [-7, '09:18', 0, 'Renata Lopes', '71996112233', 'renata.lopes@email.com', false],
    [-4, '16:07', 4, 'Gustavo Pires', '71997223344', null, false],
    [-2, '11:50', 2, 'Sabrina Costa', '71998334455', 'sabrina.costa@email.com', false],
  ];
  let volume = 0;
  V.forEach(([d, hora, i, comprador, tel, mail, paga]) => {
    const l = L[i];
    const pctNivel = NIVEIS[nivelDe(volume)][1];
    const valor = l.produtoPreco;
    volume += valor;
    db.inserir('vendas_afiliado', {
      linkId: l.id, afiliadoId: AF, meiId: l.meiId, produtoNome: l.produtoNome, valor, percentual: pctNivel, comissao: comissaoDe(valor, pctNivel),
      taxaPlataformaPct: 5, taxaPlataforma: comissaoDe(valor, 5), status: paga ? 'Paga' : 'A pagar', compradorNome: comprador, compradorTelefone: tel,
      compradorEmail: mail, criadoEm: diasHora(d, hora), pagaEm: paga ? diasHora(d + 4, '10:00') : null,
    });
  });
  db.inserir('campanhas_afiliado', {
    afiliadoId: AF, linkId: L[0].id, nome: 'Semana da Beleza com Studio Bela', assunto: 'Cabelo novo para o verão: coloração com 15% de brilho extra',
    mensagem: 'Olá! Preparamos uma condição especial de coloração completa no Studio Bela, com hidratação pós-química inclusa. Vagas limitadas, reserve pelo link.',
    destinatarios: 28, enviados: 28, falhas: 0, erro: null, criadoEm: diasHora(-20, '09:30'),
  });
  db.inserir('campanhas_afiliado', {
    afiliadoId: AF, linkId: L[3].id, nome: 'Presente doce para quem você ama', assunto: 'Brigadeiros gourmet da Doce Sabor: peça a sua caixa',
    mensagem: 'Que tal presentear com uma caixa de 12 brigadeiros gourmet artesanais? Sabores tradicional, beijinho, café e pistache. Peça pelo link e receba em casa.',
    destinatarios: 19, enviados: 18, falhas: 1, erro: 'Um endereço de e-mail foi recusado pelo provedor de envio.', criadoEm: diasHora(-9, '14:10'),
  });
});
