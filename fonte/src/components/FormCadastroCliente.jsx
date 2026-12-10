import { useState } from 'react';
import Icon from './Icon.jsx';
import CampoSenha from './CampoSenha.jsx';
import { cadastrarCliente } from '../api.js';
import { cpfValido, emailPermitido, formatarCpf, formatarTelefone, soDigitos, MSG_CPF, MSG_EMAIL, MSG_TEL } from '../utils/validacao.js';

// Cadastro da conta de CLIENTE: e-mail, nome, telefone, CPF e senha.
// onCadastrado(email, 'cliente'): o App leva para o login (aba Cliente).
export default function FormCadastroCliente({ onCadastrado }) {
  const [f, setF] = useState({ email: '', nome: '', telefone: '', cpf: '', senha: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const muda = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));

  // setCustomValidity direto no elemento: o navegador bloqueia o envio e mostra a mensagem
  const valida = (ok, msg) => (el) => { if (el) el.setCustomValidity(ok ? '' : msg); };

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await cadastrarCliente({
        nome: f.nome.trim(),
        email: f.email.trim(),
        telefone: soDigitos(f.telefone, 11),
        cpf: soDigitos(f.cpf, 11),
        senha: f.senha,
      });
      onCadastrado(f.email.trim().toLowerCase(), 'cliente');
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <>
      {erro && <div id="cadastro-erro" className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      <form id="cadastro-cliente-form" onSubmit={enviar}>
        <div className="form-group">
          <label className="form-label">E-mail</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="mail" size={18} /></span>
            <input type="email" className="form-input" placeholder="seuemail@gmail.com" value={f.email}
              ref={valida(f.email === '' || emailPermitido(f.email), MSG_EMAIL)} onChange={(e) => muda('email', e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Nome</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="users" size={18} /></span>
            <input type="text" className="form-input" placeholder="Seu nome completo" maxLength={225} value={f.nome} onChange={(e) => muda('nome', e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Telefone</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="send" size={18} /></span>
            <input type="tel" className="form-input" placeholder="(00) 00000-0000" inputMode="numeric" value={f.telefone}
              ref={valida(soDigitos(f.telefone, 11).length >= 10, MSG_TEL)} onChange={(e) => muda('telefone', formatarTelefone(e.target.value))} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">CPF</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="file-text" size={18} /></span>
            <input type="text" className="form-input" placeholder="000.000.000-00" inputMode="numeric" autoComplete="off" value={f.cpf}
              ref={valida(cpfValido(f.cpf), MSG_CPF)} onChange={(e) => muda('cpf', formatarCpf(e.target.value))} required />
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
        <button type="submit" className="btn btn-primary" disabled={enviando}>Criar conta de cliente <Icon name="arrow-right" size={18} /></button>
      </form>
    </>
  );
}
