import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { origin: 'http://demo.local' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
const nucleo = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
await import('../src/demo/mei-financeiro.js');
nucleo.instalar();
const { dias } = nucleo;
const tk = (id) => 'demo.' + btoa(JSON.stringify({ id, admin: id === 1, t: 1 }));
async function api(m, c, corpo, id = ID.MEI_PREMIUM) {
  const r = await window.fetch(c, { method: m, headers: { Authorization: 'Bearer ' + tk(id) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let d = null; try { d = await r.clone().json(); } catch {}
  return { s: r.status, d };
}
const U = ID.MEI_PREMIUM;
let r;

// premium x gratuito
for (const [m, c] of [['GET', `/api/caixa/fluxo?usuarioId=${ID.MEI_GRATIS}&dias=30`], ['GET', `/api/caixa/lancamentos?usuarioId=${ID.MEI_GRATIS}`], ['GET', `/api/conciliacao?usuarioId=${ID.MEI_GRATIS}`], ['GET', `/api/kpis?usuarioId=${ID.MEI_GRATIS}&dias=90`], ['GET', `/api/painel/analytics?usuarioId=${ID.MEI_GRATIS}&meses=6`]]) {
  r = await api(m, c, undefined, ID.MEI_GRATIS); assert.equal(r.s, 403, c); assert.match(r.d.erro, /Premium/);
}
assert.equal((await api('GET', `/api/caixa/lancamentos?usuarioId=${ID.MEI_GRATIS}`, undefined, ID.MEI_GRATIS)).d.erro, 'O Fluxo de Caixa é um recurso do plano Premium. Assine para liberar.');
assert.equal((await api('GET', `/api/painel/resumo?usuarioId=${ID.MEI_GRATIS}`, undefined, ID.MEI_GRATIS)).s, 200);
assert.equal((await api('GET', `/api/roda-vida?usuarioId=${ID.MEI_GRATIS}`, undefined, ID.MEI_GRATIS)).s, 200);
assert.equal((await api('GET', `/api/caixa/lancamentos?usuarioId=${ID.CLIENTE_ANA}`)).s, 403);

// lançamentos
r = await api('GET', `/api/caixa/lancamentos?usuarioId=${U}`); assert.equal(r.s, 200);
console.log('lançamentos:', r.d.length, 'ex:', r.d[0]);
assert.ok(r.d.length >= 60 && r.d.length <= 110);
assert.deepEqual(Object.keys(r.d[0]).sort(), ['categoria', 'conciliado', 'data', 'descricao', 'id', 'realizado', 'tipo', 'valor']);
assert.ok(r.d.some((l) => !l.realizado && l.data < dias(0)), 'atrasados');
assert.ok(r.d.some((l) => !l.realizado && l.data > dias(0)), 'futuros');

// fluxo
for (const d of [30, 60, 90, 7]) {
  r = await api('GET', `/api/caixa/fluxo?usuarioId=${U}&dias=${d}`); assert.equal(r.s, 200);
  console.log(d, JSON.stringify({ ...r.d, semanas: r.d.semanas.length }));
  assert.equal(r.d.dias, d === 7 ? 30 : d);
  assert.equal(r.d.semanas.length, Math.floor(((d === 7 ? 30 : d) + 6) / 7));
  const ult = r.d.semanas.at(-1).saldo; assert.ok(Math.abs(ult - r.d.saldoFinal) < 0.005);
}

// validações
const base = { usuarioId: U, tipo: 'ENTRADA', descricao: 'Teste', categoria: 'Vendas', valor: 100, data: dias(0), realizado: true };
const casos = [
  [{ tipo: 'X' }, 'Escolha se é entrada ou saída.'], [{ descricao: ' ' }, 'Informe a descrição.'], [{ descricao: 'a'.repeat(151) }, 'A descrição deve ter no máximo 150 caracteres.'],
  [{ categoria: 'c'.repeat(41) }, 'A categoria deve ter no máximo 40 caracteres.'], [{ valor: 0 }, 'Informe um valor válido.'], [{ valor: null }, 'Informe um valor válido.'],
  [{ data: 'abc' }, 'Data inválida.'], [{ data: dias(-3000) }, 'Use uma data entre 5 anos atrás e 2 anos à frente.'], [{ data: dias(5) }, 'Um lançamento com data futura só pode ser previsto.'],
];
for (const [o, msg] of casos) { r = await api('POST', '/api/caixa/lancamentos', { ...base, ...o }); assert.equal(r.s, 400); assert.equal(r.d.erro, msg); }
r = await api('POST', '/api/caixa/lancamentos', { ...base, usuarioId: null }); assert.equal(r.s, 400); assert.equal(r.d.erro, 'Informe o usuário.');
const antes = (await api('GET', `/api/caixa/fluxo?usuarioId=${U}&dias=30`)).d;
r = await api('POST', '/api/caixa/lancamentos', base); assert.equal(r.s, 201); const novo = r.d;
let depois = (await api('GET', `/api/caixa/fluxo?usuarioId=${U}&dias=30`)).d;
assert.ok(Math.abs(depois.saldoAtual - antes.saldoAtual - 100) < 0.005);
r = await api('POST', '/api/caixa/lancamentos', { ...base, descricao: 'Futuro', realizado: false, data: dias(10), valor: 50 }); const fut = r.d;
r = await api('POST', `/api/caixa/lancamentos/${fut.id}/realizar`, { usuarioId: U }); assert.equal(r.d.realizado, true); assert.equal(r.d.data, dias(0));
r = await api('POST', `/api/caixa/lancamentos/${fut.id}/realizar`, { usuarioId: U }); assert.equal(r.d.realizado, false);
r = await api('PUT', `/api/caixa/lancamentos/${fut.id}`, { ...base, descricao: 'Editado', realizado: false, data: dias(4) }); assert.equal(r.d.descricao, 'Editado');
r = await api('POST', `/api/caixa/lancamentos/${fut.id}/realizar`, { usuarioId: ID.MEI_DOCES }); assert.equal(r.s, 403);
r = await api('DELETE', `/api/caixa/lancamentos/${fut.id}?usuarioId=${U}`); assert.equal(r.s, 204);
r = await api('DELETE', `/api/caixa/lancamentos/${fut.id}?usuarioId=${U}`); assert.equal(r.s, 404);
r = await api('DELETE', `/api/caixa/lancamentos/${novo.id}?usuarioId=${ID.MEI_PET}`); assert.equal(r.s, 403);
await api('DELETE', `/api/caixa/lancamentos/${novo.id}?usuarioId=${U}`);

// conciliação
r = await api('GET', `/api/conciliacao?usuarioId=${U}`); assert.equal(r.s, 200);
const cnt = (st) => r.d.filter((l) => l.status === st).length;
console.log('extrato:', r.d.length, cnt('PENDENTE'), cnt('CONCILIADO'), cnt('IGNORADO'), r.d[0]);
assert.ok(r.d.length >= 22 && cnt('PENDENTE') && cnt('CONCILIADO') && cnt('IGNORADO'));
assert.deepEqual(Object.keys(r.d[0]).sort(), ['data', 'descricao', 'id', 'lancamentoId', 'origem', 'status', 'valor']);
r = await api('POST', '/api/conciliacao/auto', { usuarioId: U }); console.log('auto', r.d); assert.ok(r.d.conciliadas >= 3);
r = await api('POST', '/api/conciliacao/importar', { usuarioId: U, linhas: [] }); assert.equal(r.d.erro, 'Nenhuma linha para importar.');
r = await api('POST', '/api/conciliacao/importar', { usuarioId: U, linhas: [{ data: 'x', descricao: 'ab', valor: 1 }] }); assert.equal(r.d.erro, 'Data inválida na linha "ab".');
r = await api('POST', '/api/conciliacao/importar', { usuarioId: U, linhas: [{ data: dias(0), descricao: 'ab', valor: 0 }] }); assert.equal(r.d.erro, 'Valor inválido na linha "ab".');
const lin = [{ data: dias(-1), descricao: 'PIX TESTE ZZ', valor: 77.5 }, { data: dias(-1), descricao: 'pix teste zz', valor: 77.5 }];
r = await api('POST', '/api/conciliacao/importar', { usuarioId: U, linhas: lin }); assert.deepEqual(r.d, { importadas: 1, duplicadas: 1, conciliadas: 0 });
r = await api('POST', '/api/conciliacao/simular', { usuarioId: U }); console.log('simular', r.d); assert.equal(r.s, 200);
let ex = (await api('GET', `/api/conciliacao?usuarioId=${U}`)).d;
const pix = ex.find((l) => l.descricao === 'PIX TESTE ZZ');
r = await api('POST', `/api/conciliacao/${pix.id}/criar-lancamento`, { usuarioId: U, categoria: 'Vendas' }); assert.equal(r.d.status, 'CONCILIADO'); assert.ok(r.d.lancamentoId);
r = await api('POST', `/api/conciliacao/${pix.id}/ignorar`, { usuarioId: U }); assert.equal(r.d.erro, 'Esta linha já foi tratada.');
r = await api('POST', `/api/conciliacao/${pix.id}/desfazer`, { usuarioId: U }); assert.equal(r.d.status, 'PENDENTE'); assert.equal(r.d.lancamentoId, null);
r = await api('POST', `/api/conciliacao/${pix.id}/conciliar`, { usuarioId: U }); assert.equal(r.d.erro, 'Escolha o lançamento.');
const ls = (await api('GET', `/api/caixa/lancamentos?usuarioId=${U}`)).d;
const saida = ls.find((l) => l.tipo === 'SAIDA' && !l.conciliado);
r = await api('POST', `/api/conciliacao/${pix.id}/conciliar`, { usuarioId: U, lancamentoId: saida.id }); assert.equal(r.d.erro, 'Entrada só concilia com entrada, e saída com saída.');
r = await api('POST', `/api/conciliacao/${pix.id}/ignorar`, { usuarioId: U }); assert.equal(r.d.status, 'IGNORADO');
r = await api('POST', `/api/conciliacao/${pix.id}/desfazer`, { usuarioId: U }); assert.equal(r.d.status, 'PENDENTE');
r = await api('POST', `/api/conciliacao/${pix.id}/ignorar`, { usuarioId: ID.MEI_PET }); assert.equal(r.s, 403);
r = await api('DELETE', `/api/conciliacao/${pix.id}?usuarioId=${U}`); assert.equal(r.s, 204);
const conc = ex.find((l) => l.status === 'CONCILIADO');
const lc = (await api('GET', `/api/caixa/lancamentos?usuarioId=${U}`)).d.find((l) => l.id === conc.lancamentoId);
assert.equal(lc.conciliado, true);
r = await api('PUT', `/api/caixa/lancamentos/${lc.id}`, { ...lc, usuarioId: U }); assert.match(r.d.erro, /já foi conciliado/);

// kpis
for (const d of [30, 90, 365]) { r = await api('GET', `/api/kpis?usuarioId=${U}&dias=${d}`); assert.equal(r.s, 200); console.log('kpi', d, JSON.stringify(r.d)); }
// painel
r = await api('GET', `/api/painel/resumo?usuarioId=${U}`); assert.equal(r.s, 200); console.log('resumo', JSON.stringify(r.d));
assert.equal(r.d.meses.length, 6); assert.ok(r.d.meses.at(-1).caixa > 0);
r = await api('GET', `/api/painel/analytics?usuarioId=${U}&meses=6`); assert.equal(r.s, 200); assert.equal(r.d.serie.length, 6);
const soma = r.d.serie.reduce((a, m) => a + m.caixa, 0); assert.ok(Math.abs(soma - r.d.receitaCaixa) < 0.01);
r = await api('GET', `/api/painel/analytics?usuarioId=${U}&meses=3`); assert.equal(r.d.meses, 12);
// roda
r = await api('GET', `/api/roda-vida?usuarioId=${U}`); console.log('roda', r.d.trimestreAtual, r.d.avaliacoes.map((a) => a.trimestre + ':' + a.media));
assert.equal(r.d.avaliacoes.length, 4);
const notas = { agendamento: 8, negociacao: 7, financas: 8, clientes: 9, marketing: 6, operacional: 8, equipe: 6, inovacao: 7 };
r = await api('POST', '/api/roda-vida', { usuarioId: U, notas: { ...notas, equipe: 11 } }); assert.equal(r.d.erro, 'A nota de Equipe deve ser de 0 a 10.');
r = await api('POST', '/api/roda-vida', { usuarioId: U, notas, descricao: 'x'.repeat(501) }); assert.equal(r.d.erro, 'A descrição deve ter no máximo 500 caracteres.');
r = await api('POST', '/api/roda-vida', { usuarioId: U }); assert.equal(r.d.erro, 'Informe as notas.');
r = await api('POST', '/api/roda-vida', { usuarioId: U, notas, descricao: ' Meta do trimestre ' }); assert.equal(r.s, 200); assert.equal(r.d.descricao, 'Meta do trimestre'); assert.equal(r.d.media, 7.4);
r = await api('POST', '/api/roda-vida', { usuarioId: U, notas: { ...notas, marketing: 8 } });
r = await api('GET', `/api/roda-vida?usuarioId=${U}`); assert.equal(r.d.avaliacoes.length, 5); assert.equal(r.d.avaliacoes[0].trimestre, r.d.trimestreAtual); assert.equal(r.d.avaliacoes[0].marketing, 8);
console.log('OK');
