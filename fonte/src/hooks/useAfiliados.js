import { useContext, useEffect, useState } from 'react';
import { AppContext } from '../contexto.js';
import { cadastrarAfiliado, listarAfiliados } from '../api.js';
import useSessao from './useSessao.js';

export const NIVEIS = ['Diamante', 'Ouro', 'Prata', 'Bronze'];

// Domínio mostrado no link de cada afiliado (o código/cupom é gerado pelo backend).
export const LINK_BASE = 'coophub.com/ref/';

// Afiliados do usuário logado, vindos do banco. A lista fica guardada por usuário, então ao trocar
// de aba ela aparece na hora e é atualizada em segundo plano.
export default function useAfiliados() {
  const { usuario, premium } = useContext(AppContext);
  const usuarioId = usuario ? usuario.id : null;
  const [lista, setLista] = useSessao(`afiliados-${usuarioId}`, null); // null = ainda não carregou
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (usuarioId === null || !premium) return undefined; // Gestão de Afiliados é Premium
    let ativo = true;
    listarAfiliados(usuarioId)
      .then((dados) => { if (ativo) { setLista(dados); setErro(''); } })
      .catch((e) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [usuarioId, premium]); // eslint-disable-line react-hooks/exhaustive-deps

  // Grava no banco e só então coloca o novo afiliado no topo da lista.
  async function adicionar({ nome, email, nivel }) {
    const novo = await cadastrarAfiliado({ usuarioId, nome, email, nivel });
    setLista((atual) => [novo, ...(atual || [])]);
    return novo;
  }

  return { lista, erro, adicionar };
}

// "Maria Silva" -> "MS"
export function iniciais(nome) {
  const partes = String(nome || '?').trim().split(/\s+/);
  return ((partes[0][0] || '?') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

export const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Comissão em R$ = total de vendas x taxa (%)
export const comissaoDe = (a) => (Number(a.totalVendas || 0) * Number(a.taxaComissao || 0)) / 100;
