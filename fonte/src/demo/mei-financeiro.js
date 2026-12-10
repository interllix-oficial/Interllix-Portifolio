// ============================================================================
// API simulada: FINANCEIRO e PAINÉIS ANALÍTICOS do MEI.
// Reproduz CaixaController (fluxo de caixa), ConciliacaoController (extrato bancário), KpiController, PainelController
// (Dashboard e Analytics) e RodaVidaController.
//
// TABELAS QUE ESTE MÓDULO É DONO (nome = @Table do backend; campos = campos da entidade, FKs numéricas)
//   lancamentos_caixa { id, usuarioId, tipo:'ENTRADA'|'SAIDA', descricao, categoria, valor:number, data:'YYYY-MM-DD',
//                       realizado:boolean, conciliado:boolean }
//   linhas_extrato    { id, usuarioId, data:'YYYY-MM-DD', descricao, valor:number (com sinal), status:'PENDENTE'|'CONCILIADO'|'IGNORADO',
//                       lancamentoId|null, origem:'IMPORTADO'|'SIMULADO' }
//   avaliacoes_roda   { id, usuarioId, trimestre:'2026-Q4', agendamento, negociacao, financas, clientes, marketing, operacional,
//                       equipe, inovacao (0..10), descricao|null, atualizadoEm:'YYYY-MM-DDTHH:mm:ss' }
// LÊ (defensivo; tabela inexistente = []): usuarios, compras (usuarioId, quantidade, precoUnitario), compromissos (usuarioId, data, inicio,
//   titulo, local, status), campanhas (usuarioId, nome, tipo, status, inicio, investimento, alcance, conversao), parcerias_afiliadas (usuarioId),
//   reservas (meiId, clienteId, data, status), links_afiliado (meiId, afiliadoId, cliques, criadoEm), influenciadores (contagem),
//   vendas_afiliado / vendas_afiliados (meiId, valor, comissao, criadoEm).
// ESCREVE (defensivo) em 'movimentacoes' (log de atividades).
// ============================================================================
import { semear, db, rota, erro, resposta, dias, agora, hoje, data as fmtData } from './nucleo.js';
import { ID } from './usuarios-seed.js';

const RECURSO_CAIXA = 'O Fluxo de Caixa';
const RECURSO_CONCILIACAO = 'A Conciliação Bancária';
const MAX_LINHAS = 300;
const TOLERANCIA_DIAS = 3;

