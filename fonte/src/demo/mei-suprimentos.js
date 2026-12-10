// ============================================================================
// MEI - SUPRIMENTOS: fornecedores (catálogo, matriz custo x qualidade), compras, estoque, reposição e cotação via WhatsApp.
//
// TABELAS QUE ESTE MÓDULO É DONO
//   fornecedores        { id, usuarioId, nome, cnpj, pix, telefone, avaliacao }
//   produtos_fornecedor { id, fornecedorId, nome, descricao, precoCusto }
//   compras             { id, usuarioId, fornecedorId|null, fornecedorNome, produto, quantidade, precoUnitario, data }
//   estoque_itens       { id, usuarioId, nome, quantidade, estoqueMinimo, qtdReposicao, custoUnitario|null, fornecedorId|null, atualizadoEm }
// Leitura defensiva: 'usuarios', 'configuracoes' ({chave, valor}: limite_estoque_gratuito).
// Escrita defensiva: 'movimentacoes' (histórico de atividades, como o MovimentacaoService do backend).
// ============================================================================
import { db, rota, erro, resposta, semear, dias, agora } from './nucleo.js';
import { ID } from './usuarios-seed.js';

const LIMITE_ESTOQUE_PADRAO = 10;

// ---------- helpers ----------
const digitos = (v) => (v == null ? '' : String(v).replace(/\D/g, ''));
const num2 = (v) => Math.round(Number(v) * 100) / 100;
const ehNumero = (v) => v != null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
const inteiro = (v) => (ehNumero(v) && Number.isInteger(Number(v)) ? Number(v) : null);
const vazioStr = (s) => s == null || String(s).trim() === '';
const lc = (s) => String(s).trim().toLowerCase();

function movimentar(tipo, descricao, u) {
  try {
    db.inserir('movimentacoes', {
      tipo, descricao: String(descricao).slice(0, 500), usuarioId: u ? u.id : null,
      usuarioNome: u ? u.nome : null, usuarioEmail: u ? u.email : null, criadoEm: agora(),
    });
  } catch { /* log nunca derruba a operação */ }
}

function profissional(usuarioId) {
  if (usuarioId == null || Number.isNaN(usuarioId)) throw erro(400, 'Informe o usuário.');
  const u = db.buscar('usuarios', usuarioId);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(u.perfil)) throw erro(403, 'Recurso exclusivo de profissionais.');
  return u;
}
const ehPremium = (u) => u.plano === 'PREMIUM';
function premium(usuarioId, recurso) {
  const u = profissional(usuarioId);
  if (!ehPremium(u)) throw erro(403, `${recurso} é um recurso do plano Premium. Assine para liberar.`);
  return u;
}
function limiteEstoque() {
  const cfg = db.tabela('configuracoes').find((c) => c.chave === 'limite_estoque_gratuito');
  const n = cfg ? parseInt(cfg.valor, 10) : NaN;
  return Number.isFinite(n) ? n : LIMITE_ESTOQUE_PADRAO;
}
/** usuarioId do corpo (POST/PUT) ou da query, sem cair no token (o backend exige o parâmetro). */
function uid(c) {
  const v = c.query.usuarioId ?? c.corpo.usuarioId;
  return v != null && v !== '' ? Number(v) : null;
}
const usuarioQuery = (c) => { const v = c.query.usuarioId; if (v == null || v === '') throw erro(400, 'Informe o usuário.'); return Number(v); };

// ---------- fornecedores ----------
function fornecedorDoUsuario(id, usuarioId) {
  const f = db.buscar('fornecedores', id);
  if (!f) throw erro(404, 'Fornecedor não encontrado.');
  if (usuarioId == null || usuarioId !== f.usuarioId) throw erro(403, 'Este fornecedor pertence a outro usuário.');
  return f;
}

function respostaFornecedor(f) {
  const produtos = db.filtrar('produtos_fornecedor', (p) => p.fornecedorId === f.id)
    .map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao ?? null, precoCusto: p.precoCusto }));
  const feitas = db.filtrar('compras', (c) => c.fornecedorId === f.id);
  const total = feitas.reduce((s, c) => s + c.precoUnitario * c.quantidade, 0);
  return {
    id: f.id, nome: f.nome, cnpj: f.cnpj ?? null, pix: f.pix ?? null, telefone: f.telefone ?? null, avaliacao: f.avaliacao ?? null,
    produtos, totalComprado: num2(total), qtdCompras: feitas.length,
  };
}

