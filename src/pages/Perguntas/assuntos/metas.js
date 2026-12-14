// ASSUNTO: METAS — quanto falta, quais unidades bateram (Meta Start e Meta Mensal, sempre do mês inteiro)
// Só "meta", sem dizer qual = NUTRI e PRODUTOS da Meta Start, igual à mensagem da rede (decisão do dono, 14/12/2026).
// Plus, Personal e Ativos só quando a pessoa fala o nome.
// As contas são as da aba Metas: contarVendasDoMes + montarPlacar, produto com o limite de doses (regra 15) e
// Nutri somado com o Tecace (regra 25). "Vou bater?" usa a projeção que a aba Metas já mostra, sempre como estimativa.
import { getCategoriaItem } from '../../AnaliseVendas/utils.js';
import { qtdValidaProduto } from '../../AnaliseVendas/limiteDoses.js';
import { contarVendasDoMes, infoDoMes, montarPlacar } from '../../AnaliseVendas/painel/calculosPainel.js';
import { nutriDaUnidade, tecaceVigentePorUnidade } from '../../AnaliseVendas/nutriTecace.js';
import { metaDaMaioria, sinal } from '../../AnaliseVendas/relatorio/mensagemMetasRede.js';
import { periodoEsteMes, periodoMes } from '../motor/periodos.js';
import { bloco, item, tituloPeriodo } from '../motor/cartao.js';
import { lerVendasDoPeriodo, mesmaUnidade, nomeUnidade } from './comum.js';

const numero = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

const alvoDe = (p) => {
    const item = p.itens[0];
    if (item?.tipo === 'nutri') return 'Nutri';
    if (item?.tipo === 'grupo' && item.base === 'PLUS') return 'Plus';
    if (item?.tipo === 'grupo' && item.base === 'PERSONAL CLASS') return 'Personal Class';
    if (p.tem(/\b(produtos?|suplementos?|complementos?|doses?)\b/)) return 'Produtos';
    if (p.tem(/\bativos?\b/)) return 'Ativos';
    if (p.tem(/\bservicos?\b/)) return { semMeta: 'Serviço' };
    return item ? { semMeta: item.rotulo } : null;
};

// Placar de cada unidade, igual ao da aba Metas
export const placaresDoMes = async (ctx, unidades, mes) => {
    const [{ vendas, doses }, metas, semPersonal, movimento] = await Promise.all([
        lerVendasDoPeriodo(ctx, unidades, mes), ctx.ler.metas({ ano: mes.ano, mes: mes.mes }), ctx.ler.semPersonal(), ctx.ler.movimento({ inicio: mes.inicio, fim: mes.fim }),
    ]);
    const tecace = tecaceVigentePorUnidade(movimento.filter(l => l.data >= mes.inicio && l.data <= mes.fim));
    const info = infoDoMes(mes.ano, mes.mes, ctx.agora);
    return unidades.map(u => {
        const daUnidade = vendas.filter(v => mesmaUnidade(v.unidade, u));
        const contagem = contarVendasDoMes(daUnidade, ctx.planos, ctx.produtos);
        contagem.qtd.NUTRI = nutriDaUnidade(tecace, nomeUnidade(u), contagem.qtd.NUTRI).total;
        contagem.qtd.PRODUTO = daUnidade.reduce((s, v) => (getCategoriaItem(v.produto, ctx.planos, ctx.produtos) === 'PRODUTO' ? s + qtdValidaProduto(v, doses) : s), 0);
        const semP = semPersonal.some(x => x.sem_personal !== false && mesmaUnidade(x.unidade, u));
        const linha = metas.find(m => mesmaUnidade(m.unidade, u));
        const metaLinha = linha && semP ? { ...linha, meta_personal: 0, meta_pers_mensal: 0 } : linha;
        const placar = montarPlacar({ metaLinha, contagem, mes: info });
        const itens = [...placar.start.map(i => ({ ...i, quadro: 'Start' })), ...placar.mensal.map(i => ({ ...i, quadro: 'Mensal' }))]
            .filter(i => !(semP && i.rotulo === 'Personal Class'));
        return { unidade: nomeUnidade(u), itens, info };
    });
};

const EMOJI = { Nutri: '🥗', Produtos: '📦', Plus: '💪', 'Personal Class': '🏋️', Ativos: '👥' };
const QUADROS = { Nutri: ['Start', 'Mensal'], Produtos: ['Start'], Plus: ['Mensal'], 'Personal Class': ['Start', 'Mensal'], Ativos: ['Mensal'] };