// ---------- utilidades ----------
const cent = (v) => Math.round(Number(v) * 100 + (Number(v) < 0 ? -1e-6 : 1e-6));
const reais = (c) => c / 100;
const ehNumero = (v) => v != null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
const tabela = (n) => { try { return db.tabela(n); } catch { return []; } };
const tabelas = (...ns) => ns.flatMap(tabela);
const cmpDataDesc = (a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id);
const dataValida = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00`);
  return !Number.isNaN(d.getTime()) && fmtData(d) === s;
};
const diasEntre = (a, b) => Math.round((new Date(`${a}T00:00:00`) - new Date(`${b}T00:00:00`)) / 86400000);
const mesDe = (iso) => String(iso).slice(0, 7);

function idDe(c) {
  const v = c.query.usuarioId ?? c.corpo.usuarioId;
  return v == null || v === '' ? null : Number(v);
}
function profissional(usuarioId) {
  if (usuarioId == null) throw erro(400, 'Informe o usuário.');
  const u = db.buscar('usuarios', usuarioId);
  if (!u) throw erro(404, 'Usuário não encontrado.');
  if (u.admin || ['CLIENTE', 'AFILIADO', 'INFLUENCER'].includes(u.perfil)) throw erro(403, 'Recurso exclusivo de profissionais.');
  return u;
}
function premium(usuarioId, recurso) {
  const u = profissional(usuarioId);
  if (u.plano !== 'PREMIUM') throw erro(403, `${recurso} é um recurso do plano Premium. Assine para liberar.`);
  return u;
}
function mov(tipo, descricao, u) {
  try {
    db.inserir('movimentacoes', { tipo, descricao: String(descricao).slice(0, 500), usuarioId: u ? u.id : null, usuarioNome: u ? u.nome : null, usuarioEmail: u ? u.email : null, criadoEm: agora() });
  } catch { /* log é opcional */ }
}
const brl = (v) => Number(v).toFixed(2);

const lancDe = (u) => tabela('lancamentos_caixa').filter((l) => l.usuarioId === u).sort(cmpDataDesc);
const linhasDe = (u) => tabela('linhas_extrato').filter((l) => l.usuarioId === u).sort(cmpDataDesc);

const respLanc = (l) => ({ id: l.id, tipo: l.tipo, descricao: l.descricao, categoria: l.categoria, valor: l.valor, data: l.data, realizado: !!l.realizado, conciliado: !!l.conciliado });
const respLinha = (l) => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, status: l.status, lancamentoId: l.lancamentoId ?? null, origem: l.origem });

// ============================================================================
// FLUXO DE CAIXA
// ============================================================================
function lancDoUsuario(id, usuarioId) {
  const l = db.buscar('lancamentos_caixa', id);
  if (!l) throw erro(404, 'Lançamento não encontrado.');
  if (usuarioId == null || usuarioId !== l.usuarioId) throw erro(403, 'Este lançamento pertence a outro usuário.');
  return l;
}

function preencher(l, r) {
  if (r.tipo !== 'ENTRADA' && r.tipo !== 'SAIDA') throw erro(400, 'Escolha se é entrada ou saída.');
  if (r.descricao == null || String(r.descricao).trim() === '') throw erro(400, 'Informe a descrição.');
  const desc = String(r.descricao).trim();
  if (desc.length > 150) throw erro(400, 'A descrição deve ter no máximo 150 caracteres.');
  const cat = r.categoria == null || String(r.categoria).trim() === '' ? 'Outros' : String(r.categoria).trim();
  if (cat.length > 40) throw erro(400, 'A categoria deve ter no máximo 40 caracteres.');
  if (!ehNumero(r.valor) || Number(r.valor) <= 0 || Number(r.valor) >= 10000000) throw erro(400, 'Informe um valor válido.');
  if (!dataValida(r.data)) throw erro(400, 'Data inválida.');
  const h = new Date();
  const min = fmtData(new Date(h.getFullYear() - 5, h.getMonth(), h.getDate()));
  const max = fmtData(new Date(h.getFullYear() + 2, h.getMonth(), h.getDate()));
  if (r.data < min || r.data > max) throw erro(400, 'Use uma data entre 5 anos atrás e 2 anos à frente.');
  const realizado = r.realizado === true;
  if (realizado && r.data > hoje()) throw erro(400, 'Um lançamento com data futura só pode ser previsto.');
  l.tipo = r.tipo; l.descricao = desc; l.categoria = cat; l.valor = reais(cent(r.valor)); l.data = r.data; l.realizado = realizado;
}

rota('GET', '/api/caixa/lancamentos', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CAIXA);
  return lancDe(uid).slice(0, 500).map(respLanc);
});

rota('POST', '/api/caixa/lancamentos', (c) => {
  const r = c.corpo;
  const dono = premium(idDe(c), RECURSO_CAIXA);
  const l = { usuarioId: dono.id, conciliado: false };
  preencher(l, r);
  const novo = db.inserir('lancamentos_caixa', l);
  mov('CAIXA', `Lançou ${novo.tipo === 'ENTRADA' ? 'entrada' : 'saída'} de R$ ${brl(novo.valor)} (${novo.realizado ? 'realizada' : 'prevista'})`, dono);
  return resposta(201, respLanc(novo));
});

rota('PUT', '/api/caixa/lancamentos/:id', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CAIXA);
  const l = lancDoUsuario(c.params.id, uid);
  if (l.conciliado) throw erro(400, 'Este lançamento já foi conciliado com o extrato. Desfaça a conciliação para editar.');
  const copia = { ...l };
  preencher(copia, c.corpo);
  Object.assign(l, copia);
  db.gravar();
  return respLanc(l);
});

rota('POST', '/api/caixa/lancamentos/:id/realizar', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CAIXA);
  const l = lancDoUsuario(c.params.id, uid);
  const novo = !l.realizado;
  if (novo && l.data > hoje()) l.data = hoje();
  if (!novo && l.conciliado) throw erro(400, 'Lançamento conciliado não volta a previsto.');
  l.realizado = novo;
  db.gravar();
  return respLanc(l);
});

rota('DELETE', '/api/caixa/lancamentos/:id', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CAIXA);
  const l = lancDoUsuario(c.params.id, uid);
  tabela('linhas_extrato').forEach((e) => { if (e.lancamentoId === l.id) { e.lancamentoId = null; e.status = 'PENDENTE'; } });
  db.remover('lancamentos_caixa', l.id);
  return resposta(204);
});

/** Projeção do saldo semana a semana (30, 60 ou 90 dias). Compras de Fornecedores abatem o saldo. */
rota('GET', '/api/caixa/fluxo', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CAIXA);
  let nd = Number(c.query.dias ?? 30);
  if (nd !== 30 && nd !== 60 && nd !== 90) nd = 30;
  const h = hoje();
  const todos = lancDe(uid);
  let saldo = 0;
  for (const l of todos) if (l.realizado) saldo += l.tipo === 'ENTRADA' ? cent(l.valor) : -cent(l.valor);
  let totalCompras = 0;
  for (const cp of tabela('compras')) if (cp.usuarioId === uid) totalCompras += cent(cp.precoUnitario) * Number(cp.quantidade || 0);
  const saldoAtual = saldo - totalCompras;
  const n = Math.floor((nd + 6) / 7);
  const semanas = [];
  let acumulado = saldoAtual, somaEnt = 0, somaSai = 0, menor = saldoAtual, semanaMenor = 'Hoje';
  for (let w = 0; w < n; w++) {
    const ini = dias(7 * w), fim = dias(7 * w + 6);
    let ent = 0, sai = 0;
    for (const l of todos) {
      if (l.realizado) continue;
      const d = l.data < h ? h : l.data; // atrasado conta na primeira semana
      if (d < ini || d > fim) continue;
      if (l.tipo === 'ENTRADA') ent += cent(l.valor); else sai += cent(l.valor);
    }
    acumulado += ent - sai; somaEnt += ent; somaSai += sai;
    semanas.push({ inicio: ini, fim, entradas: reais(ent), saidas: reais(sai), saldo: reais(acumulado) });
    if (acumulado < menor) { menor = acumulado; semanaMenor = `Semana ${w + 1}`; }
  }
  return {
    dias: nd, saldoAtual: reais(saldoAtual), entradasPrevistas: reais(somaEnt), saidasPrevistas: reais(somaSai), saldoFinal: reais(acumulado),
    menorSaldo: reais(menor), semanaMenorSaldo: semanaMenor, alerta: menor < 0, totalCompras: reais(totalCompras), semanas,
  };
});

// ============================================================================
// CONCILIAÇÃO BANCÁRIA
// ============================================================================
function linhaDoUsuario(id, usuarioId) {
  const l = db.buscar('linhas_extrato', id);
  if (!l) throw erro(404, 'Linha do extrato não encontrada.');
  if (usuarioId == null || usuarioId !== l.usuarioId) throw erro(403, 'Esta linha pertence a outro usuário.');
  return l;
}
function lancamentoDoUsuario(id, usuarioId) {
  if (id == null || id === '') throw erro(400, 'Escolha o lançamento.');
  const l = db.buscar('lancamentos_caixa', id);
  if (!l) throw erro(404, 'Lançamento não encontrado.');
  if (usuarioId !== l.usuarioId) throw erro(403, 'Este lançamento pertence a outro usuário.');
  return l;
}
const mesmoSentido = (e, l) => (e.valor > 0) === (l.tipo === 'ENTRADA');
function ligar(e, l) { e.status = 'CONCILIADO'; e.lancamentoId = l.id; l.conciliado = true; l.realizado = true; }
const existe = (atuais, data, descricao, valor) => atuais.some((x) => x.data === data && cent(x.valor) === cent(valor) && String(x.descricao).toLowerCase() === String(descricao).toLowerCase());
const livrarLancamento = (lancId) => { const l = lancId != null ? db.buscar('lancamentos_caixa', lancId) : null; if (l) l.conciliado = false; };

rota('GET', '/api/conciliacao', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CONCILIACAO);
  return linhasDe(uid).slice(0, 500).map(respLinha);
});

rota('POST', '/api/conciliacao/importar', (c) => {
  const dono = premium(idDe(c), RECURSO_CONCILIACAO);
  const linhas = c.corpo.linhas;
  if (!Array.isArray(linhas) || linhas.length === 0) throw erro(400, 'Nenhuma linha para importar.');
  if (linhas.length > MAX_LINHAS) throw erro(400, `Importe no máximo ${MAX_LINHAS} linhas por vez.`);
  const atuais = [...linhasDe(dono.id)];
  let ok = 0, dup = 0;
  for (const x of linhas) {
    if (!dataValida(x && x.data)) throw erro(400, `Data inválida na linha "${x ? x.descricao : null}".`);
    if (x.descricao == null || String(x.descricao).trim() === '') throw erro(400, 'Há linha sem descrição.');
    if (!ehNumero(x.valor) || Number(x.valor) === 0 || Math.abs(Number(x.valor)) >= 10000000) throw erro(400, `Valor inválido na linha "${x.descricao}".`);
    const t = String(x.descricao).trim();
    const desc = t.length > 200 ? t.substring(0, 200) : t;
    const valor = reais(cent(x.valor));
    if (existe(atuais, x.data, desc, valor)) { dup++; continue; }
    atuais.push(db.inserir('linhas_extrato', { usuarioId: dono.id, data: x.data, descricao: desc, valor, status: 'PENDENTE', lancamentoId: null, origem: 'IMPORTADO' }));
    ok++;
  }
  mov('CAIXA', `Importou ${ok} linhas de extrato bancário`, dono);
  return { importadas: ok, duplicadas: dup, conciliadas: 0 };
});

/** "Conectar banco" (Open Finance simulado): gera extrato de demonstração a partir dos lançamentos abertos. */
rota('POST', '/api/conciliacao/simular', (c) => {
  const dono = premium(idDe(c), RECURSO_CONCILIACAO);
  const atuais = [...linhasDe(dono.id)];
  const h = hoje();
  const novas = [];
  let pegos = 0;
  for (const l of lancDe(dono.id)) {
    if (l.conciliado || pegos >= 6) continue;
    const ent = l.tipo === 'ENTRADA';
    novas.push({ data: l.data > h ? h : l.data, descricao: (ent ? 'PIX RECEBIDO ' : 'PAGAMENTO ') + l.descricao.toUpperCase(), valor: ent ? l.valor : -l.valor });
    pegos++;
  }
  novas.push({ data: dias(-1), descricao: 'TARIFA MANUTENCAO CONTA', valor: -29.9 });
  novas.push({ data: dias(-2), descricao: 'PIX RECEBIDO CLIENTE AVULSO', valor: 120 });
  let ok = 0, dup = 0;
  for (const e of novas) {
    if (existe(atuais, e.data, e.descricao, e.valor)) { dup++; continue; }
    atuais.push(db.inserir('linhas_extrato', { usuarioId: dono.id, ...e, status: 'PENDENTE', lancamentoId: null, origem: 'SIMULADO' }));
    ok++;
  }
  mov('CAIXA', `Conectou o banco (Open Finance simulado): ${ok} linhas`, dono);
  return { importadas: ok, duplicadas: dup, conciliadas: 0 };
});

/** Casa linhas pendentes com lançamentos de mesmo valor e sentido, até 3 dias de diferença. */
rota('POST', '/api/conciliacao/auto', (c) => {
  const dono = premium(idDe(c), RECURSO_CONCILIACAO);
  const abertos = lancDe(dono.id).filter((l) => !l.conciliado);
  let casadas = 0;
  for (const e of linhasDe(dono.id)) {
    if (e.status !== 'PENDENTE') continue;
    let melhor = null, menor = Infinity;
    for (const l of abertos) {
      if (!mesmoSentido(e, l) || cent(l.valor) !== cent(Math.abs(e.valor))) continue;
      const dif = Math.abs(diasEntre(l.data, e.data));
      if (dif <= TOLERANCIA_DIAS && dif < menor) { menor = dif; melhor = l; }
    }
    if (!melhor) continue;
    ligar(e, melhor);
    abertos.splice(abertos.indexOf(melhor), 1);
    casadas++;
  }
  db.gravar();
  mov('CAIXA', `Conciliação automática: ${casadas} linhas casadas`, dono);
  return { importadas: 0, duplicadas: 0, conciliadas: casadas };
});

rota('POST', '/api/conciliacao/:id/conciliar', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CONCILIACAO);
  const e = linhaDoUsuario(c.params.id, uid);
  if (e.status !== 'PENDENTE') throw erro(400, 'Esta linha já foi tratada.');
  const l = lancamentoDoUsuario(c.corpo.lancamentoId, uid);
  if (l.conciliado) throw erro(400, 'Este lançamento já está conciliado com outra linha.');
  if (!mesmoSentido(e, l)) throw erro(400, 'Entrada só concilia com entrada, e saída com saída.');
  ligar(e, l);
  db.gravar();
  return respLinha(e);
});

/** Cria o lançamento a partir da linha do extrato (ex.: tarifa que ainda não estava no caixa). */
rota('POST', '/api/conciliacao/:id/criar-lancamento', (c) => {
  const uid = idDe(c);
  const dono = premium(uid, RECURSO_CONCILIACAO);
  const e = linhaDoUsuario(c.params.id, uid);
  if (e.status !== 'PENDENTE') throw erro(400, 'Esta linha já foi tratada.');
  const r = c.corpo;
  const cat = r.categoria == null || String(r.categoria).trim() === '' ? 'Outros' : String(r.categoria).trim();
  if (cat.length > 40) throw erro(400, 'A categoria deve ter no máximo 40 caracteres.');
  const l = db.inserir('lancamentos_caixa', {
    usuarioId: dono.id, tipo: e.valor > 0 ? 'ENTRADA' : 'SAIDA', descricao: e.descricao.length > 150 ? e.descricao.substring(0, 150) : e.descricao,
    categoria: cat, valor: Math.abs(e.valor), data: e.data, realizado: false, conciliado: false,
  });
  ligar(e, l);
  db.gravar();
  return respLinha(e);
});

rota('POST', '/api/conciliacao/:id/ignorar', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CONCILIACAO);
  const e = linhaDoUsuario(c.params.id, uid);
  if (e.status !== 'PENDENTE') throw erro(400, 'Esta linha já foi tratada.');
  e.status = 'IGNORADO';
  db.gravar();
  return respLinha(e);
});

/** Desfaz conciliação ou "ignorar": a linha volta a pendente e o lançamento fica livre. */
rota('POST', '/api/conciliacao/:id/desfazer', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CONCILIACAO);
  const e = linhaDoUsuario(c.params.id, uid);
  livrarLancamento(e.lancamentoId);
  e.lancamentoId = null;
  e.status = 'PENDENTE';
  db.gravar();
  return respLinha(e);
});

rota('DELETE', '/api/conciliacao/:id', (c) => {
  const uid = idDe(c);
  premium(uid, RECURSO_CONCILIACAO);
  const e = linhaDoUsuario(c.params.id, uid);
  livrarLancamento(e.lancamentoId);
  db.remover('linhas_extrato', e.id);
  return resposta(204);
});

// ============================================================================
// KPIs (Premium)
// ============================================================================
const dividir = (aCent, b) => (b <= 0 ? null : Math.round(aCent / b) / 100);

rota('GET', '/api/kpis', (c) => {
  const uid = idDe(c);
  premium(uid, 'O painel de KPIs');
  let nd = Number(c.query.dias ?? 90);
  if (![30, 90, 180, 365].includes(nd)) nd = 90;
  const h = hoje(), inicio = dias(-nd);
  let receita = 0, receitaTotal = 0, invest = 0, vendas = 0;
  for (const l of lancDe(uid)) {
    if (!l.realizado) continue;
    const noPeriodo = l.data >= inicio && l.data <= h;
    if (l.tipo === 'ENTRADA' && String(l.categoria).toLowerCase() === 'vendas') {
      receitaTotal += cent(l.valor);
      if (noPeriodo) { receita += cent(l.valor); vendas++; }
    } else if (l.tipo === 'SAIDA' && String(l.categoria).toLowerCase() === 'marketing' && noPeriodo) {
      invest += cent(l.valor);
    }
  }
  for (const cp of tabela('campanhas')) {
    if (cp.usuarioId === uid && cp.investimento != null && cp.inicio >= inicio && cp.inicio <= h) invest += cent(cp.investimento);
  }
  const primeira = new Map();
  const ativos = new Set();
  for (const r of tabela('reservas')) {
    if (r.meiId !== uid || r.status === 'Cancelado') continue;
    const atual = primeira.get(r.clienteId);
    if (atual === undefined || r.data < atual) primeira.set(r.clienteId, r.data);
    if (r.data >= inicio && r.data <= h) ativos.add(r.clienteId);
  }
  const novos = [...primeira.values()].filter((d) => d >= inicio && d <= h).length;
  const ticket = dividir(receita, vendas);
  const cac = dividir(invest, novos);
  const ltv = dividir(receitaTotal, primeira.size);
  const razao = ltv == null || cac == null || cac === 0 ? null : Math.round((ltv / cac) * 100) / 100;
  return {
    dias: nd, receita: reais(receita), vendas, investimento: reais(invest), novosClientes: novos, clientesAtivos: ativos.size,
    clientesTotal: primeira.size, receitaTotal: reais(receitaTotal), ticketMedio: ticket, cac, ltv, ltvCac: razao,
  };
});

// ============================================================================
// PAINÉIS: Dashboard (resumo) e Analytics
// ============================================================================
function serie(uid, n) {
  const mCaixa = {}, mAf = {}, mCom = {}, mQtd = {}, mRes = {};
  const soma = (m, k, v) => { m[k] = (m[k] || 0) + v; };
  for (const l of tabela('lancamentos_caixa')) {
    if (l.usuarioId === uid && l.realizado && l.tipo === 'ENTRADA' && String(l.categoria).toLowerCase() === 'vendas') soma(mCaixa, mesDe(l.data), cent(l.valor));
  }
  for (const v of tabelas('vendas_afiliado', 'vendas_afiliados')) {
    if (v.meiId !== uid) continue;
    const k = mesDe(v.criadoEm);
    soma(mAf, k, cent(v.valor)); soma(mCom, k, cent(v.comissao || 0)); soma(mQtd, k, 1);
  }
  for (const r of tabela('reservas')) if (r.meiId === uid && r.status !== 'Cancelado') soma(mRes, mesDe(r.data), 1);
  const primeiro = new Map();
  for (const l of tabela('links_afiliado')) {
    if (l.meiId !== uid) continue;
    const k = mesDe(l.criadoEm);
    const a = primeiro.get(l.afiliadoId);
    if (a === undefined || k < a) primeiro.set(l.afiliadoId, k);
  }
  const h = new Date();
  const saida = [];
  for (let i = n - 1; i >= 0; i--) {
    const ym = fmtData(new Date(h.getFullYear(), h.getMonth() - i, 1)).slice(0, 7);
    saida.push({
      mes: ym, caixa: reais(mCaixa[ym] || 0), afiliados: reais(mAf[ym] || 0), comissoes: reais(mCom[ym] || 0), vendasAfiliados: mQtd[ym] || 0,
      reservas: mRes[ym] || 0, afiliadosAcumulados: [...primeiro.values()].filter((p) => p <= ym).length,
    });
  }
  return saida;
}

rota('GET', '/api/painel/resumo', (c) => {
  const uid = idDe(c);
  profissional(uid);
  const h = hoje();
  const agoraHm = agora().slice(11, 16);
  const agenda = tabela('compromissos').filter((x) => x.usuarioId === uid && x.status !== 'Cancelado');
  const hojeQtd = agenda.filter((x) => x.data === h).length;
  const ontemQtd = agenda.filter((x) => x.data === dias(-1)).length;
  const eventos = agenda
    .filter((x) => x.data > h || (x.data === h && String(x.inicio) >= agoraHm))
    .sort((a, b) => (a.data === b.data ? String(a.inicio).localeCompare(String(b.inicio)) : a.data < b.data ? -1 : 1))
    .slice(0, 4)
    .map((x) => ({ data: x.data, hora: x.inicio, titulo: x.titulo, local: x.local ?? null }));
  const ativas = tabela('campanhas').filter((x) => x.usuarioId === uid && x.status !== 'Concluída' && x.status !== 'Cancelada').length;
  const afiliados = tabela('parcerias_afiliadas').filter((x) => x.usuarioId === uid).length;
  return { influenciadores: tabela('influenciadores').length, afiliados, campanhasAtivas: ativas, agendamentosHoje: hojeQtd, agendamentosOntem: ontemQtd, eventos, meses: serie(uid, 6) };
});

rota('GET', '/api/painel/analytics', (c) => {
  const uid = idDe(c);
  premium(uid, 'O Analytics');
  let m = Number(c.query.meses ?? 12);
  if (m !== 6 && m !== 12) m = 12;
  const s = serie(uid, m);
  const receitaCaixa = reais(s.reduce((a, x) => a + cent(x.caixa), 0));
  const receitaAfiliados = reais(s.reduce((a, x) => a + cent(x.afiliados), 0));
  const vendasAf = s.reduce((a, x) => a + x.vendasAfiliados, 0);
  const meusLinks = tabela('links_afiliado').filter((l) => l.meiId === uid);
  const cliques = meusLinks.reduce((a, l) => a + Number(l.cliques || 0), 0);
  const conversao = cliques === 0 ? null : Math.round((vendasAf * 100 / cliques) * 10) / 10;
  const afiliadosAtivos = new Set(meusLinks.map((l) => l.afiliadoId)).size;
  const camps = tabela('campanhas').filter((x) => x.usuarioId === uid).sort((a, b) => b.id - a.id);
  const investimento = camps.reduce((a, x) => a + Number(x.investimento || 0), 0);
  const alcance = camps.reduce((a, x) => a + Number(x.alcance || 0), 0);
  return {
    meses: m, receitaCaixa, receitaAfiliados, vendasAfiliados: vendasAf, cliques, conversao, afiliadosAtivos, investimento, alcance, serie: s,
    campanhas: camps.map((x) => ({ nome: x.nome, tipo: x.tipo, status: x.status, investimento: x.investimento ?? null, alcance: x.alcance ?? null, conversao: x.conversao ?? null, inicio: x.inicio })),
  };
});

// ============================================================================
// RODA DA VIDA
// ============================================================================
const trimestreDe = (iso) => `${iso.slice(0, 4)}-Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
const AREAS = [['agendamento', 'Agendamento'], ['negociacao', 'Negociação'], ['financas', 'Finanças'], ['clientes', 'Clientes'],
  ['marketing', 'Marketing'], ['operacional', 'Operacional'], ['equipe', 'Equipe'], ['inovacao', 'Inovação']];