function preencherFornecedor(f, r) {
  if (vazioStr(r.nome)) throw erro(400, 'Informe o nome do fornecedor.');
  if (String(r.nome).trim().length > 150) throw erro(400, 'O nome deve ter no máximo 150 caracteres.');
  const cnpj = digitos(r.cnpj);
  if (cnpj && cnpj.length !== 14) throw erro(400, 'O CNPJ deve ter 14 dígitos.');
  const tel = digitos(r.telefone);
  if (tel && (tel.length < 10 || tel.length > 11)) throw erro(400, 'Informe o telefone com DDD (10 ou 11 dígitos).');
  if (r.pix != null && String(r.pix).trim().length > 120) throw erro(400, 'A chave PIX deve ter no máximo 120 caracteres.');
  if (r.avaliacao != null && r.avaliacao !== '' && (inteiro(r.avaliacao) == null || r.avaliacao < 1 || r.avaliacao > 5)) throw erro(400, 'A avaliação vai de 1 a 5 estrelas.');
  f.nome = String(r.nome).trim();
  f.cnpj = cnpj || null;
  f.pix = vazioStr(r.pix) ? null : String(r.pix).trim();
  f.telefone = tel || null;
  f.avaliacao = r.avaliacao == null || r.avaliacao === '' ? null : Number(r.avaliacao);
}

rota('GET', '/api/fornecedores/matriz', (c) => {
  const usuarioId = usuarioQuery(c);
  premium(usuarioId, 'A Matriz Custo × Qualidade');
  const lista = db.filtrar('fornecedores', (f) => f.usuarioId === usuarioId);
  const precos = new Map(); // produto -> Map(fornecedorId -> preço)
  const meus = new Set(lista.map((f) => f.id));
  for (const p of db.tabela('produtos_fornecedor')) {
    if (!meus.has(p.fornecedorId)) continue;
    const k = lc(p.nome);
    if (!precos.has(k)) precos.set(k, new Map());
    precos.get(k).set(p.fornecedorId, p.precoCusto);
  }
  const compras = db.filtrar('compras', (x) => x.usuarioId === usuarioId).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
  const visto = new Set();
  for (const x of compras) { // mais recente primeiro
    if (x.fornecedorId == null) continue;
    const k = lc(x.produto);
    if (visto.has(`${k}|${x.fornecedorId}`)) continue;
    visto.add(`${k}|${x.fornecedorId}`);
    if (!precos.has(k)) precos.set(k, new Map());
    precos.get(k).set(x.fornecedorId, x.precoUnitario);
  }
  const pontos = []; const semDados = [];
  for (const f of lista.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) {
    if (f.avaliacao == null) { semDados.push({ id: f.id, nome: f.nome, motivo: 'Sem nota: avalie com estrelas.' }); continue; }
    let soma = 0; let n = 0;
    for (const porF of precos.values()) {
      const meu = porF.get(f.id);
      if (meu == null || porF.size < 2 || meu <= 0) continue;
      soma += meu / Math.min(...porF.values());
      n++;
    }
    if (n === 0) { semDados.push({ id: f.id, nome: f.nome, motivo: 'Sem produto em comum com outro fornecedor para comparar o preço.' }); continue; }
    pontos.push({ id: f.id, nome: f.nome, avaliacao: f.avaliacao, indiceCusto: Math.round((soma / n) * 100) / 100, produtosComparados: n });
  }
  return { pontos, semDados };
});

rota('GET', '/api/fornecedores', (c) => {
  const usuarioId = usuarioQuery(c);
  return db.filtrar('fornecedores', (f) => f.usuarioId === usuarioId)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(respostaFornecedor);
});

