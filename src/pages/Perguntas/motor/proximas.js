// ABA PERGUNTAS — o que vem depois da resposta: próximas perguntas em botões (ideia 11) e "Abrir na tela" (ideia 10)
import { comoEscreveu } from './entender.js';
import { iso, somarDias } from './periodos.js';
import { nomeCurto, trocar } from './memoria.js';
import { nomeUnidade } from '../assuntos/comum.js';

const MAXIMO = 3;
const mesAtual = (periodo, hoje) => periodo.tipo === 'mes' && periodo.inicio.slice(0, 7) === hoje.slice(0, 7);

// frase = a pergunta inteira que foi respondida. Cada botão já leva a pergunta completa (funciona mesmo bem depois)
export const proximasPerguntas = ({ p, frase, escolhas, assunto, periodo, pessoa, unidades, citadas, ctx }) => {
    const hoje = iso(ctx.agora);
    const lista = [];
    const por = (rotulo, pergunta, levar = {}) => lista.push({ rotulo, pergunta: pergunta.replace(/\s+/g, ' ').replace(/ \?/, '?').trim(), escolhas: levar });

    // O mesmo, em outro período
    const ehDia = (dia) => periodo.tipo === 'dia' && periodo.inicio === dia;
    const [rotulo, novo] = ehDia(hoje) ? ['E ontem?', 'ontem'] : ehDia(somarDias(hoje, -1)) ? ['E hoje?', 'hoje'] : mesAtual(periodo, hoje) ? ['E mês passado?', 'mês passado'] : ['E este mês?', 'este mês'];
    const trecho = p.periodos.length === 1 ? p.periodos[0].trecho : null;
    const outra = trecho ? trocar(frase, trecho, novo) : `${frase.replace(/[\s?!.]+$/, '')} ${novo}?`;
    const lancou = p.tem(/\b(lanc\w*|preench\w*)\b/);
    const ativos = assunto === 'movimento' && p.tem(/\bativos?\b/);
    const semOutroPeriodo = assunto === 'pendencias' || (assunto === 'fechamento' && p.tem(/\b(pagament\w*|aprov\w+|pag[oa]s?)\b/) && !p.tem(/\bquanto\b/));
    if (outra && !lancou && !ativos && !semOutroPeriodo) por(rotulo, outra, escolhas);

    const quando = trecho ? comoEscreveu(trecho, frase) : 'este mês';
    const onde = citadas.length === 1 ? `em ${nomeUnidade(citadas[0])}` : '';
    if (assunto === 'vendas') {
        const item = p.itens[0] ? comoEscreveu(p.itens[0].trecho, p.original) : ((p.ditado.match(/\b(planos?|produtos?|servicos?|doses)\b/) || [])[0] || '').replace('servico', 'serviço');
        const quemVendeu = p.tem(/\b(quem|ranking|campeao|campea|top)\b/) && !p.tem(/\bnao\b/);
        if (pessoa && !item) por(`O que ${nomeCurto(pessoa.nome).split(' ')[0]} mais vendeu?`, `qual item ${nomeCurto(pessoa.nome)} vendeu mais ${onde} ${quando}?`, { ...escolhas, pessoa: pessoa.id ?? pessoa.nome });
        if (!quemVendeu) por(item ? `Quem vendeu mais ${item}?` : 'Quem vendeu mais?', `quem vendeu mais ${item} ${onde} ${quando}?`);
        if (unidades.length > 1 && !pessoa && !p.tem(/\b(unidades?|academias?)\b/)) por('Qual unidade vendeu mais?', `qual unidade vendeu mais ${item} ${quando}?`);
        if (quemVendeu) por('Quem não vendeu?', `quem não vendeu ${item} ${onde} ${quando}?`);
    } else if (assunto === 'metas') {
        if (!p.tem(/\b(mensal|start)\b/) && mesAtual(periodo, hoje)) por('E a meta mensal?', `como está a meta mensal ${onde}?`);
        if (unidades.length > 1 && !p.tem(/\bunidades?\b/)) por('Qual unidade bateu a meta?', `qual unidade bateu a meta ${quando}?`);
    } else if (assunto === 'fechamento') {
        if (!p.tem(/\bconfer\w+/)) por('O que falta conferir?', `o que falta conferir ${onde}?`);
        if (ctx.verComissao && !p.tem(/\bcomiss\w+/)) por('Quanto vai de comissão?', `quanto vai de comissão ${onde} este mês?`);
        if (ctx.verComissao && !semOutroPeriodo) por('O pagamento foi aprovado?', `o pagamento das comissões foi aprovado ${onde}?`);
    } else if (assunto === 'pendencias') {
        if (!p.tem(/\brelatorios?\b/)) por('E o relatório da recepção?', `a recepção mandou o relatório ${onde}?`);
        if (ctx.pode('004') && !p.tem(/\bconfer\w+/)) por('O que falta conferir?', `o que falta conferir ${onde}?`);
    } else if (assunto === 'crm') {
        if (!p.tem(/\bnao\b/)) por('Quem não fez o CRM?', `quem não fez o crm ${onde} ${quando === 'este mês' ? 'hoje' : quando}?`);
        if (!p.tem(/\bligac\w+/)) por('E as ligações?', `quantas ligações fizeram ${onde} ${quando === 'este mês' ? 'hoje' : quando}?`);
    } else {
        if (!p.tem(/\bsaldo\b/)) por('Qual o saldo?', `qual o saldo ${onde} ${quando}?`);
        if (!lancou) por('Já lançou a movimentação hoje?', `já lançou a movimentação hoje ${onde}?`);
    }
    return lista.slice(0, MAXIMO);
};

