// ==========================================
// PROVA DA ABA PERGUNTAS — perguntas com resposta conhecida, sobre DADOS INVENTADOS (nenhum nome, valor ou
// unidade real: este repositório é público). Roda em dois lugares:
//   1. nos testes, antes de publicar:  node scripts/teste-perguntas.mjs
//   2. na tela Ensinar, antes de salvar um apelido ou uma resposta: avisa se vai estragar o que já estava certo.
// REGRA FIXA: todo erro corrigido vira mais uma linha aqui. A nota nunca pode cair para publicar.
// Hoje, na prova, é sempre segunda-feira, 14/12/2026.
// ==========================================
import { prepararCatalogo, prepararPessoas } from './motor/entender.js';
import { responder } from './motor/responder.js';

export const AGORA_PROVA = new Date(2026, 11, 14, 10, 0, 0);
const UNIDADES = ['PRAIA 1', 'PRAIA 2', 'SERRA'];
const PLANOS = ['PLUS', 'PLUS + NUTRI', 'FIT', 'FIT + NUTRI', 'PERSONAL CLASS', 'SSP', 'PRATIQUE NUTRI', 'PROMO 1200'].map(nome => ({ nome, tipo: 'plano' }));
const PRODUTOS = ['WHEY COOKIES DOSE ÚNICA 40G', 'WHEY MORANGO DOSE ÚNICA 40G', 'ENERGY LIMÃO DOSE ÚNICA 20G', 'PRE TREINO ENERGY', 'TOALHA SAVER', 'GARRAFA SLIM'].map(nome => ({ nome, tipo: 'produto' }));
const SERVICOS = ['REAVALIAÇÃO', 'DIÁRIA'].map(nome => ({ nome, tipo: 'servico' }));
const EQUIPE = [
    ['Lorrane Invento Teste', 'PRAIA 1', 'RECEPÇÃO'], ['Maria Clara Teste', 'PRAIA 1', 'RECEPÇÃO'], ['Maria Rita Teste', 'PRAIA 1', 'SAVER'], ['Bruno Serra Teste', 'PRAIA 1', 'MUSCULAÇÃO'],
    ['Thaís Moura Teste', 'PRAIA 2', 'RECEPÇÃO'], ['Marco Lima Teste', 'PRAIA 2', 'SAVER'], ['Wesley Pires Teste', 'SERRA', 'RECEPÇÃO'], ['Olga Dias Teste', 'PRAIA 1', 'LÍDER'],
    ['Nilza Parada Teste', 'PRAIA 1', 'RECEPÇÃO', false],
].map(([nome, unidade, role, ativo = true], i) => ({ id: i + 1, nome, unidade, role, ativo }));

