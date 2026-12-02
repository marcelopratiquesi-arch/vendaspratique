import { createPortal } from 'react-dom';
import { caixaDoApp } from './caixaDoApp.js';

// Desenha a janela na caixa do app, FORA do <main> (a área central fica numa camada abaixo da barra do topo, que
// tampava o título e o X das janelas). Ordem de quem fica na frente, de baixo para cima (27/11/2026):
// Contatos de hoje 72 · Cobrança do dia 73 · Fichas 74 · Revisão de Mensagem 75 · Mensagens prontas e janelas pequenas 76 ·
// Fechamento de turno 77 · Como foi o contato? 80. Os cartões do canto (70) ficam abaixo e os lembretes/cobranças do App (85+) acima.
const NaCamadaDoApp = ({ children }) => createPortal(children, caixaDoApp());

export default NaCamadaDoApp;
