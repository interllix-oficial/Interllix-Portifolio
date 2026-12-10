import { createRoot } from 'react-dom/client';
import './styles/style.css'; // mesmo CSS de antes, sem nenhuma alteração
import App from './App.jsx';
import DemoRodape from './components/DemoRodape.jsx';
import { instalar } from './demo/index.js';

// Versão estática (portfólio): não há backend. As chamadas a /api/... são respondidas por uma API simulada no navegador.
instalar();

createRoot(document.getElementById('root')).render(<><App /><DemoRodape /></>);
