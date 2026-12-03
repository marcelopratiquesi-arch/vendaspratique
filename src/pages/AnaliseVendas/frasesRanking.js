// Frases de cobrança do "Ranking para Grupo" (decisão do dono, 03/12/2026).
// Só muda o bloco de cobrança (quem está zerado); título, total, ranking, marquinhas e doses são iguais nos 3 estilos.
// Para ter outra frase num estilo, é só acrescentar um bloco na lista: o botão "Outra frase" aparece com 2 ou mais.
// A frase PADRÃO continua nas traduções (analytics.dashboard.wppAlert*), em DashboardTab.jsx.
import { tx } from '../../i18n/traduzir.js';

const juntar = (linhas) => linhas.join('\n');

// Funções (e não listas prontas) para traduzir no idioma escolhido na hora
export const frasesAgressivas = () => {
    const abertura = [tx('*🔥 ACORDA, TIME! O JOGO TÁ ROLANDO! 🔥*'), tx('_Quem está abaixo ainda está zerado._'), ''];
    return [
        [
            tx('*SUA VENDA FORTALECE O TIME! 💪*'),
            tx('Cada produto vendido aproxima'),
            tx('todo mundo da meta.'),
            tx('Quem já vendeu, puxa o colega.'),
            tx('Quem está zerado, bora começar.'),
            tx('*JUNTOS A GENTE CHEGA LÁ! 🤝*'),
        ],
        [
            tx('*A META É DE TODOS! 🎯*'),
            tx('E sua venda fortalece o time.'),
            tx('Não deixe o colega remar sozinho.'),
            tx('Ofereça em cada atendimento,'),
            tx('uma venda já muda o placar.'),
            tx('*FAÇA SUA PARTE. BORA! 🚀*'),
        ],
        [
            tx('*SUA VENDA FORTALECE O TIME! 💪*'),
            tx('Enquanto um fica parado,'),
            tx('o outro carrega a meta nas costas.'),
            tx('Hora de entrar no jogo:'),
            tx('abordar, oferecer e fechar.'),
            tx('*O TIME PRECISA DE VOCÊ AGORA! 🔥*'),
        ],
        [
            tx('*SUA VENDA FORTALECE O TIME! 💪*'),
            tx('Ninguém bate meta sozinho.'),
            tx('Cada oferta é uma chance,'),
            tx('cada venda é um passo a mais.'),
            tx('Se travou, pede ajuda ao colega.'),
            tx('*BORA VIRAR ESSE JOGO JUNTOS! 🤝*'),
        ],
    ].map(corpo => juntar([...abertura, ...corpo]));
};

export const frasesProfissionais = () => [
    juntar([
        tx('*📌 Ponto de atenção*'),
        tx('_Os colaboradores abaixo ainda não pontuaram._'),
        tx('*Conto com o empenho de todos. 🤝*'),
    ]),
];
