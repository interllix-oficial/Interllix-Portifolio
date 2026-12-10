import { useState } from 'react';
import Icon from './Icon.jsx';
import CampoSenha from './CampoSenha.jsx';
import { cadastrarContaAfiliado } from '../api.js';
import { documentoValido, emailPermitido, formatarDocumento, formatarTelefone, soDigitos, MSG_DOC, MSG_EMAIL, MSG_TEL } from '../utils/validacao.js';

// Sugestões para o tipo de negócio (o campo continua livre: o afiliado pode escrever o que quiser)
const NEGOCIOS = ['Influenciador digital', 'Loja virtual', 'Loja física', 'Blog ou site de conteúdo', 'Revendedor', 'Prestador de serviços', 'Agência de marketing'];

// Cadastro da conta de AFILIADO: nome, CPF ou CNPJ, e-mail, tipo de negócio, telefone e senha.
// onCadastrado(email, 'afiliado'): o App leva para o login (aba Afiliados).
export default function FormCadastroAfiliado({ onCadastrado }) {
  const [f, setF] = useState({ nome: '', documento: '', email: '', negocio: '', telefone: '', senha: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const muda = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));
  const valida = (ok, msg) => (el) => { if (el) el.setCustomValidity(ok ? '' : msg); };

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await cadastrarContaAfiliado({
        nome: f.nome.trim(),
        documento: soDigitos(f.documento, 14),
        email: f.email.trim(),
        tipoNegocio: f.negocio.trim(),
        telefone: soDigitos(f.telefone, 11),
        senha: f.senha,
      });
      onCadastrado(f.email.trim().toLowerCase(), 'afiliado');
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <>
      {erro && <div id="cadastro-erro" className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      <form id="cadastro-afiliado-form" onSubmit={enviar}>
        <div className="form-group">
          <label className="form-label">Nome</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="users" size={18} /></span>
            <input type="text" className="form-input" placeholder="Seu nome ou o da sua empresa" maxLength={225} value={f.nome} onChange={(e) => muda('nome', e.target.value)} required />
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
          <label className="form-label">Tipo de negócio</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Icon name="building-2" size={18} /></span>
            <input type="text" className="form-input" placeholder="Ex: Influenciador digital" list="af-negocios" maxLength={80} value={f.negocio} onChange={(e) => muda('negocio', e.target.value)} required />
            <datalist id="af-negocios">{NEGOCIOS.map((n) => <option key={n} value={n} />)}</datalist>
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
          <label className="form-label">Senha</label>
          <CampoSenha placeholder="Mínimo 8 caracteres" minLength={8} value={f.senha} onChange={(e) => muda('senha', e.target.value)} required />
        </div>
        <label className="auth-check">
          <input type="checkbox" required />
          <span>Concordo com os <a href="#">Termos de Uso</a> e <a href="#">Política de Privacidade</a></span>
        </label>
        <button type="submit" className="btn btn-primary" disabled={enviando}>Criar conta de afiliado <Icon name="arrow-right" size={18} /></button>
      </form>
    </>
  );
}
