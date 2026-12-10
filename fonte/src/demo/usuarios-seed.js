// Contas de demonstração. Todas usam a senha SENHA_DEMO. Os ids são FIXOS: os outros módulos de dados referenciam estes ids.
import { semear, db, agora } from './nucleo.js';

export const SENHA_DEMO = 'Demo@1234';

/** ids fixos das contas de exemplo (use estas constantes nos seeds dos outros módulos) */
export const ID = {
  ADMIN: 1,
  MEI_PREMIUM: 2,   // Studio Bela (salão/estética): conta principal, com bastante dados
  MEI_GRATIS: 3,    // Barbearia do Zé: plano gratuito (mostra os bloqueios do Premium)
  MEI_DOCES: 4,     // Doce Sabor Confeitaria
  MEI_PET: 5,       // PetCare Banho & Tosa
  CLIENTE_ANA: 6,
  CLIENTE_CARLOS: 7,
  AFILIADO: 8,      // Rafael Costa
  INFLUENCIADOR_JULIA: 9,
  INFLUENCIADOR_PEDRO: 10,
};

semear(() => {
  const base = { senha: SENHA_DEMO, admin: false, plano: 'GRATUITO', planoCiclo: null, perfil: 'MEI', criadoEm: agora() };
  const U = [
    { id: ID.ADMIN, nome: 'Administrador Interllix', email: 'admin@interllix.demo', admin: true, plano: 'PREMIUM', cnpj: null },
    { id: ID.MEI_PREMIUM, nome: 'Studio Bela', email: 'mei@interllix.demo', cnpj: '12.345.678/0001-90', telefone: '(71) 99876-5432', tipoNegocio: 'Beleza e estética', plano: 'PREMIUM', planoCiclo: 'MENSAL' },
    { id: ID.MEI_GRATIS, nome: 'Barbearia do Zé', email: 'mei.gratis@interllix.demo', cnpj: '23.456.789/0001-01', telefone: '(71) 98765-4321', tipoNegocio: 'Barbearia' },
    { id: ID.MEI_DOCES, nome: 'Doce Sabor Confeitaria', email: 'doces@interllix.demo', cnpj: '34.567.890/0001-12', telefone: '(71) 97654-3210', tipoNegocio: 'Alimentação' },
    { id: ID.MEI_PET, nome: 'PetCare Banho & Tosa', email: 'pet@interllix.demo', cnpj: '45.678.901/0001-23', telefone: '(71) 96543-2109', tipoNegocio: 'Pet shop' },
    { id: ID.CLIENTE_ANA, nome: 'Ana Lima', email: 'cliente@interllix.demo', perfil: 'CLIENTE', cpf: '98765432100', telefone: '(71) 99123-4567' },
    { id: ID.CLIENTE_CARLOS, nome: 'Carlos Pereira', email: 'carlos@interllix.demo', perfil: 'CLIENTE', cpf: '12345678909', telefone: '(71) 99234-5678' },
    { id: ID.AFILIADO, nome: 'Rafael Costa', email: 'afiliado@interllix.demo', perfil: 'AFILIADO', cpf: '11122233396', telefone: '(71) 99345-6789' },
    { id: ID.INFLUENCIADOR_JULIA, nome: 'Julia Mendes', email: 'influenciador@interllix.demo', perfil: 'INFLUENCER', cpf: '22233344405', telefone: '(71) 99456-7890' },
    { id: ID.INFLUENCIADOR_PEDRO, nome: 'Pedro Alves', email: 'pedro@interllix.demo', perfil: 'INFLUENCER', cpf: '33344455564', telefone: '(71) 99567-8901' },
  ];
  U.forEach((u) => db.inserir('usuarios', { ...base, ...u }));
});
