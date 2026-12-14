// Assuntos que ainda NÃO têm ficha (etapas 2 a 5). Reconhece a pergunta para dizer a verdade ("ainda não sei")
// em vez de responder com outra coisa. Quando o assunto ganhar a ficha dele, tirar a linha daqui.
export const SEM_FICHA = [
    { nome: 'o passo a passo das telas', r: /^(?:e )?como (?:eu |que eu |se |q eu )?(?:fac[oa]|fazer|lanc[oa]r?|cadastr[oa]r?|corrij[oa]|corrigir|confir[oa]|conferir|pux[oa]r?|apag[oa]r?|exclu[oia]r?|mud[oa]r?|troc[oa]r?|edit[oa]r?|coloc[oa]r?|abr[oia]r?|envi[oa]r?|import[oa]r?|us[oa]r?|entr[oa]r?|registr[oa]r?|ve[jr][oa]?)\b|\bpasso a passo\b|\bonde (?:fica|eu|encontro|vejo)\b/ },
    { nome: 'comparação e motivo', r: /\bpor ?que\b|\bcompar\w+|\b(?:mais|menos|melhor|pior) (?:do )?que\b|\bdiferenca\b|\bcai[ru]\w*|\bcresce\w*|\baument\w*|\bdiminui\w*/ },
    { nome: 'comissão conferida e paga', r: /\bcomiss\w+|\bpagamentos?\b|\breceb(?:e|er|i|o|eu|em)\b|\bganh(?:a|ar|ou|o|ei|am|aram)\b|\bsalarios?\b|\bgratificac\w+|\bconfer(?:i|ir|iu|ida|idas|encia)\b|\bsem conferir\b/ },
    { nome: 'pendências e relatórios', r: /\bpendenc\w+|\bpendentes?\b|\batrasad\w+|\brelatorios?\b|\bcobranca\w*/ },
    { nome: 'CRM e contatos', r: /\bcrm\b|\bligac\w+|\blig(?:ou|aram|ar)\b|\bcontatos?\b|\bvisitantes?\b|\bwhats\w*|\bzap\b|\bgeladeira\b|\bcarteiras?\b|\bresgate\b|\bmigracao\b|\bwellhub\b|\bbanco bruto\b|\bfunil\b/ },
    { nome: 'Tecace e renovações', r: /\btecace\b|\brenov\w+/ },
    { nome: 'avaliações físicas', r: /\bavaliac\w+|\bavaliador\w*|\bbioimpedancia\b/ },
    { nome: 'equipe, turnos e escalas', r: /\bturnos?\b|\bescalas?\b|\bfolgas?\b|\baniversari\w+|\btrabalha\w*/ },
    { nome: 'alunos', r: /\bmatriculas?\b|\balun[oa]s?\b/, exceto: /\bativ/ },
    { nome: 'comunicados e acessos', r: /\bcomunicados?\b|\bavisos?\b|\bacessos?\b|\blogins?\b|\bsenhas?\b|\bpermiss\w+/ },
];
// Dado pessoal: nunca responde, de ninguém
export const PEDE_DADO_PESSOAL = /\b(cpfs?|telefones?|celular(?:es)?|e ?mails?|pix|conta (?:bancaria|inter|do banco)|enderecos?|rg)\b/;
