import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { origin: 'http://demo.local' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
const nucleo = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
await import('../src/demo/mei-suprimentos.js');
nucleo.instalar();
const tok = (id) => 'demo.' + btoa(JSON.stringify({ id, admin: false, t: 1 }));
async function api(m, url, corpo, id = ID.MEI_PREMIUM) {
  const r = await window.fetch(url, { method: m, headers: { Authorization: 'Bearer ' + tok(id), 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let dados = null; try { dados = await r.clone().json(); } catch {}
  return { s: r.status, d: dados };
}
const U = ID.MEI_PREMIUM, Z = ID.MEI_GRATIS;
let r;
r = await api('GET', `/api/fornecedores?usuarioId=${U}`); assert.equal(r.s, 200); assert.equal(r.d.length, 6);
assert.ok(r.d.every((f) => Array.isArray(f.produtos) && typeof f.totalComprado === 'number'));
const atacado = r.d.find((f) => f.nome.startsWith('Atacado'));
assert.ok(atacado.qtdCompras >= 4 && atacado.totalComprado > 0);
r = await api('GET', `/api/fornecedores/matriz?usuarioId=${U}`); assert.equal(r.s, 200);
assert.ok(r.d.pontos.length >= 4 && r.d.semDados.length >= 1); assert.ok(r.d.pontos.every((p) => p.indiceCusto >= 1));
r = await api('GET', `/api/fornecedores/matriz?usuarioId=${Z}`, undefined, Z); assert.equal(r.s, 403); assert.equal(r.d.erro, 'A Matriz Custo × Qualidade é um recurso do plano Premium. Assine para liberar.');
// fornecedor CRUD + validações
r = await api('POST', '/api/fornecedores', { usuarioId: U, nome: '' }); assert.equal(r.s, 400); assert.equal(r.d.erro, 'Informe o nome do fornecedor.');
r = await api('POST', '/api/fornecedores', { usuarioId: U, nome: 'X', cnpj: '123' }); assert.equal(r.d.erro, 'O CNPJ deve ter 14 dígitos.');
r = await api('POST', '/api/fornecedores', { usuarioId: U, nome: 'X', telefone: '123' }); assert.equal(r.d.erro, 'Informe o telefone com DDD (10 ou 11 dígitos).');
r = await api('POST', '/api/fornecedores', { usuarioId: U, nome: 'X', avaliacao: 9 }); assert.equal(r.d.erro, 'A avaliação vai de 1 a 5 estrelas.');
r = await api('POST', '/api/fornecedores', { usuarioId: U, nome: ' Novo Forn ', telefone: '(71) 99999-1111', cnpj: '12.345.678/0001-95', avaliacao: 4 });
assert.equal(r.s, 201); assert.equal(r.d.telefone, '71999991111'); assert.equal(r.d.nome, 'Novo Forn'); const nf = r.d.id;
r = await api('PUT', `/api/fornecedores/${nf}`, { usuarioId: U, nome: 'Novo Forn 2' }); assert.equal(r.s, 200); assert.equal(r.d.nome, 'Novo Forn 2');
r = await api('PUT', `/api/fornecedores/${nf}`, { usuarioId: Z, nome: 'Hack' }, Z); assert.equal(r.s, 403); assert.equal(r.d.erro, 'Este fornecedor pertence a outro usuário.');
r = await api('POST', `/api/fornecedores/${nf}/produtos`, { usuarioId: U, nome: 'Item A', precoCusto: 10.456 }); assert.equal(r.s, 201); assert.equal(r.d.precoCusto, 10.46); const pid = r.d.id;
r = await api('POST', `/api/fornecedores/${nf}/produtos`, { usuarioId: U, nome: 'Item B', precoCusto: -1 }); assert.equal(r.d.erro, 'Informe um preço válido.');
r = await api('DELETE', `/api/fornecedores/${nf}/produtos/9999?usuarioId=${U}`); assert.equal(r.s, 404);
r = await api('DELETE', `/api/fornecedores/${nf}/produtos/${pid}?usuarioId=${U}`); assert.equal(r.s, 204);
// compras
r = await api('GET', `/api/compras?usuarioId=${U}`); assert.equal(r.d.length, 12); assert.ok(r.d[0].data >= r.d[11].data);
assert.ok('total' in r.d[0] && 'fornecedorNome' in r.d[0]);
r = await api('POST', '/api/compras', { usuarioId: U, fornecedorId: nf, produto: 'Esmalte Gel Nude', quantidade: 10, precoUnitario: 10.5, data: nucleo.dias(1) }); assert.equal(r.d.erro, 'A data da compra não pode ser no futuro.');
r = await api('POST', '/api/compras', { usuarioId: U, fornecedorId: nf, produto: 'Esmalte Gel Nude', quantidade: 0, precoUnitario: 10.5 }); assert.equal(r.d.erro, 'Informe uma quantidade válida.');
r = await api('GET', `/api/estoque?usuarioId=${U}`); const esm0 = r.d.itens.find((i) => i.nome === 'Esmalte Gel Nude');
r = await api('POST', '/api/compras', { usuarioId: U, fornecedorId: nf, produto: 'esmalte gel nude', quantidade: 10, precoUnitario: 10.5 }); assert.equal(r.s, 201); assert.equal(r.d.total, 105); const cid = r.d.id;
r = await api('GET', `/api/estoque?usuarioId=${U}`); const esm1 = r.d.itens.find((i) => i.nome === 'Esmalte Gel Nude');
assert.equal(esm1.quantidade, esm0.quantidade + 10); assert.equal(esm1.custoUnitario, 10.5);
r = await api('DELETE', `/api/compras/${cid}?usuarioId=${Z}`, undefined, Z); assert.equal(r.s, 403);
r = await api('DELETE', `/api/compras/${cid}?usuarioId=${U}`); assert.equal(r.s, 204);
// excluir fornecedor mantém compras
r = await api('POST', '/api/compras', { usuarioId: U, fornecedorId: nf, produto: 'Teste', quantidade: 1, precoUnitario: 1 });
r = await api('DELETE', `/api/fornecedores/${nf}?usuarioId=${U}`); assert.equal(r.s, 204);
r = await api('GET', `/api/compras?usuarioId=${U}`); const orf = r.d.find((x) => x.produto === 'Teste'); assert.equal(orf.fornecedorId, null); assert.equal(orf.fornecedorNome, 'Novo Forn 2');
// estoque
r = await api('GET', `/api/estoque?usuarioId=${U}`); assert.equal(r.d.premium, true); assert.equal(r.d.limite, 0); assert.equal(r.d.itens.length, 14);
assert.ok(r.d.itens.some((i) => i.situacao === 'ZERADO') && r.d.itens.some((i) => i.situacao === 'BAIXO') && r.d.itens.some((i) => i.situacao === 'OK'));
r = await api('GET', `/api/estoque?usuarioId=${Z}`, undefined, Z); assert.equal(r.d.premium, false); assert.equal(r.d.limite, 10); assert.equal(r.d.usados, 4);
r = await api('GET', `/api/estoque?usuarioId=${ID.CLIENTE_ANA}`, undefined, ID.CLIENTE_ANA); assert.equal(r.s, 403); assert.equal(r.d.erro, 'Recurso exclusivo de profissionais.');
for (let k = 0; k < 6; k++) { r = await api('POST', '/api/estoque', { usuarioId: Z, nome: 'Item ' + k, quantidade: 1 }, Z); assert.equal(r.s, 201); }
r = await api('POST', '/api/estoque', { usuarioId: Z, nome: 'Extra' }, Z); assert.equal(r.s, 403);
assert.equal(r.d.erro, 'Você atingiu o limite de 10 produtos do plano Gratuito. Assine o Premium para controlar o estoque sem limite.');
r = await api('POST', '/api/estoque', { usuarioId: U, nome: 'Novo', quantidade: 2, estoqueMinimo: 3, qtdReposicao: 0 }); assert.equal(r.d.erro, 'A quantidade de reposição deve ser de pelo menos 1.');
r = await api('POST', '/api/estoque', { usuarioId: U, nome: 'Novo Item', quantidade: 2, estoqueMinimo: 3, custoUnitario: 5 }); assert.equal(r.s, 201);
assert.equal(r.d.situacao, 'BAIXO'); assert.equal(r.d.valorEmEstoque, 10); assert.equal(r.d.qtdReposicao, 10); const iid = r.d.id;
r = await api('PUT', `/api/estoque/${iid}`, { usuarioId: U, nome: 'Novo Item', quantidade: 20, estoqueMinimo: 3, custoUnitario: 5 }); assert.equal(r.d.situacao, 'OK');
r = await api('POST', `/api/estoque/${iid}/ajuste`, { usuarioId: U, delta: 0 }); assert.equal(r.d.erro, 'Informe a quantidade a somar ou retirar.');
r = await api('POST', `/api/estoque/${iid}/ajuste`, { usuarioId: U, delta: -50 }); assert.equal(r.d.erro, 'O estoque não pode ficar negativo (hoje há 20).');
r = await api('POST', `/api/estoque/${iid}/ajuste`, { usuarioId: U, delta: -18, motivo: 'uso' }); assert.equal(r.d.quantidade, 2);
r = await api('GET', `/api/estoque/reposicao?usuarioId=${U}`); assert.equal(r.s, 200);
assert.ok(r.d.length >= 5); assert.equal(r.d[0].quantidade, 0); assert.ok(r.d.some((x) => x.origemSugestao === 'MAIS_BARATO')); assert.ok(r.d.some((x) => x.origemSugestao === 'SEM_FORNECEDOR'));
const esm = r.d.find((x) => x.nome === 'Máscara de Hidratação 500g'); assert.equal(esm.fornecedorNome, 'Beleza Distribuidora Salvador'); assert.equal(esm.precoCusto, 46.5);
r = await api('GET', `/api/estoque/reposicao?usuarioId=${Z}`, undefined, Z); assert.equal(r.s, 403); assert.equal(r.d.erro, 'O gatilho de reposição é um recurso do plano Premium. Assine para liberar.');
r = await api('DELETE', `/api/estoque/${iid}?usuarioId=${Z}`, undefined, Z); assert.equal(r.s, 403); assert.equal(r.d.erro, 'Este item pertence a outro usuário.');
r = await api('DELETE', `/api/estoque/${iid}?usuarioId=${U}`); assert.equal(r.s, 204);
r = await api('DELETE', `/api/estoque/${iid}?usuarioId=${U}`); assert.equal(r.s, 404); assert.equal(r.d.erro, 'Item não encontrado.');
// cotação
r = await api('GET', `/api/fornecedores?usuarioId=${U}`); const ids = r.d.slice(0, 2).map((f) => f.id);
r = await api('POST', '/api/cotacoes', { usuarioId: U, itens: [{ produto: 'Shampoo Profissional 1L', quantidade: 12 }], fornecedorIds: ids }); assert.equal(r.s, 200);
assert.equal(r.d.length, 2); assert.ok(r.d[0].mensagem.includes('• 12x Shampoo Profissional 1L') && r.d[0].mensagem.startsWith('Olá, ') && r.d[0].mensagem.includes('Aqui é Studio Bela.'));
assert.ok(r.d[0].link.startsWith('https://wa.me/55')); 
const semTel = (await api('GET', `/api/fornecedores?usuarioId=${U}`)).d.find((f) => f.nome.startsWith('Depil'));
r = await api('POST', '/api/cotacoes', { usuarioId: U, itens: [{ produto: 'A', quantidade: 1 }], fornecedorIds: [semTel.id] }); assert.equal(r.d[0].link, null); assert.equal(r.d[0].telefone, null);
r = await api('POST', '/api/cotacoes', { usuarioId: U, itens: [], fornecedorIds: ids }); assert.equal(r.d.erro, 'Escolha ao menos um produto para cotar.');
r = await api('POST', '/api/cotacoes', { usuarioId: Z, itens: [{ produto: 'A', quantidade: 1 }], fornecedorIds: ids }, Z); assert.equal(r.s, 403);
for (const id of [ID.MEI_DOCES, ID.MEI_PET]) { r = await api('GET', `/api/estoque?usuarioId=${id}`, undefined, id); assert.ok(r.d.itens.length >= 3); }
r = await api('GET', `/api/fornecedores?usuarioId=${Z}`, undefined, Z); assert.equal(r.d.length, 3);
console.log('OK: mei-suprimentos');