rota('POST', '/api/fornecedores', (c) => {
  const r = c.corpo;
  if (r.usuarioId == null) throw erro(400, 'Informe o usuário.');
  const dono = db.buscar('usuarios', r.usuarioId);
  if (!dono) throw erro(404, 'Usuário não encontrado.');
  if (['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(dono.perfil)) throw erro(403, 'Só profissionais cadastram fornecedores.');
  const f = { usuarioId: dono.id };
  preencherFornecedor(f, r);
  const novo = db.inserir('fornecedores', f);
  movimentar('COMPRA', `Cadastrou o fornecedor "${novo.nome}"`, dono);
  return resposta(201, respostaFornecedor(novo));
});

rota('PUT', '/api/fornecedores/:id', (c) => {
  const f = fornecedorDoUsuario(Number(c.params.id), c.corpo.usuarioId == null ? null : Number(c.corpo.usuarioId));
  const copia = { ...f };
  preencherFornecedor(copia, c.corpo);
  db.atualizar('fornecedores', f.id, copia);
  return respostaFornecedor(f);
});

rota('DELETE', '/api/fornecedores/:id', (c) => {
  const usuarioId = usuarioQuery(c);
  const f = fornecedorDoUsuario(Number(c.params.id), usuarioId);
  db.tabela('compras').forEach((x) => { if (x.fornecedorId === f.id) x.fornecedorId = null; }); // histórico fica com o nome guardado
  db.tabela('estoque_itens').forEach((e) => { if (e.fornecedorId === f.id) e.fornecedorId = null; });
  db.removerOnde('produtos_fornecedor', (p) => p.fornecedorId === f.id);
  movimentar('COMPRA', `Excluiu o fornecedor "${f.nome}"`, db.buscar('usuarios', usuarioId));
  db.remover('fornecedores', f.id);
  db.gravar();
  return resposta(204);
});

rota('POST', '/api/fornecedores/:id/produtos', (c) => {
  const r = c.corpo;
  const f = fornecedorDoUsuario(Number(c.params.id), r.usuarioId == null ? null : Number(r.usuarioId));
  if (vazioStr(r.nome)) throw erro(400, 'Informe o nome do produto.');
  if (String(r.nome).trim().length > 120) throw erro(400, 'O nome deve ter no máximo 120 caracteres.');
  if (r.descricao != null && String(r.descricao).trim().length > 300) throw erro(400, 'A descrição deve ter no máximo 300 caracteres.');
  if (!ehNumero(r.precoCusto) || Number(r.precoCusto) < 0 || Number(r.precoCusto) >= 1000000) throw erro(400, 'Informe um preço válido.');
  const p = db.inserir('produtos_fornecedor', {
    fornecedorId: f.id, nome: String(r.nome).trim(), descricao: vazioStr(r.descricao) ? null : String(r.descricao).trim(), precoCusto: num2(r.precoCusto),
  });
  return resposta(201, { id: p.id, nome: p.nome, descricao: p.descricao, precoCusto: p.precoCusto });
});

rota('DELETE', '/api/fornecedores/:id/produtos/:produtoId', (c) => {
  const usuarioId = usuarioQuery(c);
  const f = fornecedorDoUsuario(Number(c.params.id), usuarioId);
  const p = db.buscar('produtos_fornecedor', c.params.produtoId);
  if (!p || p.fornecedorId !== f.id) throw erro(404, 'Produto não encontrado.');
  db.remover('produtos_fornecedor', p.id);
  return resposta(204);
});

// ---------- compras ----------
const respostaCompra = (x) => ({
  id: x.id, fornecedorId: x.fornecedorId ?? null, fornecedorNome: x.fornecedorNome, produto: x.produto, quantidade: x.quantidade,
  precoUnitario: x.precoUnitario, total: num2(x.precoUnitario * x.quantidade), data: x.data,
});

rota('GET', '/api/compras', (c) => {
  const usuarioId = usuarioQuery(c);
  return db.filtrar('compras', (x) => x.usuarioId === usuarioId)
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id)).map(respostaCompra);
});

