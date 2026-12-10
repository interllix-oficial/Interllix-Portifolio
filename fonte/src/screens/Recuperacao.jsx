import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import CampoSenha from '../components/CampoSenha.jsx';
import { esqueciSenha, redefinirSenha } from '../api.js';
import { emailPermitido, MSG_EMAIL } from '../utils/validacao.js';

// Dois momentos: (1) pedir o link (e-mail) e (2) criar a nova senha, quando a pessoa abre o link do e-mail (tokenReset vem da URL ?redefinir=).
export default function Recuperacao({ onNavigate, onPerfil, tokenReset, onConcluir }) {
  const [email, setEmail] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(null); // { texto, linkDev }
  const [erro, setErro] = useState('');

  async function handleEmail(e) {
    e.preventDefault();
    if (!emailPermitido(email)) { setErro(MSG_EMAIL); return; }
    setErro(''); setEnviando(true);
    try {
      const r = await esqueciSenha(email.trim());
      setAviso({ texto: r.mensagem, linkDev: r.linkDev || null });
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  async function handleNovaSenha(e) {
    e.preventDefault();
    if (novaSenha.length < 8) { setErro('A nova senha deve ter no mínimo 8 caracteres.'); return; }
    if (novaSenha !== confirmar) { setErro('As senhas não conferem. Digite a mesma senha nos dois campos.'); return; }
    setErro(''); setEnviando(true);
    try {
      const conta = await redefinirSenha(tokenReset, novaSenha);
      if (onPerfil) onPerfil(conta && conta.perfil === 'CLIENTE' ? 'cliente' : conta && conta.perfil === 'AFILIADO' ? 'afiliado' : conta && conta.perfil === 'INFLUENCER' ? 'influenciador' : 'mei'); // volta para a aba certa do login
      onConcluir(conta && conta.email);
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-form-side">
        <div className="auth-form-content">
          <button type="button" className="auth-back" onClick={() => onNavigate('login')}><Icon name="arrow-left" size={18} /> Voltar para login</button>
          <div className="auth-logo">
            <div className="auth-logo-icon"></div>
            <div className="auth-logo-text">Interllix</div>
          </div>
          <h1 className="auth-title">Recuperar senha</h1>
          <p className="auth-subtitle">{tokenReset ? 'Defina uma nova senha para a sua conta.' : 'Informe o e-mail da sua conta (MEI, Cliente, Afiliado ou Influenciador) e enviaremos um link para criar uma nova senha.'}</p>
          {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          {aviso && (
            <div className="auth-msg auth-msg-ok" role="status">
              {aviso.texto}
              {aviso.linkDev && <> <a href={aviso.linkDev}>Abrir link (modo desenvolvimento)</a></>}
            </div>
          )}
          {!tokenReset ? (
            <form id="recuperacao-form" onSubmit={handleEmail}>
              <div className="form-group">
                <label className="form-label">E-mail cadastrado</label>
                <div className="form-input-wrapper">
                  <span className="form-input-icon"><Icon name="mail" size={18} /></span>
                  <input type="email" className="form-input" placeholder="seu@email.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar link'} <Icon name="arrow-right" size={18} /></button>
            </form>
          ) : (
            <form id="nova-senha-form" onSubmit={handleNovaSenha}>
              <div className="form-group">
                <label className="form-label">Nova senha</label>
                <CampoSenha placeholder="Mínimo 8 caracteres" required minLength={8} value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Confirmar nova senha</label>
                <CampoSenha placeholder="Repita a nova senha" required value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Salvando...' : 'Salvar nova senha'} <Icon name="arrow-right" size={18} /></button>
            </form>
          )}
          <div className="info-box sec"><strong>🔒 Segurança</strong>Por segurança, o link vale por 30 minutos e só pode ser usado uma vez.</div>
          <div className="info-box tip"><strong>💡 Dica</strong>Não recebeu o e-mail? Verifique sua pasta de spam ou lixo eletrônico.</div>
        </div>
      </div>
      <div className="auth-side" style={{ background: 'linear-gradient(135deg, #0891b2, #2563eb 45%, #9333ea)' }}>
        <div className="auth-side-blur auth-side-blur-1"></div>
        <div className="auth-side-blur auth-side-blur-2"></div>
        <div className="auth-side-content">
          <div className="auth-side-badge"><Icon name="mail" size={28} /></div>
          <h2 className="auth-side-title">Recuperação Rápida e Segura</h2>
          <p className="auth-side-desc">Nosso sistema de recuperação é simples e seguro. Em poucos minutos você terá acesso novamente à sua conta.</p>
          <div className="auth-features">
            <div className="auth-feature"><div className="step-num">1</div><div><p className="auth-feature-text"><strong>Digite seu e-mail</strong></p><small>Use o mesmo e-mail do cadastro</small></div></div>
            <div className="auth-feature"><div className="step-num">2</div><div><p className="auth-feature-text"><strong>Receba o link</strong></p><small>Verifique sua caixa de entrada</small></div></div>
            <div className="auth-feature"><div className="step-num">3</div><div><p className="auth-feature-text"><strong>Crie nova senha</strong></p><small>E volte a usar a plataforma</small></div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
