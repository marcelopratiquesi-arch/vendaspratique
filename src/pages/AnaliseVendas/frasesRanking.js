// Frases de cobrança do "Ranking para Grupo" (decisão do dono, 03/12/2026).
// Só muda o bloco de cobrança (quem está zerado); título, total, ranking, marquinhas e doses são iguais nos 3 estilos.
// Para ter outra frase num estilo, é só acrescentar um bloco na lista: o botão "Outra frase" aparece com 2 ou mais.
// A 1ª frase PADRÃO continua nas traduções (analytics.dashboard.wppAlert*), em DashboardTab.jsx; as outras estão aqui.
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
    juntar([
        tx('*📊 Acompanhamento da meta*'),
        tx('_Ainda sem vendas registradas:_'),
        tx('Peço atenção às oportunidades'),
        tx('em cada atendimento.'),
        tx('*Conto com vocês. 🤝*'),
    ]),
    juntar([
        tx('*🎯 Foco no resultado*'),
        tx('_Colaboradores sem pontuação:_'),
        tx('Vamos apresentar os produtos'),
        tx('de forma ativa aos alunos.'),
        tx('*Cada venda contribui com a equipe.*'),
    ]),
    juntar([
        tx('*🤝 Meta em equipe*'),
        tx('_Aguardando a primeira venda:_'),
        tx('O resultado é construído por todos.'),
        tx('Em caso de dúvida sobre os produtos,'),
        tx('procure a liderança.'),
        tx('*Obrigado pelo empenho.*'),
    ]),
    juntar([
        tx('*✅ Lembrete do dia*'),
        tx('_Os nomes abaixo ainda não pontuaram._'),
        tx('Reforcem a oferta na recepção'),
        tx('e no salão.'),
        tx('*Vamos juntos até a meta.*'),
    ]),
];

// Outras frases do estilo Padrão (a 1ª vem das traduções)
export const frasesPadraoExtras = () => [
    juntar([
        tx('*🚨 BORA ACELERAR, GALERA! 🚀*'),
        tx('_Os nomes abaixo ainda não pontuaram._'),
        tx('Ainda dá tempo de virar o placar.'),
        tx('Chama o aluno, mostra o produto'),
        tx('e faz a oferta.'),
        tx('*BORA PRA CIMA! 💪*'),
    ]),
    juntar([
        tx('*⚡ ATENÇÃO, TIME! ⚡*'),
        tx('_Falta a primeira venda de vocês._'),
        tx('Uma garrafa, uma toalha, uma creatina:'),
        tx('toda venda conta pra começar.'),
        tx('*VAMOS DESTRAVAR! 🔓*'),
    ]),
    juntar([
        tx('*🏃 CORRE QUE DÁ TEMPO! 🏃*'),
        tx('_Ainda sem pontuar:_'),
        tx('O primeiro passo é oferecer.'),
        tx('Depois da primeira, vem o embalo.'),
        tx('*SOCORRO, DEUS, BORA VENDER! 🙏*'),
    ]),
    juntar([
        tx('*👀 OLHA O PLACAR, GALERA!*'),
        tx('_Tem gente que ainda não pontuou nada._'),
        tx('Quem precisar, pede força ao amigo.'),
        tx('O time joga junto.'),
        tx('*BORA PONTUAR! 🎯*'),
    ]),
];

// Quando ninguém está zerado: uma frase de parabéns por estilo
export const frasesParabens = () => ({
    padrao: [juntar([
        tx('*🎉 PARABÉNS, GALERA! 🎉*'),
        tx('_Todo mundo já pontuou._'),
        tx('Agora é manter o ritmo'),
        tx('e buscar a próxima venda.'),
        tx('*BORA PRA CIMA! 🚀*'),
    ])],
    agressiva: [juntar([
        tx('*🔥 TIME ON FIRE! NINGUÉM ZERADO! 🔥*'),
        tx('_Todo mundo entrou no jogo._'),
        tx('Mas ainda não é hora de parar:'),
        tx('quem fez uma, busca a segunda.'),
        tx('*PRA CIMA DA META! 💥*'),
    ])],
    profissional: [juntar([
        tx('*👏 Parabéns, equipe*'),
        tx('_Todos os colaboradores já pontuaram._'),
        tx('*Obrigado pelo empenho de todos. 🤝*'),
    ])],
});
