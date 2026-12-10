import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { origin: 'http://demo.local' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
const N = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
// ordem invertida de propósito: afiliados semeia ANTES de mei-agenda (produtos_vitrine)
await import('../src/demo/afiliados.js');
await import('../src/demo/mei-agenda.js');
N.instalar();
const tk = (id) => N.emitirToken(N.db.buscar('usuarios', id));
async function api(m, c, corpo, id) {
  const r = await window.fetch(c, { method: m, headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: 'Bearer ' + tk(id) } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let dados = null; try { dados = await r.clone().json(); } catch {}
  return { s: r.status, d: dados };
}
const ok = (r, s = 200) => assert.equal(r.s, s, JSON.stringify(r.d));
const AF = ID.AFILIADO, SB = ID.MEI_PREMIUM;
const q = `afiliadoId=${AF}`;

// ofertas
let r = await api('GET', `/api/afiliado-portal/ofertas?${q}`, undefined, AF); ok(r);
assert.ok(r.d.length >= 15, 'ofertas premium: ' + r.d.length);
assert.deepEqual(Object.keys(r.d[0]).sort(), ['comissaoEstimada','comissaoPct','descricao','link','linkCodigo','meiId','meiNome','nome','preco','produtoId']);
assert.equal(r.d.filter((o) => o.linkCodigo).length, 5);
assert.ok(!r.d.some((o) => o.meiId === ID.MEI_GRATIS));
assert.equal(r.d[0].comissaoPct, 7.5);
const col = r.d.find((o) => o.nome === 'Coloração completa'); assert.equal(col.comissaoEstimada, 21); assert.equal(col.linkCodigo, 'BELA4K9M'); assert.match(col.link, /\?ref=BELA4K9M$/);
r = await api('GET', `/api/afiliado-portal/ofertas`, undefined, AF); ok(r, 400); assert.equal(r.d.erro, 'Informe o afiliado.');
r = await api('GET', `/api/afiliado-portal/ofertas?afiliadoId=${SB}`, undefined, SB); ok(r, 403); assert.equal(r.d.erro, 'Esta área é só para contas de afiliado.');
r = await api('GET', `/api/afiliado-portal/ofertas?afiliadoId=999`, undefined, AF); ok(r, 404);

// links
r = await api('GET', `/api/afiliado-portal/links?${q}`, undefined, AF); ok(r);
assert.equal(r.d.length, 5);
assert.deepEqual(Object.keys(r.d[0]).sort(), ['ativo','cliques','codigo','comissao','conversao','criadoEm','faturamento','id','link','meiNome','preco','produtoNome','vendas']);
assert.ok(r.d.every((l) => l.ativo && l.preco > 0));
const lBela = r.d.find((l) => l.codigo === 'BELA4K9M'); assert.equal(lBela.vendas, 4); assert.equal(lBela.faturamento, 1120); assert.equal(lBela.cliques, 142);
const naoOfertado = (await api('GET', `/api/afiliado-portal/ofertas?${q}`, undefined, AF)).d.find((o) => !o.linkCodigo);
r = await api('POST', '/api/afiliado-portal/links', { afiliadoId: AF, produtoId: naoOfertado.produtoId }, AF); ok(r, 201);
assert.equal(r.d.vendas, 0); assert.equal(r.d.codigo.length, 8); assert.equal(r.d.cliques, 0);
const novoId = r.d.id, novoCod = r.d.codigo;
r = await api('POST', '/api/afiliado-portal/links', { afiliadoId: AF, produtoId: naoOfertado.produtoId }, AF); ok(r, 200); assert.equal(r.d.id, novoId);
r = await api('POST', '/api/afiliado-portal/links', { afiliadoId: AF }, AF); ok(r, 400); assert.equal(r.d.erro, 'Escolha o produto.');
r = await api('POST', '/api/afiliado-portal/links', { afiliadoId: AF, produtoId: 9999 }, AF); ok(r, 404); assert.equal(r.d.erro, 'Produto não encontrado.');
const prodGratis = N.db.tabela('produtos_vitrine').find((p) => p.usuarioId === ID.MEI_GRATIS);
r = await api('POST', '/api/afiliado-portal/links', { afiliadoId: AF, produtoId: prodGratis.id }, AF); ok(r, 409); assert.equal(r.d.erro, 'Este produto não está disponível para afiliados.');
// excluir
r = await api('DELETE', `/api/afiliado-portal/links/${lBela.id}?${q}`, undefined, AF); ok(r, 409); assert.match(r.d.erro, /já tem vendas/);
r = await api('DELETE', `/api/afiliado-portal/links/${novoId}?afiliadoId=${SB}`, undefined, AF); ok(r, 403);
r = await api('DELETE', `/api/afiliado-portal/links/${novoId}?${q}`, undefined, AF); ok(r, 204);
r = await api('DELETE', `/api/afiliado-portal/links/${novoId}?${q}`, undefined, AF); ok(r, 404); assert.equal(r.d.erro, 'Link não encontrado.');

// resumo
r = await api('GET', `/api/afiliado-portal/resumo?${q}`, undefined, AF); ok(r);
assert.deepEqual(Object.keys(r.d).sort(), ['aPagar','comissaoTotal','conversao','cliques','faltaParaProximo','faturamento','links','nivel','paga','percentual','proximoNivel','vendas'].sort());
assert.equal(r.d.links, 5); assert.equal(r.d.vendas, 14); assert.equal(r.d.nivel, 'Prata'); assert.equal(r.d.proximoNivel, 'Ouro');
assert.equal(r.d.faturamento, 2191.8); assert.equal(r.d.faltaParaProximo, 2808.2);
assert.ok(r.d.aPagar > 0 && r.d.paga > 0); assert.equal(Math.round((r.d.aPagar + r.d.paga) * 100), Math.round(r.d.comissaoTotal * 100));
console.log('resumo', r.d);

// vendas
r = await api('GET', `/api/afiliado-portal/vendas?${q}`, undefined, AF); ok(r);
assert.equal(r.d.length, 14); assert.deepEqual(Object.keys(r.d[0]).sort(), ['comissao','comprador','data','id','linkCodigo','meiNome','percentual','produto','status','valor']);
assert.equal(r.d[0].status, 'A pagar'); assert.ok(r.d[0].data >= r.d[1].data);
assert.ok(r.d.some((v) => v.percentual === 5) && r.d.some((v) => v.percentual === 7.5));

// campanhas
r = await api('GET', `/api/afiliado-portal/campanhas?${q}`, undefined, AF); ok(r);
assert.equal(r.d.length, 2); assert.deepEqual(Object.keys(r.d[0]).sort(), ['assunto','data','destinatarios','enviados','erro','falhas','id','nome','parceiro','produto']);
assert.ok(r.d.some((c) => c.falhas === 1 && c.erro));
const links = (await api('GET', `/api/afiliado-portal/links?${q}`, undefined, AF)).d;
const lb = links.find((l) => l.codigo === 'BELA4K9M');
r = await api('GET', `/api/afiliado-portal/campanhas/base?${q}&linkId=${lb.id}`, undefined, AF); ok(r); assert.deepEqual(r.d, { clientesDoParceiro: 0, limite: 40 });
const form = { afiliadoId: AF, linkId: lb.id, nome: 'N', assunto: 'A', mensagem: 'M', contatos: '' };
r = await api('POST', '/api/afiliado-portal/campanhas', form, AF); ok(r, 400); assert.match(r.d.erro, /^Não há contatos para o disparo/);
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, nome: ' ' }, AF); ok(r, 400); assert.equal(r.d.erro, 'Informe o nome da campanha.');
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, assunto: '' }, AF); ok(r, 400); assert.equal(r.d.erro, 'Informe o assunto do e-mail.');
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, mensagem: '' }, AF); ok(r, 400); assert.equal(r.d.erro, 'Escreva a mensagem do e-mail.');
const muitos = Array.from({ length: 41 }, (_, i) => `a${i}@x.com`).join(', ');
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, contatos: muitos }, AF); ok(r, 400); assert.equal(r.d.erro, 'Cada disparo aceita no máximo 40 e-mails (você informou 41).');
N.db.inserir('clientes', { usuarioId: SB, nome: 'C1', emailClientes: 'c1@x.com' }); N.db.inserir('clientes', { usuarioId: SB, nome: 'C2', emailClientes: 'c2@x.com' });
r = await api('GET', `/api/afiliado-portal/campanhas/base?${q}&linkId=${lb.id}`, undefined, AF); assert.equal(r.d.clientesDoParceiro, 2);
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, contatos: 'a@x.com; b@x.com, ruim, c1@x.com' }, AF); ok(r);
assert.equal(r.d.destinatarios, 4); assert.equal(r.d.enviados, 4); assert.equal(r.d.falhas, 0); assert.equal(r.d.erro, null); assert.equal(r.d.parceiro, 'Studio Bela');
r = await api('GET', `/api/afiliado-portal/campanhas?${q}`, undefined, AF); assert.equal(r.d.length, 3); assert.equal(r.d[0].nome, 'N');
const outro = N.db.tabela('links_afiliado'); 
r = await api('POST', '/api/afiliado-portal/campanhas', { ...form, linkId: 9999 }, AF); ok(r, 404);

