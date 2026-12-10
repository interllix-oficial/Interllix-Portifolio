import { useContext, useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { AppContext } from '../contexto.js';
import { criarConfig } from './configsGraficos.js';
import { areasRodaVida } from '../data/dados.js';

// <canvas> com gráfico Chart.js. "tipo": linha | barra | pizza | rodaVidaChart (padrão: o próprio id).
// Recria quando o tema ou os dados mudam. Para o radar da Roda da Vida, passe "avaliacao": ele atualiza sem recriar.
export default function Grafico({ id, tipo, dados, avaliacao, descricao }) {
  const { temaEscuro } = useContext(AppContext);
  const canvas = useRef(null);
  const grafico = useRef(null);
  const chaveDados = dados ? JSON.stringify(dados) : '';

  useEffect(() => {
    grafico.current = new Chart(canvas.current, criarConfig(tipo || id, temaEscuro, avaliacao, dados));
    return () => {
      try { grafico.current.destroy(); } catch (e) { /* canvas já removido */ }
      grafico.current = null;
    };
  }, [id, tipo, temaEscuro, chaveDados]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (grafico.current && avaliacao) {
      try {
        grafico.current.data.datasets[0].data = areasRodaVida.map((a) => avaliacao[a.key]);
        grafico.current.update();
      } catch (e) { /* gráfico ainda não criado */ }
    }
  }, [avaliacao]);

  return <canvas id={id} ref={canvas} role="img" aria-label={descricao || id}></canvas>;
}