rota('POST', '/api/compras', (c) => {
  const r = c.corpo;
  if (r.usuarioId == null) throw erro(400, 'Informe o usuário.');
  const dono = db.buscar('usuarios', r.usuarioId);
  if (!dono) throw erro(404, 'Usuário não encontrado.');
  if (['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(dono.perfil)) throw erro(403, 'Só profissionais registram compras.');
  if (r.fornecedorId == null || r.fornecedorId === '') throw erro(400, 'Escolha o fornecedor.');
  const f = db.buscar('fornecedores', r.fornecedorId);
  if (!f) throw erro(404, 'Fornecedor não encontrado.');
  if (Number(r.usuarioId) !== f.usuarioId) throw erro(403, 'Este fornecedor pertence a outro usuário.');
  if (vazioStr(r.produto)) throw erro(400, 'Informe o produto comprado.');
  if (String(r.produto).trim().length > 120) throw erro(400, 'O produto deve ter no máximo 120 caracteres.');
  const q = inteiro(r.quantidade);
  if (q == null || q < 1 || q > 100000) throw erro(400, 'Informe uma quantidade válida.');
  if (!ehNumero(r.precoUnitario) || Number(r.precoUnitario) <= 0 || Number(r.precoUnitario) >= 1000000) throw erro(400, 'Informe um valor unitário válido.');
  let d;
  if (vazioStr(r.data)) d = dias(0);
  else {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.data));
    const t = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!m || t.getFullYear() !== Number(m[1]) || t.getMonth() !== Number(m[2]) - 1 || t.getDate() !== Number(m[3])) throw erro(400, 'Data inválida.');
    d = String(r.data);
  }
  if (d > dias(0)) throw erro(400, 'A data da compra não pode ser no futuro.');
  const compra = db.inserir('compras', {
    usuarioId: dono.id, fornecedorId: f.id, fornecedorNome: f.nome, produto: String(r.produto).trim(), quantidade: q,
    precoUnitario: num2(r.precoUnitario), data: d,
  });
  // se o produto já está no estoque (mesmo nome), a compra dá entrada e atualiza o custo
  const item = db.tabela('estoque_itens').find((e) => e.usuarioId === dono.id && lc(e.nome) === lc(compra.produto));
  if (item) {
    item.quantidade += compra.quantidade;
    item.custoUnitario = compra.precoUnitario;
    if (item.fornecedorId == null) item.fornecedorId = f.id;
    item.atualizadoEm = agora();
    db.gravar();
  }
  movimentar('COMPRA', `Registrou compra de ${compra.quantidade}x "${compra.produto}" de ${f.nome}`, dono);
  return resposta(201, respostaCompra(compra));
});

rota('DELETE', '/api/compras/:id', (c) => {
  const usuarioId = usuarioQuery(c);
  const x = db.buscar('compras', c.params.id);
  if (!x) throw erro(404, 'Compra não encontrada.');
  if (usuarioId !== x.usuarioId) throw erro(403, 'Esta compra pertence a outro usuário.');
  db.remover('compras', x.id);
  return resposta(204);
});

// ---------- estoque ----------
const situacao = (i) => (i.quantidade <= 0 ? 'ZERADO' : i.quantidade <= i.estoqueMinimo ? 'BAIXO' : 'OK');

function respostaItem(i) {
  const f = i.fornecedorId != null ? db.buscar('fornecedores', i.fornecedorId) : null;
  return {
    id: i.id, nome: i.nome, quantidade: i.quantidade, estoqueMinimo: i.estoqueMinimo, qtdReposicao: i.qtdReposicao,
    custoUnitario: i.custoUnitario ?? null, fornecedorId: f ? f.id : null, fornecedorNome: f ? f.nome : null,
    situacao: situacao(i), valorEmEstoque: i.custoUnitario == null ? 0 : num2(i.custoUnitario * i.quantidade),
  };
}

function itemDoUsuario(id, usuarioId) {
  const i = db.buscar('estoque_itens', id);
  if (!i) throw erro(404, 'Item não encontrado.');
  if (usuarioId == null || usuarioId !== i.usuarioId) throw erro(403, 'Este item pertence a outro usuário.');
  return i;
}

function fornecedorDe(fornecedorId, usuarioId) {
  if (fornecedorId == null || fornecedorId === '') return null;
  const f = db.buscar('fornecedores', fornecedorId);
  if (!f) throw erro(404, 'Fornecedor não encontrado.');
  if (usuarioId !== f.usuarioId) throw erro(403, 'Este fornecedor pertence a outro usuário.');
  return f;
}

function preencherItem(i, r, dono) {
  if (vazioStr(r.nome)) throw erro(400, 'Informe o nome do produto.');
  if (String(r.nome).trim().length > 120) throw erro(400, 'O nome deve ter no máximo 120 caracteres.');
  const qtd = r.quantidade == null ? 0 : inteiro(r.quantidade);
  const min = r.estoqueMinimo == null ? 0 : inteiro(r.estoqueMinimo);
  const rep = r.qtdReposicao == null ? 10 : inteiro(r.qtdReposicao);
  if (qtd == null || qtd < 0 || qtd > 1000000) throw erro(400, 'Informe uma quantidade válida.');
  if (min == null || min < 0 || min > 1000000) throw erro(400, 'Informe um estoque mínimo válido.');
  if (rep == null || rep < 1 || rep > 1000000) throw erro(400, 'A quantidade de reposição deve ser de pelo menos 1.');
  const semCusto = r.custoUnitario == null || r.custoUnitario === '';
  if (!semCusto && (!ehNumero(r.custoUnitario) || Number(r.custoUnitario) < 0 || Number(r.custoUnitario) >= 1000000)) throw erro(400, 'Informe um custo válido.');
  const f = fornecedorDe(r.fornecedorId, dono.id);
  i.nome = String(r.nome).trim();
  i.quantidade = qtd; i.estoqueMinimo = min; i.qtdReposicao = rep;
  i.custoUnitario = semCusto ? null : num2(r.custoUnitario);
  i.fornecedorId = f ? f.id : null;
  i.atualizadoEm = agora();
}

