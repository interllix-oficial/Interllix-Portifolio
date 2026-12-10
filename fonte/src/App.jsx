import { useEffect, useLayoutEffect, useState } from 'react';
import MenuMovel from './components/MenuMovel.jsx';
import Login from './screens/Login.jsx';
import Cadastro from './screens/Cadastro.jsx';
import Recuperacao from './screens/Recuperacao.jsx';
import Admin from './screens/Admin.jsx';
import Sidebar from './components/Sidebar.jsx';
import { PAGINAS } from './pages/index.js';
import { AppContext } from './contexto.js';
import Acessibilidade from './components/Acessibilidade.jsx';
import PlanosModal from './components/PlanosModal.jsx';
import PremiumBloqueado from './components/PremiumBloqueado.jsx';
import Anuncio from './components/Anuncio.jsx';
import ClienteApp from './cliente/ClienteApp.jsx';
import ConfirmarAgendamento from './cliente/ConfirmarAgendamento.jsx';
import AfiliadoApp from './afiliado/AfiliadoApp.jsx';
import InfluenciadorApp from './influenciador/InfluenciadorApp.jsx';
import PesquisaNps from './components/PesquisaNps.jsx';
import LandingAfiliado from './afiliado/LandingAfiliado.jsx';
import { consultarPlano, verificarSessao } from './api.js';

// Páginas que são só do plano Premium (documento do Interllix)
const PAGINAS_PREMIUM = {
  afiliados: { titulo: 'Gestão de Afiliados', subtitulo: 'Rastreie vendas de parceiros e comissões', chamada: 'Rastreie vendas feitas por terceiros com links exclusivos e organize o pagamento de comissões automaticamente.' },
  comarketing: { titulo: 'Automação de Co-marketing', subtitulo: 'Crie e gerencie campanhas colaborativas com parceiros', chamada: 'Crie campanhas conjuntas com parceiros e acompanhe alcance, conversão e investimento.' },
  caixa: { titulo: 'Fluxo de Caixa', subtitulo: 'Projete o saldo e concilie com o banco', chamada: 'Projete o seu caixa para os próximos 30, 60 e 90 dias, lance entradas e saídas e concilie tudo com o extrato do banco.' },
  kpis: { titulo: 'Painel de KPIs', subtitulo: 'CAC, LTV e o retorno de cada cliente', chamada: 'Descubra quanto custa conquistar cada cliente e quanto ele devolve ao seu negócio, com CAC, LTV e ticket médio calculados para você.' },
  analytics: { titulo: 'Analytics', subtitulo: 'Métricas e desempenho do seu negócio', chamada: 'Descubra o desempenho real das suas campanhas, canais e parcerias com painéis analíticos.' },
};

function lerUsuarioSalvo() {
  try {
    localStorage.removeItem('interllix-auth'); // flag antigo: permitia entrar sem cadastro
    const bruto = localStorage.getItem('interllix-usuario');
    const u = bruto ? JSON.parse(bruto) : null;
    return u && u.id ? u : null;
  } catch {
    return null;
  }
}

