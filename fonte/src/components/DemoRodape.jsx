import { useState } from 'react';

/** Selo fixo da versão de demonstração: explica que os dados ficam no navegador e permite restaurar os exemplos. */
export default function DemoRodape() {
  const [aberto, setAberto] = useState(false);
  function restaurar() {
    if (!window.confirm('Voltar ao estado inicial? Tudo o que você cadastrou nesta demonstração será apagado deste navegador.')) return;
    try { if (window.interllixDemoRestaurar) window.interllixDemoRestaurar(); localStorage.removeItem('interllix-usuario'); } catch { /* sem storage */ }
    window.location.href = window.location.pathname;
  }
  return (
    <div className="demo-rodape">
      <button type="button" className="demo-rodape-selo" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        Demonstração
      </button>
      {aberto && (
        <div className="demo-rodape-painel" role="dialog" aria-label="Sobre a demonstração">
          <p>Este é o <strong>Interllix</strong>, projeto de TCC, em versão de portfólio. Não há servidor: os dados são fictícios e ficam só no seu navegador.</p>
          <button type="button" className="btn btn-secondary" onClick={restaurar}>Restaurar dados de exemplo</button>
        </div>
      )}
    </div>
  );
}
