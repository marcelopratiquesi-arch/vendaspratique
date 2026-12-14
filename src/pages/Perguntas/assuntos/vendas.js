// ASSUNTO: VENDAS — quanto vendeu, quem vendeu mais, qual item vende mais, quem ainda não vendeu.
// Regra 5: o valor da venda aqui é COMISSÃO. Nunca chamar de faturamento. A comissão só aparece para quem tem a
// permissão 402 (decisão do dono, 1-A: a Recepção recebe só a quantidade).
import { plural, dinheiro, normalizarNome } from '../motor/texto.js';
import { contarPlanosDoCard } from '../../AnaliseVendas/utils.js';
import { nutriDaUnidade, tecaceVigentePorUnidade } from '../../AnaliseVendas/nutriTecace.js';
import { diaDaVenda } from '../../AnaliseVendas/painel/calculosPainel.js';
import { ddmm, deIso } from '../motor/periodos.js';
import { bloco, item as linha, medalhas, tituloPeriodo } from '../motor/cartao.js';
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
    porPessoa: true,
    aceitaSetor: () => true,
    // Serve para esta pergunta? (o item ou a pessoa sozinhos já bastam: "Plus hoje", "Fulana ontem")
    serve: (p) => p.tem(/\b(vend\w*|comprar?a?m?|comprou|ranking|campeao|campea|produtividade|planos?|produtos?|complementos?|suplementos?|servicos?|doses?|itens|item|assinaturas?|contratos?|sabor(?:es)?|sai(?:u|ram|em)?)\b/) || p.itens.length > 0 || p.pessoas.length > 0 || p.setores.length > 0,
    modelos: [
        'quanto vendeu {periodo}?', 'quantos planos vendeu {periodo}?', 'quem vendeu mais {periodo}?', 'quanto vendeu de {item} {periodo}?', 'quanto {pessoa} vendeu {periodo}?',
        'qual plano vende mais {periodo}?', 'qual produto vende mais {periodo}?', 'quem não vendeu {periodo}?', 'quantos produtos vendeu {periodo}?', 'qual a produtividade {periodo}?', 'qual unidade vendeu mais {periodo}?', 'qual dia vendeu mais {periodo}?',
    ],
    grupo: { emoji: '🛒', nome: 'Vendas' },
    exemplos: (ctx) => [
        ['📋', 'Quantos planos vendeu hoje?'],
        ['🥇', 'Quem vendeu mais este mês?'],
        ['📦', 'Qual produto vende mais este mês?'],
        ['🔴', ctx.unidadesPermitidas.length > 1 ? 'Quais unidades não venderam hoje?' : 'Quem não vendeu hoje?'],
    ],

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
        // Título da mensagem: "VENDAS DE PLUS – HOJE (14/12) – VENEZA"
        const sufixo = `${tituloPeriodo(periodo, ctx.agora)}${unidades.length === 1 ? ` – ${nomeUnidade(unidades[0])}` : ''}`;
        const titulo = (nome) => `${nome.toUpperCase()} – ${sufixo}`;
        const doQue = medida.tipo === 'tudo' ? '' : ` de ${medida.rotulo[1]}`;

        // ---- Unidades que NÃO venderam (quem tem várias unidades; a rede toda, mesmo com o topo numa só) ----
        if (escopo.porUnidade) {
            const venderam = [...new Set(medida.contar(vendas).map(x => x.venda.unidade))];
            const sem = unidades.filter(u => !venderam.some(v => mesmaUnidade(v, u))).map(nomeUnidade).sort((a, b) => a.localeCompare(b, 'pt-BR'));
            const oQue = medida.tipo === 'tudo' ? '' : ` ${medida.rotulo[0]}`;
            const soTopo = ctx.unidadeTopo ? ` de ${nomeUnidade(ctx.unidadeTopo)}` : '';
            const periodoDito = p.periodos[0]?.trecho || 'este mês';
            return {
                texto: sem.length ? `${plural(sem.length, 'unidade não vendeu', 'unidades não venderam')}${oQue || ' nada'} ${quando}, de ${unidades.length}.` : `Todas as ${unidades.length} unidades já venderam${oQue} ${quando}.`,
                emoji: '🚨', titulo: `SEM VENDA${oQue.toUpperCase()} – ${tituloPeriodo(periodo, ctx.agora)}`,
                blocos: sem.length ? [bloco('🏢', '', sem.map(u => linha('🔴', u)))] : [],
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
            if (!cobrados.length) return { texto: `Não achei ${setorPedido ? setorPedido.rotulo : 'Recepção nem Saver'} com cadastro ativo na Equipe ${onde}.` };
            return {
                texto: zerados.length ? `${plural(zerados.length, 'pessoa não vendeu', 'pessoas não venderam')} ${oQue} ${quando}${em}.` : `Todo mundo já vendeu ${quando}${em}.`,
                emoji: '🚨', titulo: titulo(zerados.length ? `Sem venda${doQue}` : 'Todo mundo vendeu'),
                blocos: zerados.length ? [bloco('👤', '', zerados.map(c => linha('🔴', `${curtos.get(c.nome) || c.nome} · ${setorDaPessoa(c).rotulo}${unidades.length > 1 ? ` · ${nomeUnidade(c.unidade)}` : ''}`)))] : [],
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
            emoji: '🚨', titulo: titulo(pessoa ? nomePessoa : `Vendas${doQue}`),
            texto: pessoa ? `${nomePessoa} não vendeu ${medida.tipo === 'tudo' ? 'nada' : `nenhum ${medida.rotulo[0]}`} ${quando}${escopo.pessoaDeFora ? ` ${onde}` : ''}.` : `Nenhuma venda${medida.tipo === 'tudo' ? '' : ` de ${medida.rotulo[0]}`}${setorPedido ? ` do setor ${setorPedido.rotulo}` : ''} ${quando}${em}.`,
            considerei,
        });

        // ---- Produtividade (a do Dashboard: 100% − Fit ÷ planos base) ----
        if (p.tem(/\bprodutividade\b/)) {
            const c = contarPlanosDoCard(vendas, ctx.planos, ctx.produtos);
            if (!c.total) return { ...nadaVendido(), texto: `Sem plano vendido ${quando}${em}, não dá para calcular a produtividade.` };
            const perc = Math.max(100 - (c.grupos.FIT.total / c.total) * 100, 0);
            return {
                texto: `A produtividade${pessoa ? ` de ${nomePessoa}` : ''} ${quando}${em} é de ${perc.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%.`,
                emoji: '📈', titulo: titulo(`Produtividade${pessoa ? ` de ${nomePessoa}` : ''}`),
                blocos: [bloco('📋', '', [linha('📋', 'Planos', c.total), linha('🟣', 'Fit (não entra)', c.grupos.FIT.total)])],
                considerei, detalhe: detalheDasVendas(c.contados, 'Produtividade = 100% menos a parte dos planos que é Fit (com ou sem Nutri).', quem),
            };
        }
        if (!total) return nadaVendido();

        const verItens = p.tem(/\b(qual|quais|que) (?:e |foi |foram |sao |era )?(?:o |a |os |as )?(planos?|produtos?|servicos?|item|itens|sabor(?:es)?|complementos?|suplementos?)\b|\b(planos?|produtos?|servicos?|itens?|complementos?|sabor(?:es)?) (?:que )?(?:mais|menos)\b|\bo que (?:mais |menos )?(?:vend\w+|sai\w*)\b|\b(mais|menos) vendid[oa]s?\b|\bpor (item|sabor|produto|plano)\b/) && !p.tem(/\bquem\b|\bvendedor\w*\b|\bconsultor\w*\b/);
        const verUnidades = p.tem(/\b(qual|quais|que|por|cada|ranking d[ea]s?) (?:e |foi )?(?:a |as )?(unidades?|academias?)\b/);
        const verPessoas = !pessoa && p.tem(/\b(quem|ranking|campeao|campea|vendedor(?:a|es)?|consultor(?:a|es)?|por pessoa|cada (?:pessoa|um|uma)|top)\b/);
        // Ranking com medalhas. A comissão fica só na tela ("extra"): nunca vai para a mensagem copiada
        const ranking = (emoji, nome, grupos, zerados = []) => {
            const marcas = menos ? grupos.map(() => '▫️') : medalhas(grupos.map(g => g.qtd));
            const maior = Math.max(...grupos.map(g => g.qtd), 1);
            return bloco(emoji, nome, [
                ...grupos.map((g, i) => linha(marcas[i], g.nome, g.qtd.toLocaleString('pt-BR'), { barra: g.qtd / maior, extra: verComissao ? `comissão ${dinheiro(comissaoDe(g.lista))}` : undefined })),
                ...zerados.map(n => linha('🔴', n, 0, { barra: 0 })),
            ]);
        };
        const empate = (l) => l.filter(g => g.qtd === l[0].qtd);

        // Dia que mais (ou menos) vendeu: só entre os dias que tiveram venda
        if (p.tem(/\b(qual|que|em que|quais|melhor|pior|por|cada) (?:foi |e )?(?:o |os )?(?:melhor |pior )?dias?\b/)) {
            const grupos = ordenar(agrupar(contados, v => { const d = diaDaVenda(v); return { chave: d, nome: `${ddmm(d)} (${DIAS[deIso(d).getDay()]})` }; }));
            return { texto: `${empate(grupos).length > 1 ? 'Empate. ' : ''}O dia que ${menos ? 'menos' : 'mais'} vendeu ${quando}${pessoa ? ` com ${nomePessoa}` : em} foi ${empate(grupos).slice(0, 3).map(g => g.nome).join(' e ')}, com ${rotulo(grupos[0].qtd)}.`, emoji: '📅', titulo: titulo(`Dias que ${menos ? 'menos' : 'mais'} venderam${doQue}`), blocos: [ranking('📅', '', grupos)], considerei: [...considerei, 'só dias com venda'], detalhe };
        }
        if (verUnidades) {
            if (unidades.length < 2) return { texto: `Só estou vendo ${nomeUnidade(unidades[0])}. ${ctx.unidadesPermitidas.length > 1 ? 'Para comparar, coloque o seletor do topo em "Todas".' : ''}`.trim() };
            const grupos = ordenar(agrupar(contados, v => ({ chave: nomeUnidade(v.unidade), nome: nomeUnidade(v.unidade) })));
            const semVenda = unidades.filter(u => !grupos.some(g => g.chave === nomeUnidade(u)));
            return {
                texto: menos && semVenda.length ? `${semVenda.map(nomeUnidade).join(', ')}: nenhuma venda ${quando}.` : `${empate(grupos).map(g => g.nome).join(' e ')} ${empate(grupos).length > 1 ? 'venderam' : 'vendeu'} ${menos ? 'menos' : 'mais'} ${quando}: ${rotulo(grupos[0].qtd)}.`,
                emoji: '🏆', titulo: titulo(`Ranking das unidades${doQue}`), blocos: [ranking('🏢', '', grupos, semVenda.map(nomeUnidade))], considerei, detalhe,
                avisos: semVenda.length ? [`Sem venda ${quando}: ${semVenda.map(nomeUnidade).join(', ')}.`] : [],
            };
        }
        if (verItens) {
            const grupos = ordenar(agrupar(contados, v => { const n = String(v.produto || '').trim().toUpperCase(); return { chave: n, nome: n }; }));
            return { texto: `${primeiraMaiuscula(menos ? 'o que menos saiu' : 'o que mais saiu')} ${quando}${pessoa ? ` com ${nomePessoa}` : em}: ${empate(grupos).slice(0, 3).map(g => g.nome).join(' e ')}, com ${grupos[0].qtd}.`, emoji: '🔥', titulo: titulo(`${menos ? 'O que menos saiu' : 'O que mais saiu'}${pessoa ? ` com ${nomePessoa}` : ''}`), blocos: [ranking('📦', '', grupos)], considerei, detalhe };
        }
        if (verPessoas) {
            const grupos = ordenar(agrupar(contados, quem));
            const lideres = empate(grupos);
            return {
                texto: grupos.length === 1 ? `Só ${grupos[0].nome} vendeu ${quando}${em}: ${rotulo(grupos[0].qtd)}.`
                    : `${lideres.map(g => g.nome).slice(0, 4).join(' e ')} ${lideres.length > 1 ? 'estão empatados: venderam' : 'vendeu'} ${menos ? 'menos' : 'mais'} ${quando}${em}: ${rotulo(grupos[0].qtd)}${lideres.length > 1 ? ' cada' : ''}.`,
                emoji: '🏆', titulo: titulo(`Ranking de vendas${doQue}`), blocos: [ranking('👤', '', grupos)], considerei: [...considerei, menos && 'só quem vendeu pelo menos 1'].filter(Boolean), detalhe,
                // Quem está na frente: "e quanto ela vendeu ontem?" é desta pessoa (memoria.js)
                citados: lideres.map(g => ctx.pessoas.find(c => `id:${c.id ?? c.nome}` === g.chave)).filter(Boolean),
            };
        }

        // ---- Quanto vendeu ----
        const blocos = [];
        const avisos = [];
        // Várias unidades: uma linha por unidade, com os grupos de plano (pedido do dono, 14/12/2026)
        const porUnidadeBloco = (totalDe, subDe) => {
            const linhas = unidades.map(u => ({ nome: nomeUnidade(u), qtd: totalDe(u), sub: subDe?.(u) || undefined }))
                .filter(x => x.qtd || !(ctx.unidadesDesativadas || []).some(d => mesmaUnidade(d, x.nome)))
                .sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome, 'pt-BR'));
            const maior = Math.max(...linhas.map(x => x.qtd), 1);
            const marcas = medalhas(linhas.map(x => x.qtd));
            return bloco('🏢', 'POR UNIDADE', linhas.map((x, i) => linha(x.qtd ? marcas[i] : '🔴', x.nome, x.qtd.toLocaleString('pt-BR'), { barra: x.qtd / maior, sub: x.sub })));
        };
        const daUnidade = (lista, u) => lista.filter(x => mesmaUnidade(x.venda.unidade, u));
        const gruposDaUnidade = (u) => {
            const c = contarPlanosDoCard(vendas.filter(v => mesmaUnidade(v.unidade, u)), ctx.planos, ctx.produtos);
            const partes = [['🔵 Plus', 'PLUS'], ['🟣 Fit', 'FIT'], ['🩷 Personal', 'PERSONAL CLASS'], ['⚪ Outros', 'OUTROS PLANOS']]
                .filter(([, g]) => c.grupos[g].total).map(([n, g]) => `${n} ${c.grupos[g].total}`);
            if (c.nutri.total) partes.push(`🥗 Nutri ${c.nutri.total}`);
            return partes.join(' · ');
        };
        const separar = unidades.length > 1 && !pessoa;
        let nutriPorUnidade = null;
        const porItem = () => agrupar(contados, v => { const n = String(v.produto || '').trim().toUpperCase(); return { chave: n, nome: n }; });
        if (medida.tipo === 'tudo' || medida.tipo === 'plano') {
            const c = contarPlanosDoCard(medida.tipo === 'tudo' ? vendas : contados.map(x => x.venda), ctx.planos, ctx.produtos);
            const linhas = medida.tipo === 'tudo' || categoria === 'planos'
                ? [['🔵', 'Plus', 'PLUS'], ['🟣', 'Fit', 'FIT'], ['🩷', 'Personal Class', 'PERSONAL CLASS'], ['⚪', 'Outros', 'OUTROS PLANOS']].filter(([, , g]) => c.grupos[g].total).map(([m, n, g]) => linha(m, n, c.grupos[g].total, { barra: c.grupos[g].total / c.total }))
                : Object.entries(c.grupos[item.base].detalhes).sort((a, b) => b[1] - a[1]).map(([n, q]) => linha('🔵', n, q, { barra: q / total }));
            if (c.nutri.total && !item?.nutri) linhas.push(linha('🥗', 'Nutri (adicional)', c.nutri.total));
            if (linhas.length) blocos.push(bloco('📋', 'PLANOS', linhas, `total ${c.total}`));
        }
        if (medida.tipo === 'tudo') {
            const prod = medidaDaPergunta({ categoria: 'produtos' }, ctx).contar(vendas);
            const serv = medidaDaPergunta({ categoria: 'servicos' }, ctx).contar(vendas);
            const naMeta = validasNaMeta(prod, doses);
            blocos.push(bloco('🛍️', 'PRODUTOS E SERVIÇOS', [
                linha('📦', 'Produtos', somaQtd(prod), naMeta < somaQtd(prod) ? { sub: `${naMeta === 1 ? '1 conta' : `${naMeta} contam`} para a meta` } : {}),
                linha('🛠️', 'Serviços', somaQtd(serv)),
            ]));
        }
        if (medida.tipo === 'produto' || medida.tipo === 'dose' || medida.tipo === 'item') {
            const grupos = porItem();
            if (grupos.length > 1) blocos.push(bloco('📦', '', grupos.map(g => linha('📦', g.nome, g.qtd, { barra: g.qtd / grupos[0].qtd }))));
            const naMeta = validasNaMeta(contados, doses);
            if (naMeta < total) avisos.push(`Para a meta ${naMeta === 1 ? 'conta' : 'contam'} ${naMeta}: cada unidade tem até 10 doses únicas (Whey e Energy) por mês. A comissão é paga normalmente.`);
        }
        let texto = `${sujeito ? `${sujeito} ` : ''}${rotulo(total)}${sujeito ? '' : medida.tipo === 'tudo' ? ' no total' : ''} ${quando}${em}.`;
        // Nutri do MÊS da unidade = vendas do sistema + o que o Tecace tem a mais (regra 25). Por pessoa ou por dia, só as vendas.
        if (medida.tipo === 'nutri' && periodo.tipo === 'mes' && !pessoa && !setorPedido) {
            const mapa = tecaceVigentePorUnidade((await ctx.ler.movimento({ inicio: periodo.inicio, fim: periodo.fim })).filter(l => l.data >= periodo.inicio && l.data <= periodo.fim));
            const soma = unidades.map(u => nutriDaUnidade(mapa, nomeUnidade(u), somaQtd(contados.filter(x => mesmaUnidade(x.venda.unidade, u)))));
            const adicional = soma.reduce((s, x) => s + x.adicional, 0);
            nutriPorUnidade = new Map(unidades.map((u, i) => [u, soma[i].total]));
            if (adicional) {
                texto = `São ${(total + adicional).toLocaleString('pt-BR')} Nutri ${quando}${em}.`;
                blocos.push(bloco('🥗', '', [linha('🧾', 'Vendidos no sistema', total), linha('➕', 'A mais no Tecace (renovações)', adicional)]));
            }
            if (soma.some(x => x.divergencia)) avisos.push('Em alguma unidade o Tecace está menor que as vendas: vale conferir o Nutri digitado na Movimentação.');
        }
        if (separar) {
            if (medida.tipo === 'tudo') {
                const tipos = ['planos', 'produtos', 'servicos'].map(categoria => medidaDaPergunta({ categoria }, ctx).contar(vendas));
                blocos.unshift(porUnidadeBloco(u => somaQtd(daUnidade(contados, u)), u => {
                    const [pl, pr, se] = tipos.map(t => somaQtd(daUnidade(t, u)));
                    return pl + pr + se ? `📋 Planos ${pl} · 📦 Produtos ${pr} · 🛠️ Serviços ${se}` : '';
                }));
            } else {
                blocos.unshift(porUnidadeBloco(u => nutriPorUnidade?.get(u) ?? somaQtd(daUnidade(contados, u)), medida.tipo === 'plano' && !item ? gruposDaUnidade : null));
            }
        }
        if (verComissao) blocos.push(bloco('💰', '', [linha('💰', 'Comissão dessas vendas', dinheiro(comissaoDe(contados)), { soTela: true })]));
        const nome = pessoa ? nomePessoa : setorPedido ? `Vendas ${setorPedido.rotulo}` : `Vendas${doQue}`;
        return { emoji: '📊', titulo: titulo(nome), texto, blocos, considerei, avisos, detalhe };
    },
};