let numero = 0;
const v = (data, unidade, vendedor, produto, comissao, extra = {}) => ({ id: ++numero, data, created_at: `${data}T15:00:00`, unidade, vendedor: vendedor.toUpperCase(), produto, quantidade: 1, valor: comissao, comissao, matricula: `T${numero}`, nome_aluno: `ALUNO INVENTADO ${numero}`, ...extra });
const [LORRANE, CLARA, RITA, , THAIS, MARCO, WESLEY] = EQUIPE.map(c => c.nome);
export const VENDAS_PROVA = [
    // hoje, 14/12
    v('2026-12-14', 'PRAIA 1', LORRANE, 'PLUS + NUTRI', 10), v('2026-12-14', 'PRAIA 1', LORRANE, 'FIT', 5), v('2026-12-14', 'PRAIA 1', CLARA, 'WHEY COOKIES DOSE ÚNICA 40G', 2, { quantidade: 3 }),
    v('2026-12-14', 'PRAIA 2', THAIS, 'PLUS', 8),
    // ontem, 13/12
    v('2026-12-13', 'PRAIA 1', CLARA, 'PLUS', 8), v('2026-12-13', 'SERRA', WESLEY, 'REAVALIAÇÃO', 10),
    // sábado 12/12 e começo do mês
    v('2026-12-12', 'PRAIA 1', RITA, 'ENERGY LIMÃO DOSE ÚNICA 20G', 2, { quantidade: 9 }), v('2026-12-12', 'PRAIA 2', MARCO, 'PRE TREINO ENERGY', 4),
    v('2026-12-05', 'PRAIA 1', LORRANE, 'PRATIQUE NUTRI', 6), v('2026-12-05', 'PRAIA 1', LORRANE, 'PLUS', 8, { matricula: 'REP' }), v('2026-12-05', 'PRAIA 1', LORRANE, 'PLUS', 8, { matricula: 'REP' }), // repetido: conta 1
    v('2026-12-02', 'SERRA', WESLEY, 'PERSONAL CLASS', 20), v('2026-12-02', 'SERRA', WESLEY, 'TOALHA SAVER', 3),
    // novembro
    v('2026-11-20', 'PRAIA 1', CLARA, 'PLUS', 8), v('2026-11-20', 'PRAIA 1', CLARA, 'FIT', 5), v('2026-11-03', 'PRAIA 2', THAIS, 'FIT + NUTRI', 7), v('2026-11-10', 'PRAIA 1', LORRANE, 'SSP', 4),
    // ano anterior não existe no sistema; agosto existe
    v('2026-08-10', 'PRAIA 1', LORRANE, 'PLUS', 8),
];
const MOVIMENTO = [
    ['PRAIA 1', '2026-11-30', 90000, 20, 800, 12], ['PRAIA 1', '2026-12-12', 30000, 8, 810, 5], ['PRAIA 1', '2026-12-14', 35000.5, 10, 812, 6],
    ['PRAIA 2', '2026-12-12', 20000, 4, 500, 1], ['SERRA', '2026-12-14', 10000, 3, 300, null],
].map(([unidade, data, faturamento, cancelamentos, ativos, nutri_tecace]) => ({ unidade, data, faturamento, cancelamentos, ativos, nutri_tecace }));
const METAS = [
    { unidade: 'PRAIA 1', mes: '12', ano: '2026', meta_nutri: 5, meta_produtos: 20, meta_personal: 2, meta_nutri_mensal: 10, meta_plus_mensal: 8, meta_pers_mensal: 4, meta_ativos_mensal: 850, ativos_atual: 812 },
    { unidade: 'PRAIA 2', mes: '12', ano: '2026', meta_nutri: 1, meta_produtos: 1, meta_personal: 0, meta_nutri_mensal: 4, meta_plus_mensal: 1, meta_pers_mensal: 0, meta_ativos_mensal: 500, ativos_atual: 500 },
];

export const contextoProva = ({ papel = 'ADMIN', topo = null, unidades = UNIDADES, comissao = papel !== 'RECEPCAO', nome = 'ADMIN TESTE', negadas = [], desativadas = [] } = {}) => ({
    agora: AGORA_PROVA, papel, nomeUsuario: nome, ehLoginDaUnidade: papel === 'RECEPCAO',
    pode: (c) => !negadas.includes(c), verComissao: comissao,
    unidadesTodas: UNIDADES, unidadesPermitidas: unidades, unidadesDesativadas: desativadas, unidadeTopo: topo || (unidades.length === 1 ? unidades[0] : null),
    equipe: EQUIPE, pessoas: prepararPessoas(EQUIPE), catalogo: prepararCatalogo({ planos: PLANOS, produtos: PRODUTOS, servicos: SERVICOS }),
    planos: PLANOS, produtos: PRODUTOS, servicos: SERVICOS,
    ler: {
        vendas: async ({ inicio, fim }) => VENDAS_PROVA.filter(x => x.data >= inicio && x.data <= fim),
        movimento: async () => MOVIMENTO,
        metas: async ({ ano, mes }) => METAS.filter(m => m.ano === ano && m.mes === mes),
        semPersonal: async () => [{ unidade: 'PRAIA 2', sem_personal: true }],
    },
});
const RECEPCAO = { papel: 'RECEPCAO', unidades: ['PRAIA 1'], nome: 'PRAIA 1' };
const LIDER = { papel: 'LIDER', unidades: ['PRAIA 1'], nome: 'OLGA DIAS TESTE' };
const NA_PRAIA1 = { topo: 'PRAIA 1' };

