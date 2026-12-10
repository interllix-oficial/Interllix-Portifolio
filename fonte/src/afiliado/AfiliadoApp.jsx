import { useContext, useState } from 'react';
import MenuMovel from '../components/MenuMovel.jsx';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import MeusLinks from './MeusLinks.jsx';
import Funil from './Funil.jsx';
import Comissoes from './Comissoes.jsx';
import CoMarketingAfiliado from './CoMarketingAfiliado.jsx';
import Suporte from '../components/Suporte.jsx';

const MENU = [
  { id: 'links', label: 'Meus Links', icon: 'link' },
  { id: 'funil', label: 'Dashboard de Conversão', icon: 'trending-up' },
  { id: 'comissoes', label: 'Comissões', icon: 'dollar-sign' },
  { id: 'comarketing', label: 'Co-marketing', icon: 'send' },
  { id: 'suporte', label: 'Suporte', icon: 'message-circle' },
];

// Área do AFILIADO: mesma identidade visual do sistema (paleta Interllix, tema claro/escuro, acessibilidade),
// com o nome de usuário e o botão de sair no rodapé do menu, como na área do cliente.
export default function AfiliadoApp({ temaEscuro, onToggleTema, onLogout }) {
  const { usuario } = useContext(AppContext);
  const [aba, setAba] = useState('links');
  const [versao, setVersao] = useState(0);

  const paginas = {
    links: <MeusLinks onIr={setAba} />,
    funil: <Funil />,
    comissoes: <Comissoes />,
    comarketing: <CoMarketingAfiliado />,
    suporte: <Suporte />,
  };

  return (
    <div className="container">
      <MenuMovel />
      <aside className="sidebar">
        <div className="logo-section">
          <div className="logo-icon"></div>
          <div className="logo-text">Interllix</div>
        </div>
        <nav className="menu-items">
          {MENU.map((m) => (
            <button key={m.id} title={m.label} className={`menu-btn ${aba === m.id ? 'active' : ''}`} onClick={() => { setAba(m.id); setVersao((v) => v + 1); }}>
              <Icon name={m.icon} /> <span>{m.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="theme-toggle" onClick={onToggleTema}>
            <span className="theme-toggle-label">
              <Icon name={temaEscuro ? 'moon' : 'sun'} /> {temaEscuro ? 'Tema Escuro' : 'Tema Claro'}
            </span>
            <div className={`toggle-switch ${temaEscuro ? 'on' : ''}`}><div className="toggle-switch-circle"></div></div>
          </button>
          <div className="cl-quem">
            <small>Conta de afiliado</small>
            <strong>{usuario.nome}</strong>
          </div>
          <button className="logout-btn" onClick={onLogout}><Icon name="log-out" size={18} /> Encerrar Sessão</button>
        </div>
      </aside>
      <main className="main-content fade-in" key={`${aba}-${temaEscuro}-${versao}`}>
        {paginas[aba]}
      </main>
    </div>
  );
}
