// ASSUNTO: VENDAS — quanto vendeu, quem vendeu mais, qual item vende mais, quem ainda não vendeu.
// Regra 5: o valor da venda aqui é COMISSÃO. Nunca chamar de faturamento. A comissão só aparece para quem tem a
// permissão 402 (decisão do dono, 1-A: a Recepção recebe só a quantidade).
import { plural, dinheiro, normalizarNome } from '../motor/texto.js';
import { contarPlanosDoCard } from '../../AnaliseVendas/utils.js';
import { nutriDaUnidade, tecaceVigentePorUnidade } from '../../AnaliseVendas/nutriTecace.js';
import { diaDaVenda } from '../../AnaliseVendas/painel/calculosPainel.js';
import { ddmm, deIso } from '../motor/periodos.js';
import { setorDaPessoa } from '../../FechamentoCaixa/setorDaVenda.js';
import {
    agrupar, comissaoDe, criarQuemVendeu, detalheDasVendas, lerVendasDoPeriodo, medidaDaPergunta, mesmaUnidade, nomeUnidade,
    perguntaQuemNaoVendeu, somaQtd, validasNaMeta,
} from './comum.js';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const primeiraMaiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const categoriaDe = (p) => {
    if (p.tem(/\bdoses?\b/) && !p.itens.length) return 'doses';
    if (p.tem(/\b(planos?|assinaturas?|contratos?)\b/)) return 'planos';
    if (p.tem(/\b(produtos?|complementos?|suplementos?)\b/)) return 'produtos';
    if (p.tem(/\bservicos?\b/)) return 'servicos';
    return null;
};

