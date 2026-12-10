import { useState } from 'react';
import { entrar } from '../api.js';

// Contas de exemplo da versão de demonstração (portfólio). A senha é a mesma para todas.
const SENHA = 'Demo@1234';
const CONTAS = {
  mei: [
    { rotulo: 'Studio Bela (Premium)', email: 'mei@interllix.demo', dica: 'salão de beleza, com todos os recursos liberados' },
    { rotulo: 'Barbearia do Zé (Gratuito)', email: 'mei.gratis@interllix.demo', dica: 'plano gratuito: veja os bloqueios do Premium' },
  ],
  cliente: [{ rotulo: 'Ana Lima', email: 'cliente@interllix.demo', dica: 'reservas, fila de espera e vitrine' }],
  admin: [{ rotulo: 'Administrador', email: 'admin@interllix.demo', dica: 'painel com métricas, usuários, suporte e anúncios' }],
  afiliado: [{ rotulo: 'Rafael Costa', email: 'afiliado@interllix.demo', dica: 'links, funil, comissões e co-marketing' }],
  influenciador: [{ rotulo: 'Julia Mendes', email: 'influenciador@interllix.demo', dica: 'perfil no diretório de parcerias' }],
};

/** Atalho de login da demonstração: um clique entra na conta de exemplo do perfil escolhido. */
export default function DemoAcesso({ perfil, onLogin }) {
  const [carregando, setCarregando] = useState('');
  const [erro, setErro] = useState('');
  const contas = CONTAS[perfil] || [];
  if (!contas.length) return null;

  async function entrarCom(conta) {
    setErro(''); setCarregando(conta.email);
    try { onLogin(await entrar(conta.email, SENHA)); }
    catch (e) { setErro(e.message); setCarregando(''); }
  }

  return (
    <div className="demo-acesso" role="group" aria-label="Contas de demonstração">
      <p className="demo-acesso-titulo">Versão de demonstração</p>
      <p className="demo-acesso-texto">Não precisa criar conta: entre com um exemplo (dados fictícios).</p>
      {contas.map((c) => (
        <button key={c.email} type="button" className="demo-acesso-botao" disabled={!!carregando} onClick={() => entrarCom(c)}>
          <strong>{carregando === c.email ? 'Entrando...' : `Entrar como ${c.rotulo}`}</strong>
          <span>{c.dica}</span>
        </button>
      ))}
      <p className="demo-acesso-credencial">ou digite <code>{contas[0].email}</code> e a senha <code>{SENHA}</code></p>
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
    </div>
  );
}