export default function App() {
  // Usuário logado (devolvido pela API) ou null. Substitui o antigo flag 'interllix-auth',
  // que liberava o sistema sem conta nenhuma.
  const [usuario, setUsuario] = useState(lerUsuarioSalvo);
  const auth = usuario !== null;
  const [telaAuth, setTelaAuthBruto] = useState('login');
  const [perfilAuth, setPerfilAuth] = useState('mei'); // aba escolhida em Login/Cadastro/Recuperação
  // link de confirmação de agendamento (e-mail/WhatsApp): /?confirmar=TOKEN, vale sem estar logado
  const [tokenConfirmar, setTokenConfirmar] = useState(() => new URLSearchParams(window.location.search).get('confirmar'));
  // link de afiliado: /?ref=CODIGO abre a landing page pública (também vale sem login)
  // link de recuperação de senha (e-mail): /?redefinir=TOKEN
  const [tokenReset, setTokenReset] = useState(() => new URLSearchParams(window.location.search).get('redefinir'));
  const [codigoRef, setCodigoRef] = useState(() => new URLSearchParams(window.location.search).get('ref'));
  const [aviso, setAviso] = useState(null); // { email, texto } exibido no login após o cadastro
  const [activeTab, setActiveTab] = useState('dashboard');
  const [temaEscuro, setTemaEscuro] = useState(() => localStorage.getItem('interllix-theme') === 'dark');
  const [planosAberto, setPlanosAberto] = useState(false);
  const premium = usuario !== null && usuario.plano === 'PREMIUM';
  const [versao, setVersao] = useState(0); // muda para redesenhar a página e repetir o fade-in

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', temaEscuro);
  }, [temaEscuro]);

  // Guarda o usuário devolvido pela API (token do admin é mantido) — usado ao assinar/cancelar o Premium
  function atualizarUsuario(novo) {
    setUsuario((atual) => {
      const u = { ...atual, ...novo, token: novo.token || (atual && atual.token) };
      try { localStorage.setItem('interllix-usuario', JSON.stringify(u)); } catch { /* sem storage */ }
      return u;
    });
  }

  // O plano pode ter mudado desde o login: confirma no servidor ao abrir o sistema
  const usuarioId = usuario ? usuario.id : null;
  const ehAdmin = usuario ? usuario.admin : false;
  const ehCliente = usuario ? usuario.perfil === 'CLIENTE' : false;
  const ehAfiliado = usuario ? usuario.perfil === 'AFILIADO' : false;
  const ehInfluenciador = usuario ? usuario.perfil === 'INFLUENCER' : false;
  useEffect(() => {
    if (usuarioId === null || ehAdmin || ehCliente || ehAfiliado || ehInfluenciador) return;
    consultarPlano(usuarioId).then((u) => atualizarUsuario({ plano: u.plano, planoCiclo: u.planoCiclo })).catch(() => {});
  }, [usuarioId, ehAdmin, ehCliente, ehAfiliado, ehInfluenciador]); // eslint-disable-line react-hooks/exhaustive-deps

  function setTelaAuth(tela) {
    setAviso(null);
    setTelaAuthBruto(tela);
  }

  // Chamado pelo Login depois que a API confirmou e-mail + senha.
  function login(dadosUsuario) {
    try { localStorage.setItem('interllix-usuario', JSON.stringify(dadosUsuario)); } catch { /* sem storage */ }
    setAviso(null);
    setUsuario(dadosUsuario);
  }

  // Cadastro concluído: NÃO entra no sistema, vai para a tela de login.
  function aoCadastrar(email, perfil) {
    setPerfilAuth(perfil || 'mei');
    setAviso({ email, texto: 'Conta criada com sucesso! Faça login para continuar.' });
    setTelaAuthBruto('login');
  }

  function logout() {
    try { localStorage.removeItem('interllix-usuario'); } catch { /* sem storage */ }
    setUsuario(null);
    setTelaAuth('login');
  }

  // Sessão vencida, token inválido ou conta excluída pelo administrador: volta para o login com um aviso
  useEffect(() => {
    const aoExpirar = (ev) => {
      try { localStorage.removeItem('interllix-usuario'); } catch { /* sem storage */ }
      setUsuario(null);
      const motivo = ev && typeof ev.detail === 'string' && ev.detail ? ev.detail : 'Sua sessão expirou. Entre novamente.';
      setAviso({ email: '', texto: motivo });
      setTelaAuthBruto('login');
    };
    window.addEventListener('interllix-sessao-expirada', aoExpirar);
    return () => window.removeEventListener('interllix-sessao-expirada', aoExpirar);
  }, []);

  // Encerra a sessão sozinho quando a conta é excluída (sem esperar um clique): confere de 20 em 20 segundos e ao voltar para a aba.
  // O admin não entra na checagem (não pode ser excluído). Um 401 dispara o evento acima.
  useEffect(() => {
    if (usuarioId === null || ehAdmin) return undefined;
    const checar = () => { verificarSessao().catch(() => {}); };
    const aoVoltar = () => { if (document.visibilityState === 'visible') checar(); };
    const timer = setInterval(checar, 20000);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [usuarioId, ehAdmin]);

  function senhaRedefinida(email) {
    window.history.replaceState({}, '', window.location.pathname);
    setTokenReset(null);
    try { localStorage.removeItem('interllix-usuario'); } catch { /* sem storage */ }
    setUsuario(null);
    setAviso({ email: email || '', texto: 'Senha alterada com sucesso! Entre com a nova senha.' });
    setTelaAuthBruto('login');
  }

  function toggleTema() {
    const novo = !temaEscuro;
    localStorage.setItem('interllix-theme', novo ? 'dark' : 'light');
    setTemaEscuro(novo);
  }

  const Pagina = PAGINAS[activeTab] || PAGINAS.dashboard;

  let conteudo;
  if (tokenReset) {
    conteudo = <Recuperacao onNavigate={(t) => { window.history.replaceState({}, '', window.location.pathname); setTokenReset(null); setTelaAuth(t); }} onPerfil={setPerfilAuth} tokenReset={tokenReset} onConcluir={senhaRedefinida} />;
  } else if (!auth) {
    if (telaAuth === 'cadastro') conteudo = <Cadastro onCadastrado={aoCadastrar} onNavigate={setTelaAuth} perfil={perfilAuth} onPerfil={setPerfilAuth} />;
    else if (telaAuth === 'recuperacao') conteudo = <Recuperacao onNavigate={setTelaAuth} onPerfil={setPerfilAuth} />;
    else conteudo = <Login onLogin={login} onNavigate={setTelaAuth} aviso={aviso} perfil={perfilAuth} onPerfil={setPerfilAuth} />;
  } else if (ehCliente) {
    // Cliente: área própria (agenda online, fila, vitrine, agendamentos, perfil)
    conteudo = <ClienteApp temaEscuro={temaEscuro} onToggleTema={toggleTema} onLogout={logout} />;
  } else if (ehAfiliado) {
    // Afiliado: área própria (links, funil de conversão, comissões, co-marketing)
    conteudo = <AfiliadoApp temaEscuro={temaEscuro} onToggleTema={toggleTema} onLogout={logout} />;
  } else if (ehInfluenciador) {
    // Influenciador: área própria (perfil no diretório e suporte)
    conteudo = <InfluenciadorApp temaEscuro={temaEscuro} onToggleTema={toggleTema} onLogout={logout} />;
  } else if (usuario.admin) {
    // Administrador: tela própria (sem o menu dos usuários). A proteção real está no backend (token).
    conteudo = <Admin usuario={usuario} temaEscuro={temaEscuro} onToggleTema={toggleTema} onLogout={logout} />;
  } else {
    conteudo = (
      <div className="container">
      <MenuMovel />
        <Sidebar
          activeTab={activeTab}
          temaEscuro={temaEscuro}
          onTab={setActiveTab}
          onToggleTema={toggleTema}
          onLogout={logout}
        />
        <main className="main-content fade-in" key={`${activeTab}-${temaEscuro}-${versao}`}>
          {!premium && PAGINAS_PREMIUM[activeTab] ? <PremiumBloqueado {...PAGINAS_PREMIUM[activeTab]} /> : <Pagina />}
          {!premium && <Anuncio onAssinar={() => setPlanosAberto(true)} />}
        </main>
      </div>
    );
  }

  if (codigoRef) {
    return (
      <>
        <LandingAfiliado codigo={codigoRef} onSair={() => { window.history.replaceState({}, '', window.location.pathname); setCodigoRef(null); }} />
        <Acessibilidade />
      </>
    );
  }

  if (tokenConfirmar) {
    return (
      <>
        <ConfirmarAgendamento token={tokenConfirmar} logado={auth} onSair={() => { window.history.replaceState({}, '', window.location.pathname); setTokenConfirmar(null); }} />
        <Acessibilidade />
      </>
    );
  }

  return (
    <AppContext.Provider value={{ temaEscuro, usuario, premium, abrirPlanos: () => setPlanosAberto(true), atualizarUsuario, refazer: () => setVersao((v) => v + 1) }}>
      <div id="app">{conteudo}</div>
      {auth && !usuario.admin && <PesquisaNps />}
      {planosAberto && auth && !usuario.admin && <PlanosModal onFechar={() => setPlanosAberto(false)} />}
      <Acessibilidade />
    </AppContext.Provider>
  );
}
