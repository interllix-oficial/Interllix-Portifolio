import { useContext } from 'react';
import Icon from './Icon.jsx';
import { AppContext } from '../contexto.js';

// Itens que só existem no plano Premium (mostram cadeado para quem é Gratuito)
const PREMIUM_IDS = ['afiliados', 'comarketing', 'analytics', 'caixa', 'kpis'];

const MENU = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'influenciadores', label: 'Influenciadores', icon: 'users' },
  { id: 'propostas', label: 'Propostas', icon: 'file-text' },
  { id: 'afiliados', label: 'Afiliados', icon: 'target' },
  { id: 'comarketing', label: 'Co-marketing', icon: 'rocket' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar' },
  { id: 'vitrine', label: 'Vitrine', icon: 'building-2' },
  { id: 'fornecedores', label: 'Fornecedores', icon: 'link' },
  { id: 'estoque', label: 'Estoque', icon: 'package' },
  { id: 'caixa', label: 'Fluxo de Caixa', icon: 'wallet' },
  { id: 'kpis', label: 'KPIs', icon: 'activity' },
  { id: 'roda-vida', label: 'Roda da Vida', icon: 'pie-chart' },
  { id: 'analytics', label: 'Analytics', icon: 'bar-chart-3' },
  { id: 'suporte', label: 'Suporte', icon: 'message-circle' },
];

export default function Sidebar({ activeTab, temaEscuro, onTab, onToggleTema, onLogout }) {
  const { premium, usuario, abrirPlanos } = useContext(AppContext);
  return (
    <aside className="sidebar">
      <div className="logo-section">
        <div className="logo-icon"></div>
        <div className="logo-text">Interllix</div>
      </div>
      <nav className="menu-items">
        {MENU.map((m) => (
          <button
            key={m.id}
            title={m.label}
            className={`menu-btn ${activeTab === m.id ? 'active' : ''}`}
            onClick={() => onTab(m.id)}
          >
            <Icon name={m.icon} /> <span>{m.label}</span>
            {!premium && PREMIUM_IDS.includes(m.id) && <Icon name="lock" size={14} />}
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
        <div className="upgrade-card">
          {premium ? (
            <>
              <p>Plano Premium ✓</p>
              <small>{usuario.planoCiclo === 'ANUAL' ? 'Assinatura anual' : 'Assinatura mensal'} · sem anúncios</small>
              <button onClick={abrirPlanos}>Gerenciar plano</button>
            </>
          ) : (
            <>
              <p>Upgrade para Premium</p>
              <small>Afiliados, Co-marketing, Fluxo de Caixa, KPIs, estoque sem limite, agenda ilimitada e sem anúncios</small>
              <button onClick={abrirPlanos}>Assinar Agora</button>
            </>
          )}
        </div>
        <button className="logout-btn" onClick={onLogout}><Icon name="log-out" size={18} /> Encerrar Sessão</button>
      </div>
    </aside>
  );
}
