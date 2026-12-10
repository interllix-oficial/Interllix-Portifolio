import Icon from './Icon.jsx';

// Separação por perfil nas telas de login/cadastro: Cliente, MEI, Admin (só no login) e Afiliados.
export const PERFIS = [
  { id: 'cliente', rotulo: 'Cliente', icone: 'users' },
  { id: 'mei', rotulo: 'MEI', icone: 'building-2' },
  { id: 'admin', rotulo: 'Admin', icone: 'lock' },
  { id: 'afiliado', rotulo: 'Afiliados', icone: 'target' },
  { id: 'influenciador', rotulo: 'Influenciador', icone: 'sparkles' },
];

export default function SeletorPerfil({ valor, onChange, ids }) {
  return (
    <div className="perfil-tabs" role="tablist" aria-label="Tipo de acesso">
      {PERFIS.filter((p) => ids.includes(p.id)).map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={valor === p.id} className={`perfil-tab ${valor === p.id ? 'on' : ''}`} onClick={() => onChange(p.id)}>
          <Icon name={p.icone} size={15} /> <span>{p.rotulo}</span>
        </button>
      ))}
    </div>
  );
}

export function EmBreve({ perfil }) {
  const nome = PERFIS.find((p) => p.id === perfil)?.rotulo || '';
  return (
    <div className="perfil-embreve">
      <Icon name="clock" size={28} />
      <strong>Acesso de {nome} em breve</strong>
      <span>Esta área ainda está em construção. Por enquanto, use a aba MEI.</span>
    </div>
  );
}
