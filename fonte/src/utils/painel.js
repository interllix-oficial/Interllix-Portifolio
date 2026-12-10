// Pequenos formatadores das telas com dados reais.
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// '2026-11' -> 'Nov'
export const rotuloMes = (aaaaMm) => MESES[Number(String(aaaaMm).split('-')[1]) - 1] || aaaaMm;

export const num = (v) => Number(v || 0);

// 1250 -> '1,3k'; 2800000 -> '2,8M'
export function abreviar(n) {
  const v = num(n);
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',').replace(',0', '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace('.', ',').replace(',0', '')}k`;
  return String(v);
}

export const moedaBr = (v) => num(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Faixa de preço do influenciador
export function faixaPreco(min, max) {
  if (min == null && max == null) return 'A combinar';
  if (min != null && max != null) return `${moedaBr(min).replace(',00', '')} - ${moedaBr(max).replace(',00', '')}`;
  return min != null ? `a partir de ${moedaBr(min).replace(',00', '')}` : `até ${moedaBr(max).replace(',00', '')}`;
}

export const iniciais = (nome) => String(nome || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

// Degradês do Interllix, escolhidos pelo nome para o avatar não mudar a cada visita
const GRADIENTES = [
  'linear-gradient(135deg, #ec4899, #db2777)', 'linear-gradient(135deg, #3b82f6, #2563eb)', 'linear-gradient(135deg, #a855f7, #9333ea)',
  'linear-gradient(135deg, #06b6d4, #0891b2)', 'linear-gradient(135deg, #ec4899, #9333ea)', 'linear-gradient(135deg, #3b82f6, #0891b2)',
];
export function gradienteDe(nome) {
  let h = 0;
  for (const c of String(nome)) h = (h * 31 + c.charCodeAt(0)) % 997;
  return GRADIENTES[h % GRADIENTES.length];
}

export const soTemValor = (lista) => lista.some((v) => num(v) > 0);
