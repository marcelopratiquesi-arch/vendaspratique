// ASSUNTO: METAS — quanto falta, bateu, vou bater? (Meta Start e Meta Mensal, sempre do mês inteiro)
// As contas são as da aba Metas: contarVendasDoMes + montarPlacar, produto com o limite de doses (regra 15) e
// Nutri somado com o Tecace (regra 25). "Vou bater?" usa a projeção que a aba Metas já mostra, sempre como estimativa.
import { getCategoriaItem } from '../../AnaliseVendas/utils.js';
import { qtdValidaProduto } from '../../AnaliseVendas/limiteDoses.js';
import { contarVendasDoMes, infoDoMes, montarPlacar } from '../../AnaliseVendas/painel/calculosPainel.js';
import { nutriDaUnidade, tecaceVigentePorUnidade } from '../../AnaliseVendas/nutriTecace.js';
import { periodoEsteMes, periodoMes } from '../motor/periodos.js';
import { lerVendasDoPeriodo, mesmaUnidade, nomeUnidade } from './comum.js';

const numero = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

const alvoDe = (p) => {
    const item = p.itens[0];
    if (item?.tipo === 'nutri') return 'Nutri';
    if (item?.tipo === 'grupo' && item.base === 'PLUS') return 'Plus';
    if (item?.tipo === 'grupo' && item.base === 'PERSONAL CLASS') return 'Personal Class';
    if (p.tem(/\b(produtos?|suplementos?|complementos?|doses?)\b/)) return 'Produtos';
    if (p.tem(/\bativos?\b/)) return 'Ativos';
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
        const itens = [...placar.start.map(i => ({ ...i, quadro: 'Start' })), ...placar.mensal.map(i => ({ ...i, quadro: 'Mensal' }))].filter(i => i.resultado);
        return { unidade: nomeUnidade(u), itens, info };
    });
};

const frase = (i) => {
    const r = i.resultado;
    return `${i.rotulo} (${i.quadro}): ${numero(r.vendido)} de ${numero(r.meta)} · ${r.batida ? 'bateu ✅' : `faltam ${numero(r.falta)}`}`;
};
const ritmoDe = (i, info) => {
    const r = i.resultado;
    if (info.situacao !== 'andamento' || r.batida || i.manual) return null;
    return `${i.rotulo} (${i.quadro}): precisa de ${numero(r.ritmo)} por dia. No ritmo de hoje, fecha o mês com ${Math.floor(r.projecao)} de ${numero(r.meta)} (estimativa).`;
};

export const ASSUNTO_METAS = {
    id: 'metas',
    nome: 'Metas',
    permitido: (ctx) => ctx.pode('003') && ctx.pode('302'),
    telaDaPermissao: 'Metas',
    serve: (p) => p.tem(/\b(metas?|start|mensal|bat(?:er|eu|em|i|emos|eram|endo|ida|idas))\b/),
    modelos: ['como está a meta {periodo}?', 'quanto falta para a meta de Plus?', 'quanto falta para a meta de Nutri?', 'quanto falta para a meta de produtos?', 'vou bater a meta?', 'qual unidade bateu a meta {periodo}?'],
    exemplos: ['Quanto falta para a meta de Plus?', 'Vou bater a meta?'],

    responder: async (p, ctx, escopo) => {
        const { unidades } = escopo;
        // Meta é do mês inteiro: "hoje" ou "esta semana" viram o mês daquela data
        const pedido = escopo.periodo;
        const mes = pedido.tipo === 'mes' ? pedido : escopo.periodoDito ? periodoMes(Number(pedido.fim.slice(0, 4)), Number(pedido.fim.slice(5, 7))) : periodoEsteMes(ctx.agora);
        const nomeMes = mes.rotulo.replace(/^.*\((.*)\)$/, '$1');
        const avisos = escopo.periodoDito && pedido.tipo !== 'mes' ? ['A meta é do mês inteiro, então respondi com o mês.'] : [];
        const considerei = [`mês de ${nomeMes}`];
        const alvo = alvoDe(p);
        if (alvo?.semMeta) return { texto: `${alvo.semMeta} não tem meta própria. As metas são de Nutri, Plus, Personal Class, Produtos e Ativos.`, linhas: [], periodoMostrado: true };
        const quadro = p.tem(/\bstart\b/) ? 'Start' : p.tem(/\bmensal\b/) ? 'Mensal' : null;
        const placares = (await placaresDoMes(ctx, unidades, mes)).map(u => ({ ...u, itens: u.itens.filter(i => (!alvo || i.rotulo === alvo) && (!quadro || i.quadro === quadro)) }));
        const comMeta = placares.filter(u => u.itens.length);
        const sem = placares.filter(u => !u.itens.length).map(u => u.unidade);
        const oQue = `${alvo ? `a meta de ${alvo}` : 'a meta'}${quadro ? ` ${quadro}` : ''}`;
        if (!comMeta.length) return { texto: `Não achei ${oQue} cadastrada em ${nomeMes} ${escopo.onde}.`, linhas: [], avisos, considerei, periodoMostrado: true };

        const regra = { regra: 'Conta igual à aba Metas: Plus e Personal são planos; Nutri soma as vendas e o que o Tecace tem a mais; produto tem limite de 10 doses únicas por mês; Ativos é o número digitado na Movimentação.', vendas: [] };
        if (comMeta.length === 1 && unidades.length === 1) {
            const u = comMeta[0];
            const abertas = u.itens.filter(i => !i.resultado.batida);
            const um = u.itens.length === 1 ? u.itens[0] : null;
            const texto = um ? (um.resultado.batida ? `Sim, ${oQue} (${um.quadro}) de ${nomeMes} já bateu: ${numero(um.resultado.vendido)} de ${numero(um.resultado.meta)}.` : `Faltam ${numero(um.resultado.falta)} para ${oQue} (${um.quadro}) de ${nomeMes}: ${numero(um.resultado.vendido)} de ${numero(um.resultado.meta)}.`)
                : abertas.length ? `Em ${nomeMes}, ${u.itens.length - abertas.length} de ${u.itens.length} metas bateram ${escopo.onde}.` : `Todas as ${u.itens.length} metas de ${nomeMes} bateram ${escopo.onde}!`;
            return { texto, linhas: [...(um ? [] : u.itens.map(frase)), ...u.itens.map(i => ritmoDe(i, u.info)).filter(Boolean)], avisos, considerei, detalhe: regra, periodoMostrado: true };
        }
        // Várias unidades
        const bateram = comMeta.filter(u => u.itens.every(i => i.resultado.batida));
        return {
            texto: `${bateram.length} de ${comMeta.length} unidades bateram ${alvo || quadro ? oQue : 'todas as metas'} em ${nomeMes}${bateram.length ? `: ${bateram.map(u => u.unidade).join(', ')}` : ''}.`,
            linhas: comMeta.map(u => `${u.unidade}: ${alvo ? u.itens.map(i => `${i.quadro} ${numero(i.resultado.vendido)} de ${numero(i.resultado.meta)}${i.resultado.batida ? ' ✅' : ''}`).join(' · ') : `${u.itens.filter(i => i.resultado.batida).length} de ${u.itens.length} metas batidas`}`),
            avisos: [...avisos, ...(sem.length ? [`Sem essa meta cadastrada: ${sem.join(', ')}.`] : [])], considerei, detalhe: regra, periodoMostrado: true,
        };
    },
};
