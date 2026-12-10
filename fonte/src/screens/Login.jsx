import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { entrar } from '../api.js';
import CampoSenha from '../components/CampoSenha.jsx';
import SeletorPerfil from '../components/SeletorPerfil.jsx';
import DemoAcesso from '../components/DemoAcesso.jsx';

// aviso: { email, texto } mostrado após um cadastro concluído (vem do App)
export default function Login({ onLogin, onNavigate, aviso, perfil, onPerfil }) {
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const trocarPerfil = (p) => { onPerfil(p); setErro(''); };

  async function handleSubmit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements;
    const email = f.email.value.trim();
    const senha = f.senha.value;
    if (!email || !senha) {
      setErro('Informe e-mail e senha.');
      return;
    }
    setErro('');
    setEnviando(true);
    try {
      // O servidor confere se o e-mail existe e se a senha coincide com a cadastrada.
      const usuario = await entrar(email, senha);
      // cada conta tem uma aba: se entrou pela aba errada, diz qual é a certa
      const conta = usuario.admin ? 'admin' : usuario.perfil === 'CLIENTE' ? 'cliente' : usuario.perfil === 'AFILIADO' ? 'afiliado' : usuario.perfil === 'INFLUENCER' ? 'influenciador' : 'mei';
      if (conta !== perfil) {
        const nome = (id) => ({ cliente: 'Cliente', mei: 'MEI', admin: 'Admin', afiliado: 'Afiliados', influenciador: 'Influenciador' }[id]);
        setErro(`Esta conta é ${conta === 'admin' ? 'de administrador' : `de ${nome(conta).toLowerCase()}`}. Use a aba ${nome(conta)}.`);
        setEnviando(false);
        return;
      }
      onLogin(usuario);
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-form-side">
        <div className="auth-form-content">
          <div className="auth-logo">
            <div className="auth-logo-icon"></div>
            <div className="auth-logo-text">Interllix</div>
          </div>
          <h1 className="auth-title">Bem-vindo de volta!</h1>
          <p className="auth-subtitle">{perfil === 'cliente' ? 'Entre para reservar horários com os profissionais' : perfil === 'afiliado' ? 'Entre para acompanhar seus links, cliques e comissões' : perfil === 'influenciador' ? 'Entre para cuidar do seu perfil no diretório de parcerias' : 'Faça login para acessar sua plataforma de cooperação'}</p>
          <SeletorPerfil valor={perfil} onChange={trocarPerfil} ids={['cliente', 'mei', 'admin', 'afiliado', 'influenciador']} />
          <DemoAcesso perfil={perfil} onLogin={onLogin} />
          {aviso && <div className="auth-msg auth-msg-ok">{aviso.texto}</div>}
          {erro && <div id="login-erro" className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          <form id="login-form" onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label className="form-label">E-mail</label>
              <div className="form-input-wrapper">
                <span className="form-input-icon"><Icon name="mail" size={18} /></span>
                <input type="email" id="email" className="form-input" placeholder="seu@email.com" defaultValue={aviso ? aviso.email : ''} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Senha</label>
              <CampoSenha id="senha" placeholder="••••••••" required />
            </div>
            <div className="form-actions">
              <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input type="checkbox" />
                <span>Lembrar-me</span>
              </label>
              <button type="button" className="form-link" onClick={() => onNavigate('recuperacao')}>Esqueceu a senha?</button>
            </div>
            <button type="submit" className="btn btn-primary" disabled={enviando}>Entrar <Icon name="arrow-right" size={18} /></button>
          </form>
          <div className="divider">
            <div className="divider-line"></div>
            <span className="divider-text">ou</span>
            <div className="divider-line"></div>
          </div>
          <button className="btn btn-secondary btn-royal" onClick={() => onNavigate('cadastro')}>Criar conta gratuita</button>
        </div>
      </div>
      <div className="auth-side">
        <div className="auth-side-blur auth-side-blur-1"></div>
        <div className="auth-side-blur auth-side-blur-2"></div>
        <div className="auth-side-content">
          <h2 className="auth-side-title">Conecte-se, Colabore e Cresça</h2>
          <p className="auth-side-desc">Plataforma completa para gerenciar parcerias, influenciadores, afiliados e campanhas de co-marketing.</p>
          <div className="auth-features">
            <div className="auth-feature"><div className="auth-feature-icon">✓</div><p className="auth-feature-text">+500 empresas conectadas</p></div>
            <div className="auth-feature"><div className="auth-feature-icon">✓</div><p className="auth-feature-text">ROI médio de 400%</p></div>
            <div className="auth-feature"><div className="auth-feature-icon">✓</div><p className="auth-feature-text">Automação inteligente</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}