function respRoda(a) {
  const soma = AREAS.reduce((s, [k]) => s + a[k], 0);
  return { trimestre: a.trimestre, ...Object.fromEntries(AREAS.map(([k]) => [k, a[k]])), media: Math.round((soma / 8) * 10) / 10, atualizadoEm: a.atualizadoEm, descricao: a.descricao || '' };
}

rota('GET', '/api/roda-vida', (c) => {
  const uid = idDe(c);
  profissional(uid);
  const lista = tabela('avaliacoes_roda').filter((a) => a.usuarioId === uid).sort((a, b) => (a.trimestre < b.trimestre ? 1 : a.trimestre > b.trimestre ? -1 : 0)).slice(0, 12).map(respRoda);
  return { trimestreAtual: trimestreDe(hoje()), avaliacoes: lista };
});

rota('POST', '/api/roda-vida', (c) => {
  const dono = profissional(idDe(c));
  const n = c.corpo.notas;
  if (n == null || typeof n !== 'object') throw erro(400, 'Informe as notas.');
  const desc = c.corpo.descricao == null ? '' : String(c.corpo.descricao).trim();
  if (desc.length > 500) throw erro(400, 'A descrição deve ter no máximo 500 caracteres.');
  const tri = trimestreDe(hoje());
  const vals = {};
  for (const [k, nome] of AREAS) {
    const v = n[k];
    if (!ehNumero(v) || Number(v) < 0 || Number(v) > 10) throw erro(400, `A nota de ${nome} deve ser de 0 a 10.`);
    vals[k] = Math.trunc(Number(v));
  }
  let a = tabela('avaliacoes_roda').find((x) => x.usuarioId === dono.id && x.trimestre === tri);
  const campos = { ...vals, descricao: desc === '' ? null : desc, atualizadoEm: agora() };
  if (a) { Object.assign(a, campos); db.gravar(); } else a = db.inserir('avaliacoes_roda', { usuarioId: dono.id, trimestre: tri, ...campos });
  mov('RODA_VIDA', `Salvou a Roda da Vida de ${tri}`, dono);
  return respRoda(a);
});

