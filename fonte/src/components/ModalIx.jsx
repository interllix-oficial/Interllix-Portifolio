import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';

// Janela modal no padrão das telas do Interllix (mesmas classes do Fornecedores).
export default function ModalIx({ titulo, subtitulo, icone = 'package', onFechar, children, rodape }) {
  return createPortal(
    <div className="fg-overlay" onClick={onFechar}>
      <div className="fg-modal" style={{ maxWidth: '560px' }} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="fg-modal-head">
          <div className="fg-row">
            <div className="fg-modal-icon" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }}><Icon name={icone} size={24} /></div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 500, lineHeight: 1.5 }}>{titulo}</h2>
              {subtitulo && <p style={{ fontSize: '14px', color: 'var(--color-text-muted)' }}>{subtitulo}</p>}
            </div>
          </div>
          <button className="fg-close" onClick={onFechar} aria-label="Fechar"><Icon name="x" size={24} /></button>
        </div>
        <div className="fg-modal-body">{children}</div>
        <div className="fg-modal-foot">{rodape}</div>
      </div>
    </div>,
    document.body
  );
}
