// Ponto de entrada da API de demonstração. Cada módulo registra suas rotas e seus dados de exemplo ao ser importado.
// A ordem importa só para os seeds (usuarios-seed primeiro).
import { instalar } from './nucleo.js';
import './usuarios-seed.js';
import './auth-admin.js';
import './mei-agenda.js';
import './mei-suprimentos.js';
import './mei-financeiro.js';
import './afiliados.js';
import './comunidade.js';

export { instalar };