// ============================================================================
// DADOS DE EXEMPLO
// ============================================================================
/** Data no mês deslocado de `off` meses (0 = atual), no dia `dia` (limitado ao último dia do mês). */
function noMes(off, dia) {
  const h = new Date();
  const d = new Date(h.getFullYear(), h.getMonth() + off, 1);
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ult));
  return fmtData(d);
}

function semearCaixa() {
  const h = hoje();
  const add = (usuarioId, tipo, descricao, categoria, valor, data, realizado) =>
    db.inserir('lancamentos_caixa', { usuarioId, tipo, descricao, categoria, valor, data, realizado, conciliado: false });
  const arred = (v) => Math.round(v / 10) * 10;

  // ----- Studio Bela (Premium): 6 meses + futuros -----
  const U = ID.MEI_PREMIUM;
  add(U, 'ENTRADA', 'Saldo inicial do caixa', 'Outros', 9000, noMes(-5, 1), true);
  const receitaMes = [3900, 4300, 4650, 5200, 5800, 6500];
  const energia = [212.4, 198.75, 231.1, 244.9, 227.3, 219.6];
  const mkt = [250, 280, 320, 300, 380, 350];
  const vendasDesc = [
    [5, 'Atendimentos da semana: cabelo e escova', 0.22],
    [12, 'Pacotes de estética facial', 0.27],
    [19, 'Manicure, pedicure e alongamento', 0.24],
    [27, 'Coloração, mechas e tratamentos', 0.27],
  ];
  for (let i = 0; i < 6; i++) {
    const off = i - 5;
    const mes = (d, ds, cat, valor, tipo = 'SAIDA') => { const dt = noMes(off, d); add(U, tipo, ds, cat, valor, dt, dt <= h); };
    vendasDesc.forEach(([d, ds, p]) => mes(d, ds, 'Vendas', arred(receitaMes[i] * p), 'ENTRADA'));
    mes(5, 'Aluguel do espaço', 'Aluguel', 1200);
    mes(10, 'Conta de energia', 'Contas', energia[i]);
    mes(12, 'Internet fibra e telefone', 'Contas', 129.9);
    mes(15, 'Instagram Ads: impulsionamento', 'Marketing', mkt[i]);
    mes(20, 'DAS MEI (imposto mensal)', 'Impostos', 75.9);
    mes(22, 'Material de consumo (algodão, luvas, descartáveis)', 'Material', 120 + i * 15);
    mes(28, 'Pró-labore (retirada da proprietária)', 'Retirada', 2000);
  }
  // atrasados (previstos com data passada)
  add(U, 'ENTRADA', 'Pacote Noiva: Marina Souza (restante)', 'Vendas', 850, dias(-4), false);
  add(U, 'SAIDA', 'Boleto Distribuidora Beleza Pro', 'Fornecedores', 480, dias(-6), false);
  add(U, 'SAIDA', 'Manutenção do ar-condicionado', 'Manutenção', 220, dias(-2), false);
  // a pagar / a receber futuros
  const futuros = [
    [1, 'ENTRADA', 'Pacote Noiva: Camila Rocha (parcela 2/3)', 'Vendas', 900, 2],
    [1, 'ENTRADA', 'Curso de design de sobrancelhas (turma de janeiro)', 'Vendas', 1200, 8],
    [1, 'ENTRADA', 'Assinatura mensal Clube da Beleza (3 clientes)', 'Vendas', 447, 10],
    [1, 'SAIDA', 'Aluguel do espaço', 'Aluguel', 1200, 5],
    [1, 'SAIDA', 'Conta de energia', 'Contas', 230, 10],
    [1, 'SAIDA', 'Internet fibra e telefone', 'Contas', 129.9, 12],
    [1, 'SAIDA', 'Instagram Ads: campanha de verão', 'Marketing', 400, 15],
    [1, 'SAIDA', 'DAS MEI (imposto mensal)', 'Impostos', 75.9, 20],
    [1, 'SAIDA', 'Pró-labore (retirada da proprietária)', 'Retirada', 2000, 28],
    [2, 'ENTRADA', 'Pacote Noiva: Camila Rocha (parcela 3/3)', 'Vendas', 900, 2],
    [2, 'SAIDA', 'Aluguel do espaço', 'Aluguel', 1200, 5],
  ];
  futuros.forEach(([off, t, ds, cat, v, d]) => add(U, t, ds, cat, v, noMes(off, d), false));
  // próximos dias deste mês (previstos): sempre algo a vencer em breve
  add(U, 'ENTRADA', 'Atendimentos agendados da semana', 'Vendas', 1250, dias(3), false);
  add(U, 'SAIDA', 'Fatura do cartão (maquininha e insumos)', 'Cartão', 640, dias(5), false);
  add(U, 'ENTRADA', 'Venda de kit de skincare (encomenda)', 'Vendas', 389.9, dias(9), false);
  add(U, 'SAIDA', 'Reposição de esmaltes e acetona', 'Material', 310, dias(12), false);

  // ----- demais contas, com poucos dados -----
  const pequenas = [
    [ID.MEI_GRATIS, [[0, 'Cortes e barbas da semana', 780], [1, 'Cortes e barbas da semana', 690], [2, 'Cortes, barbas e pomadas', 850], [3, 'Cortes e barbas da semana', 720]]],
    [ID.MEI_DOCES, [[0, 'Encomendas de bolos e docinhos', 1450], [1, 'Encomendas de festas', 1900], [2, 'Venda de brigadeiros (Natal)', 2300], [4, 'Encomendas de bolos', 1100]]],
    [ID.MEI_PET, [[0, 'Banho e tosa da semana', 1320], [1, 'Banho e tosa e hidratação', 1180], [2, 'Pacote mensal de banhos', 1560], [3, 'Banho e tosa da semana', 1250]]],
  ];
  for (const [uid, itens] of pequenas) {
    itens.forEach(([off, ds, v]) => add(uid, 'ENTRADA', ds, 'Vendas', v, noMes(-off, 14), true));
    add(uid, 'SAIDA', 'DAS MEI (imposto mensal)', 'Impostos', 75.9, noMes(0, 20), noMes(0, 20) <= h);
    add(uid, 'SAIDA', 'Material e insumos', 'Material', 210, noMes(-1, 8), true);
  }

  // ----- extrato do Studio Bela -----
  const recentes = lancDe(U).filter((l) => l.realizado && !l.conciliado && l.data >= dias(-35) && l.data <= h && l.categoria !== 'Outros').slice(0, 14);
  recentes.forEach((l, i) => {
    const ent = l.tipo === 'ENTRADA';
    const e = db.inserir('linhas_extrato', {
      usuarioId: U, data: l.data, descricao: ((ent ? 'PIX RECEBIDO ' : 'PAGAMENTO ') + l.descricao.toUpperCase()).slice(0, 80),
      valor: ent ? l.valor : -l.valor, status: 'CONCILIADO', lancamentoId: l.id, origem: i % 3 === 0 ? 'SIMULADO' : 'IMPORTADO',
    });
    db.atualizar('lancamentos_caixa', l.id, { conciliado: true });
    return e;
  });
  const extra = [
    [-3, 'PIX RECEBIDO MARINA SOUZA', 850, 'PENDENTE', 'IMPORTADO'],
    [-1, 'TARIFA MANUTENCAO CONTA', -29.9, 'PENDENTE', 'SIMULADO'],
    [-2, 'PIX RECEBIDO CLIENTE AVULSO', 120, 'PENDENTE', 'SIMULADO'],
    [-5, 'DEBITO AUTOMATICO SEGURO EMPRESARIAL', -89.9, 'PENDENTE', 'IMPORTADO'],
    [-6, 'PAGAMENTO BOLETO DIST BELEZA PRO', -480, 'PENDENTE', 'IMPORTADO'],
    [-2, 'PAGAMENTO BOLETO MANUT AR CONDICIONADO', -220, 'PENDENTE', 'IMPORTADO'],
    [-4, 'PIX RECEBIDO RENATA CAMPOS', 180, 'PENDENTE', 'IMPORTADO'],
    [-8, 'COMPRA CARTAO UBER *TRIP', -23.4, 'PENDENTE', 'IMPORTADO'],
    [-9, 'TRANSF ENTRE CONTAS PROPRIAS', -500, 'IGNORADO', 'IMPORTADO'],
    [-10, 'TRANSF ENTRE CONTAS PROPRIAS', 500, 'IGNORADO', 'IMPORTADO'],
    [-15, 'ESTORNO TARIFA PACOTE SERVICOS', 14.9, 'IGNORADO', 'IMPORTADO'],
  ];
  extra.forEach(([d, ds, v, st, o]) => db.inserir('linhas_extrato', { usuarioId: U, data: dias(d), descricao: ds, valor: v, status: st, lancamentoId: null, origem: o }));
}