rota('GET', '/api/estoque/reposicao', (c) => {
  const usuarioId = usuarioQuery(c);
  premium(usuarioId, 'O gatilho de reposição');
  const meus = new Set(db.filtrar('fornecedores', (f) => f.usuarioId === usuarioId).map((f) => f.id));
  const catalogo = db.filtrar('produtos_fornecedor', (p) => meus.has(p.fornecedorId));
  const saida = [];
  for (const i of db.filtrar('estoque_itens', (x) => x.usuarioId === usuarioId)) {
    if (i.quantidade > i.estoqueMinimo) continue;
    const sugerida = Math.max(i.qtdReposicao, i.estoqueMinimo - i.quantidade + 1);
    const melhor = catalogo.filter((p) => lc(p.nome) === lc(i.nome)).sort((a, b) => a.precoCusto - b.precoCusto)[0] || null;
    const pref = i.fornecedorId != null ? db.buscar('fornecedores', i.fornecedorId) : null;
    const f = melhor ? db.buscar('fornecedores', melhor.fornecedorId) : pref;
    const preco = melhor ? melhor.precoCusto : (i.custoUnitario ?? null);
    saida.push({
      itemId: i.id, nome: i.nome, quantidade: i.quantidade, estoqueMinimo: i.estoqueMinimo, qtdSugerida: sugerida,
      fornecedorId: f ? f.id : null, fornecedorNome: f ? f.nome : null, fornecedorTelefone: f ? (f.telefone ?? null) : null,
      precoCusto: preco, custoEstimado: preco == null ? null : num2(preco * sugerida),
      origemSugestao: melhor ? 'MAIS_BARATO' : (f ? 'PREFERIDO' : 'SEM_FORNECEDOR'),
    });
  }
  return saida.sort((a, b) => a.quantidade - b.quantidade);
});

rota('GET', '/api/estoque', (c) => {
  const usuarioId = usuarioQuery(c);
  const u = profissional(usuarioId);
  const itens = db.filtrar('estoque_itens', (i) => i.usuarioId === usuarioId)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(respostaItem);
  const prem = ehPremium(u);
  return { itens, premium: prem, limite: prem ? 0 : limiteEstoque(), usados: itens.length };
});

rota('POST', '/api/estoque', (c) => {
  const dono = profissional(c.corpo.usuarioId == null ? null : Number(c.corpo.usuarioId));
  const lim = limiteEstoque();
  if (!ehPremium(dono) && db.filtrar('estoque_itens', (i) => i.usuarioId === dono.id).length >= lim)
    throw erro(403, `Você atingiu o limite de ${lim} produtos do plano Gratuito. Assine o Premium para controlar o estoque sem limite.`);
  const i = { usuarioId: dono.id };
  preencherItem(i, c.corpo, dono);
  const novo = db.inserir('estoque_itens', i);
  movimentar('ESTOQUE', `Cadastrou "${novo.nome}" no estoque (${novo.quantidade} un.)`, dono);
  return resposta(201, respostaItem(novo));
});

rota('PUT', '/api/estoque/:id', (c) => {
  const usuarioId = c.corpo.usuarioId == null ? null : Number(c.corpo.usuarioId);
  const dono = profissional(usuarioId);
  const i = itemDoUsuario(Number(c.params.id), usuarioId);
  const copia = { ...i };
  preencherItem(copia, c.corpo, dono);
  db.atualizar('estoque_itens', i.id, copia);
  return respostaItem(i);
});

