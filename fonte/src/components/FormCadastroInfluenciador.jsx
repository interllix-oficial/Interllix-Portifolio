import { useState } from 'react';
import Icon from './Icon.jsx';
import CampoSenha from './CampoSenha.jsx';
import { cadastrarInfluenciador } from '../api.js';
import { documentoValido, emailPermitido, formatarDocumento, formatarTelefone, soDigitos, MSG_DOC, MSG_EMAIL, MSG_TEL } from '../utils/validacao.js';


// Cadastro da conta de INFLUENCIADOR: nome, CPF ou CNPJ, e-mail, telefone (WhatsApp) e senha. O perfil público é montado depois, na área dele.
// onCadastrado(email, 'influenciador'): o App leva para o login (aba Influenciador).
export default function FormCadastroInfluenciador({ onCadastrado }) {
  const [f, setF] = useState({ nome: '', documento: '', email: '', telefone: '', senha: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const muda = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));
  const valida = (ok, msg) => (el) => { if (el) el.setCustomValidity(ok ? '' : msg); };

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await cadastrarInfluenciador({
        nome: f.nome.trim(),
        documento: soDigitos(f.documento, 14),
        email: f.email.trim(),
        telefone: soDigitos(f.telefone, 11),
        senha: f.senha,
      });
      onCadastrado(f.email.trim().toLowerCase(), 'influenciador');
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <>
      {erro && <div id="cadastro-erro" className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      <form id="cadastro-influenciador-form" onSubmit={enviar}>
        <div className="form-group">
          <label className="form-label">Nome</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="users" size={18} /></span>
            <input type="text" className="form-input" placeholder="Seu nome (ou nome artístico)" maxLength={225} value={f.nome} onChange={(e) => muda('nome', e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">CPF ou CNPJ</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="file-text" size={18} /></span>
            <input type="text" className="form-input" placeholder="000.000.000-00 ou 00.000.000/0000-00" inputMode="numeric" autoComplete="off" value={f.documento}
              ref={valida(documentoValido(f.documento), MSG_DOC)} onChange={(e) => muda('documento', formatarDocumento(e.target.value))} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">E-mail</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="mail" size={18} /></span>
            <input type="email" className="form-input" placeholder="seuemail@gmail.com" value={f.email}
              ref={valida(f.email === '' || emailPermitido(f.email), MSG_EMAIL)} onChange={(e) => muda('email', e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Telefone / WhatsApp</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="send" size={18} /></span>
            <input type="tel" className="form-input" placeholder="(00) 00000-0000" inputMode="numeric" value={f.telefone}
              ref={valida(soDigitos(f.telefone, 11).length >= 10, MSG_TEL)} onChange={(e) => muda('telefone', formatarTelefone(e.target.value))} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Senha</label>
          <CampoSenha placeholder="Mínimo 8 caracteres" minLength={8} value={f.senha} onChange={(e) => muda('senha', e.target.value)} required />
        </div>
        <label className="auth-check">
          <input type="checkbox" required />
          <span>Concordo com os <a href="#">Termos de Uso</a> e <a href="#">Política de Privacidade</a></span>
        </label>
        <button type="submit" className="btn btn-primary" disabled={enviando}>Criar conta de influenciador <Icon name="arrow-right" size={18} /></button>
      </form>
    </>
  );
}