// landing pública (sem token)
r = await api('GET', '/api/ref/bela4k9m'); ok(r);
assert.deepEqual(Object.keys(r.d).sort(), ['afiliadoNome','codigo','descricao','meiNome','preco','produto']); assert.equal(r.d.afiliadoNome, 'Rafael Costa'); assert.equal(r.d.meiNome, 'Studio Bela'); assert.equal(r.d.preco, 280);
r = await api('GET', '/api/ref/NAOEXISTE'); ok(r, 404); assert.equal(r.d.erro, 'Link não encontrado.');
r = await api('POST', '/api/ref/BELA4K9M/clique'); ok(r, 204);
assert.equal((await api('GET', `/api/afiliado-portal/links?${q}`, undefined, AF)).d.find((l) => l.codigo === 'BELA4K9M').cliques, 143);
N.db.inserir('configuracoes', { chave: 'take_rate_pct', valor: '5.00' });
const c0 = { nome: 'Maria Silva', telefone: '71988887777', email: 'maria@x.com' };
r = await api('POST', '/api/ref/BELA4K9M/comprar', { ...c0, nome: ' ' }); ok(r, 400); assert.equal(r.d.erro, 'Informe o seu nome.');
r = await api('POST', '/api/ref/BELA4K9M/comprar', { ...c0, telefone: '123' }); ok(r, 400); assert.equal(r.d.erro, 'Informe o telefone com DDD (10 ou 11 dígitos).');
r = await api('POST', '/api/ref/BELA4K9M/comprar', { ...c0, email: 'xx' }); ok(r, 400); assert.equal(r.d.erro, 'E-mail inválido.');
r = await api('POST', '/api/ref/BELA4K9M/comprar', c0); ok(r, 201);
assert.deepEqual(r.d, { mensagem: 'Compra registrada! Studio Bela entrará em contato pelo telefone informado.', produto: 'Coloração completa', valor: 280, meiNome: 'Studio Bela' });
r = await api('GET', `/api/afiliado-portal/resumo?${q}`, undefined, AF); assert.equal(r.d.vendas, 15); assert.equal(r.d.faturamento, 2471.8);
r = await api('GET', `/api/afiliado-portal/vendas?${q}`, undefined, AF); assert.equal(r.d[0].comprador, 'Maria Silva'); assert.equal(r.d[0].comissao, 21); assert.equal(r.d[0].percentual, 7.5);

