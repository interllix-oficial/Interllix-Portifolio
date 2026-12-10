// Helpers das telas do Cliente
const pad = (n) => String(n).padStart(2, '0');

export function hojeIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// '2026-10-25' -> '25/10/2026'
export function dataBr(iso) {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export function diaSemana(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return SEMANA[new Date(a, m - 1, d).getDay()];
}

// Link de confirmação -> token (o backend devolve .../?confirmar=TOKEN)
export function tokenDoLink(link) {
  return String(link || '').split('confirmar=')[1] || '';
}

// Abre o WhatsApp (API web) com a mensagem pronta, para o telefone informado
export function linkWhatsApp(telefone, texto) {
  const d = String(telefone || '').replace(/\D/g, '');
  const completo = d.length <= 11 ? `55${d}` : d;
  return `https://wa.me/${completo}?text=${encodeURIComponent(texto)}`;
}

export const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const classeStatus = {
  Pendente: 'pendente', Confirmado: 'confirmado', Concluído: 'concluida', Cancelado: 'cancelada', Expirado: 'expirado',
  Aguardando: 'pendente', Avisado: 'confirmado',
};
