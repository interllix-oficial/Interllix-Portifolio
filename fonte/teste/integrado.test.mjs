import { api, login } from './harness.mjs';
const falhas = [];
const ok = (c, m) => { if (!c) { falhas.push(m); console.log('FALHA', m); } };
const perfis = { mei: 'mei@interllix.demo', gratis: 'mei.gratis@interllix.demo', cliente: 'cliente@interllix.demo', afiliado: 'afiliado@interllix.demo', influ: 'influenciador@interllix.demo', admin: 'admin@interllix.demo' };
const U = {}; for (const [k, e] of Object.entries(perfis)) U[k] = await login(e);
const id = (k) => U[k].id, tk = (k) => U[k].token;
// GETs que cada tela faz ao abrir (copiados de api.js)
const gets = {
  mei: ['/api/painel/resumo?usuarioId=ID', '/api/painel/analytics?usuarioId=ID&meses=6', '/api/compromissos?usuarioId=ID', '/api/templates?usuarioId=ID', '/api/campanhas?usuarioId=ID', '/api/afiliados?usuarioId=ID', '/api/plano?usuarioId=ID', '/api/pagamento/assinatura?usuarioId=ID', '/api/produtos?usuarioId=ID', '/api/fornecedores?usuarioId=ID', '/api/fornecedores/matriz?usuarioId=ID', '/api/compras?usuarioId=ID', '/api/estoque?usuarioId=ID', '/api/estoque/reposicao?usuarioId=ID', '/api/caixa/fluxo?usuarioId=ID&dias=30', '/api/caixa/lancamentos?usuarioId=ID', '/api/conciliacao?usuarioId=ID', '/api/kpis?usuarioId=ID&dias=30', '/api/roda-vida?usuarioId=ID', '/api/influenciadores?usuarioId=ID', '/api/vendas-afiliados?meiId=ID', '/api/anuncios/exibir?usuarioId=ID', '/api/anuncios/ativos?usuarioId=ID', '/api/tickets?usuarioId=ID', '/api/nps/pendente?usuarioId=ID', '/api/plano/precos', '/api/sessao'],
  gratis: ['/api/painel/resumo?usuarioId=ID', '/api/plano?usuarioId=ID', '/api/estoque?usuarioId=ID', '/api/anuncios/exibir?usuarioId=ID'],
  cliente: ['/api/portal/meis', '/api/portal/reservas?clienteId=ID', '/api/portal/espera?clienteId=ID', '/api/portal/vitrine', '/api/portal/avisos?clienteId=ID', '/api/portal/perfil?clienteId=ID', '/api/portal/horarios?meiId=2&data=' + new Date(Date.now() + 86400000).toISOString().slice(0, 10)],
  afiliado: ['/api/afiliado-portal/ofertas?afiliadoId=ID', '/api/afiliado-portal/links?afiliadoId=ID', '/api/afiliado-portal/resumo?afiliadoId=ID', '/api/afiliado-portal/vendas?afiliadoId=ID', '/api/afiliado-portal/campanhas?afiliadoId=ID', '/api/tickets?usuarioId=ID'],
  influ: ['/api/influenciador-portal?usuarioId=ID', '/api/tickets?usuarioId=ID'],
  admin: ['/api/admin/resumo', '/api/admin/usuarios?busca=&perfil=', '/api/admin/clientes?busca=', '/api/admin/movimentacoes?tipo=', '/api/admin/metricas', '/api/admin/mapa-calor?dias=30', '/api/admin/limites', '/api/admin/influenciadores', '/api/admin/anuncios', '/api/admin/tickets', '/api/admin/nps'],
};
for (const [k, lista] of Object.entries(gets)) for (const u of lista) {
  const r = await api('GET', u.replace('ID', id(k)), undefined, tk(k));
  const esperado200 = !(k === 'gratis' && /matriz|caixa|kpis|conciliacao/.test(u));
  ok(r.status === 200 || r.status === 204, `${k} GET ${u} -> ${r.status} ${JSON.stringify(r.dados).slice(0, 100)}`);
}
// gratuito deve ser bloqueado no Premium
for (const u of ['/api/caixa/fluxo?usuarioId=ID&dias=30', '/api/kpis?usuarioId=ID&dias=30', '/api/fornecedores/matriz?usuarioId=ID']) {
  const r = await api('GET', u.replace('ID', id('gratis')), undefined, tk('gratis')); ok(r.status === 403, `gratis deveria receber 403 em ${u}, veio ${r.status}`);
}
// ref pública
const links = await api('GET', `/api/afiliado-portal/links?afiliadoId=${id('afiliado')}`, undefined, tk('afiliado'));
const cod = links.dados[0] && (links.dados[0].codigo || links.dados[0].codigoRef);
console.log('link exemplo', JSON.stringify(links.dados[0]).slice(0, 200));
if (cod) { const r = await api('GET', `/api/ref/${cod}`); ok(r.status === 200, 'ref landing ' + r.status); }
console.log(falhas.length ? `\n${falhas.length} FALHAS` : '\nINTEGRADO OK');
process.exit(falhas.length ? 1 : 0);
