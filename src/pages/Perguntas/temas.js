// ==========================================
// ABA PERGUNTAS — a lista lateral de perguntas por tema (computador; pedido do dono, 14/12/2026).
// Só entra aqui pergunta que ela responde DE VERDADE (o teste confere uma por uma). Tema que ainda não tem
// resposta fica em EM_BREVE, só com o nome.
// ==========================================
import { ASSUNTOS } from './assuntos/index.js';
import { manualDe } from './assuntos/manual.js';
import { EXEMPLOS } from './motor/responder.js';

// [assunto, pergunta, quando] — quando: 'rede' = só com várias unidades no topo em "Todas"; 'uma' = só numa unidade;
// 'comissao' = só para quem vê a aba Comissões
const TEMAS_TODOS = [
    { id: 'dashboard', emoji: '📊', nome: 'Dashboard', itens: [
        ['vendas', 'Quantos planos vendeu hoje?'], ['vendas', 'Quantos produtos vendeu hoje?'], ['vendas', 'Quantos serviços vendeu hoje?'], ['vendas', 'Quantos nutri vendeu este mês?'],
    ] },
    { id: 'metas', emoji: '🎯', nome: 'Metas', itens: [
        ['metas', 'Quais unidades já bateram a meta start?', 'rede'], ['metas', 'Alguma unidade bateu a meta mensal?', 'rede'],
        ['metas', 'Bateu a meta start?', 'uma'], ['metas', 'Bateu a meta mensal?', 'uma'],
        ['metas', 'Quanto falta para a meta de Nutri?'], ['metas', 'Quanto falta para a meta de produtos?'], ['metas', 'Quanto falta para a meta de Plus?'], ['metas', 'Quanto falta para a meta de Personal?'],
    ] },
    { id: 'relatorios', emoji: '🧾', nome: 'Relatórios', itens: [
        ['vendas', 'Quanto vendeu hoje?'], ['vendas', 'Quanto vendeu ontem?'], ['vendas', 'Quanto vendeu este mês?'], ['vendas', 'Quantos planos vendeu mês passado?'],
    ] },
    { id: 'ranking', emoji: '🏆', nome: 'Ranking global', itens: [
        ['vendas', 'Qual unidade vendeu mais este mês?', 'rede'], ['vendas', 'Qual unidade vendeu mais planos este mês?', 'rede'], ['vendas', 'Qual unidade vendeu mais produtos este mês?', 'rede'],
    ] },
    { id: 'saude', emoji: '❤️', nome: 'Saúde da unidade', itens: [
        ['vendas', 'Qual a produtividade este mês?'], ['vendas', 'Qual plano vende mais este mês?'], ['vendas', 'Qual produto vende mais este mês?'], ['vendas', 'Qual foi o dia que mais vendeu este mês?'],
    ] },
    { id: 'movimento', emoji: '📋', nome: 'Movimentação', itens: [
        ['movimento', 'Quantas entradas este mês?'], ['movimento', 'Quantos cancelamentos este mês?'], ['movimento', 'Qual o saldo este mês?'], ['movimento', 'Qual o faturamento este mês?'], ['movimento', 'Quantos ativos tem?'],
    ] },
    { id: 'equipe', emoji: '👥', nome: 'Equipe', itens: [
        ['vendas', 'Quem vendeu mais hoje?'], ['vendas', 'Quem vendeu mais este mês?'], ['vendas', 'Quais pessoas não venderam hoje?'], ['vendas', 'Quanto a recepção vendeu hoje?'],
    ] },
    { id: 'pendencias', emoji: '⏰', nome: 'Pendências', itens: [
        ['pendencias', 'O que está faltando hoje?'], ['pendencias', 'Quais unidades estão atrasadas?', 'rede'],
        ['pendencias', 'Quais unidades não mandaram o relatório?', 'rede'], ['pendencias', 'A recepção mandou o relatório?', 'uma'],
        ['pendencias', 'As metas do mês estão preenchidas?'], ['pendencias', 'O faturamento foi importado?'],
        ['movimento', 'Quais unidades não lançaram hoje?', 'rede'], ['movimento', 'Já lançou a movimentação hoje?', 'uma'],
    ] },
    { id: 'fechamento', emoji: '💵', nome: 'Fechamento', itens: [
        ['fechamento', 'O que falta conferir?'], ['fechamento', 'Quanto vai de comissão este mês?', 'comissao'], ['fechamento', 'Quanto vai de comissão mês passado?', 'comissao'],
        ['fechamento', 'O pagamento das comissões foi aprovado?', 'comissao'],
    ] },
    { id: 'crm', emoji: '📞', nome: 'CRM', itens: [
        ['crm', 'Quantas pessoas a recepção contatou hoje?'], ['crm', 'Quem não fez o CRM hoje?'], ['crm', 'Quantas ligações fizeram hoje?'],
        ['crm', 'Quantos WhatsApp mandaram hoje?'], ['crm', 'Quantos contatos a recepção fez esta semana?'],
    ] },
];
export const EM_BREVE = ['Cadastros', 'Unidades', 'Comunicados', 'Acessos', 'Avaliação'];

// Os botões da abertura da conversa: poucos, um de cada tipo (pedido do dono: parecer uma conversa, 14/12/2026).
// Devolve [emoji, pergunta]
const NA_ABERTURA = ['venda', 'faturamento', 'visitante'];
export const sugestoesDeAbertura = (ctx) => {
    const grupos = EXEMPLOS(ctx);
    const dados = ['metas', 'vendas', 'pendencias', 'crm'].map(id => grupos.find(g => g.id === id)?.itens[0]).filter(Boolean).slice(0, 3);
    const como = manualDe(ctx).filter(x => NA_ABERTURA.includes(x.id)).map(x => [x.emoji, x.pergunta]);
    return [...dados, ...como].slice(0, 5);
};

export const temas = (ctx) => {
    const comoFazer = { id: 'manual', emoji: '📘', nome: 'Como fazer', itens: manualDe(ctx).map(x => x.pergunta) };
    const pode = new Set(ASSUNTOS.filter(a => a.permitido(ctx)).map(a => a.id));
    const rede = !ctx.unidadeTopo && ctx.unidadesPermitidas.length > 1;
    return [comoFazer, ...TEMAS_TODOS.map(t => ({ ...t, itens: t.itens.filter(([assunto, , quando]) => pode.has(assunto) && (!quando || (quando === 'comissao' ? ctx.verComissao : (quando === 'rede') === rede))).map(([, pergunta]) => pergunta) }))
    ].filter(t => t.itens.length);
};
