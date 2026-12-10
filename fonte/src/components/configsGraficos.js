import { areasRodaVida } from '../data/dados.js';

const brl = (v) => `R$ ${Number(v).toLocaleString('pt-BR')}`;

// Configurações dos gráficos (Chart.js). Os gráficos de dados (linha, barra, pizza) recebem tudo em "dados":
//   linha: { labels, series: [{ label, data, cor }], moeda?, legenda? }
//   barra: { labels, label, data, cor, moeda? }
//   pizza: { labels, valores, cores }
// A Roda da Vida (radar) usa "avaliacao".
export function criarConfig(tipo, temaEscuro, avaliacao, dados) {
  const gridColor = temaEscuro ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const tickColor = temaEscuro ? '#94a3b8' : '#6b7280';
  const eixos = (moeda) => ({
    x: { grid: { display: false }, ticks: { color: tickColor } },
    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: tickColor, precision: 0, callback: moeda ? (v) => brl(v) : undefined } },
  });
  const tooltip = (moeda) => (moeda ? { callbacks: { label: (c) => `${c.dataset.label}: ${brl(c.parsed.y)}` } } : {});

  switch (tipo) {
    case 'linha':
      return {
        type: 'line',
        data: {
          labels: dados.labels,
          datasets: dados.series.map((s) => ({
            label: s.label, data: s.data, borderColor: s.cor, backgroundColor: `${s.cor}22`, borderWidth: 3,
            fill: true, tension: 0.4, pointRadius: 4, pointBackgroundColor: s.cor,
          })),
        },
        options: {
          responsive: true, maintainAspectRatio: false, scales: eixos(dados.moeda),
          plugins: { legend: dados.legenda === false ? { display: false } : { labels: { color: tickColor } }, tooltip: tooltip(dados.moeda) },
        },
      };
    case 'barra':
      return {
        type: 'bar',
        data: { labels: dados.labels, datasets: [{ label: dados.label, data: dados.data, backgroundColor: dados.cor, borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: eixos(dados.moeda), plugins: { legend: { display: false }, tooltip: tooltip(dados.moeda) } },
      };
    case 'pizza':
      return {
        type: 'pie',
        data: { labels: dados.labels, datasets: [{ data: dados.valores, backgroundColor: dados.cores }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${brl(c.parsed)}` } } } },
      };
    case 'rodaVidaChart':
      return {
        type: 'radar',
        data: {
          labels: areasRodaVida.map((a) => a.nome),
          datasets: [{
            label: 'Avaliação',
            data: areasRodaVida.map((a) => avaliacao[a.key]),
            borderColor: '#7c3aed',
            backgroundColor: 'rgba(124,58,237,0.35)',
            pointBackgroundColor: '#7c3aed',
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { r: { min: 0, max: 10, ticks: { stepSize: 2, color: tickColor, backdropColor: 'transparent' }, grid: { color: gridColor }, angleLines: { color: gridColor }, pointLabels: { color: tickColor, font: { size: 11 } } } },
          plugins: { legend: { display: false } },
        },
      };
    default:
      throw new Error('Gráfico desconhecido: ' + tipo);
  }
}
