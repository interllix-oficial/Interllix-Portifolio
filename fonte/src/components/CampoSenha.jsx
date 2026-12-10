import { useState } from 'react';
import Icon from './Icon.jsx';

// Campo de senha com botão de mostrar/ocultar. Repassa as props (id, value, onChange, minLength...) ao <input>.
export default function CampoSenha(props) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="form-input-wrapper">
      <span className="form-input-icon"><Icon name="lock" size={18} /></span>
      <input {...props} type={visivel ? 'text' : 'password'} className="form-input senha-input" />
      <button
        type="button"
        className="senha-olho"
        onClick={() => setVisivel(!visivel)}
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        title={visivel ? 'Ocultar senha' : 'Mostrar senha'}
      >
        <Icon name={visivel ? 'eye-off' : 'eye'} size={18} />
      </button>
    </div>
  );
}
