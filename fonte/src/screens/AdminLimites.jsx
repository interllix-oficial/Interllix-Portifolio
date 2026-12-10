import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminLimites, adminSalvarLimites } from '../api.js';

// Painel de limites do plano Gratuito e preços do Premium: os valores valem na hora, sem mexer no código.
export default function AdminLimites({ token }) {
  const [f, setF] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { adminLimites(token).then((l) => setF({ limiteAgendamentosMes: l.limiteAgendamentosMes, limiteEstoque: l.limiteEstoque, precoMensal: l.precoMensal, precoAnual: l.precoAnual, takeRatePct: l.takeRatePct })).catch((e) => setErro(e.message)); }, [token]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function salvar(e) {
    e.preventDefault(); setErro(''); setMsg('');
    try {
      const l = await adminSalvarLimites(token, {
        limiteAgendamentosMes: Number(f.limiteAgendamentosMes), limiteEstoque: Number(f.limiteEstoque),
        precoMensal: Number(String(f.precoMensal).replace(',', '.')), precoAnual: Number(String(f.precoAnual).replace(',', '.')), takeRatePct: Number(String(f.takeRatePct).replace(',', '.')),
      });
      setF({ limiteAgendamentosMes: l.limiteAgendamentosMes, limiteEstoque: l.limiteEstoque, precoMensal: l.precoMensal, precoAnual: l.precoAnual, takeRatePct: l.takeRatePct });
      setMsg('Limites e preços salvos. Já valem para todos os usuários.');
    } catch (x) { setErro(x.message); }
  }
  if (!f) return erro ? <p className="adm-erro">{erro}</p> : <p className="adm-vazio">Carregando...</p>;

  const campo = (rotulo, k, props) => (
    <label className="lim-campo"><span>{rotulo}</span><input className="adm-in" type="number" aria-label={rotulo} value={f[k]} onChange={set(k)} required {...props} /></label>
  );
  return (
    <div className="adm-box">
      <h3>Limites e preços dos planos</h3>
      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}
      <form onSubmit={salvar} aria-label="Limites e preços">
        <h4 className="lim-sec">Plano Gratuito</h4>
        <div className="lim-grade">
          {campo('Agendamentos por mês', 'limiteAgendamentosMes', { min: 1, step: 1 })}
          {campo('Produtos no estoque', 'limiteEstoque', { min: 1, step: 1 })}
        </div>
        <h4 className="lim-sec">Plano Premium (R$)</h4>
        <div className="lim-grade">
          {campo('Preço mensal', 'precoMensal', { min: 0.01, step: 0.01 })}
          {campo('Preço anual', 'precoAnual', { min: 0.01, step: 0.01 })}
        </div>
        <h4 className="lim-sec">Take rate (vendas por link de afiliado)</h4>
        <div className="lim-grade">{campo('Percentual da plataforma (%)', 'takeRatePct', { min: 0, max: 30, step: 0.1 })}</div>
        <button className="btn btn-primary" style={{ width: 'auto', padding: '10px 18px' }} type="submit"><Icon name="save" size={16} /> Salvar</button>
      </form>
      <p className="adm-vazio">Os preços aparecem na janela de assinatura e entram no cálculo do MRR. O take rate é gravado em cada venda por link de afiliado no momento da compra (mudar depois não altera vendas passadas). Ele fica registrado como valor devido ao Interllix: o repasse da comissão ainda acontece fora da plataforma, então o sistema calcula e mostra a taxa, mas não a cobra sozinho.</p>
    </div>
  );
}
