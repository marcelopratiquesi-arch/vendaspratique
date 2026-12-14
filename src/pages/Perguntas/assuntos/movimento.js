// ASSUNTO: MOVIMENTO — faturamento, cancelamentos, ativos, entradas e se já lançou (tabela movimento_diario, regra 16).
// Faturamento é dinheiro que entrou, DIGITADO pelo Líder e acumulado no mês: nunca somar os dias e sempre dizer até que dia vai.
import { plural, dinheiro } from '../motor/texto.js';
import { contarPlanosDoCard } from '../../AnaliseVendas/utils.js';
import { ehDomingo } from '../../AnaliseVendas/movimentoDiario.js';
import { INICIO_COBRANCA_NUTRI } from '../../AnaliseVendas/nutriTecace.js';
import { resumoMovimento } from '../../CadastroGeral/panorama/contasPanorama.js';
import { ddmm, iso } from '../motor/periodos.js';
import { criarQuemVendeu, detalheDasVendas, lerVendasDoPeriodo, mesmaUnidade, nomeUnidade } from './comum.js';

const vazio = (v) => v === null || v === undefined || v === '';
const CAMPOS = [['ativos', 'Ativos'], ['cancelamentos', 'Cancelamentos'], ['faturamento', 'Faturamento'], ['nutri_tecace', 'Nutri']];