rota('POST', '/api/estoque/:id/ajuste', (c) => {
  const r = c.corpo;
  const usuarioId = r.usuarioId == null ? null : Number(r.usuarioId);
  const dono = profissional(usuarioId);
  const i = itemDoUsuario(Number(c.params.id), usuarioId);
  const delta = inteiro(r.delta);
  if (delta == null || delta === 0 || Math.abs(delta) > 1000000) throw erro(400, 'Informe a quantidade a somar ou retirar.');
  const antes = i.quantidade; const depois = antes + delta;
  if (depois < 0) throw erro(400, `O estoque não pode ficar negativo (hoje há ${antes}).`);
  i.quantidade = depois; i.atualizadoEm = agora();
  db.gravar();
  let motivo = vazioStr(r.motivo) ? '' : ` — ${String(r.motivo).trim()}`;
  if (motivo.length > 120) motivo = motivo.slice(0, 120);
  movimentar('ESTOQUE', `${delta > 0 ? 'Entrada de ' : 'Saída de '}${Math.abs(delta)} un. de "${i.nome}"${motivo}`, dono);
  return respostaItem(i);
});

rota('DELETE', '/api/estoque/:id', (c) => {
  const usuarioId = usuarioQuery(c);
  profissional(usuarioId);
  const i = itemDoUsuario(Number(c.params.id), usuarioId);
  db.remover('estoque_itens', i.id);
  return resposta(204);
});

// ---------- cotação via WhatsApp (Premium) ----------
rota('POST', '/api/cotacoes', (c) => {
  const r = c.corpo;
  const dono = premium(r.usuarioId == null ? null : Number(r.usuarioId), 'A cotação via WhatsApp');
  if (!Array.isArray(r.itens) || r.itens.length === 0) throw erro(400, 'Escolha ao menos um produto para cotar.');
  if (r.itens.length > 10) throw erro(400, 'Cote no máximo 10 produtos por vez.');
  if (!Array.isArray(r.fornecedorIds) || r.fornecedorIds.length === 0) throw erro(400, 'Escolha ao menos um fornecedor.');
  if (r.fornecedorIds.length > 10) throw erro(400, 'Cote com no máximo 10 fornecedores por vez.');
  let lista = '';
  for (const i of r.itens) {
    if (!i || vazioStr(i.produto) || String(i.produto).trim().length > 120) throw erro(400, 'Informe o nome de cada produto (até 120 caracteres).');
    const q = inteiro(i.quantidade);
    if (q == null || q < 1 || q > 100000) throw erro(400, `Informe uma quantidade válida para "${String(i.produto).trim()}".`);
    lista += `• ${q}x ${String(i.produto).trim()}\n`;
  }
  const quem = vazioStr(dono.nome) ? 'um cliente do Interllix' : String(dono.nome).trim();
  const saida = [];
  for (const fid of r.fornecedorIds) {
    const f = db.buscar('fornecedores', fid);
    if (!f) throw erro(404, 'Fornecedor não encontrado.');
    if (dono.id !== f.usuarioId) throw erro(403, 'Este fornecedor pertence a outro usuário.');
    const texto = `Olá, ${f.nome}! Aqui é ${quem}.\nGostaria de uma cotação destes itens:\n${lista}Pode me informar o preço unitário, o prazo de entrega e as condições de pagamento? Obrigado!`;
    const tel = digitos(f.telefone);
    const link = tel.length === 10 || tel.length === 11 ? `https://wa.me/55${tel}?text=${encodeURIComponent(texto)}` : null;
    saida.push({ fornecedorId: f.id, fornecedorNome: f.nome, telefone: tel || null, mensagem: texto, link });
  }
  movimentar('COTACAO', `Montou cotação de ${r.itens.length} produto(s) para ${saida.length} fornecedor(es)`, dono);
  return saida;
});

