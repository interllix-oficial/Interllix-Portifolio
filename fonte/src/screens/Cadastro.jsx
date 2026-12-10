import { useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { cadastrar } from '../api.js';
import CampoSenha from '../components/CampoSenha.jsx';
import SeletorPerfil from '../components/SeletorPerfil.jsx';
import FormCadastroCliente from '../components/FormCadastroCliente.jsx';
import FormCadastroAfiliado from '../components/FormCadastroAfiliado.jsx';
import FormCadastroInfluenciador from '../components/FormCadastroInfluenciador.jsx';
import { emailPermitido, formatarCnpj, posicaoCursor, soDigitosCnpj, MSG_CNPJ, MSG_EMAIL } from '../utils/validacao.js';

// onCadastrado(email): chamado quando a conta foi criada; o App leva o usuário para o LOGIN.
export default function Cadastro({ onCadastrado, onNavigate, perfil, onPerfil }) {
  const [cnpj, setCnpj] = useState('');
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const cnpjRef = useRef(null);
  const emailRef = useRef(null);
  const cursor = useRef(null); // posição do cursor a restaurar depois de formatar o CNPJ

  const cnpjOk = soDigitosCnpj(cnpj).length === 14;
  const emailOk = email === '' || emailPermitido(email);

  // Marca os campos como inválidos para o navegador bloquear o envio e mostrar a mensagem.
  useLayoutEffect(() => {
    if (!cnpjRef.current || !emailRef.current) return;
    cnpjRef.current.setCustomValidity(cnpjOk ? '' : MSG_CNPJ);
    emailRef.current.setCustomValidity(emailOk ? '' : MSG_EMAIL);
  }, [cnpjOk, emailOk, perfil]);

  // Depois de formatar, o React joga o cursor para o fim; aqui ele volta para o lugar certo.
  useLayoutEffect(() => {
    if (cursor.current !== null && cnpjRef.current) {
      cnpjRef.current.setSelectionRange(cursor.current, cursor.current);
      cursor.current = null;
    }
  }, [cnpj]);

  function handleCnpj(e) {
    const el = e.target;
    const digitosAntes = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
    const formatado = formatarCnpj(el.value); // já limita a 14 dígitos
    cursor.current = posicaoCursor(formatado, digitosAntes);
    setCnpj(formatado);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements;
    if (f['cad-senha'].value !== f['cad-senha2'].value) {
      setErro('As senhas não coincidem.');
      return;
    }
    setErro('');
    setEnviando(true);
    try {
      await cadastrar({
        nome: f['cad-nome'].value.trim(),
        cnpj: soDigitosCnpj(cnpj),
        email: email.trim(),
        senha: f['cad-senha'].value,
      });
      onCadastrado(email.trim().toLowerCase(), 'mei'); // vai para a tela de login (não entra no sistema)
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-side">
        <div className="auth-side-blur auth-side-blur-1"></div>
        <div className="auth-side-blur auth-side-blur-2"></div>
        <div className="auth-side-content">
          <div className="auth-side-badge"><Icon name="building-2" size={28} /></div>
          <h2 className="auth-side-title">Comece Gratuitamente</h2>
          <p className="auth-side-desc">Junte-se a centenas de empresas que já estão crescendo com parcerias estratégicas.</p>
          <div className="auth-features">
            <div className="auth-feature"><div className="auth-feature-icon emoji">🚀</div><p className="auth-feature-text">Setup em menos de 5 minutos</p></div>
            <div className="auth-feature"><div className="auth-feature-icon emoji">💎</div><p className="auth-feature-text">Sem cartão de crédito necessário</p></div>
            <div className="auth-feature"><div className="auth-feature-icon emoji">🎯</div><p className="auth-feature-text">Suporte dedicado 24/7</p></div>
          </div>
        </div>
      </div>
      <div className="auth-form-side">
        <div className="auth-form-content">
          <button type="button" className="auth-back" onClick={() => onNavigate('login')}><Icon name="arrow-left" size={18} /> Voltar para login</button>
          <div className="auth-logo">
            <div className="auth-logo-icon"></div>
            <div className="auth-logo-text">Interllix</div>
          </div>
          <h1 className="auth-title">Crie sua conta</h1>
          <p className="auth-subtitle">{perfil === 'cliente' ? 'Crie sua conta para reservar horários com os profissionais' : perfil === 'afiliado' ? 'Crie sua conta para vender pelos profissionais e ganhar comissões' : perfil === 'influenciador' ? 'Crie sua conta para aparecer no diretório de influenciadores dos MEIs' : 'Preencha os dados abaixo para começar'}</p>
          <SeletorPerfil valor={perfil} onChange={(p) => { onPerfil(p); setErro(''); }} ids={['cliente', 'mei', 'afiliado', 'influenciador']} />
          {perfil === 'cliente' && <FormCadastroCliente onCadastrado={onCadastrado} />}
          {perfil === 'afiliado' && <FormCadastroAfiliado onCadastrado={onCadastrado} />}
          {perfil === 'influenciador' && <FormCadastroInfluenciador onCadastrado={onCadastrado} />}
          {perfil === 'mei' && erro && <div id="cadastro-erro" className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
          {perfil === 'mei' && <form id="cadastro-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Nome da Empresa</label>
              <div className="form-input-wrapper">
                <span className="form-input-icon"><Icon name="building-2" size={18} /></span>
                <input type="text" id="cad-nome" className="form-input" placeholder="Minha Empresa Ltda" maxLength={225} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">CNPJ</label>
              <div className="form-input-wrapper">
                <span className="form-input-icon"><Icon name="file-text" size={18} /></span>
                <input
                  type="text"
                  id="cad-cnpj"
                  ref={cnpjRef}
                  className="form-input"
                  placeholder="00.000.000/0000-00"
                  value={cnpj}
                  onChange={handleCnpj}
                  inputMode="numeric"
                  autoComplete="off"
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">E-mail</label>
              <div className="form-input-wrapper">
                <span className="form-input-icon"><Icon name="mail" size={18} /></span>
                <input
                  type="email"
                  id="cad-email"
                  ref={emailRef}
                  className="form-input"
                  placeholder="seuemail@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Senha</label>
              <CampoSenha id="cad-senha" placeholder="Mínimo 8 caracteres" minLength={8} required />
            </div>
            <div className="form-group">
              <label className="form-label">Confirmar Senha</label>
              <CampoSenha id="cad-senha2" placeholder="Digite a senha novamente" minLength={8} required />
            </div>
            <label className="auth-check">
              <input type="checkbox" required />
              <span>Concordo com os <a href="#">Termos de Uso</a> e <a href="#">Política de Privacidade</a></span>
            </label>
            <button type="submit" className="btn btn-primary" disabled={enviando}>Criar minha conta <Icon name="arrow-right" size={18} /></button>
          </form>}
          <p className="auth-footer-text">Já tem uma conta? <button type="button" className="form-link" onClick={() => onNavigate('login')}>Fazer login</button></p>
        </div>
      </div>
    </div>
  );
}
