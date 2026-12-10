// Chamadas ao backend Spring. Em desenvolvimento o Vite repassa /api para http://localhost:8080
// (ver vite.config.js). Se o front for publicado em outro endereço, defina VITE_API_URL no .env.
const BASE = import.meta.env.VITE_API_URL || '';

// Token da sessão (JWT devolvido no login). Toda rota da API, menos login/cadastro/recuperação, exige "Authorization: Bearer".
function tokenSessao() {
  try {
    const u = JSON.parse(localStorage.getItem('interllix-usuario') || 'null');
    return u && u.token ? u.token : '';
  } catch { return ''; }
}

async function requisitar(metodo, caminho, corpo, cabecalhos = {}) {
  let resp;
  const token = tokenSessao();
  try {
    resp = await fetch(BASE + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...cabecalhos },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está rodando.');
  }
  let dados = null;
  try { dados = await resp.json(); } catch { /* resposta sem corpo */ }
  if (resp.status === 401 && token && !caminho.startsWith('/api/auth/')) {
    // sessão vencida ou token inválido: o App volta para o login
    try { window.dispatchEvent(new CustomEvent('interllix-sessao-expirada', { detail: (dados && dados.erro) || '' })); } catch { /* sem window */ }
  }
  if (!resp.ok) {
    const e = new Error((dados && dados.erro) || `Erro inesperado (${resp.status}).`);
    e.status = resp.status;
    throw e;
  }
  return dados;
}

export const postar = (caminho, corpo) => requisitar('POST', caminho, corpo);
export const buscar = (caminho, cab) => requisitar('GET', caminho, undefined, cab);
export const alterar = (caminho, corpo) => requisitar('PUT', caminho, corpo);
export const excluir = (caminho, cab) => requisitar('DELETE', caminho, undefined, cab);

// POST /api/auth/login -> dados do usuário (ou erro "E-mail ou senha incorretos.")
export const entrar = (email, senha) => postar('/api/auth/login', { email, senha });

// POST /api/auth/cadastro -> cria a conta (não loga)
export const cadastrar = (dados) => postar('/api/auth/cadastro', dados);

// POST /api/auth/redefinir-senha -> define nova senha para o e-mail
export const esqueciSenha = (email) => postar('/api/auth/esqueci-senha', { email });
export const redefinirSenha = (token, novaSenha) => postar('/api/auth/redefinir-senha', { token, novaSenha });

// Confere se a sessão ainda vale (conta não excluída, token não vencido). Se não valer, o 401 já derruba a sessão no App.
export const verificarSessao = () => buscar('/api/sessao');

// ---- Afiliados (tabela parcerias_afiliadas) ----
export const listarAfiliados = (usuarioId) => buscar(`/api/afiliados?usuarioId=${encodeURIComponent(usuarioId)}`);
export const cadastrarAfiliado = (dados) => postar('/api/afiliados', dados);

// ---- Templates de propostas (tabela templates_propostas) ----
export const listarTemplates = (usuarioId) => buscar(`/api/templates?usuarioId=${encodeURIComponent(usuarioId)}`);
export const criarTemplate = (dados) => postar('/api/templates', dados);
export const alterarTemplate = (id, dados) => alterar(`/api/templates/${id}`, dados);
export const excluirTemplate = (id, usuarioId) => excluir(`/api/templates/${id}?usuarioId=${usuarioId}`);

// ---- Agenda (tabela compromissos) ----
export const listarCompromissos = (usuarioId) => buscar(`/api/compromissos?usuarioId=${encodeURIComponent(usuarioId)}`);
export const criarCompromisso = (dados) => postar('/api/compromissos', dados);

// ---- Campanhas de co-marketing (tabela campanhas) ----
export const listarCampanhas = (usuarioId) => buscar(`/api/campanhas?usuarioId=${encodeURIComponent(usuarioId)}`);
export const criarCampanha = (dados) => postar('/api/campanhas', dados);
export const mudarStatusCampanha = (id, usuarioId, status) => requisitar('PATCH', `/api/campanhas/${id}/status`, { usuarioId, status });

