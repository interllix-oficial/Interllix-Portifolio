import { createContext } from 'react';

// temaEscuro: usado pelos gráficos para trocar as cores
// refazer: redesenha a página (reinicia a animação fade-in, como o site original fazia)
// usuario: dados do usuário logado (id, nome, email...) devolvidos pela API
// premium: true se o plano do usuário é Premium; abrirPlanos: abre a janela de assinatura;
// atualizarUsuario: grava no estado/localStorage o usuário devolvido pela API (ex.: depois de assinar)
export const AppContext = createContext({ temaEscuro: false, refazer: () => {}, usuario: null, premium: false, abrirPlanos: () => {}, atualizarUsuario: () => {} });