// Telas que mostram a mesma conta, no mesmo período. Só até 89 dias atrás (as telas guardam 90) e nunca para a pergunta
// que olhou mais unidades do que a tela mostra.
const DIAS_NAS_TELAS = 89;
export const telasParaAbrir = ({ p, assunto, periodo, porUnidade, citadas, ctx }) => {
    if (periodo.inicio < somarDias(iso(ctx.agora), -DIAS_NAS_TELAS) || (porUnidade && ctx.unidadeTopo) || citadas.length > 1) return [];
    const unidade = !ctx.unidadeTopo && citadas.length === 1 ? nomeUnidade(citadas[0]) : null;
    const metas = ctx.pode('003') && ctx.pode('302') && { tela: 'analise', aba: 'visaoGeral', rotulo: 'Abrir nas Metas' };
    const painel = ctx.pode('003') && { tela: 'analise', aba: 'dashboard', rotulo: 'Abrir no Dashboard' };
    const historico = ctx.pode('002') && { tela: 'assinaturas', aba: 'registros', rotulo: 'Abrir no Histórico' };
    const telas = assunto === 'vendas' ? [painel, historico] : assunto === 'metas' || p.tem(/\b(lanc\w*|preench\w*|movimentac\w*)\b/) ? [metas] : [painel];
    const { tipo, inicio, fim, mes, ano } = periodo;
    // Fechamento abre com outro período ("Este mês"): sem botão. Pendências e CRM só quando a tela mostra o mesmo
    if (assunto === 'fechamento') return [];
    if (assunto === 'pendencias') return ctx.pode('010') && !citadas.length ? [{ tela: 'pendencias', rotulo: 'Abrir nas Pendências', unidade, periodo: { tipo, inicio, fim, mes, ano } }] : [];
    if (assunto === 'crm') { const hoje = iso(ctx.agora); return ctx.pode('005') && inicio === hoje && fim === hoje ? [{ tela: 'crm', aba: 'painel', rotulo: 'Abrir no Painel do CRM', unidade, periodo: { tipo, inicio, fim, mes, ano } }] : []; }
    return telas.filter(Boolean).map(t => ({ ...t, unidade, periodo: { tipo, inicio, fim, mes, ano } }));
};
