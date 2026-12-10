// node teste/auth-admin.test.mjs
import { webcrypto } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { href: 'http://demo.local/', origin: 'http://demo.local', pathname: '/' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
if (!globalThis.btoa) { globalThis.btoa = (s) => Buffer.from(s, 'binary').toString('base64'); globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary'); }
const nucleo = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
const mod = await import('../src/demo/auth-admin.js');
nucleo.instalar();
async function api(metodo, caminho, corpo, token) {
  const r = await window.fetch(caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let dados = null; try { dados = await r.clone().json(); } catch {}
  return { status: r.status, dados, resposta: r };
}
let falhas = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log('FALHOU:', m); } };
const eq = (a, b, m) => ok(a === b, `${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`);

// ---- login
let r = await api('POST', '/api/auth/login', { email: 'mei@interllix.demo', senha: 'Demo@1234' });
eq(r.status, 200, 'login'); ok(r.dados.token && r.dados.plano === 'PREMIUM' && r.dados.tipo === 'Premium' && r.dados.perfil === 'MEI', 'campos do login');
const tk = r.dados.token, uid = r.dados.id;
eq((await api('GET', '/api/sessao', undefined, tk)).status, 204, 'sessao 204');
eq((await api('GET', '/api/sessao')).status, 401, 'sessao sem token');
r = await api('POST', '/api/auth/login', { email: 'mei@interllix.demo', senha: 'x' }); eq(r.status, 401, 'senha errada'); eq(r.dados.erro, 'E-mail ou senha incorretos.', 'msg 401');
r = await api('POST', '/api/auth/login', { email: '', senha: '' }); eq(r.status, 400, 'vazio'); eq(r.dados.erro, 'Informe e-mail e senha.', 'msg 400');
for (let i = 0; i < 4; i++) await api('POST', '/api/auth/login', { email: 'bloq@gmail.com', senha: 'x' });
r = await api('POST', '/api/auth/login', { email: 'bloq@gmail.com', senha: 'x' }); eq(r.status, 401, '5a falha ainda 401');
r = await api('POST', '/api/auth/login', { email: 'bloq@gmail.com', senha: 'x' }); eq(r.status, 429, 'bloqueio 429'); ok(/Muitas tentativas/.test(r.dados.erro), 'msg 429');

// ---- cadastros
r = await api('POST', '/api/auth/cadastro', { nome: 'Loja Nova', cnpj: '11.222.333/0001-81', email: 'lojanova@gmail.com', senha: 'senha1234' });
eq(r.status, 201, 'cadastro mei'); eq(r.dados.token, null, 'sem token'); eq(r.dados.cnpj, '11222333000181', 'cnpj digitos'); eq(r.dados.plano, 'GRATUITO', 'plano gratuito');
r = await api('POST', '/api/auth/cadastro', { nome: 'Loja Nova', cnpj: '11222333000181', email: 'outro@gmail.com', senha: 'senha1234' }); eq(r.status, 409, 'cnpj dup'); eq(r.dados.erro, 'Já existe uma conta cadastrada com este CNPJ.', 'msg cnpj');
r = await api('POST', '/api/auth/cadastro', { nome: 'x', cnpj: '123', email: 'a@gmail.com', senha: 'senha1234' }); eq(r.dados.erro, 'O CNPJ deve ter 14 dígitos.', 'cnpj curto');
r = await api('POST', '/api/auth/cadastro', { nome: 'x', cnpj: '11222333000199', email: 'a@empresa.com', senha: 'senha1234' }); eq(r.status, 400, 'email dominio');
r = await api('POST', '/api/auth/cadastro', { nome: 'x', cnpj: '11222333000199', email: 'lojanova@gmail.com', senha: 'senha1234' }); eq(r.status, 409, 'email dup');
r = await api('POST', '/api/auth/cadastro', { nome: 'x', cnpj: '11222333000199', email: 'a@gmail.com', senha: '123' }); eq(r.dados.erro, 'A senha deve ter no mínimo 8 caracteres.', 'senha curta');
r = await api('POST', '/api/auth/cadastro-cliente', { nome: 'Joana', email: 'joana@hotmail.com', telefone: '(71) 99999-1111', cpf: '529.982.247-25', senha: 'senha1234' }); eq(r.status, 409, 'cpf ja existe (seed Maria)');
r = await api('POST', '/api/auth/cadastro-cliente', { nome: 'Joana', email: 'joana@hotmail.com', telefone: '(71) 99999-1111', cpf: '390.533.447-05', senha: 'senha1234' }); eq(r.status, 201, 'cliente'); ok(/^\*\*\*\./.test(r.dados.cpf), 'cpf mascarado'); eq(r.dados.perfil, 'CLIENTE', 'perfil');
r = await api('POST', '/api/auth/cadastro-cliente', { nome: 'Joana', email: 'j2@hotmail.com', telefone: '1', cpf: '39053344705', senha: 'senha1234' }); eq(r.dados.erro, 'Informe o telefone com DDD (10 ou 11 dígitos).', 'tel');
r = await api('POST', '/api/auth/cadastro-cliente', { nome: 'Joana', email: 'j2@hotmail.com', telefone: '71999991111', cpf: '11111111111', senha: 'senha1234' }); eq(r.dados.erro, 'CPF inválido.', 'cpf invalido');
r = await api('POST', '/api/auth/cadastro-afiliado', { nome: 'Af Novo', documento: '12345678000195', email: 'afnovo@gmail.com', tipoNegocio: 'Blog', telefone: '71988887777', senha: 'senha1234' }); eq(r.status, 201, 'afiliado'); eq(r.dados.perfil, 'AFILIADO', 'perfil af'); eq(r.dados.tipoNegocio, 'Blog', 'tipoNegocio');
r = await api('POST', '/api/auth/cadastro-afiliado', { nome: 'Af', documento: '123', email: 'afx@gmail.com', tipoNegocio: 'Blog', telefone: '71988887777', senha: 'senha1234' }); eq(r.dados.erro, 'Informe um CPF (11 dígitos) ou um CNPJ (14 dígitos).', 'doc');
r = await api('POST', '/api/auth/cadastro-influenciador', { nome: 'Inf Novo', documento: '11144477735', email: 'infnovo@gmail.com', telefone: '71977776666', senha: 'senha1234' }); eq(r.status, 409, 'cpf dup (seed Lucas)');
r = await api('POST', '/api/auth/cadastro-influenciador', { nome: 'Inf Novo', documento: '86288366757', email: 'infnovo@gmail.com', telefone: '71977776666', senha: 'senha1234' }); eq(r.status, 201, 'influenciador'); eq(r.dados.perfil, 'INFLUENCER', 'perfil inf');
r = await api('POST', '/api/auth/login', { email: 'LojaNova@gmail.com ', senha: 'senha1234' }); eq(r.status, 200, 'login conta nova (email normalizado)');

// ---- recuperação
r = await api('POST', '/api/auth/esqueci-senha', { email: 'lojanova@gmail.com' }); eq(r.status, 200, 'esqueci'); ok(r.dados.linkDev.includes('?redefinir=demo-reset.'), 'linkDev');
const tokR = decodeURIComponent(r.dados.linkDev.split('?redefinir=')[1]);
r = await api('POST', '/api/auth/redefinir-senha', { token: tokR, novaSenha: '123' }); eq(r.dados.erro, 'A senha deve ter no mínimo 8 caracteres.', 'nova senha curta');
r = await api('POST', '/api/auth/redefinir-senha', { token: tokR, novaSenha: 'NovaSenha99' }); eq(r.status, 200, 'redefinir');
r = await api('POST', '/api/auth/redefinir-senha', { token: tokR, novaSenha: 'OutraSenha99' }); eq(r.status, 401, 'token usado'); eq(r.dados.erro, 'Link inválido ou já utilizado. Peça um novo.', 'msg usado');
r = await api('POST', '/api/auth/redefinir-senha', { token: 'lixo', novaSenha: 'OutraSenha99' }); eq(r.status, 401, 'token lixo');
eq((await api('POST', '/api/auth/login', { email: 'lojanova@gmail.com', senha: 'NovaSenha99' })).status, 200, 'login nova senha');
r = await api('POST', '/api/auth/esqueci-senha', { email: 'naoexiste@gmail.com' }); eq(r.status, 200, 'esqueci inexistente'); ok(r.dados.mensagem, 'mensagem generica');

// ---- plano
r = await api('GET', `/api/plano?usuarioId=${uid}`, undefined, tk); eq(r.status, 200, 'plano'); eq(r.dados.plano, 'PREMIUM', 'plano premium'); eq(r.dados.token, null, 'plano sem token');
eq((await api('GET', `/api/plano?usuarioId=${ID.MEI_GRATIS}`, undefined, tk)).status, 403, 'plano de outro');
r = await api('GET', '/api/plano/precos'); eq(r.dados.mensal, 49.9, 'preco mensal'); eq(r.dados.anual, 478.8, 'preco anual');
r = await api('GET', `/api/pagamento/assinatura?usuarioId=${uid}`, undefined, tk); eq(r.dados.status, 'ATIVA', 'assinatura ativa'); eq(r.dados.modo, 'SIMULADO', 'modo'); ok(r.dados.pagoAte > new Date().toISOString().slice(0,10), 'pagoAte');

// ---- fluxo de assinatura com a conta grátis
const g = await (async () => (await api('POST', '/api/auth/login', { email: 'mei.gratis@interllix.demo', senha: 'Demo@1234' })).dados)();
const gt = g.token, gid = g.id;
eq((await api('GET', `/api/pagamento/assinatura?usuarioId=${gid}`, undefined, gt)).dados.status, 'NENHUMA', 'sem assinatura');
eq((await api('GET', `/api/pagamento/pix?usuarioId=${gid}`, undefined, gt)).status, 404, 'pix sem cobranca');
r = await api('POST', '/api/pagamento/assinar', { usuarioId: gid, ciclo: 'X', forma: 'PIX' }, gt); eq(r.dados.erro, 'Escolha o plano Mensal ou Anual.', 'ciclo');
r = await api('POST', '/api/pagamento/assinar', { usuarioId: gid, ciclo: 'MENSAL', forma: 'Z' }, gt); eq(r.dados.erro, 'Escolha a forma de pagamento: Pix, boleto ou cartão.', 'forma');
r = await api('POST', '/api/pagamento/assinar', { usuarioId: ID.MEI_PET, ciclo: 'MENSAL', forma: 'PIX' }, gt); eq(r.status, 403, 'assinar por outro');
r = await api('POST', '/api/pagamento/assinar', { usuarioId: gid, ciclo: 'MENSAL', forma: 'PIX' }, gt); eq(r.status, 200, 'assinar'); eq(r.dados.status, 'PENDENTE', 'pendente'); eq(r.dados.valor, 49.9, 'valor');
r = await api('GET', `/api/pagamento/boleto?usuarioId=${gid}`, undefined, gt); eq(r.status, 409, 'boleto em cobranca pix'); eq(r.dados.erro, 'A cobrança em aberto não é do tipo escolhido.', 'msg');
r = await api('GET', `/api/pagamento/pix?usuarioId=${gid}`, undefined, gt); eq(r.status, 200, 'pix');
const pix = r.dados; ok(pix.copiaECola.startsWith('000201') && pix.qrCodePng.length > 100 && pix.valor === '49.90', 'campos pix');
const body = pix.copiaECola.slice(0, -4); eq(mod._teste.crc16(body), pix.copiaECola.slice(-4), 'crc pix');
writeFileSync(new URL('./qr-pix.png', import.meta.url), Buffer.from(pix.qrCodePng, 'base64'));
writeFileSync(new URL('./qr-pix.txt', import.meta.url), pix.copiaECola);
// assinar de novo troca para boleto
r = await api('POST', '/api/pagamento/assinar', { usuarioId: gid, ciclo: 'ANUAL', forma: 'BOLETO' }, gt); eq(r.dados.valor, 478.8, 'valor anual');
r = await api('GET', `/api/pagamento/boleto?usuarioId=${gid}`, undefined, gt); eq(r.status, 200, 'boleto');
ok(r.dados.codigoBarras.length === 44 && r.dados.linhaDigitavel.length === 54 && r.dados.valor === '478.80', 'campos boleto: ' + JSON.stringify(r.dados));
r = await api('GET', `/api/pagamento/boleto.pdf?usuarioId=${gid}`, undefined, gt); eq(r.status, 200, 'pdf'); eq(r.resposta.headers.get('content-type'), 'application/pdf', 'content-type');
const pdf = Buffer.from(await r.resposta.arrayBuffer()); ok(pdf.slice(0, 8).toString() === '%PDF-1.4' && pdf.toString('latin1').includes('%%EOF'), 'pdf valido');
writeFileSync(new URL('./boleto.pdf', import.meta.url), pdf);
r = await api('POST', '/api/pagamento/simular-pagamento', { usuarioId: gid }, gt); eq(r.status, 200, 'simular'); eq(r.dados.status, 'ATIVA', 'ativa'); ok(r.dados.pagoAte > new Date().getFullYear() + '', 'pagoAte');
eq((await api('GET', `/api/plano?usuarioId=${gid}`, undefined, gt)).dados.plano, 'PREMIUM', 'virou premium');
eq((await api('GET', `/api/plano?usuarioId=${gid}`, undefined, gt)).dados.planoCiclo, 'ANUAL', 'ciclo');
eq((await api('POST', '/api/pagamento/simular-pagamento', { usuarioId: gid }, gt)).status, 409, 'sem cobranca em aberto');
eq((await api('POST', '/api/pagamento/assinar', { usuarioId: gid, ciclo: 'MENSAL', forma: 'PIX' }, gt)).status, 409, 'ja premium');
r = await api('POST', '/api/plano/cancelar', { usuarioId: gid }, gt); eq(r.dados.plano, 'GRATUITO', 'cancelou'); eq(r.dados.planoCiclo, null, 'ciclo nulo');
eq((await api('GET', `/api/pagamento/assinatura?usuarioId=${gid}`, undefined, gt)).dados.status, 'CANCELADA', 'assinatura cancelada');
// cliente não assina
const ana = (await api('POST', '/api/auth/login', { email: 'cliente@interllix.demo', senha: 'Demo@1234' })).dados;
eq((await api('POST', '/api/pagamento/assinar', { usuarioId: ana.id, ciclo: 'MENSAL', forma: 'PIX' }, ana.token)).status, 403, 'cliente nao assina');

// ---- admin
const adm = (await api('POST', '/api/auth/login', { email: 'admin@interllix.demo', senha: 'Demo@1234' })).dados;
eq(adm.admin, true, 'admin'); const at = adm.token;
eq((await api('GET', '/api/admin/resumo', undefined, tk)).status, 403, 'resumo nao admin');
r = await api('GET', '/api/admin/resumo', undefined, at); eq(r.status, 200, 'resumo');
for (const k of ['totalUsuarios', 'premium', 'gratuito', 'novosUltimos7Dias', 'totalClientes', 'movimentacoesHoje', 'loginsHoje', 'loginsFalhosHoje', 'propostasEnviadasHoje', 'contasCliente', 'contasAfiliado']) ok(typeof r.dados[k] === 'number', 'resumo.' + k);
ok(r.dados.loginsHoje > 0 && r.dados.loginsFalhosHoje > 0 && r.dados.propostasEnviadasHoje > 0 && r.dados.novosUltimos7Dias > 0, 'resumo vivo ' + JSON.stringify(r.dados));
r = await api('GET', '/api/admin/usuarios?busca=&perfil=', undefined, at); ok(r.dados.length > 10 && r.dados[0].id > r.dados[1].id, 'usuarios');
ok(!r.dados.some((u) => u.id === ID.ADMIN), 'sem admin'); const u0 = r.dados.find((u) => u.id === ID.MEI_PREMIUM); eq(u0.tipo, 'Premium', 'tipo'); eq(u0.planoCiclo, 'MENSAL', 'ciclo'); ok(u0.criadoEm.includes('T'), 'criadoEm');
eq((await api('GET', '/api/admin/usuarios?busca=zen&perfil=', undefined, at)).dados.length, 1, 'busca nome');
eq((await api('GET', '/api/admin/usuarios?busca=&perfil=CLIENTE', undefined, at)).dados.every((u) => u.perfil === 'CLIENTE'), true, 'filtro perfil');
eq((await api('GET', '/api/admin/usuarios?busca=12.345.678/0001-90', undefined, at)).dados.length, 1, 'busca cnpj');
r = await api('GET', '/api/admin/movimentacoes?tipo=', undefined, at); ok(r.dados.length >= 40 && r.dados[0].id > r.dados[1].id, 'movs ' + r.dados.length);
ok(new Set(r.dados.map((m) => m.tipo)).size >= 8, 'tipos variados');
eq((await api('GET', '/api/admin/movimentacoes?tipo=LOGIN_FALHA', undefined, at)).dados.every((m) => m.tipo === 'LOGIN_FALHA'), true, 'filtro tipo');
r = await api('GET', '/api/admin/metricas', undefined, at); eq(r.status, 200, 'metricas'); eq(r.dados.serie.length, 30, 'serie'); ok(r.dados.mrr > 0 && r.dados.mau > 3 && r.dados.dau > 0 && r.dados.arr === Math.round(r.dados.mrr * 1200) / 100, 'metricas vivas ' + JSON.stringify({ ...r.dados, serie: 0 }));
r = await api('GET', '/api/admin/mapa-calor?dias=30', undefined, at); eq(r.dados.matriz.length, 7, 'mapa'); eq(r.dados.matriz[0].length, 24, 'mapa 24'); ok(r.dados.max > 0 && r.dados.eventos > 10, 'mapa vivo');
r = await api('GET', '/api/admin/limites', undefined, at); eq(r.dados.limiteAgendamentosMes, 50, 'limite ag'); eq(r.dados.limiteEstoque, 10, 'limite est');
r = await api('POST', '/api/admin/limites', { limiteAgendamentosMes: 0, limiteEstoque: 10, precoMensal: 50, precoAnual: 500, takeRatePct: 5 }, at); eq(r.dados.erro, 'O limite de agendamentos por mês deve ficar entre 1 e 100000.', 'limite invalido');
r = await api('POST', '/api/admin/limites', { limiteAgendamentosMes: 60, limiteEstoque: 15, precoMensal: 59.9, precoAnual: 599, takeRatePct: 7.5 }, at); eq(r.status, 200, 'salvar limites'); eq(r.dados.precoMensal, 59.9, 'preco salvo');
eq((await api('GET', '/api/plano/precos')).dados.mensal, 59.9, 'precos refletem');
eq((await api('GET', '/api/admin/limites', undefined, at)).dados.takeRatePct, 7.5, 'limites persistem');
// clientes e exclusão
const clientes = (await api('GET', '/api/admin/clientes?busca=', undefined, at)); eq(clientes.status, 200, 'clientes (pode estar vazio sem outros módulos)');
nucleo.db.inserir('clientes', { nome: 'Fulana Teste', email: 'f@x.com', telefone: '7199', usuarioId: ID.MEI_PREMIUM });
r = await api('GET', '/api/admin/clientes?busca=fulana', undefined, at); eq(r.dados.length, 1, 'cliente listado'); eq(r.dados[0].donoNome, 'Studio Bela', 'dono');
eq((await api('DELETE', `/api/admin/clientes/${r.dados[0].id}`, undefined, at)).status, 204, 'del cliente');
eq((await api('DELETE', `/api/admin/clientes/9999`, undefined, at)).status, 404, 'del cliente 404');
eq((await api('DELETE', `/api/admin/usuarios/${ID.ADMIN}`, undefined, at)).status, 403, 'nao exclui admin');
const antes = (await api('GET', '/api/admin/usuarios', undefined, at)).dados.length;
eq((await api('DELETE', `/api/admin/usuarios/${ID.MEI_PET}`, undefined, at)).status, 204, 'del usuario');
eq((await api('GET', '/api/admin/usuarios', undefined, at)).dados.length, antes - 1, 'usuario removido');
eq((await api('GET', '/api/admin/movimentacoes?tipo=ADMIN_EXCLUSAO', undefined, at)).dados.length >= 2, true, 'log exclusao');
eq((await api('DELETE', `/api/admin/usuarios/9999`, undefined, at)).status, 404, 'del usuario 404');
console.log(falhas ? `${falhas} FALHA(S)` : 'TUDO OK');
process.exit(falhas ? 1 : 0);