// Quais blocos a resposta mostra: [rótulo, quadro]
const pedidos = (alvo, quadro, varias) => {
    // Pediu a "meta mensal" sem dizer qual: o card Meta Mensal inteiro
    if (!alvo) return quadro === 'Mensal' ? [['Nutri', 'Mensal'], ['Plus', 'Mensal'], ['Personal Class', 'Mensal'], ['Ativos', 'Mensal']] : [['Nutri', 'Start'], ['Produtos', 'Start']];
    const q = (QUADROS[alvo] || []).filter(x => !quadro || x === quadro);
    // Ranking de várias unidades: um quadro só (a Start, como na mensagem da rede), a não ser que peçam a Mensal
    return (varias ? q.slice(0, 1) : q).map(x => [alvo, x]);
};
const doPedido = (u, [rotulo, quadro]) => u.itens.find(i => i.rotulo === rotulo && i.quadro === quadro);
const nomeDoPedido = ([rotulo, quadro]) => `${rotulo}${quadro === 'Mensal' ? ' (Mensal)' : ''}`;

const ritmoDe = (i, info) => {
    const r = i.resultado;
    if (info.situacao !== 'andamento' || r.batida || i.manual) return undefined;
    return `precisa de ${numero(r.ritmo)} por dia · no ritmo de hoje fecha com ${Math.floor(r.projecao)} (estimativa)`;
};

// Ranking de uma meta, igual à mensagem da rede: quem fez a maior parte primeiro, "sem meta" no fim
const rankingDaMeta = (placares, pedido) => {
    const linhas = placares.map(u => ({ unidade: u.unidade, i: doPedido(u, pedido) })).filter(x => x.i);
    const comum = metaDaMaioria(linhas.map(x => x.i.resultado?.meta || 0));
    const feito = (x) => x.i.resultado?.vendido ?? x.i.vendidoSemMeta ?? 0;
    const parte = (x) => (x.i.resultado ? x.i.resultado.vendido / x.i.resultado.meta : -1);
    const itens = [...linhas].sort((a, b) => parte(b) - parte(a) || feito(b) - feito(a)).map(x => {
        const r = x.i.resultado;
        if (!r) return item('🔴', x.unidade, `${numero(feito(x))} (sem meta)`, { barra: 0 });
        return item(sinal(r.vendido, r.meta), x.unidade, `${numero(r.vendido)}${r.meta !== comum ? ` · meta ${numero(r.meta)}` : ''}`, { barra: r.vendido / r.meta });
    });
    const bateram = linhas.filter(x => x.i.resultado?.batida).length;
    const comMeta = linhas.filter(x => x.i.resultado).length;
    return { bloco: bloco(EMOJI[pedido[0]], nomeDoPedido(pedido).toUpperCase(), itens, comum > 0 ? `meta ${numero(comum)}` : ''), bateram, comMeta, nome: nomeDoPedido(pedido) };
};