// lado do MEI
r = await api('GET', `/api/vendas-afiliados?meiId=${SB}`, undefined, SB); ok(r);
assert.ok(r.d.length >= 10); assert.deepEqual(Object.keys(r.d[0]).sort(), ['afiliado','comissao','comprador','data','id','percentual','produto','status','taxaPlataforma','taxaPlataformaPct','telefone','valor']);
assert.equal(r.d[0].afiliado, 'Rafael Costa'); assert.equal(r.d[0].taxaPlataformaPct, 5); assert.equal(r.d[0].telefone, '71988887777');
const pend = r.d.find((v) => v.status === 'A pagar');
r = await api('POST', `/api/vendas-afiliados/${pend.id}/pagar`, { meiId: ID.MEI_DOCES }, SB); ok(r, 403); assert.equal(r.d.erro, 'Esta venda pertence a outro usuário.');
r = await api('POST', `/api/vendas-afiliados/${pend.id}/pagar`, { meiId: SB }, SB); ok(r); assert.equal(r.d.status, 'Paga');
r = await api('POST', `/api/vendas-afiliados/${pend.id}/pagar`, { meiId: SB }, SB); ok(r, 409); assert.equal(r.d.erro, 'Esta comissão já foi marcada como paga.');
r = await api('POST', `/api/vendas-afiliados/99999/pagar`, { meiId: SB }, SB); ok(r, 404);
r = await api('GET', `/api/vendas-afiliados?meiId=${ID.MEI_GRATIS}`, undefined, ID.MEI_GRATIS); ok(r); assert.equal(r.d.length, 0);
r = await api('GET', `/api/vendas-afiliados?meiId=${ID.MEI_DOCES}`, undefined, ID.MEI_DOCES); assert.ok(r.d.length >= 2);

// produto apagado -> link inativo, landing 410
const pcol = N.db.tabela('produtos_vitrine').find((p) => p.nome === 'Kit Cuidados em Casa' && p.usuarioId === SB);
r = await api('DELETE', `/api/produtos/${pcol.id}?usuarioId=${SB}`, undefined, SB); ok(r, 204);
r = await api('GET', '/api/ref/KTBL3Z7P'); ok(r, 410); assert.equal(r.d.erro, 'Esta oferta não está mais disponível.');
r = await api('GET', `/api/afiliado-portal/links?${q}`, undefined, AF); const lk = r.d.find((l) => l.codigo === 'KTBL3Z7P'); assert.equal(lk.ativo, false); assert.equal(lk.preco, null);
// downgrade do MEI -> oferta some
N.db.buscar('usuarios', ID.MEI_PET).plano = 'GRATUITO';
r = await api('GET', '/api/ref/PETB6W4H'); ok(r, 410);
r = await api('POST', '/api/ref/PETB6W4H/clique'); ok(r, 410);
console.log('afiliados OK');
