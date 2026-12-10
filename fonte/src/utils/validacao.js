// Regras de formulário compartilhadas pelas telas de Login e Cadastro.
// O backend (UsuarioService) repete as mesmas regras: o front só dá resposta rápida ao usuário.

// Só estes provedores são aceitos.
const EMAIL_PERMITIDO = /^[a-z0-9._%+-]+@(gmail\.com|yahoo\.com|outlook\.com|hotmail\.com)$/;

export const MSG_EMAIL = 'Use um e-mail @gmail.com, @yahoo.com, @outlook.com ou @hotmail.com.';
export const MSG_CNPJ = 'O CNPJ deve ter 14 dígitos.';

export function emailPermitido(email) {
  return EMAIL_PERMITIDO.test(String(email).trim().toLowerCase());
}

// Remove tudo que não for dígito e limita a 14.
export function soDigitosCnpj(valor) {
  return String(valor).replace(/\D/g, '').slice(0, 14);
}

// 12312312344440 -> 12.312.312/3444-40 (separadores aparecem só quando há dígito depois)
export function formatarCnpj(valor) {
  return soDigitosCnpj(valor)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

// Posição do cursor no texto já formatado, mantendo a quantidade de dígitos antes dele.
export function posicaoCursor(formatado, digitosAntes) {
  let pos = 0;
  let contados = 0;
  while (pos < formatado.length && contados < digitosAntes) {
    if (/\d/.test(formatado[pos])) contados++;
    pos++;
  }
  return pos;
}

// ---- Cliente: CPF e telefone ----
export const MSG_CPF = 'CPF inválido.';
export const MSG_TEL = 'Informe o telefone com DDD (10 ou 11 dígitos).';

export const soDigitos = (v, max) => String(v).replace(/\D/g, '').slice(0, max);

// 12345678909 -> 123.456.789-09
export function formatarCpf(valor) {
  return soDigitos(valor, 11)
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

// 12345678909 -> ***.456.789-**
export function mascararCpf(valor) {
  // o backend já devolve o CPF mascarado (***.456.789-**): não mascarar de novo
  if (String(valor).includes('*')) return String(valor);
  const d = soDigitos(valor, 11);
  if (d.length !== 11) return '—';
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

// 71987654321 -> (71) 98765-4321
export function formatarTelefone(valor) {
  const d = soDigitos(valor, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

// Mesma regra do backend (dois dígitos verificadores, não todos iguais)
export function cpfValido(cpf) {
  const c = soDigitos(cpf, 11);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}

// ---- Afiliado: um único campo para CPF (11 dígitos) ou CNPJ (14 dígitos) ----
export const MSG_DOC = 'Informe um CPF válido (11 dígitos) ou um CNPJ (14 dígitos).';

// Até 11 dígitos formata como CPF; a partir do 12º, como CNPJ.
export function formatarDocumento(valor) {
  const d = soDigitos(valor, 14);
  return d.length <= 11 ? formatarCpf(d) : formatarCnpj(d);
}

export function documentoValido(valor) {
  const d = soDigitos(valor, 14);
  if (d.length === 11) return cpfValido(d);
  return d.length === 14;
}
