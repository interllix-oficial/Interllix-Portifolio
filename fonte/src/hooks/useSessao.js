import { useState } from 'react';

// Guarda valores na memória enquanto a página estiver aberta (some ao recarregar).
// Faz o mesmo que o objeto "app" antigo: o filtro, a busca etc. continuam
// quando você troca de aba e volta.
const guardado = new Map();

export default function useSessao(chave, inicial) {
  const [valor, setValor] = useState(() => (guardado.has(chave) ? guardado.get(chave) : inicial));
  const definir = (novo) => {
    const atual = guardado.has(chave) ? guardado.get(chave) : inicial;
    const v = typeof novo === 'function' ? novo(atual) : novo;
    guardado.set(chave, v);
    setValor(v);
  };
  return [valor, definir];
}