export const ASSUNTO_METAS = {
    id: 'metas',
    nome: 'Metas',
    permitido: (ctx) => ctx.pode('003') && ctx.pode('302'),
    telaDaPermissao: 'Metas',
    serve: (p) => p.tem(/\b(metas?|start|mensal|bat(?:er|eu|em|i|emos|eram|endo|ida|idas))\b/),
    modelos: ['como está a meta {periodo}?', 'quais unidades bateram a meta {periodo}?', 'quanto falta para a meta de Nutri?', 'quanto falta para a meta de produtos?'],
    grupo: { emoji: '🎯', nome: 'Metas' },
    exemplos: (ctx) => [
        ['🏆', ctx.unidadeTopo ? 'Bateu a meta start?' : 'Quais unidades já bateram a meta start?'],
        ['🥇', ctx.unidadeTopo ? 'Bateu a meta mensal?' : 'Alguma unidade bateu a meta mensal?'],
        ['🥗', 'Quanto falta para a meta de Nutri?'],
        ['📦', 'Quanto falta para a meta de produtos?'],
    ],

    responder: async (p, ctx, escopo) => {
        // Unidade desativada não entra no ranking
        const ativas = escopo.unidades.filter(u => !(ctx.unidadesDesativadas || []).some(x => mesmaUnidade(x, u)));
        const unidades = escopo.unidades.length > 1 && ativas.length ? ativas : escopo.unidades;
        // Meta é do mês inteiro: "hoje" ou "esta semana" viram o mês daquela data
        const pedido = escopo.periodo;
        const mes = pedido.tipo === 'mes' ? pedido : escopo.periodoDito ? periodoMes(Number(pedido.fim.slice(0, 4)), Number(pedido.fim.slice(5, 7))) : periodoEsteMes(ctx.agora);
        const nomeMes = mes.rotulo.replace(/^.*\((.*)\)$/, '$1');
        const avisos = escopo.periodoDito && pedido.tipo !== 'mes' ? ['A meta é do mês inteiro, então respondi com o mês.'] : [];
        const considerei = [`mês de ${nomeMes}`];
        const alvo = alvoDe(p);
        if (alvo?.semMeta) return { texto: `${alvo.semMeta} não tem meta própria. As metas são de Nutri, Plus, Personal Class, Produtos e Ativos.`, periodoMostrado: true };
        const quadro = p.tem(/\bstart\b/) ? 'Start' : p.tem(/\bmensal\b/) ? 'Mensal' : null;
        const varias = unidades.length > 1;
        const quais = pedidos(alvo, quadro, varias);
        const placares = await placaresDoMes(ctx, unidades, mes);
        const temMeta = (u) => quais.some(q => doPedido(u, q)?.resultado);
        const oQue = `${alvo ? `a meta de ${alvo}` : 'a meta'}${quadro ? ` ${quadro}` : ''}`;
        if (!placares.some(temMeta)) return { texto: `Não achei ${oQue} cadastrada em ${nomeMes} ${escopo.onde}.`, avisos, considerei, periodoMostrado: true };
        if (ctx.unidadeTopo && ctx.unidadesPermitidas.length > 1 && p.tem(/\bunidades\b/)) avisos.push('Para ver as outras unidades, escolha "Todas" no topo.');

        const regra = { regra: 'Conta igual à aba Metas: Plus e Personal são planos; Nutri soma as vendas e o que o Tecace tem a mais; produto tem limite de 10 doses únicas por mês; Ativos é o número digitado na Movimentação.', vendas: [] };
        const quando = `${tituloPeriodo(mes, ctx.agora)}`;
        const metas = `METAS${quadro ? ` ${quadro.toUpperCase()}` : ''}`;
        const dequal = `${alvo ? ` de ${alvo}` : ''}${quadro ? ` ${quadro}` : ''}`;

        if (!varias) {
            const u = placares[0];
            const itens = quais.map(q => ({ q, i: doPedido(u, q) })).filter(x => x.i?.resultado);
            const abertas = itens.filter(x => !x.i.resultado.batida);
            const um = itens.length === 1 ? itens[0] : null;
            const r = um?.i.resultado;
            const texto = um ? (r.batida ? `Sim, ${oQue} (${um.i.quadro}) de ${nomeMes} já bateu: ${numero(r.vendido)} de ${numero(r.meta)}.` : `Faltam ${numero(r.falta)} para ${oQue} (${um.i.quadro}) de ${nomeMes}: ${numero(r.vendido)} de ${numero(r.meta)}.`)
                : abertas.length ? `Em ${nomeMes}, ${itens.length - abertas.length} de ${itens.length} metas${dequal} bateram ${escopo.onde}.` : `Todas as ${itens.length} metas${dequal} de ${nomeMes} bateram ${escopo.onde}!`;
            const linhas = itens.map(({ q, i }) => {
                const res = i.resultado;
                return item(sinal(res.vendido, res.meta), nomeDoPedido(q), `${numero(res.vendido)} de ${numero(res.meta)} · ${res.batida ? 'bateu' : `faltam ${numero(res.falta)}`}`, { barra: res.vendido / res.meta, sub: ritmoDe(i, u.info) });
            });
            return { emoji: '🏆', titulo: `${metas} – ${u.unidade} – ${quando}`, texto, blocos: [bloco('🎯', '', linhas)], avisos, considerei, detalhe: regra, periodoMostrado: true };
        }

        // Várias unidades: o ranking, igual à mensagem do WhatsApp
        const rankings = quais.map(q => rankingDaMeta(placares, q)).filter(x => x.comMeta);
        const sem = placares.filter(u => !temMeta(u)).map(u => u.unidade);
        const rede = ctx.papel === 'ADMIN' && unidades.length >= ctx.unidadesPermitidas.length - (ctx.unidadesDesativadas || []).length;
        return {
            emoji: '🏆', titulo: `${metas}${rede ? ' DA REDE' : ''} – ${quando}`,
            texto: `${rankings.map(x => `${x.bateram} de ${x.comMeta} ${x.bateram === 1 ? 'bateu' : 'bateram'} a meta de ${x.nome}`).join(' · ')}.`,
            semTextoNoZap: true,
            blocos: rankings.map(x => x.bloco),
            avisos: [...avisos, ...(sem.length ? [`Sem essa meta cadastrada: ${sem.join(', ')}.`] : [])], considerei, detalhe: regra, periodoMostrado: true,
        };
    },
};
