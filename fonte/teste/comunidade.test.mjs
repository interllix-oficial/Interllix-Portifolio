import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { href: 'http://demo.local/', origin: 'http://demo.local' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
const nucleo = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
await import('../src/demo/comunidade.js');
nucleo.instalar();
const tok = (id) => 'demo.' + btoa(JSON.stringify({ id, admin: id === 1, t: 1 }));
async function api(m, p, corpo, id) {
  const r = await window.fetch(p, { method: m, headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: 'Bearer ' + tok(id) } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let d = null; try { d = await r.clone().json(); } catch {}
  return { s: r.status, d };
}
const A = ID.ADMIN, P = ID.MEI_PREMIUM, G = ID.MEI_GRATIS;
let r;
// diretório
r = await api('GET', `/api/influenciadores?usuarioId=${P}`, undefined, P);
assert.equal(r.s, 200); assert.equal(r.d.length, 6); assert.ok(r.d[0].seguidores > 0 && !('status' in r.d[0]));
assert.equal((await api('GET', `/api/influenciadores?usuarioId=${ID.CLIENTE_ANA}`, undefined, ID.CLIENTE_ANA)).s, 403);
// portal
r = await api('GET', `/api/influenciador-portal?usuarioId=${ID.INFLUENCIADOR_JULIA}`, undefined, ID.INFLUENCIADOR_JULIA);
assert.equal(r.d.existe, true); assert.equal(r.d.status, 'ATIVO');
assert.equal((await api('GET', `/api/influenciador-portal?usuarioId=${P}`, undefined, P)).s, 403);
r = await api('POST', '/api/influenciador-portal', { usuarioId: ID.INFLUENCIADOR_JULIA, nome: 'Julia M', nicho: 'Beleza', plataforma: 'Instagram', seguidores: 1000, engajamento: 12.34, alcance: 5000, ticketMin: 500, ticketMax: 100, email: 'a@b.com' }, ID.INFLUENCIADOR_JULIA);
assert.equal(r.s, 400); assert.match(r.d.erro, /faixa de preço/);
r = await api('POST', '/api/influenciador-portal', { usuarioId: ID.INFLUENCIADOR_JULIA, nome: 'Julia M', nicho: 'Beleza', plataforma: 'Instagram', seguidores: 1000, engajamento: 12.34, alcance: 5000 }, ID.INFLUENCIADOR_JULIA);
assert.match(r.d.erro, /ao menos um contato/);
r = await api('POST', '/api/influenciador-portal', { usuarioId: ID.INFLUENCIADOR_JULIA, nome: 'Julia M', nicho: 'Beleza', plataforma: 'Instagram', seguidores: 1000, engajamento: 12.34, alcance: 5000, telefone: '(71) 99999-1234' }, ID.INFLUENCIADOR_JULIA);
assert.equal(r.s, 200); assert.equal(r.d.status, 'PENDENTE'); assert.equal(r.d.engajamento, 12.3); assert.equal(r.d.telefone, '71999991234');
assert.equal((await api('GET', `/api/influenciadores?usuarioId=${P}`, undefined, P)).d.length, 5);
// admin influenciadores
assert.equal((await api('GET', '/api/admin/influenciadores', undefined, P)).s, 403);
r = await api('GET', '/api/admin/influenciadores', undefined, A); assert.equal(r.d.length, 8); assert.ok('usuarioId' in r.d[0]);
const julia = r.d.find((i) => i.usuarioId === ID.INFLUENCIADOR_JULIA);
r = await api('POST', `/api/admin/influenciadores/${julia.id}/status`, { status: 'ATIVO' }, A); assert.equal(r.d.status, 'ATIVO');
assert.equal((await api('POST', `/api/admin/influenciadores/${julia.id}/status`, { status: 'X' }, A)).d.erro, 'Status inválido.');
r = await api('POST', '/api/admin/influenciadores', { nome: 'Novo', nicho: 'Moda', plataforma: 'TikTok', seguidores: 10, engajamento: 2, alcance: 3, email: 'x@y.com' }, A);
assert.equal(r.s, 201); assert.equal(r.d.status, 'ATIVO');
assert.equal((await api('DELETE', `/api/admin/influenciadores/${r.d.id}`, undefined, A)).s, 204);
assert.equal((await api('DELETE', `/api/admin/influenciadores/${r.d.id}`, undefined, A)).s, 404);
// anúncios
assert.deepEqual((await api('GET', `/api/anuncios/ativos?usuarioId=${P}`, undefined, P)).d, []);
assert.equal((await api('GET', `/api/anuncios/exibir?usuarioId=${P}`, undefined, P)).s, 204);
r = await api('GET', `/api/anuncios/ativos?usuarioId=${G}`, undefined, G);
assert.ok(r.d.length >= 2, 'zé vê anúncios'); assert.deepEqual(Object.keys(r.d[0]).sort(), ['anunciante', 'id', 'link', 'texto', 'titulo']);
assert.ok(!r.d.some((a) => a.anunciante === 'CredMei' || a.anunciante === 'Sebrae Cursos Online'));
const aid = r.d[0].id;
r = await api('GET', '/api/admin/anuncios', undefined, A); const antes = r.d.find((a) => a.id === aid);
await api('POST', `/api/anuncios/${aid}/impressao`, {}, G); await api('POST', `/api/anuncios/${aid}/clique`, {}, G);
r = await api('GET', '/api/admin/anuncios', undefined, A); const dep = r.d.find((a) => a.id === aid);
assert.equal(dep.impressoes, antes.impressoes + 1); assert.equal(dep.cliques, antes.cliques + 1); assert.equal(r.d.length, 5); assert.ok(dep.ctr > 0);
assert.equal((await api('GET', `/api/anuncios/exibir?usuarioId=${G}`, undefined, G)).s, 200);
r = await api('POST', '/api/admin/anuncios', { anunciante: 'X', titulo: 'T', texto: 'tx', link: 'javascript:alert(1)' }, A); assert.equal(r.d.erro, 'O link deve começar com http:// ou https://.');
r = await api('POST', '/api/admin/anuncios', { anunciante: 'X', titulo: 'T', texto: 'tx', inicio: '2026-05-10', fim: '2026-05-01' }, A); assert.equal(r.d.erro, 'O fim não pode ser antes do início.');
r = await api('POST', '/api/admin/anuncios', { anunciante: 'X', titulo: 'T', texto: 'tx', segmento: 'zzz' }, A); assert.equal(r.d.erro, 'Segmento inválido.');
r = await api('POST', '/api/admin/anuncios', { anunciante: 'Padaria', titulo: 'T', texto: 'tx', link: 'https://a.com', valorContratado: 100.456, segmento: 'novos' }, A);
assert.equal(r.s, 201); assert.equal(r.d.segmento, 'NOVOS'); assert.equal(r.d.valorContratado, 100.46); assert.equal(r.d.ativo, true);
r = await api('POST', `/api/admin/anuncios/${r.d.id}/ativo`, { ativo: false }, A); assert.equal(r.d.ativo, false);
assert.equal((await api('DELETE', `/api/admin/anuncios/${r.d.id}`, undefined, A)).s, 204);
assert.equal((await api('POST', '/api/admin/anuncios/999/ativo', { ativo: true }, A)).s, 404);
// tickets
r = await api('GET', `/api/tickets?usuarioId=${P}`, undefined, P); assert.equal(r.d.length, 3); assert.ok(r.d[0].id > r.d[1].id);
assert.deepEqual(Object.keys(r.d[0]).sort(), ['assunto', 'atualizadoEm', 'categoria', 'criadoEm', 'id', 'mensagem', 'resposta', 'status']);
assert.equal((await api('GET', `/api/tickets?usuarioId=${A}`, undefined, A)).s, 403);
assert.equal((await api('POST', '/api/tickets', { usuarioId: P, categoria: 'X', assunto: 'a', mensagem: 'b' }, P)).d.erro, 'Escolha o tipo do chamado.');
assert.equal((await api('POST', '/api/tickets', { usuarioId: P, categoria: 'duvida', assunto: ' ', mensagem: 'b' }, P)).d.erro, 'Informe o assunto.');
r = await api('POST', '/api/tickets', { usuarioId: P, categoria: 'duvida', assunto: 'Teste', mensagem: 'Olá' }, P); assert.equal(r.s, 201); assert.equal(r.d.status, 'ABERTO'); assert.equal(r.d.categoria, 'DUVIDA');
const tid = r.d.id;
r = await api('POST', '/api/tickets/denuncia', { usuarioId: P, influenciadorId: julia.id, motivo: 'Spam' }, P); assert.equal(r.s, 201); assert.match(r.d.assunto, /^Denúncia: Julia M/);
assert.equal((await api('POST', '/api/tickets/denuncia', { usuarioId: P, influenciadorId: 9999, motivo: 'Spam' }, P)).s, 404);
assert.equal((await api('POST', '/api/tickets/denuncia', { usuarioId: ID.CLIENTE_ANA, influenciadorId: julia.id, motivo: 'Spam' }, ID.CLIENTE_ANA)).s, 403);
for (let i = 0; i < 3; i++) r = await api('POST', '/api/tickets', { usuarioId: P, categoria: 'PROBLEMA', assunto: 'x' + i, mensagem: 'm' }, P);
assert.equal(r.s, 429); assert.match(r.d.erro, /5 chamados em aberto/);
// admin tickets
r = await api('GET', '/api/admin/tickets?status=ABERTO', undefined, A); assert.ok(r.d.length >= 3 && r.d.every((t) => t.status === 'ABERTO')); assert.ok(r.d[0].usuarioEmail);
r = await api('POST', `/api/admin/tickets/${tid}`, { status: 'RESOLVIDO', resposta: 'Resolvido!' }, A); assert.equal(r.d.status, 'RESOLVIDO'); assert.equal(r.d.resposta, 'Resolvido!');
assert.equal((await api('POST', `/api/admin/tickets/${tid}`, { status: 'XX' }, A)).d.erro, 'Status inválido.');
assert.equal((await api('POST', '/api/admin/tickets/9999', { status: 'ABERTO' }, A)).s, 404);
r = await api('GET', `/api/tickets?usuarioId=${P}`, undefined, P); assert.equal(r.d.find((t) => t.id === tid).resposta, 'Resolvido!');
// NPS
assert.equal((await api('GET', `/api/nps/pendente?usuarioId=${P}`, undefined, P)).d.perguntar, false);
assert.equal((await api('GET', `/api/nps/pendente?usuarioId=${G}`, undefined, G)).d.perguntar, false);
assert.equal((await api('GET', `/api/nps/pendente?usuarioId=${A}`, undefined, A)).s, 403);
assert.equal((await api('POST', '/api/nps', { usuarioId: P, nota: 11 }, P)).d.erro, 'A nota deve ficar entre 0 e 10.');
r = await api('POST', '/api/nps', { usuarioId: P, nota: 10, comentario: 'Excelente' }, P); assert.equal(r.s, 409); // já respondeu há 20 dias (seed)
assert.equal((await api('POST', '/api/nps', { usuarioId: P, nota: 9 }, P)).s, 409);
assert.equal((await api('GET', `/api/nps/pendente?usuarioId=${P}`, undefined, P)).d.perguntar, false);
r = await api('GET', '/api/admin/nps', undefined, A);
assert.ok(r.d.ultimas.length >= 30 && r.d.ultimas.length <= 50);
const s = r.d.resumo; assert.equal(s.respostas, s.promotores + s.neutros + s.detratores); assert.ok(s.nps > 0 && s.respostas >= 27);
assert.deepEqual(Object.keys(r.d.ultimas[0]).sort(), ['comentario', 'criadoEm', 'id', 'nota', 'usuarioNome']);
console.log('NPS', s, 'OK comunidade');
