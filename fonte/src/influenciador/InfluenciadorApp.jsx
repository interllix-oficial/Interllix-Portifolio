import { useContext, useState } from 'react';
import MenuMovel from '../components/MenuMovel.jsx';
import Icon from '../components/Icon.jsx';
import { AppContext } from '../contexto.js';
import PerfilInfluenciador from './PerfilInfluenciador.jsx';
import Suporte from '../components/Suporte.jsx';

const MENU = [
  { id: 'perfil', label: 'Meu Perfil', icon: 'users' },
  { id: 'suporte', label: 'Suporte', icon: 'message-circle' },
];

// Área do INFLUENCIADOR: mesma identidade visual (paleta Interllix, tema claro/escuro, acessibilidade).
export default function InfluenciadorApp({ temaEscuro, onToggleTema, onLogout }) {
  const { usuario } = useContext(AppContext);
  const [aba, setAba] = useState('perfil');
  const paginas = { perfil: <PerfilInfluenciador />, suporte: <Suporte /> };

  return (
    <div className="container">
      <MenuMovel />
      <aside className="sidebar">
        <div className="logo-section"><div className="logo-icon"></div><div className="logo-text">Interllix</div></div>
        <nav className="menu-items">
          {MENU.map((m) => (
            <button key={m.id} title={m.label} className={`menu-btn ${aba === m.id ? 'active' : ''}`} onClick={() => setAba(m.id)}>
              <Icon name={m.icon} /> <span>{m.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="theme-toggle" onClick={onToggleTema}>
            <span className="theme-toggle-label"><Icon name={temaEscuro ? 'moon' : 'sun'} /> {temaEscuro ? 'Tema Escuro' : 'Tema Claro'}</span>
            <div className={`toggle-switch ${temaEscuro ? 'on' : ''}`}><div className="toggle-switch-circle"></div></div>
          </button>
          <div className="cl-quem"><small>Conta de influenciador</small><strong>{usuario.nome}</strong></div>
          <button className="logout-btn" onClick={onLogout}><Icon name="log-out" size={18} /> Encerrar Sessão</button>
        </div>
      </aside>
      <main className="main-content fade-in" key={`${aba}-${temaEscuro}`}>{paginas[aba]}</main>
    </div>
  );
}