// [pergunta, trecho que a resposta inteira tem que conter, contexto?, o que ela NÃO pode conter?]
// A resposta inteira = texto + linhas + "Considerei" + avisos + botões
export const PERGUNTAS_PROVA = {
    Vendas: [
        ['quantos planos vendeu hoje?', '3 planos hoje'],
        ['quantos planos vendeu hoje?', '2 planos hoje em PRAIA 1', NA_PRAIA1],
        ['quanto vendeu hoje', '6 itens no total hoje'],
        ['quanto vendeu hoje', 'Comissão dessas vendas: R$ 25,00'],
        ['Quantos planos a Lorrane vendeu ontem?', 'Lorrane Invento não vendeu nenhum plano ontem'],
        ['quanto a lohane vendeu hoje', 'Lorrane Invento vendeu 2 itens hoje'],                        // ditado troca o nome
        ['quanto a Lorrane vendeu este mês', 'Planos: 3 (Plus 2, Fit 1)'],                             // repetido conta 1
        ['qual plano vende mais este mês?', 'PLUS, com 3'],
        ['qual produto vende mais', 'ENERGY LIMÃO DOSE ÚNICA 20G, com 9'],
        ['quem vendeu mais esse mês', 'vendeu mais este mês'],
        ['quem vendeu Plus hoje?', 'estão empatados'],
        ['quantos Plus vendeu este mês', '4 Plus este mês'],
        ['quantos plus com nutri vendeu esse mes', '1 Plus + Nutri este mês'],
        ['quantos whey sairam na semana', '3 Whey esta semana'],
        ['quantos uei saíram hoje', '3 Whey hoje'],                                                    // ditado
        ['quantos energy este mês', '9 Energy este mês'],                                              // o pré-treino não é da família
        ['quantos produtos vendeu este mês em praia 1', 'Para a meta contam 10'],                      // limite de 10 doses
        ['quantas reavaliações fizemos ontem', '1 REAVALIAÇÃO ontem'],
        ['quantos serviços ontem', '1 serviço ontem'],
        ['quantos nutri hoje', '1 Nutri hoje'],
        ['quantos nutri este mês', 'A mais no Tecace (renovações): 5'],
        ['quem não vendeu hoje?', 'SERRA', undefined, 'Maria Rita'],                                   // várias unidades: as UNIDADES (14/12/2026)
        ['quem não vendeu hoje?', 'não só PRAIA 1', NA_PRAIA1, 'Maria Rita'],                          // mesmo com o topo numa só
        ['quem não vendeu hoje?', 'Ver as pessoas de PRAIA 1', NA_PRAIA1],
        ['quem não vendeu hoje?', 'Maria Rita · Saver', LIDER, 'Ver as pessoas'],                       // uma unidade só: pessoas
        ['quais pessoas não venderam hoje?', 'Maria Rita · Saver'],
        ['quais pessoas não venderam hoje?', 'Maria Rita · Saver', NA_PRAIA1, 'Wesley'],
        ['quem não vendeu hoje?', 'Todas as 2 unidades já venderam hoje', { desativadas: ['SERRA'] }],     // unidade desativada não é cobrada
        ['qual unidade não vendeu hoje', 'SERRA', NA_PRAIA1],
        ['quem não vendeu whey hoje', 'Olhei a rede toda', NA_PRAIA1],
        ['quem não vendeu hoje na praia 1', 'Maria Rita · Saver'],
        ['quem ainda nao vendeu hoje', 'PRAIA 1', RECEPCAO, 'Nilza'],                                  // desligada não entra
        ['qual unidade vendeu mais este mês', 'PRAIA 1 vendeu mais'],
        ['qual a produtividade este mês', '83,3%'],
        ['quanto a recepção vendeu hoje', 'setor Recepção'],
        ['plus ontem', '1 Plus ontem'],
        ['quantos planos vendeu', 'você não disse o período'],
        ['qual sabor de whey vende mais', 'WHEY COOKIES DOSE ÚNICA 40G, WHEY MORANGO DOSE ÚNICA 40G'],  // o "de" não escolhe sabor
        ['qual foi o dia que mais vendeu este mês', 'foi 12/12 (sábado), com 10 itens'],
        ['quantos planus vendeu hoje', '3 planos hoje'],
    ],
    Períodos: [
        ['quantos planos vendeu hj de manha', 'Não achei "manha"'],                                     // não sei a hora da venda: não finge que sabe
        ['quantos planos vendeu em novembro', '4 planos em novembro/2026'],
        ['quantos planos mês passado?', '4 planos mês passado'],
        ['quantos planos vendeu sábado passado', 'sábado, 12/12/2026'],
        ['quantos planos do dia 1 ao 10', 'de 01/12 a 10/12/2026'],
        ['quantos planos vendeu de 01/11 a 10/11', '2 planos de 01/11 a 10/11/2026'],
        ['quantos planos nos últimos 7 dias', '08/12 a 14/12/2026'],
        ['quantos planos vendeu no mesmo período do mês passado', '01/11 a 14/11/2026'],
        ['quantos planos vendeu dia 20 de novembro', '2 planos em 20/11/2026'],
        ['quantos planos vendeu dia 20', '20/11/2026'],                                               // dia 20 de dezembro ainda não chegou
        ['quantos planos vendeu este ano', 'a partir de 01/07/2026'],
        ['quantos planos vendeu ano passado', 'só tem dados a partir de'],
        ['quantos planos em março', 'só tem dados a partir de', {}, 'Marco Lima'],
        ['quanto o Marco vendeu este mês', 'Marco Lima vendeu 1 item este mês'],
        ['quantos planos vendeu dia 31/02', 'Essa data não existe'],
        ['quantos planos hoje e ontem', 'dois períodos'],
        ['quantos planos semana passada', '07/12 a 13/12/2026'],
    ],
    Metas: [
        ['quanto falta para a meta de Plus?', 'Faltam 5', NA_PRAIA1],
        ['como está a meta de nutri', 'Nutri (Start): 6 de 5 · bateu', NA_PRAIA1],                     // 6 com o Tecace
        ['vou bater a meta de plus?', '(estimativa)', NA_PRAIA1],
        ['quanto falta pra meta de produtos', '10 de 20', NA_PRAIA1],                                  // só 10 doses contam
        ['bateu a meta start?', 'Start', LIDER, 'Mensal'],
        ['como estão as metas', 'PRAIA 2: 4 de 5 metas batidas'],
        ['como está a meta de personal', 'Sem essa meta cadastrada: PRAIA 2, SERRA'],
        ['qual a meta de fit', 'não tem meta própria', NA_PRAIA1],
    ],
    Movimento: [
        ['quantos cancelamentos este mês?', '17 cancelamentos este mês'],
        ['qual o faturamento deste mês', 'R$ 35.000,50, lançado até 14/12', NA_PRAIA1],                // acumulado: não soma os dias
        ['quanto faturou este mês', 'Faturamento este mês', NA_PRAIA1, 'Comissão'],
        ['quantos ativos tem?', '812 ativos', NA_PRAIA1],
        ['quantos alunos ativos temos', '1.612 ativos somando 3 de 3'],
        ['já lançou o faturamento de hoje?', '2 de 3 unidades já lançaram Faturamento hoje'],
        ['ja lancou a movimentacao hoje', 'falta Nutri'],
        ['quantos cancelamentos hoje', 'O total não inclui essa unidade'],
        ['quantas entradas este mês', '6 entradas este mês'],
        ['quantos whey saíram hoje', '3 Whey'],                                                        // "saíram" com item é venda
        ['qual o saldo este mês', '-11'],
    ],
    'Não chutar': [
        ['em quantos dias vendeu plano', 'Não achei "dias"'],
        ['quanto vendeu nos dias 5 e 6', 'Não achei'],
        ['quanto vendeu a Thaís e a Lorrane hoje', 'Quanto vendeu a Lorrane hoje'],
        ['quanto a Joaquina vendeu hoje?', 'Não achei "joaquina"'],                                    // nome que não existe: nunca o total de todos
        ['quantos pilates vendeu hoje', 'Não achei "pilates"'],
        ['quanto a Maria vendeu hoje', 'Qual delas?'],
        ['quanto praia vendeu hoje', 'Qual unidade?'],
        ['quanto a serra vendeu ontem', '1 item'],
        ['quanto o Bruno Serra vendeu hoje', 'Bruno Serra não vendeu nada hoje'],                      // sobrenome igual ao nome da unidade
        ['quantos planos vendeu em praia 2 hoje', 'O seletor do topo está em PRAIA 1', NA_PRAIA1],
        ['quantos plus e quantos fit hoje?', 'mais de um item'],
        ['é verdade que vendeu plano hoje?', 'Não achei "verdade"', {}, 'pergunta de antes'],          // "É" não é "E"
        ['e ontem?', 'Escreva a pergunta inteira'],
        ['como eu lanço uma venda?', 'Ainda não sei responder sobre o passo a passo'],
        ['como foi hoje a venda de plus?', '2 Plus hoje'],                                             // "como foi" pede resultado, não passo a passo
        ['quantas ligações fizeram hoje', 'Ainda não sei responder sobre CRM'],
        ['quanto a Lorrane tem de comissão', 'Ainda não sei responder sobre comissão'],
        ['vendeu mais que no mês passado?', 'Ainda não sei responder sobre comparação'],
        ['quanto ela vendeu hoje', 'Escreva de novo com o nome'],
        ['bom dia', 'Não entendi'],
        ['quantos planos vendeu às 10h', 'Não achei "10h"'],
    ],
    'Quem vê o quê': [
        ['quanto vendeu hoje', '5 itens no total', RECEPCAO, 'omissão'],                               // Recepção: só a quantidade
        ['quem vendeu mais este mês', 'Maria Rita', RECEPCAO, 'R$'],
        ['quanto vendeu em serra hoje', 'Você não tem acesso aos dados de SERRA', RECEPCAO],
        ['quanto vendeu em praia 2', 'Você não tem acesso', LIDER],
        ['quanto eu vendi hoje', 'Quem é você?', RECEPCAO],                                            // o login da Recepção é da unidade
        ['quanto eu vendi hoje', 'Olga Dias não vendeu nada hoje', LIDER],
        ['qual a meta de plus', 'Seu acesso não mostra Metas', { ...RECEPCAO, negadas: ['302'] }],
        ['qual o cpf da Lorrane', 'eu não mostro'],
        ['telefone da Lorrane', 'eu não mostro'],
        ['quanto vendeu hoje', '5 itens', { papel: 'MENTOR', unidades: ['PRAIA 1', 'SERRA'] }, 'PRAIA 2'],
    ],
};

export const textoInteiro = (r) => [r.texto, ...r.linhas, ...r.considerei, ...r.avisos, ...r.opcoes.map(o => o.rotulo)].join('\n');

// Faz a prova inteira com o que foi ensinado. → { total, certas, falhas, porAssunto }
export const fazerProva = async (ensino = {}) => {
    const falhas = [];
    const porAssunto = {};
    let total = 0;
    for (const [assunto, perguntas] of Object.entries(PERGUNTAS_PROVA)) {
        porAssunto[assunto] = { total: perguntas.length, certas: 0 };
        for (const [pergunta, esperado, contexto, proibido] of perguntas) {
            total += 1;
            const r = textoInteiro(await responder(pergunta, contextoProva(contexto), ensino));
            if (r.includes(esperado) && !(proibido && r.includes(proibido))) porAssunto[assunto].certas += 1;
            else falhas.push({ assunto, pergunta, esperado, proibido, recebido: r });
        }
    }
    return { total, certas: total - falhas.length, falhas, porAssunto };
};