// ---------- dados de exemplo ----------
semear(() => {
  // fornecedor: [nome, cnpj, pix, telefone, avaliacao, [[produto, descricao, preco], ...]]
  const criarForn = (usuarioId, [nome, cnpj, pix, telefone, avaliacao, prods]) => {
    const f = db.inserir('fornecedores', { usuarioId, nome, cnpj, pix, telefone, avaliacao });
    prods.forEach(([n, d, p]) => db.inserir('produtos_fornecedor', { fornecedorId: f.id, nome: n, descricao: d, precoCusto: p }));
    return f;
  };
  const comprar = (usuarioId, f, produto, quantidade, precoUnitario, dd) =>
    db.inserir('compras', { usuarioId, fornecedorId: f.id, fornecedorNome: f.nome, produto, quantidade, precoUnitario, data: dias(dd) });
  const item = (usuarioId, nome, quantidade, estoqueMinimo, qtdReposicao, custoUnitario, f, dd) =>
    db.inserir('estoque_itens', { usuarioId, nome, quantidade, estoqueMinimo, qtdReposicao, custoUnitario, fornecedorId: f ? f.id : null, atualizadoEm: `${dias(dd)}T10:30:00` });

  // ===== Studio Bela (Premium) =====
  const U = ID.MEI_PREMIUM;
  const bela = criarForn(U, ['Beleza Distribuidora Salvador', '11222333000144', 'financeiro@belezadistribuidora.com.br', '71988880001', 5, [
    ['Shampoo Profissional 1L', 'Hidratação intensa, uso em lavatório', 38.9], ['Máscara de Hidratação 500g', 'Cabelos secos e danificados', 46.5],
    ['Esmalte Gel Nude', 'Frasco 12ml, cura em LED', 12.8], ['Acetona Profissional 1L', null, 14.9], ['Tintura Castanho Médio 60g', 'Coloração permanente', 19.9]]]);
  const atacado = criarForn(U, ['Atacado Cosméticos Bahia', '22333444000155', '71988880002', '7133445566', 4, [
    ['Shampoo Profissional 1L', 'Linha profissional', 35.5], ['Máscara de Hidratação 500g', null, 49.9],
    ['Esmalte Gel Nude', null, 13.5], ['Acetona Profissional 1L', 'Galão econômico', 13.2], ['Algodão em Disco 100un', null, 5.9], ['Luvas Descartáveis cx 100', 'Tamanho M', 24.9]]]);
  const nails = criarForn(U, ['Nails & Co Suprimentos', '33444555000166', 'nailsco@pix.com', '71988880003', 4, [
    ['Esmalte Gel Nude', 'Pigmentação alta', 11.9], ['Lixa Descartável Pacote 50un', null, 17.5], ['Algodão em Disco 100un', null, 6.4],
    ['Base Fortalecedora 10ml', 'Unhas fracas', 15.0]]]);
  const hair = criarForn(U, ['Hair Pro Importados', '44555666000177', null, '11977776655', 3, [
    ['Shampoo Profissional 1L', 'Importado, sem sal', 52.0], ['Máscara de Hidratação 500g', 'Importada', 61.0], ['Ampola de Reconstrução 15ml', 'Cx com 12', 74.9]]]);
  const descart = criarForn(U, ['Descartáveis Brasil', '55666777000188', '71988880005', '7132221100', null, [
    ['Luvas Descartáveis cx 100', null, 26.5], ['Toalha Descartável pct 50un', null, 29.9], ['Touca Descartável 100un', null, 9.9]]]);
  const cera = criarForn(U, ['Depil Cera Distribuidora', null, null, null, 2, [
    ['Cera Depilatória 1kg', 'Mel, para derreter', 42.0], ['Roll-on Cera Quente', null, 8.5]]]);

  item(U, 'Shampoo Profissional 1L', 4, 4, 12, 35.5, atacado, -4);
  item(U, 'Máscara de Hidratação 500g', 3, 4, 10, 49.9, atacado, -2);
  item(U, 'Esmalte Gel Nude', 2, 5, 20, 11.9, nails, -1);
  item(U, 'Acetona Profissional 1L', 5, 2, 6, 13.2, atacado, -10);
  item(U, 'Tintura Castanho Médio 60g', 0, 3, 12, 19.9, bela, -3);
  item(U, 'Algodão em Disco 100un', 14, 6, 12, 5.9, atacado, -9);
  item(U, 'Luvas Descartáveis cx 100', 3, 3, 8, 24.9, atacado, -6);
  item(U, 'Lixa Descartável Pacote 50un', 9, 4, 10, 17.5, nails, -15);
  item(U, 'Toalha Descartável pct 50un', 3, 3, 10, 29.9, descart, -5);
  item(U, 'Touca Descartável 100un', 8, 2, 5, 9.9, descart, -20);
  item(U, 'Ampola de Reconstrução 15ml', 18, 6, 12, 74.9, hair, -7);
  item(U, 'Cera Depilatória 1kg', 7, 3, 6, 42.0, cera, -12);
  item(U, 'Base Fortalecedora 10ml', 11, 3, 8, 15.0, nails, -18);
  item(U, 'Papel Toalha Bobina', 4, 5, 10, 8.9, null, -25);

  comprar(U, atacado, 'Shampoo Profissional 1L', 12, 35.5, -4);
  comprar(U, nails, 'Esmalte Gel Nude', 20, 11.9, -9);
  comprar(U, atacado, 'Máscara de Hidratação 500g', 8, 49.9, -14);
  comprar(U, bela, 'Tintura Castanho Médio 60g', 12, 19.9, -21);
  comprar(U, atacado, 'Luvas Descartáveis cx 100', 6, 24.9, -27);
  comprar(U, hair, 'Ampola de Reconstrução 15ml', 12, 74.9, -34);
  comprar(U, descart, 'Toalha Descartável pct 50un', 10, 29.9, -41);
  comprar(U, atacado, 'Acetona Profissional 1L', 6, 13.2, -49);
  comprar(U, nails, 'Lixa Descartável Pacote 50un', 10, 17.5, -58);
  comprar(U, cera, 'Cera Depilatória 1kg', 6, 42.0, -66);
  comprar(U, bela, 'Shampoo Profissional 1L', 10, 38.9, -77);
  comprar(U, atacado, 'Algodão em Disco 100un', 12, 5.9, -88);

  // ===== Barbearia do Zé (Gratuito) =====
  const Z = ID.MEI_GRATIS;
  const navalha = criarForn(Z, ['Barber Supply Nordeste', '66777888000199', '71977770001', '7134567890', 4, [
    ['Pomada Modeladora 120g', 'Efeito matte', 21.0], ['Lâmina de Barbear cx 100', null, 32.0], ['Óleo para Barba 30ml', null, 18.5]]]);
  const ferr = criarForn(Z, ['Casa do Barbeiro', null, null, '71955554444', 3, [
    ['Pomada Modeladora 120g', null, 23.5], ['Talco Pós-Barba 200g', null, 9.9]]]);
  criarForn(Z, ['Distribuidora Fio de Navalha', null, null, null, null, []]);
  item(Z, 'Pomada Modeladora 120g', 3, 4, 10, 21.0, navalha, -3);
  item(Z, 'Lâmina de Barbear cx 100', 5, 2, 4, 32.0, navalha, -8);
  item(Z, 'Óleo para Barba 30ml', 0, 3, 6, 18.5, navalha, -2);
  item(Z, 'Talco Pós-Barba 200g', 8, 3, 6, 9.9, ferr, -12);
  comprar(Z, navalha, 'Pomada Modeladora 120g', 10, 21.0, -16);
  comprar(Z, ferr, 'Talco Pós-Barba 200g', 6, 9.9, -40);

  // ===== Doce Sabor Confeitaria =====
  const D = ID.MEI_DOCES;
  const atac = criarForn(D, ['Atacadão dos Doces', '77888999000100', '71966660001', '7133221100', 5, [
    ['Chocolate em Barra 1kg', 'Meio amargo', 36.0], ['Leite Condensado 395g', null, 6.2], ['Açúcar Refinado 1kg', null, 4.5]]]);
  const emb = criarForn(D, ['Embalagens Doce Caixa', null, null, '71966660002', 4, [
    ['Caixa para Bolo 25cm', null, 3.4], ['Forminha Docinho 100un', null, 7.9]]]);
  item(D, 'Chocolate em Barra 1kg', 4, 5, 10, 36.0, atac, -3);
  item(D, 'Leite Condensado 395g', 30, 12, 24, 6.2, atac, -6);
  item(D, 'Caixa para Bolo 25cm', 40, 15, 30, 3.4, emb, -10);
  comprar(D, atac, 'Chocolate em Barra 1kg', 10, 36.0, -7);
  comprar(D, emb, 'Caixa para Bolo 25cm', 50, 3.4, -23);

  // ===== PetCare Banho & Tosa =====
  const P = ID.MEI_PET;
  const pet = criarForn(P, ['Pet Distribuidora Sul', '88999000000111', '71955550001', '7132109876', 4, [
    ['Shampoo Neutro Pet 5L', null, 68.0], ['Perfume Pet 120ml', null, 14.5]]]);
  item(P, 'Shampoo Neutro Pet 5L', 2, 2, 4, 68.0, pet, -5);
  item(P, 'Perfume Pet 120ml', 12, 5, 12, 14.5, pet, -9);
  item(P, 'Lenço Umedecido Pet 50un', 9, 4, 10, 11.9, null, -14);
  comprar(P, pet, 'Shampoo Neutro Pet 5L', 4, 68.0, -19);
});
