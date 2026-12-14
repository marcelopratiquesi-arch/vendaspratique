// ABA PERGUNTAS — palavras que SÓ um assunto entende. Ficam fora da lista geral de "palavras sem importância" de
// propósito: assim "quantos planos pendentes" não vira o total de planos. O motor só as ignora no assunto dono delas,
// e nunca as confunde com nome de pessoa.
const juntar = (lista) => new RegExp(`^(?:${lista.join('|')})$`);

export const DO_FECHAMENTO = juntar([
    'comiss\\w+', 'pagamentos?', 'pagar', 'pag[oa]s?', 'pagou', 'receber', 'aprovad\\w+', 'aprovou', 'aprovar', 'fechamento',
    'confer\\w+', 'antig[oa]s?', 'atrasad\\w+', 'pendentes?', 'ultima', 'ultimo', 'vez', 'quando', 'precisa', 'sem',
]);
export const DAS_PENDENCIAS = juntar([
    'pendenc\\w+', 'pendentes?', 'atrasad\\w+', 'atraso', 'cobranc\\w+', 'relatorios?', 'import(a|e|ei|ou|ar)\\w*', 'mandou', 'mandaram', 'mandar', 'mandado',
    'enviou', 'enviaram', 'enviar', 'enviado', 'preench\\w+', 'resolver', 'devendo', 'esta', 'dia', 'manha', 'turnos?', 'tecace', 'planilha', 'lancamentos?', 'lancar',
]);
export const DO_CRM = juntar([
    'crm', 'contat\\w+', 'contatos?', 'ligac\\w+', 'ligou', 'ligaram', 'ligar', 'ligadas?', 'mandou', 'mandaram', 'mandadas?', 'whats\\w*', 'zaps?', 'mensagens?', 'comecou', 'comecaram', 'comecar', 'recepcionistas?', 'sem',
]);

export const PALAVRA_DE_ASSUNTO = { test: (p) => DO_FECHAMENTO.test(p) || DAS_PENDENCIAS.test(p) || DO_CRM.test(p) };
