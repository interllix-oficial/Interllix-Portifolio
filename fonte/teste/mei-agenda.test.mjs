import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { href: 'http://demo.local/', origin: 'http://demo.local' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
const N = await import('../src/demo/nucleo.js');
const { ID } = await import('../src/demo/usuarios-seed.js');
await import('../src/demo/mei-agenda.js');
N.instalar();
const tk = (id) => N.emitirToken(N.db.buscar('usuarios', id));
async function api(m, c, corpo, id) {
  const r = await window.fetch(c, { method: m, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk(id) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let dados = null; try { dados = await r.clone().json(); } catch {}
  return { s: r.status, d: dados };
}
const ok = (r, s = 200) => assert.equal(r.s, s, JSON.stringify(r.d));
const SB = ID.MEI_PREMIUM, BZ = ID.MEI_GRATIS, ANA = ID.CLIENTE_ANA, CAR = ID.CLIENTE_CARLOS;

// agenda
let r = await api('GET', `/api/compromissos?usuarioId=${SB}`, undefined, SB); ok(r);
assert.ok(r.d.length >= 25); assert.deepEqual(Object.keys(r.d[0]).sort(), ['data','fim','id','inicio','local','participantes','status','titulo']);
assert.ok(r.d.some((x) => x.data === N.hoje()));
r = await api('POST', '/api/compromissos', { usuarioId: SB, titulo: '', data: N.dias(1), inicio: '10:00', fim: '11:00' }, SB); ok(r, 400); assert.equal(r.d.erro, 'Informe o título do agendamento.');
r = await api('POST', '/api/compromissos', { usuarioId: SB, titulo: 'X', data: N.dias(1), inicio: '11:00', fim: '10:00' }, SB); ok(r, 400);
r = await api('POST', '/api/compromissos', { usuarioId: SB, titulo: 'X', data: 'abc', inicio: '10:00', fim: '11:00' }, SB); ok(r, 400); assert.equal(r.d.erro, 'Data inválida.');
r = await api('POST', '/api/compromissos', { usuarioId: SB, titulo: 'Novo', data: N.dias(20), inicio: '10:00', fim: '11:00', status: 'Confirmado' }, SB); ok(r, 201); assert.equal(r.d.local, 'A definir');
// limite gratuito
let last;
for (let i = 0; i < 60; i++) { last = await api('POST', '/api/compromissos', { usuarioId: BZ, titulo: 'a' + i, data: N.dias(25), inicio: '10:00', fim: '11:00' }, BZ); if (last.s !== 201) break; }
ok(last, 403); assert.match(last.d.erro, /limite de 50 agendamentos/);

// templates
r = await api('GET', `/api/templates?usuarioId=${SB}`, undefined, SB); ok(r); assert.ok(r.d.length >= 3 && Array.isArray(r.d[0].tags));
r = await api('POST', '/api/templates', { usuarioId: SB, nome: 'T', conteudo: '', tags: [] }, SB); ok(r, 400);
r = await api('POST', '/api/templates', { usuarioId: SB, nome: 'T novo', conteudo: 'abc', tags: ['a', 'b'], cor: '#fff' }, SB); ok(r, 201); assert.deepEqual(r.d.tags, ['a', 'b']); assert.equal(r.d.categoria, 'B2B');
const tid = r.d.id;
r = await api('PUT', `/api/templates/${tid}`, { usuarioId: SB, nome: 'T2', conteudo: 'x', tags: [] }, SB); ok(r); assert.equal(r.d.nome, 'T2');
r = await api('PUT', `/api/templates/${tid}`, { usuarioId: BZ, nome: 'T2', conteudo: 'x' }, BZ); ok(r, 403);
r = await api('DELETE', `/api/templates/${tid}?usuarioId=${SB}`, undefined, SB); ok(r, 204);
r = await api('POST', '/api/propostas/enviar', { usuarioId: SB, destinatario: 'x', assunto: 'a', conteudo: 'b' }, SB); ok(r, 400);
r = await api('POST', '/api/propostas/enviar', { usuarioId: SB, destinatario: 'a@b.com', assunto: 'a', conteudo: 'b' }, SB); ok(r); assert.equal(r.d.mensagem, 'Proposta enviada para a@b.com.');

// campanhas
r = await api('GET', `/api/campanhas?usuarioId=${BZ}`, undefined, BZ); ok(r, 403); assert.equal(r.d.erro, 'A Automação de Co-marketing é um recurso do plano Premium. Assine para liberar.');
r = await api('GET', `/api/campanhas?usuarioId=${SB}`, undefined, SB); ok(r); assert.equal(r.d.length, 3);
r = await api('POST', '/api/campanhas', { usuarioId: SB, nome: 'Nova', parceiro: 'P', tipo: 'Webinar', inicio: N.dias(3) }, SB); ok(r, 201); assert.equal(r.d.status, 'Planejamento'); assert.ok(r.d.alcance >= 30);
const cid = r.d.id;
r = await api('PATCH', `/api/campanhas/${cid}/status`, { usuarioId: SB, status: 'Ativa' }, SB); ok(r, 400);
r = await api('PATCH', `/api/campanhas/${cid}/status`, { usuarioId: SB, status: 'Concluída' }, SB); ok(r); assert.equal(r.d.status, 'Concluída');
r = await api('PATCH', `/api/campanhas/${cid}/status`, { usuarioId: SB, status: 'Cancelada' }, SB); ok(r, 409); assert.equal(r.d.erro, 'Esta campanha já foi concluída.');

// afiliados
r = await api('GET', `/api/afiliados?usuarioId=${BZ}`, undefined, BZ); ok(r, 403);
r = await api('GET', `/api/afiliados?usuarioId=${SB}`, undefined, SB); ok(r); assert.equal(r.d.length, 4); assert.equal(r.d[0].nivel !== undefined, true);
r = await api('POST', '/api/afiliados', { usuarioId: SB, nome: 'João Santos', email: 'joao@ex.com', nivel: 'ouro' }, SB); ok(r, 201); assert.match(r.d.codigoCupom, /^joao\d{3}$/); assert.equal(r.d.taxaComissao, 10); assert.equal(r.d.nivel, 'Ouro');
r = await api('POST', '/api/afiliados', { usuarioId: SB, nome: 'João Santos', email: 'JOAO@ex.com', nivel: 'Ouro' }, SB); ok(r, 409);
r = await api('POST', '/api/afiliados', { usuarioId: SB, nome: 'J', email: 'j@ex.com', nivel: 'Platina' }, SB); ok(r, 400);

// produtos
r = await api('GET', `/api/produtos?usuarioId=${SB}`, undefined, SB); ok(r); assert.equal(r.d.length, 8);
r = await api('POST', '/api/produtos', { usuarioId: SB, nome: 'P', preco: -1 }, SB); ok(r, 400); assert.equal(r.d.erro, 'Informe um preço válido.');
r = await api('POST', '/api/produtos', { usuarioId: ANA, nome: 'P', preco: 1 }, ANA); ok(r, 403);
r = await api('POST', '/api/produtos', { usuarioId: SB, nome: 'Peça', preco: 10.456 }, SB); ok(r, 201); assert.equal(r.d.preco, 10.46);
const pid = r.d.id;
r = await api('DELETE', `/api/produtos/${pid}?usuarioId=${BZ}`, undefined, BZ); ok(r, 403);
r = await api('DELETE', `/api/produtos/${pid}?usuarioId=${SB}`, undefined, SB); ok(r, 204);

// portal
r = await api('GET', '/api/portal/meis', undefined, ANA); ok(r); assert.equal(r.d.length, 4);
const amanha = N.dias(1);
r = await api('GET', `/api/portal/horarios?meiId=${SB}&data=${amanha}`, undefined, ANA); ok(r); assert.equal(r.d.length, 10);
assert.equal(r.d.find((h) => h.hora === '09:00').livre, false); assert.equal(r.d.find((h) => h.hora === '12:00').livre, true);
assert.equal(r.d.find((h) => h.hora === '13:00').livre, false);
r = await api('GET', `/api/portal/horarios?meiId=${ANA}&data=${amanha}`, undefined, ANA); ok(r, 404);
// reservar
const dia = N.dias(6);
r = await api('POST', '/api/portal/reservas', { clienteId: ANA, meiId: SB, data: dia, hora: '09:00', servico: '' }, ANA); ok(r, 400); assert.equal(r.d.erro, 'Informe o serviço desejado.');
r = await api('POST', '/api/portal/reservas', { clienteId: SB, meiId: SB, data: dia, hora: '09:00', servico: 'x' }, SB); ok(r, 403);
r = await api('POST', '/api/portal/reservas', { clienteId: ANA, meiId: SB, data: dia, hora: '09:00', servico: 'Corte' }, ANA); ok(r, 201);
assert.equal(r.d.reserva.status, 'Pendente'); assert.equal(r.d.emailEnviado, true); assert.match(r.d.reserva.link, /\/\?confirmar=\w{32}$/);
const res = r.d.reserva;
r = await api('POST', '/api/portal/reservas', { clienteId: CAR, meiId: SB, data: dia, hora: '09:00', servico: 'Corte' }, CAR); ok(r, 409);
r = await api('GET', `/api/compromissos?usuarioId=${SB}`, undefined, SB); assert.ok(r.d.some((c) => c.data === dia && c.titulo === 'Reserva: Corte' && c.status === 'Pendente'));
// fila
r = await api('POST', '/api/portal/espera', { clienteId: CAR, meiId: SB, data: dia, hora: '10:00' }, CAR); ok(r, 409); assert.equal(r.d.erro, 'Este horário está livre. Faça a reserva direto.');
r = await api('POST', '/api/portal/espera', { clienteId: CAR, meiId: SB, data: dia, hora: '09:00' }, CAR); ok(r, 201); const fid = r.d.id;
r = await api('POST', '/api/portal/espera', { clienteId: CAR, meiId: SB, data: dia, hora: '09:00' }, CAR); ok(r, 409); assert.equal(r.d.erro, 'Você já está nesta fila de espera.');
// confirmar
const tok = res.link.split('confirmar=')[1];
r = await api('POST', '/api/portal/reservas/confirmar', { token: 'zzz' }, ANA); ok(r, 404);
r = await api('POST', '/api/portal/reservas/confirmar', { token: tok }, ANA); ok(r); assert.equal(r.d.status, 'Confirmado');
// cancelar libera e avisa
r = await api('POST', `/api/portal/reservas/${res.id}/cancelar`, { clienteId: CAR }, CAR); ok(r, 403);
r = await api('POST', `/api/portal/reservas/${res.id}/cancelar`, { clienteId: ANA }, ANA); ok(r); assert.equal(r.d.status, 'Cancelado');
r = await api('GET', `/api/portal/horarios?meiId=${SB}&data=${dia}`, undefined, ANA); assert.equal(r.d.find((h) => h.hora === '09:00').livre, true);
r = await api('GET', `/api/portal/avisos?clienteId=${CAR}`, undefined, CAR); ok(r); assert.match(r.d[0].texto, /abriu uma vaga com Studio Bela/);
r = await api('GET', `/api/portal/espera?clienteId=${CAR}`, undefined, CAR); assert.equal(r.d.find((e) => e.id === fid).status, 'Avisado');
r = await api('DELETE', `/api/portal/espera/${fid}?clienteId=${ANA}`, undefined, ANA); ok(r, 403);
r = await api('DELETE', `/api/portal/espera/${fid}?clienteId=${CAR}`, undefined, CAR); ok(r, 204);
// MEI exclui reserva da agenda -> cancela reserva
r = await api('POST', '/api/portal/reservas', { clienteId: ANA, meiId: SB, data: dia, hora: '11:00', servico: 'Escova' }, ANA); ok(r, 201); const r2 = r.d.reserva;
const comp = (await api('GET', `/api/compromissos?usuarioId=${SB}`, undefined, SB)).d.find((c) => c.data === dia && c.inicio === '11:00');
r = await api('DELETE', `/api/compromissos/${comp.id}?usuarioId=${BZ}`, undefined, BZ); ok(r, 403);
r = await api('DELETE', `/api/compromissos/${comp.id}?usuarioId=${SB}`, undefined, SB); ok(r, 204);
r = await api('GET', `/api/portal/reservas?clienteId=${ANA}`, undefined, ANA); assert.equal(r.d.find((x) => x.id === r2.id).status, 'Cancelado');
// listagens seed
r = await api('GET', `/api/portal/reservas?clienteId=${ANA}`, undefined, ANA); ok(r);
assert.ok(['Concluído', 'Confirmado', 'Pendente', 'Cancelado'].every((s) => r.d.some((x) => x.status === s)), r.d.map((x) => x.status).join());
r = await api('GET', `/api/portal/espera?clienteId=${ANA}`, undefined, ANA); assert.equal(r.d.length, 2);
r = await api('GET', `/api/portal/avisos?clienteId=${ANA}`, undefined, ANA); assert.ok(r.d.length >= 3);
r = await api('GET', `/api/portal/vitrine`, undefined, ANA); assert.ok(r.d.length >= 19 && r.d[0].meiNome);
r = await api('GET', `/api/portal/vitrine?meiId=${ID.MEI_PET}`, undefined, ANA); assert.equal(r.d.length, 5);
r = await api('GET', `/api/portal/perfil?clienteId=${ANA}`, undefined, ANA); ok(r);
assert.equal(r.d.nivel, 'Cliente fiel'); assert.ok(r.d.frequencia.startsWith('A cada')); assert.equal(r.d.meiFavorito, 'Studio Bela'); assert.ok(r.d.servicos.length);
r = await api('GET', `/api/portal/perfil?clienteId=${CAR}`, undefined, CAR); ok(r); assert.equal(r.d.nivel, 'Cliente frequente');
console.log('mei-agenda: tudo OK');
