import { useContext, useEffect, useState } from 'react';
import { AppContext } from '../contexto.js';
import Icon from '../components/Icon.jsx';
import { listarEstoque, listarFornecedores } from '../api.js';
import ItensEstoque from './estoque/ItensEstoque.jsx';
import ReposicaoEstoque from './estoque/ReposicaoEstoque.jsx';
import CotacaoWhatsApp from './estoque/CotacaoWhatsApp.jsx';

const ABAS = [
  { id: 'itens', label: 'Estoque' },
  { id: 'reposicao', label: 'Reposição', premium: true },
  { id: 'cotacao', label: 'Cotação via WhatsApp', premium: true },
];

export default function Estoque() {
  const { usuario, premium } = useContext(AppContext);
  const [aba, setAba] = useState('itens');
  const [dados, setDados] = useState(null);
  const [fornecedores, setFornecedores] = useState([]);
  const [erro, setErro] = useState('');
  const [linhas, setLinhas] = useState([{ produto: '', quantidade: '1' }]);

  const recarregar = () => listarEstoque(usuario.id).then(setDados).catch((e) => setErro(e.message));
  useEffect(() => {
    recarregar();
    listarFornecedores(usuario.id).then(setFornecedores).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "Cotar no WhatsApp" na reposição: leva o produto e a quantidade sugerida para a aba de cotação
  function cotar(r) {
    setLinhas((atual) => {
      const base = atual.filter((l) => l.produto.trim());
      return [...base.filter((l) => l.produto.toLowerCase() !== r.nome.toLowerCase()), { produto: r.nome, quantidade: String(r.qtdSugerida) }];
    });
    setAba('cotacao');
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Estoque</h1>
        <p className="page-subtitle">Controle o que você tem, receba o aviso de reposição e peça cotação aos fornecedores</p>
      </div>
      <div className="page-content">
        <nav className="pg-tabs" aria-label="Seções do estoque">
          {ABAS.map((a) => (
            <button key={a.id} className={`adm-tab ${aba === a.id ? 'on' : ''}`} onClick={() => setAba(a.id)}>
              {a.label}{a.premium && !premium && <> <Icon name="lock" size={13} /></>}
            </button>
          ))}
        </nav>
        {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
        {aba === 'itens' && dados && <ItensEstoque dados={dados} fornecedores={fornecedores} recarregar={recarregar} />}
        {aba === 'reposicao' && <ReposicaoEstoque onCotar={cotar} recarregar={recarregar} />}
        {aba === 'cotacao' && <CotacaoWhatsApp estoque={dados ? dados.itens : []} fornecedores={fornecedores} linhas={linhas} setLinhas={setLinhas} />}
      </div>
    </>
  );
}
