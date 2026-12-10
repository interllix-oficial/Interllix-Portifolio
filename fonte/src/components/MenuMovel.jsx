import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

// Barra de topo + gaveta do menu para celulares (a partir de 768px a barra lateral normal assume).
// A gaveta é a própria .sidebar, que o CSS tira da tela e traz de volta com a classe body.menu-aberto.
export default function MenuMovel() {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('menu-aberto', aberto);
    return () => document.body.classList.remove('menu-aberto');
  }, [aberto]);

  useEffect(() => {
    // escolher um item do menu (ou apertar Esc) fecha a gaveta
    const clique = (e) => { if (e.target.closest && e.target.closest('.sidebar .menu-btn')) setAberto(false); };
    const tecla = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('click', clique);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('click', clique); document.removeEventListener('keydown', tecla); };
  }, []);

  return (
    <>
      <header className="topbar-movel">
        <button type="button" className="topbar-btn" aria-label={aberto ? 'Fechar menu' : 'Abrir menu'} aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
          <Icon name={aberto ? 'x' : 'menu'} size={24} />
        </button>
        <div className="logo-section"><div className="logo-icon"></div><div className="logo-text">Interllix</div></div>
      </header>
      <div className="menu-fundo" onClick={() => setAberto(false)} aria-hidden="true" />
    </>
  );
}