function semearRoda() {
  const h = new Date();
  const tri = (back) => { const d = new Date(h.getFullYear(), h.getMonth() - 3 * back, 15); return { t: trimestreDe(fmtData(d)), dia: fmtData(new Date(d.getFullYear(), d.getMonth() + 2, 20)) }; };
  const nota = (v) => ({ agendamento: v[0], negociacao: v[1], financas: v[2], clientes: v[3], marketing: v[4], operacional: v[5], equipe: v[6], inovacao: v[7] });
  const hist = [
    [4, [5, 4, 4, 6, 3, 5, 4, 3], null],
    [3, [6, 5, 5, 7, 4, 6, 5, 4], 'Passei a usar a agenda online e as faltas diminuíram. Preciso organizar melhor as finanças.'],
    [2, [7, 6, 6, 7, 5, 7, 5, 5], null],
    [1, [8, 6, 7, 8, 6, 7, 6, 6], 'Controle de caixa em dia e primeiras parcerias com afiliados. Meta: investir em marketing e contratar uma auxiliar.'],
  ];
  hist.forEach(([back, v, desc]) => {
    const { t, dia } = tri(back);
    db.inserir('avaliacoes_roda', { usuarioId: ID.MEI_PREMIUM, trimestre: t, ...nota(v), descricao: desc, atualizadoEm: `${dia > hoje() ? hoje() : dia}T10:30:00` });
  });
  const t = tri(1);
  db.inserir('avaliacoes_roda', { usuarioId: ID.MEI_GRATIS, trimestre: t.t, ...nota([6, 5, 4, 7, 3, 6, 2, 3]), descricao: 'Foco em fidelizar os clientes de sempre.', atualizadoEm: `${t.dia}T09:00:00` });
}

semear(() => { semearCaixa(); semearRoda(); });