export const ASSUNTO_MOVIMENTO = {
    id: 'movimento',
    nome: 'Movimentação',
    permitido: (ctx) => ctx.pode('003'),
    telaDaPermissao: 'Dashboard',
    serve: (p) => p.tem(/\b(faturamento|faturou|faturar|faturamos|faturado|fatura|dinheiro|cancelamentos?|cancelou|cancelaram|cancelad[oa]s?|saidas?|saldo|ativos?|movimentacao|movimento|entradas?|entrou|entraram|lancou|lancaram|lancado|lancar|preench\w+)\b/)
        // "saíram" / "entraram" com item do catálogo é venda; "lançou venda" também
        && !(p.itens.length && !p.tem(/\b(cancel\w*|fatur\w*|ativos?)\b/)) && !p.tem(/\bvend(a|as|eu|eram)\b(?!.*\b(fatur|cancel|ativo|movimenta)\w*)/),
    modelos: ['quantos cancelamentos {periodo}?', 'qual o faturamento {periodo}?', 'quantos ativos tem?', 'já lançou a movimentação hoje?', 'quantas entradas {periodo}?', 'qual o saldo {periodo}?'],
    exemplos: ['Quantos cancelamentos este mês?', 'Já lançou a movimentação hoje?'],

    responder: async (p, ctx, escopo) => {
        const { unidades, onde } = escopo;
        const hoje = iso(ctx.agora);
        const perguntaLancou = p.tem(/\b(lancou|lancaram|lancado|lancar|preench\w+)\b/);
        const ativos = p.tem(/\bativos?\b/);
        // Sem período: "já lançou?" = hoje; ativos = o último número que existe; o resto = este mês
        const periodo = escopo.periodoDito ? escopo.periodo : perguntaLancou ? escopo.hoje : escopo.periodo;
        const quando = periodo.frase;
        const linhasDb = (await ctx.ler.movimento({ inicio: periodo.inicio, fim: periodo.fim })).filter(l => l.data <= periodo.fim);
        const de = (u) => linhasDb.filter(l => mesmaUnidade(l.unidade, u));
        const faixa = { inicio: periodo.inicio, fim: periodo.fim };
        const varias = unidades.length > 1;

        if (perguntaLancou) {
            const dia = periodo.fim > hoje ? hoje : periodo.fim;
            const quandoDia = dia === hoje ? 'hoje' : `em ${ddmm(dia)}`;
            if (ehDomingo(dia)) return { texto: `Domingo não tem lançamento de movimentação (${ddmm(dia)}).`, linhas: [], periodoMostrado: true };
            const pedidos = CAMPOS.filter(([campo, nome]) => p.tem(new RegExp(`\\b${nome.toLowerCase().replace(/s$/, '')}`)) || (campo === 'faturamento' && p.tem(/\bfatur/)) || (campo === 'cancelamentos' && p.tem(/\bsaidas?\b/)));
            const olhar = (pedidos.length ? pedidos : CAMPOS).filter(([campo]) => campo !== 'nutri_tecace' || dia >= INICIO_COBRANCA_NUTRI);
            const situacao = unidades.map(u => {
                const l = de(u).find(x => x.data === dia);
                const ultimo = [...de(u)].sort((a, b) => b.data.localeCompare(a.data))[0];
                return { nome: nomeUnidade(u), falta: l ? olhar.filter(([campo]) => vazio(l[campo])).map(([, n]) => n) : null, ultimo: ultimo?.data || null };
            });
            const ok = situacao.filter(s => s.falta && !s.falta.length);
            const oQue = pedidos.length ? pedidos.map(([, n]) => n).join(', ') : 'a movimentação';
            if (!varias) {
                const s = situacao[0];
                return {
                    texto: ok.length ? `Sim, ${s.nome} já lançou ${oQue} ${quandoDia}.` : s.falta ? `Ainda não está completo ${quandoDia} em ${s.nome}: falta ${s.falta.join(', ')}.` : `Não, ${s.nome} ainda não lançou ${quandoDia}.`,
                    linhas: !ok.length && s.ultimo && !s.falta ? [`Último lançamento: ${ddmm(s.ultimo)}`] : [], periodoMostrado: true,
                };
            }
            return {
                texto: `${ok.length} de ${unidades.length} unidades já lançaram ${oQue} ${quandoDia}.`,
                linhas: situacao.filter(s => !ok.includes(s)).map(s => `${s.nome}: ${s.falta ? `falta ${s.falta.join(', ')}` : `não lançou${s.ultimo ? ` · último em ${ddmm(s.ultimo)}` : ''}`}`).concat(ok.map(s => `${s.nome}: lançou ✅`)),
                periodoMostrado: true,
            };
        }

        const resumos = unidades.map(u => ({ nome: nomeUnidade(u), ...resumoMovimento({ linhas: de(u), faixa }) }));
        const ate = (r) => (r.ultimoLancamento ? `até ${ddmm(r.ultimoLancamento)}` : '');
        const noPeriodo = (r) => r.ultimoLancamento && r.ultimoLancamento >= periodo.inicio;

        if (ativos) {
            const com = resumos.filter(r => r.ativos !== null);
            if (!com.length) return { texto: `Não achei nenhum número de ativos lançado ${onde}.`, linhas: [] };
            const total = com.reduce((s, r) => s + r.ativos, 0);
            return {
                texto: varias ? `${plural(total, 'ativo', 'ativos')} somando ${com.length} de ${resumos.length} unidades.` : `${com[0].nome} tem ${plural(total, 'ativo', 'ativos')} (lançado em ${ddmm(com[0].ativosEm)}).`,
                linhas: varias ? [...com].sort((a, b) => b.ativos - a.ativos).map(r => `${r.nome}: ${r.ativos.toLocaleString('pt-BR')} (em ${ddmm(r.ativosEm)})`) : [],
                avisos: com.length < resumos.length ? [`Sem ativos lançados: ${resumos.filter(r => r.ativos === null).map(r => r.nome).join(', ')}.`] : [],
                detalhe: { regra: 'Ativos é uma foto do dia: usei o último número que cada unidade digitou na Movimentação.', vendas: [] }, periodoMostrado: !escopo.periodoDito,
            };
        }

        const entradas = p.tem(/\b(entradas?|entraram)\b/);
        const saldo = p.tem(/\bsaldo\b/);
        const faturamento = !entradas && !saldo && p.tem(/\b(fatur\w*|dinheiro|entrou)\b/);
        const lancaram = resumos.filter(noPeriodo);
        const faltam = resumos.filter(r => !noPeriodo(r)).map(r => r.nome);
        const avisoFaltam = faltam.length && varias ? [`Sem lançamento ${quando}: ${faltam.join(', ')}. O total não inclui ${faltam.length > 1 ? 'essas unidades' : 'essa unidade'}.`] : [];

        let vendasEntradas = [];
        if (entradas || saldo) {
            const { vendas } = await lerVendasDoPeriodo(ctx, unidades, periodo);
            vendasEntradas = contarPlanosDoCard(vendas, ctx.planos, ctx.produtos).contados;
        }
        const totalEntradas = vendasEntradas.reduce((s, x) => s + x.qtd, 0);
        const entradasDe = (nome) => vendasEntradas.filter(x => mesmaUnidade(x.venda.unidade, nome)).reduce((s, x) => s + x.qtd, 0);
        if (entradas) {
            return {
                texto: `${plural(totalEntradas, 'entrada', 'entradas')} ${quando} ${onde}.`,
                linhas: varias ? resumos.map(r => [r.nome, entradasDe(r.nome)]).sort((a, b) => b[1] - a[1]).map(([n, q]) => `${n}: ${q}`) : [],
                detalhe: detalheDasVendas(vendasEntradas, 'Entrada = plano vendido no sistema. Nutri sozinho não entra.', criarQuemVendeu(ctx.equipe).quem),
            };
        }
        if (!lancaram.length) {
            const ultimo = resumos.map(r => r.ultimoLancamento).filter(Boolean).sort().pop();
            return { texto: `Nenhum lançamento na Movimentação ${quando} ${onde}${periodo.inicio === periodo.fim && periodo.fim === hoje ? ' ainda' : ''}.`, linhas: ultimo ? [`Último lançamento que existe: ${ddmm(ultimo)}`] : [] };
        }
        const cancelamentos = lancaram.reduce((s, r) => s + r.cancelamentos, 0);
        if (saldo) {
            const s = totalEntradas - cancelamentos;
            return {
                texto: `O saldo ${quando} ${onde} é ${s > 0 ? '+' : ''}${s}.`, linhas: [`Entradas (planos vendidos): ${totalEntradas}`, `Cancelamentos: ${cancelamentos}${varias ? '' : ` (${ate(lancaram[0])})`}`],
                avisos: avisoFaltam, detalhe: { regra: 'Saldo = planos vendidos no sistema menos os cancelamentos digitados na Movimentação.', vendas: [] },
            };
        }
        const regraDia = periodo.tipo === 'dia' ? ' O valor de um dia é a diferença para o lançamento anterior.' : '';
        if (faturamento) {
            const com = lancaram.filter(r => r.faturamento !== null);
            if (!com.length) return { texto: `O faturamento ${quando} ${onde} ainda não foi digitado na Movimentação.`, linhas: [] };
            return {
                texto: `Faturamento ${quando} ${onde}: ${dinheiro(com.reduce((s, r) => s + r.faturamento, 0))}${varias ? '' : `, lançado ${ate(com[0])}`}.`,
                linhas: varias ? [...com].sort((a, b) => b.faturamento - a.faturamento).map(r => `${r.nome}: ${dinheiro(r.faturamento)} (${ate(r)})`) : [],
                avisos: avisoFaltam, detalhe: { regra: `Faturamento é o dinheiro que entrou, digitado na Movimentação (Dashboard, aba Metas). Não é comissão.${regraDia}`, vendas: [] },
            };
        }
        return {
            texto: `${plural(cancelamentos, 'cancelamento', 'cancelamentos')} ${quando} ${onde}${varias ? '' : `, lançado ${ate(lancaram[0])}`}.`,
            linhas: varias ? [...lancaram].sort((a, b) => b.cancelamentos - a.cancelamentos).map(r => `${r.nome}: ${r.cancelamentos} (${ate(r)})`) : [],
            avisos: avisoFaltam, detalhe: { regra: `Cancelamentos são digitados na Movimentação (Dashboard, aba Metas).${regraDia}`, vendas: [] },
        };
    },
};