export const ASSUNTO_VENDAS = {
    id: 'vendas',
    nome: 'Vendas',
    permitido: (ctx) => ctx.pode('003') || ctx.pode('002'),
    telaDaPermissao: 'Dashboard',
    // Serve para esta pergunta? (o item ou a pessoa sozinhos já bastam: "Plus hoje", "Fulana ontem")
    serve: (p) => p.tem(/\b(vend\w*|comprar?a?m?|comprou|ranking|campeao|campea|produtividade|planos?|produtos?|complementos?|suplementos?|servicos?|doses?|itens|item|assinaturas?|contratos?|sabor(?:es)?|sai(?:u|ram|em)?)\b/) || p.itens.length > 0 || p.pessoas.length > 0 || p.setores.length > 0,
    modelos: [
        'quanto vendeu {periodo}?', 'quantos planos vendeu {periodo}?', 'quem vendeu mais {periodo}?', 'quanto vendeu de {item} {periodo}?', 'quanto {pessoa} vendeu {periodo}?',
        'qual plano vende mais {periodo}?', 'qual produto vende mais {periodo}?', 'quem não vendeu {periodo}?', 'quantos produtos vendeu {periodo}?', 'qual a produtividade {periodo}?', 'qual unidade vendeu mais {periodo}?', 'qual dia vendeu mais {periodo}?',
    ],
    exemplos: ['Quantos planos vendeu hoje?', 'Quem vendeu mais este mês?', 'Qual produto vende mais este mês?', 'Quem não vendeu hoje?'],

    responder: async (p, ctx, escopo) => {
        const { periodo, unidades, pessoa, onde } = escopo;
        const item = p.itens[0] || null;
        const categoria = item ? null : categoriaDe(p);
        const medida = medidaDaPergunta({ item, categoria }, ctx);
        const { quem, setor, curtos } = criarQuemVendeu(ctx.equipe);
        const { vendas: doPeriodo, doses } = await lerVendasDoPeriodo(ctx, unidades, periodo);
        const setorPedido = p.setores[0] || null;

        let vendas = doPeriodo;
        if (pessoa) vendas = vendas.filter(v => { const q = quem(v); return q.chave === `id:${pessoa.id ?? pessoa.nome}` || (pessoa.foraDaEquipe && normalizarNome(v.vendedor) === normalizarNome(pessoa.nome)); });
        if (setorPedido) vendas = vendas.filter(v => setor(v).chave === setorPedido.chave);
        const quando = periodo.frase;
        const em = pessoa ? '' : ` ${onde}`;
        const nomePessoa = pessoa ? (curtos.get(pessoa.nome) || pessoa.nome) : '';
        const verComissao = ctx.verComissao;

        // ---- Unidades que NÃO venderam (quem tem várias unidades; a rede toda, mesmo com o topo numa só) ----
        if (escopo.porUnidade) {
            const venderam = [...new Set(medida.contar(vendas).map(x => x.venda.unidade))];
            const sem = unidades.filter(u => !venderam.some(v => mesmaUnidade(v, u))).map(nomeUnidade).sort((a, b) => a.localeCompare(b, 'pt-BR'));
            const oQue = medida.tipo === 'tudo' ? '' : ` ${medida.rotulo[0]}`;
            const soTopo = ctx.unidadeTopo ? ` de ${nomeUnidade(ctx.unidadeTopo)}` : '';
            const periodoDito = p.periodos[0]?.trecho || 'este mês';
            return {
                texto: sem.length ? `${plural(sem.length, 'unidade não vendeu', 'unidades não venderam')}${oQue || ' nada'} ${quando}, de ${unidades.length}.` : `Todas as ${unidades.length} unidades já venderam${oQue} ${quando}.`,
                linhas: sem,
                avisos: ctx.unidadeTopo ? [`Olhei ${ctx.papel === 'ADMIN' ? 'a rede toda' : 'todas as suas unidades'}, não só ${nomeUnidade(ctx.unidadeTopo)}.`] : [],
                opcoes: [{ rotulo: `Ver as pessoas${soTopo}`, pergunta: `quais pessoas não venderam${medida.tipo === 'tudo' ? '' : ` ${p.itens[0]?.trecho || medida.rotulo[1]}`} ${periodoDito}?` }],
            };
        }

        // ---- Quem NÃO vendeu: só Recepção e Saver ativos (a mesma regra da cobrança do ranking, regra 15) ----
        if (perguntaQuemNaoVendeu(p) && !pessoa) {
            const venderam = new Set(medida.contar(vendas).map(x => quem(x.venda).chave));
            const cobrados = ctx.equipe.filter(c => c.ativo !== false && !c.desligado_em && unidades.some(u => mesmaUnidade(u, c.unidade))
                && (setorPedido ? setorDaPessoa(c).chave === setorPedido.chave : ['RECEPCAO', 'SAVER'].includes(setorDaPessoa(c).chave)));
            const zerados = cobrados.filter(c => !venderam.has(`id:${c.id ?? c.nome}`)).sort((a, b) => String(a.unidade).localeCompare(String(b.unidade)) || a.nome.localeCompare(b.nome, 'pt-BR'));
            const oQue = medida.tipo === 'tudo' ? 'nada' : `nenhum ${medida.rotulo[0]}`;
            if (!cobrados.length) return { texto: `Não achei ${setorPedido ? setorPedido.rotulo : 'Recepção nem Saver'} com cadastro ativo na Equipe ${onde}.`, linhas: [] };
            return {
                texto: zerados.length ? `${plural(zerados.length, 'pessoa não vendeu', 'pessoas não venderam')} ${oQue} ${quando}${em}.` : `Todo mundo já vendeu ${quando}${em}.`,
                linhas: zerados.map(c => `${curtos.get(c.nome) || c.nome} · ${setorDaPessoa(c).rotulo}${unidades.length > 1 ? ` · ${nomeUnidade(c.unidade)}` : ''}`),
                considerei: [setorPedido ? `setor ${setorPedido.rotulo}` : 'só Recepção e Saver com cadastro ativo'],
            };
        }

        const contados = medida.contar(vendas);
        const total = somaQtd(contados);
        const rotulo = (n) => (medida.tipo === 'tudo' || ['plano', 'planos'].includes(medida.rotulo[0]) || medida.rotulo[0] !== medida.rotulo[1] ? plural(n, ...medida.rotulo) : `${n.toLocaleString('pt-BR')} ${medida.rotulo[0]}`);
        const detalhe = detalheDasVendas(contados, medida.regra, quem);
        const considerei = [setorPedido && `setor ${setorPedido.rotulo}`, medida.nomes?.length > 1 && medida.nomes.join(', ')].filter(Boolean);
        const sujeito = pessoa ? `${nomePessoa} vendeu` : setorPedido ? `${setorPedido.rotulo} vendeu` : '';
        const menos = p.tem(/\b(menos|pior|menor)\b/);
        const ordenar = (l) => (menos ? [...l].reverse() : l);
        const nadaVendido = () => ({
            texto: pessoa ? `${nomePessoa} não vendeu ${medida.tipo === 'tudo' ? 'nada' : `nenhum ${medida.rotulo[0]}`} ${quando}${escopo.pessoaDeFora ? ` ${onde}` : ''}.` : `Nenhuma venda${medida.tipo === 'tudo' ? '' : ` de ${medida.rotulo[0]}`} ${quando}${em}.`,
            linhas: [], considerei,
        });

        // ---- Produtividade (a do Dashboard: 100% − Fit ÷ planos base) ----
        if (p.tem(/\bprodutividade\b/)) {
            const c = contarPlanosDoCard(vendas, ctx.planos, ctx.produtos);
            if (!c.total) return { ...nadaVendido(), texto: `Sem plano vendido ${quando}${em}, não dá para calcular a produtividade.` };
            const perc = Math.max(100 - (c.grupos.FIT.total / c.total) * 100, 0);
            return {
                texto: `A produtividade${pessoa ? ` de ${nomePessoa}` : ''} ${quando}${em} é de ${perc.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%.`,
                linhas: [`${plural(c.total, 'plano', 'planos')}, sendo ${c.grupos.FIT.total} Fit`],
                considerei, detalhe: detalheDasVendas(c.contados, 'Produtividade = 100% menos a parte dos planos que é Fit (com ou sem Nutri).', quem),
            };
        }
        if (!total) return nadaVendido();

        const verItens = p.tem(/\b(qual|quais|que) (?:e |foi |foram |sao |era )?(?:o |a |os |as )?(planos?|produtos?|servicos?|item|itens|sabor(?:es)?|complementos?|suplementos?)\b|\b(planos?|produtos?|servicos?|itens?|complementos?|sabor(?:es)?) (?:que )?(?:mais|menos)\b|\bo que (?:mais |menos )?(?:vend\w+|sai\w*)\b|\b(mais|menos) vendid[oa]s?\b|\bpor (item|sabor|produto|plano)\b/) && !p.tem(/\bquem\b|\bvendedor\w*\b|\bconsultor\w*\b/);
        const verUnidades = p.tem(/\b(qual|quais|que|por|cada|ranking d[ea]s?) (?:e |foi )?(?:a |as )?(unidades?|academias?)\b/);
        const verPessoas = !pessoa && p.tem(/\b(quem|ranking|campeao|campea|vendedor(?:a|es)?|consultor(?:a|es)?|por pessoa|cada (?:pessoa|um|uma)|top)\b/);
        const linhaDe = (g) => `${g.nome}: ${g.qtd.toLocaleString('pt-BR')}${verComissao ? ` · comissão ${dinheiro(comissaoDe(g.lista))}` : ''}`;
        const empate = (l) => l.filter(g => g.qtd === l[0].qtd);

        // Dia que mais (ou menos) vendeu: só entre os dias que tiveram venda
        if (p.tem(/\b(qual|que|em que|quais|melhor|pior|por|cada) (?:foi |e )?(?:o |os )?(?:melhor |pior )?dias?\b/)) {
            const grupos = ordenar(agrupar(contados, v => { const d = diaDaVenda(v); return { chave: d, nome: `${ddmm(d)} (${DIAS[deIso(d).getDay()]})` }; }));
            return { texto: `${empate(grupos).length > 1 ? 'Empate. ' : ''}O dia que ${menos ? 'menos' : 'mais'} vendeu ${quando}${pessoa ? ` com ${nomePessoa}` : em} foi ${empate(grupos).slice(0, 3).map(g => g.nome).join(' e ')}, com ${rotulo(grupos[0].qtd)}.`, linhas: grupos.map(linhaDe), considerei: [...considerei, 'só dias com venda'], detalhe };
        }
        if (verUnidades) {
            if (unidades.length < 2) return { texto: `Só estou vendo ${nomeUnidade(unidades[0])}. ${ctx.unidadesPermitidas.length > 1 ? 'Para comparar, coloque o seletor do topo em "Todas".' : ''}`.trim(), linhas: [] };
            const grupos = ordenar(agrupar(contados, v => ({ chave: nomeUnidade(v.unidade), nome: nomeUnidade(v.unidade) })));
            const semVenda = unidades.filter(u => !grupos.some(g => g.chave === nomeUnidade(u)));
            return {
                texto: menos && semVenda.length ? `${semVenda.map(nomeUnidade).join(', ')}: nenhuma venda ${quando}.` : `${empate(grupos).map(g => g.nome).join(' e ')} ${empate(grupos).length > 1 ? 'venderam' : 'vendeu'} ${menos ? 'menos' : 'mais'} ${quando}: ${rotulo(grupos[0].qtd)}.`,
                linhas: grupos.map(linhaDe), considerei, detalhe,
                avisos: semVenda.length ? [`Sem venda ${quando}: ${semVenda.map(nomeUnidade).join(', ')}.`] : [],
            };
        }
        if (verItens) {
            const grupos = ordenar(agrupar(contados, v => { const n = String(v.produto || '').trim().toUpperCase(); return { chave: n, nome: n }; }));
            return { texto: `${primeiraMaiuscula(menos ? 'o que menos saiu' : 'o que mais saiu')} ${quando}${pessoa ? ` com ${nomePessoa}` : em}: ${empate(grupos).slice(0, 3).map(g => g.nome).join(' e ')}, com ${grupos[0].qtd}.`, linhas: grupos.map(linhaDe), considerei, detalhe };
        }
        if (verPessoas) {
            const grupos = ordenar(agrupar(contados, quem));
            const lideres = empate(grupos);
            return {
                texto: grupos.length === 1 ? `Só ${grupos[0].nome} vendeu ${quando}${em}: ${rotulo(grupos[0].qtd)}.`
                    : `${lideres.map(g => g.nome).slice(0, 4).join(' e ')} ${lideres.length > 1 ? 'estão empatados: venderam' : 'vendeu'} ${menos ? 'menos' : 'mais'} ${quando}${em}: ${rotulo(grupos[0].qtd)}${lideres.length > 1 ? ' cada' : ''}.`,
                linhas: grupos.map(linhaDe), considerei: [...considerei, menos && 'só quem vendeu pelo menos 1'].filter(Boolean), detalhe,
            };
        }

        // ---- Quanto vendeu ----
        const linhas = [];
        const avisos = [];
        if (medida.tipo === 'tudo' || medida.tipo === 'plano') {
            const c = contarPlanosDoCard(medida.tipo === 'tudo' ? vendas : contados.map(x => x.venda), ctx.planos, ctx.produtos);
            const grupos = [['Plus', 'PLUS'], ['Fit', 'FIT'], ['Personal Class', 'PERSONAL CLASS'], ['Outros', 'OUTROS PLANOS']].filter(([, g]) => c.grupos[g].total).map(([n, g]) => `${n} ${c.grupos[g].total}`);
            if (medida.tipo === 'tudo' || categoria === 'planos') linhas.push(`Planos: ${c.total}${grupos.length ? ` (${grupos.join(', ')})` : ''}`);
            else Object.entries(c.grupos[item.base].detalhes).sort((a, b) => b[1] - a[1]).forEach(([n, q]) => linhas.push(`${n}: ${q}`));
            if (c.nutri.total && !item?.nutri) linhas.push(`Nutri (adicional): ${c.nutri.total}`);
        }
        if (medida.tipo === 'tudo') {
            const prod = medidaDaPergunta({ categoria: 'produtos' }, ctx).contar(vendas);
            const serv = medidaDaPergunta({ categoria: 'servicos' }, ctx).contar(vendas);
            const naMeta = validasNaMeta(prod, doses);
            linhas.push(`Produtos: ${somaQtd(prod)}${naMeta < somaQtd(prod) ? ` (${naMeta === 1 ? '1 conta' : `${naMeta} contam`} para a meta)` : ''}`, `Serviços: ${somaQtd(serv)}`);
        }
        if (medida.tipo === 'produto' || medida.tipo === 'dose' || medida.tipo === 'item') {
            const grupos = agrupar(contados, v => { const n = String(v.produto || '').trim().toUpperCase(); return { chave: n, nome: n }; });
            if (grupos.length > 1) grupos.forEach(g => linhas.push(`${g.nome}: ${g.qtd}`));
            const naMeta = validasNaMeta(contados, doses);
            if (naMeta < total) avisos.push(`Para a meta ${naMeta === 1 ? 'conta' : 'contam'} ${naMeta}: cada unidade tem até 10 doses únicas (Whey e Energy) por mês. A comissão é paga normalmente.`);
        }
        let texto = `${sujeito ? `${sujeito} ` : ''}${rotulo(total)}${sujeito ? '' : medida.tipo === 'tudo' ? ' no total' : ''} ${quando}${em}.`;
        // Nutri do MÊS da unidade = vendas do sistema + o que o Tecace tem a mais (regra 25). Por pessoa ou por dia, só as vendas.
        if (medida.tipo === 'nutri' && periodo.tipo === 'mes' && !pessoa && !setorPedido) {
            const mapa = tecaceVigentePorUnidade((await ctx.ler.movimento({ inicio: periodo.inicio, fim: periodo.fim })).filter(l => l.data >= periodo.inicio && l.data <= periodo.fim));
            const soma = unidades.map(u => nutriDaUnidade(mapa, nomeUnidade(u), somaQtd(contados.filter(x => mesmaUnidade(x.venda.unidade, u)))));
            const adicional = soma.reduce((s, x) => s + x.adicional, 0);
            if (adicional) {
                texto = `São ${(total + adicional).toLocaleString('pt-BR')} Nutri ${quando}${em}.`;
                linhas.push(`Vendidos no sistema: ${total}`, `A mais no Tecace (renovações): ${adicional}`);
            }
            if (soma.some(x => x.divergencia)) avisos.push('Em alguma unidade o Tecace está menor que as vendas: vale conferir o Nutri digitado na Movimentação.');
        }
        if (verComissao) linhas.push(`Comissão dessas vendas: ${dinheiro(comissaoDe(contados))}`);
        return { texto, linhas, considerei, avisos, detalhe };
    },
};