// ---- Plano Gratuito / Premium ----
export const consultarPlano = (usuarioId) => buscar(`/api/plano?usuarioId=${encodeURIComponent(usuarioId)}`);
export const statusAssinatura = (usuarioId) => buscar(`/api/pagamento/assinatura?usuarioId=${q(usuarioId)}`);
export const iniciarAssinatura = (usuarioId, ciclo, forma) => postar('/api/pagamento/assinar', { usuarioId, ciclo, forma });
// Pix (QR Code + copia e cola) e boleto do modo demonstração: gerados pelo próprio backend Spring, a partir da cobrança em aberto do usuário.
export const gerarPix = (usuarioId) => buscar(`/api/pagamento/pix?usuarioId=${q(usuarioId)}`);
export const gerarBoleto = (usuarioId) => buscar(`/api/pagamento/boleto?usuarioId=${q(usuarioId)}`);
// O PDF exige login (Authorization), então não dá para ser um link simples: baixa com o token e salva pelo navegador.
export async function baixarBoletoPdf(usuarioId) {
  const token = tokenSessao();
  let resp;
  try {
    resp = await fetch(`${BASE}/api/pagamento/boleto.pdf?usuarioId=${q(usuarioId)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Tente novamente.');
  }
  if (!resp.ok) {
    let msg = '';
    try { msg = (await resp.json()).erro || ''; } catch { /* resposta sem JSON */ }
    throw new Error(msg || `Não foi possível baixar o boleto (${resp.status}).`);
  }
  const url = URL.createObjectURL(await resp.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = 'boleto-interllix.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const simularPagamento = (usuarioId) => postar('/api/pagamento/simular-pagamento', { usuarioId });
export const cancelarPlano = (usuarioId) => postar('/api/plano/cancelar', { usuarioId });

// ---- Cliente: conta e portal (agenda online, fila, vitrine, avisos, perfil) ----
export const cadastrarCliente = (dados) => postar('/api/auth/cadastro-cliente', dados);
const q = encodeURIComponent;
export const portalMeis = () => buscar('/api/portal/meis');
export const portalHorarios = (meiId, data) => buscar(`/api/portal/horarios?meiId=${q(meiId)}&data=${q(data)}`);
export const portalReservar = (dados) => postar('/api/portal/reservas', dados);
export const portalReservas = (clienteId) => buscar(`/api/portal/reservas?clienteId=${q(clienteId)}`);
export const portalCancelarReserva = (id, clienteId) => postar(`/api/portal/reservas/${id}/cancelar`, { clienteId });
export const portalReenviar = (id, clienteId) => postar(`/api/portal/reservas/${id}/reenviar`, { clienteId });
export const portalConfirmar = (token) => postar('/api/portal/reservas/confirmar', { token });
export const portalFila = (clienteId) => buscar(`/api/portal/espera?clienteId=${q(clienteId)}`);
export const portalEntrarFila = (dados) => postar('/api/portal/espera', dados);
export const portalSairFila = (id, clienteId) => excluir(`/api/portal/espera/${id}?clienteId=${q(clienteId)}`);
export const portalVitrine = (meiId) => buscar(`/api/portal/vitrine${meiId ? `?meiId=${q(meiId)}` : ''}`);
export const portalAvisos = (clienteId) => buscar(`/api/portal/avisos?clienteId=${q(clienteId)}`);
export const portalPerfil = (clienteId) => buscar(`/api/portal/perfil?clienteId=${q(clienteId)}`);

// ---- Vitrine do MEI (produtos que os clientes enxergam) ----
export const listarProdutos = (usuarioId) => buscar(`/api/produtos?usuarioId=${q(usuarioId)}`);
export const criarProduto = (dados) => postar('/api/produtos', dados);
export const excluirProduto = (id, usuarioId) => excluir(`/api/produtos/${id}?usuarioId=${q(usuarioId)}`);

// ---- Fornecedores do MEI (catálogo e histórico de compras) ----
export const listarFornecedores = (usuarioId) => buscar(`/api/fornecedores?usuarioId=${q(usuarioId)}`);
export const criarFornecedor = (dados) => postar('/api/fornecedores', dados);
export const alterarFornecedor = (id, dados) => alterar(`/api/fornecedores/${id}`, dados);
export const excluirFornecedor = (id, usuarioId) => excluir(`/api/fornecedores/${id}?usuarioId=${q(usuarioId)}`);
export const adicionarProdutoFornecedor = (id, dados) => postar(`/api/fornecedores/${id}/produtos`, dados);
export const removerProdutoFornecedor = (id, produtoId, usuarioId) => excluir(`/api/fornecedores/${id}/produtos/${produtoId}?usuarioId=${q(usuarioId)}`);
export const listarCompras = (usuarioId) => buscar(`/api/compras?usuarioId=${q(usuarioId)}`);
export const registrarCompra = (dados) => postar('/api/compras', dados);
export const excluirCompra = (id, usuarioId) => excluir(`/api/compras/${id}?usuarioId=${q(usuarioId)}`);

// ---- Afiliado: conta, plataforma (links, funil, comissões, co-marketing) e páginas públicas ----
export const cadastrarContaAfiliado = (dados) => postar('/api/auth/cadastro-afiliado', dados);
export const afOfertas = (afiliadoId) => buscar(`/api/afiliado-portal/ofertas?afiliadoId=${q(afiliadoId)}`);
export const afLinks = (afiliadoId) => buscar(`/api/afiliado-portal/links?afiliadoId=${q(afiliadoId)}`);
export const afCriarLink = (afiliadoId, produtoId) => postar('/api/afiliado-portal/links', { afiliadoId, produtoId });
export const afExcluirLink = (id, afiliadoId) => excluir(`/api/afiliado-portal/links/${id}?afiliadoId=${q(afiliadoId)}`);
export const afResumo = (afiliadoId) => buscar(`/api/afiliado-portal/resumo?afiliadoId=${q(afiliadoId)}`);
export const afVendas = (afiliadoId) => buscar(`/api/afiliado-portal/vendas?afiliadoId=${q(afiliadoId)}`);
export const afCampanhas = (afiliadoId) => buscar(`/api/afiliado-portal/campanhas?afiliadoId=${q(afiliadoId)}`);
export const afBase = (afiliadoId, linkId) => buscar(`/api/afiliado-portal/campanhas/base?afiliadoId=${q(afiliadoId)}&linkId=${q(linkId)}`);
export const afDisparar = (dados) => postar('/api/afiliado-portal/campanhas', dados);
export const refLanding = (codigo) => buscar(`/api/ref/${q(codigo)}`);
export const refClique = (codigo) => postar(`/api/ref/${q(codigo)}/clique`);
export const refComprar = (codigo, dados) => postar(`/api/ref/${q(codigo)}/comprar`, dados);
// Lado do MEI: vendas feitas por afiliados nos seus produtos
export const listarVendasAfiliados = (meiId) => buscar(`/api/vendas-afiliados?meiId=${q(meiId)}`);
export const pagarComissao = (id, meiId) => postar(`/api/vendas-afiliados/${id}/pagar`, { meiId });

// ---- Envio de proposta por e-mail (Resend, via backend) ----
export const enviarProposta = (dados) => postar('/api/propostas/enviar', dados);

// ---- Painel do administrador (todas exigem o token devolvido no login do admin) ----
const h = (token) => ({ 'X-Admin-Token': token || '' });
export const adminResumo = (token) => buscar('/api/admin/resumo', h(token));
export const adminUsuarios = (token, busca = '', perfil = '') => buscar(`/api/admin/usuarios?busca=${encodeURIComponent(busca)}&perfil=${encodeURIComponent(perfil)}`, h(token));
export const adminExcluirUsuario = (token, id) => excluir(`/api/admin/usuarios/${id}`, h(token));
export const adminClientes = (token, busca = '') => buscar(`/api/admin/clientes?busca=${encodeURIComponent(busca)}`, h(token));
export const adminExcluirCliente = (token, id) => excluir(`/api/admin/clientes/${id}`, h(token));
export const adminMovimentacoes = (token, tipo = '') => buscar(`/api/admin/movimentacoes?tipo=${encodeURIComponent(tipo)}`, h(token));

// ---- Estoque, reposição e cotação via WhatsApp ----
export const listarEstoque = (usuarioId) => buscar(`/api/estoque?usuarioId=${q(usuarioId)}`);
export const criarItemEstoque = (dados) => postar('/api/estoque', dados);
export const alterarItemEstoque = (id, dados) => alterar(`/api/estoque/${id}`, dados);
export const ajustarEstoque = (id, dados) => postar(`/api/estoque/${id}/ajuste`, dados);
export const excluirItemEstoque = (id, usuarioId) => excluir(`/api/estoque/${id}?usuarioId=${q(usuarioId)}`);
export const listarReposicao = (usuarioId) => buscar(`/api/estoque/reposicao?usuarioId=${q(usuarioId)}`);
export const montarCotacao = (dados) => postar('/api/cotacoes', dados);
export const matrizFornecedores = (usuarioId) => buscar(`/api/fornecedores/matriz?usuarioId=${q(usuarioId)}`);

// ---- Fluxo de caixa, conciliação bancária e KPIs (Premium) ----
export const fluxoCaixa = (usuarioId, dias) => buscar(`/api/caixa/fluxo?usuarioId=${q(usuarioId)}&dias=${dias}`);
export const listarLancamentos = (usuarioId) => buscar(`/api/caixa/lancamentos?usuarioId=${q(usuarioId)}`);
export const criarLancamento = (dados) => postar('/api/caixa/lancamentos', dados);
export const realizarLancamento = (id, usuarioId) => postar(`/api/caixa/lancamentos/${id}/realizar`, { usuarioId });
export const excluirLancamento = (id, usuarioId) => excluir(`/api/caixa/lancamentos/${id}?usuarioId=${q(usuarioId)}`);
export const listarExtrato = (usuarioId) => buscar(`/api/conciliacao?usuarioId=${q(usuarioId)}`);
export const importarExtrato = (usuarioId, linhas) => postar('/api/conciliacao/importar', { usuarioId, linhas });
export const conectarBanco = (usuarioId) => postar('/api/conciliacao/simular', { usuarioId });
export const conciliarAuto = (usuarioId) => postar('/api/conciliacao/auto', { usuarioId });
export const conciliarLinha = (id, usuarioId, lancamentoId) => postar(`/api/conciliacao/${id}/conciliar`, { usuarioId, lancamentoId });
export const criarLancamentoDaLinha = (id, usuarioId, categoria) => postar(`/api/conciliacao/${id}/criar-lancamento`, { usuarioId, categoria });
export const ignorarLinha = (id, usuarioId) => postar(`/api/conciliacao/${id}/ignorar`, { usuarioId });
export const desfazerLinha = (id, usuarioId) => postar(`/api/conciliacao/${id}/desfazer`, { usuarioId });
export const excluirLinha = (id, usuarioId) => excluir(`/api/conciliacao/${id}?usuarioId=${q(usuarioId)}`);
export const obterKpis = (usuarioId, dias) => buscar(`/api/kpis?usuarioId=${q(usuarioId)}&dias=${dias}`);

// ---- Painel com dados reais, Roda da Vida, anúncios e diretório de influenciadores ----
export const painelResumo = (usuarioId) => buscar(`/api/painel/resumo?usuarioId=${q(usuarioId)}`);
export const painelAnalytics = (usuarioId, meses) => buscar(`/api/painel/analytics?usuarioId=${q(usuarioId)}&meses=${meses}`);
export const historicoRoda = (usuarioId) => buscar(`/api/roda-vida?usuarioId=${q(usuarioId)}`);
export const salvarRoda = (usuarioId, notas, descricao = '') => postar('/api/roda-vida', { usuarioId, notas, descricao });
export const anuncioParaExibir = (usuarioId) => buscar(`/api/anuncios/exibir?usuarioId=${q(usuarioId)}`);
export const anunciosAtivos = (usuarioId) => buscar(`/api/anuncios/ativos?usuarioId=${q(usuarioId)}`);
export const anuncioMostrado = (id) => postar(`/api/anuncios/${id}/impressao`, {});
export const anuncioClicado = (id) => postar(`/api/anuncios/${id}/clique`, {});
export const listarInfluenciadores = (usuarioId) => buscar(`/api/influenciadores?usuarioId=${q(usuarioId)}`);
export const adminInfluenciadores = (token) => buscar('/api/admin/influenciadores', h(token));
export const adminCriarInfluenciador = (token, dados) => requisitar('POST', '/api/admin/influenciadores', dados, h(token));
export const adminExcluirInfluenciador = (token, id) => excluir(`/api/admin/influenciadores/${id}`, h(token));
export const adminAnuncios = (token) => buscar('/api/admin/anuncios', h(token));
export const adminCriarAnuncio = (token, dados) => requisitar('POST', '/api/admin/anuncios', dados, h(token));
export const adminAnuncioAtivo = (token, id, ativo) => requisitar('POST', `/api/admin/anuncios/${id}/ativo`, { ativo }, h(token));
export const adminExcluirAnuncio = (token, id) => excluir(`/api/admin/anuncios/${id}`, h(token));

// ---------- etapa 3: admin, suporte, NPS e conta de influenciador ----------
export const adminMetricas = (token) => buscar('/api/admin/metricas', h(token));
export const adminMapaCalor = (token, dias) => buscar(`/api/admin/mapa-calor?dias=${q(dias)}`, h(token));
export const adminLimites = (token) => buscar('/api/admin/limites', h(token));
export const adminSalvarLimites = (token, dados) => requisitar('POST', '/api/admin/limites', dados, h(token));
export const adminTickets = (token, status) => buscar(`/api/admin/tickets${status ? `?status=${q(status)}` : ''}`, h(token));
export const adminAtualizarTicket = (token, id, dados) => requisitar('POST', `/api/admin/tickets/${id}`, dados, h(token));
export const adminNps = (token) => buscar('/api/admin/nps', h(token));
export const adminModerarInfluenciador = (token, id, status) => requisitar('POST', `/api/admin/influenciadores/${id}/status`, { status }, h(token));
export const meusTickets = (usuarioId) => buscar(`/api/tickets?usuarioId=${q(usuarioId)}`);
export const abrirTicket = (dados) => postar('/api/tickets', dados);
export const denunciarInfluenciador = (dados) => postar('/api/tickets/denuncia', dados);
export const npsPendente = (usuarioId) => buscar(`/api/nps/pendente?usuarioId=${q(usuarioId)}`);
export const npsResponder = (dados) => postar('/api/nps', dados);
export const precosPlano = () => buscar('/api/plano/precos');
export const cadastrarInfluenciador = (dados) => postar('/api/auth/cadastro-influenciador', dados);
export const perfilInfluenciador = (usuarioId) => buscar(`/api/influenciador-portal?usuarioId=${q(usuarioId)}`);
export const salvarPerfilInfluenciador = (dados) => postar('/api/influenciador-portal', dados);
