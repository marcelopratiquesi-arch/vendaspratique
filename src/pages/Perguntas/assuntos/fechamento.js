// ASSUNTO: FECHAMENTO — o que falta conferir, a comissão do período e se o pagamento foi aprovado.
// As mesmas regras das telas: conferência = venda com "conferiu"; o prazo é a sexta-feira (cobrancaAuditoria.js);
// comissão a pagar = só venda CONFERIDA, agrupada pela pessoa (aba Comissões). Nunca chamar comissão de faturamento.
// A comissão nunca vai para a mensagem de WhatsApp (por isso essas respostas não têm o botão de copiar).
import { plural, dinheiro, normalizarNome } from '../motor/texto.js';
import { ddmm, iso, deIso } from '../motor/periodos.js';
import { bloco, item, medalhas, tituloPeriodo } from '../motor/cartao.js';
import { sextaDoPrazo } from '../../FechamentoCaixa/cobrancaAuditoria.js';
import { inicioCobrancaConferencia } from '../../Pendencias/pendencias.js';
import { pagamentoDe, pagamentosDeSetor, mesJaTerminou } from '../../FechamentoCaixa/regrasPagamento.js';
import { agrupar, criarQuemVendeu, detalheDasVendas, lerVendasDoPeriodo, mesmaUnidade, nomeUnidade, quantidade } from './comum.js';
import { DO_FECHAMENTO } from './palavras.js';

const valor = (v) => Number(v.valor) || 0;
const soma = (vs) => vs.reduce((s, v) => s + valor(v), 0);
const comoContados = (vs) => vs.map(v => ({ venda: v, qtd: quantidade(v) }));
const nomesMeses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeDoMesIso = (mes) => `${nomesMeses[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`;

const querPagamento = (p) => p.tem(/\b(aprovad\w+|aprovou|aprovar)\b/) || (p.tem(/\b(pagamentos?|pag[oa]s?|pagou)\b/) && !p.tem(/\bquanto\b/));
const querConferencia = (p) => p.tem(/\bconfer\w+/) && !p.tem(/\bcomiss\w+/) && !querPagamento(p);

const filtrarPessoaESetor = (vendas, p, pessoa, quem, setor) => {
    let lista = vendas;
    if (pessoa) lista = lista.filter(v => { const q = quem(v); return q.chave === `id:${pessoa.id ?? pessoa.nome}` || (pessoa.foraDaEquipe && normalizarNome(v.vendedor) === normalizarNome(pessoa.nome)); });
    if (p.setores[0]) lista = lista.filter(v => setor(v).chave === p.setores[0].chave);
    return lista;
};

// ---------- CONFERÊNCIA ----------
const conferencia = async (p, ctx, escopo) => {
    const { unidades, onde, pessoa } = escopo;
    const hoje = iso(ctx.agora);
    const { quem, setor, curtos } = criarQuemVendeu(ctx.equipe);
    const periodo = escopo.periodoDito ? escopo.periodo : { tipo: 'periodo', inicio: inicioCobrancaConferencia(ctx.agora), fim: hoje };
    const todas = (await ctx.ler.vendas({ inicio: periodo.inicio, fim: periodo.fim, unidades })).filter(v => unidades.some(u => mesmaUnidade(u, v.unidade)) && v.data >= periodo.inicio && v.data <= periodo.fim);
    const vendas = filtrarPessoaESetor(todas, p, pessoa, quem, setor);
    const faltam = vendas.filter(v => v.conferiu !== true);
    const atrasadas = faltam.filter(v => sextaDoPrazo(v.data) < hoje);
    const maisAntiga = [...faltam].sort((a, b) => a.data.localeCompare(b.data))[0]?.data || null;
    const desde = escopo.periodoDito ? periodo.frase : `desde ${ddmm(periodo.inicio)}`;
    const ultimaDe = (vs) => vs.filter(v => v.conferiu && v.conferido_em).sort((a, b) => String(b.conferido_em).localeCompare(String(a.conferido_em)))[0] || null;
    const quandoConferiu = (v) => (v ? `${ddmm(iso(new Date(v.conferido_em)))}${v.conferido_por ? ` por ${v.conferido_por}` : ''}` : 'nenhuma no período');
    const nome = pessoa ? (curtos.get(pessoa.nome) || pessoa.nome) : p.setores[0]?.rotulo || '';
    const varias = unidades.length > 1;
    const titulo = `CONFERÊNCIA${nome ? ` – ${nome.toUpperCase()}` : ''} – ${escopo.periodoDito ? tituloPeriodo(periodo, ctx.agora) : `DESDE ${ddmm(periodo.inicio)}`}${varias ? '' : ` – ${nomeUnidade(unidades[0])}`}`;
    const regra = `Conferência do Fechamento. O prazo é a sexta-feira da semana da venda (sábado a sexta)${escopo.periodoDito ? '' : ': olhei o mesmo período que a cobrança das Pendências'}.`;
    const em = pessoa ? '' : ` ${onde}`;

    let texto;
    if (!faltam.length) texto = vendas.length ? `Está tudo conferido${nome ? ` (${nome})` : ''} ${desde}${em}.` : `Não achei venda ${desde}${em}.`;
    else texto = `${plural(faltam.length, 'venda sem conferir', 'vendas sem conferir')}${nome ? ` (${nome})` : ''} ${desde}${em}: ${atrasadas.length ? `${plural(atrasadas.length, 'atrasada', 'atrasadas')} (já passou da sexta)` : 'nenhuma atrasada ainda'}. A mais antiga é de ${ddmm(maisAntiga)}.`;

    const resumo = (vs) => {
        const sem = vs.filter(v => v.conferiu !== true);
        const atr = sem.filter(v => sextaDoPrazo(v.data) < hoje);
        const antiga = [...sem].sort((a, b) => a.data.localeCompare(b.data))[0]?.data;
        return { sem, atr, antiga, ultima: ultimaDe(vs) };
    };
    let blocos = [];
    if (varias) {
        const porUnidade = unidades.map(u => ({ nome: nomeUnidade(u), ...resumo(vendas.filter(v => mesmaUnidade(v.unidade, u))) }))
            .sort((a, b) => b.atr.length - a.atr.length || b.sem.length - a.sem.length || a.nome.localeCompare(b.nome, 'pt-BR'));
        const linha = (marca, x) => item(marca, x.nome, `${x.sem.length} sem conferir`, {
            sub: [x.atr.length && `${plural(x.atr.length, 'atrasada', 'atrasadas')}`, `mais antiga ${ddmm(x.antiga)}`, `última conferência ${quandoConferiu(x.ultima)}`].filter(Boolean).join(' · '),
            extra: ctx.verComissao ? `${dinheiro(soma(x.sem))} em comissão` : undefined,
        });
        blocos = [
            bloco('🔴', 'ATRASADAS', porUnidade.filter(x => x.atr.length).map(x => linha('🔴', x))),
            bloco('🟡', 'NO PRAZO', porUnidade.filter(x => x.sem.length && !x.atr.length).map(x => linha('🟡', x))),
            bloco('✅', 'TUDO CONFERIDO', porUnidade.filter(x => !x.sem.length).map(x => item('✅', x.nome))),
        ].filter(b => b.itens.length);
    } else if (faltam.length) {
        const porPessoa = agrupar(comoContados(faltam), v => quem(v));
        blocos = [bloco('👤', 'QUEM VENDEU', porPessoa.slice(0, 20).map(g => {
            const vs = g.lista.map(x => x.venda);
            const atr = vs.filter(v => sextaDoPrazo(v.data) < hoje).length;
            return item(atr ? '🔴' : '🟡', g.nome, plural(vs.length, 'venda', 'vendas'), { sub: atr ? plural(atr, 'atrasada', 'atrasadas') : 'no prazo' });
        }), `total ${faltam.length}`), bloco('🕒', '', [item('✅', 'Última conferência', quandoConferiu(ultimaDe(vendas)))])];
    }
    return {
        texto, emoji: faltam.length ? '🧾' : '✅', titulo, blocos, periodoMostrado: !escopo.periodoDito, periodoDaTela: periodo,
        considerei: [p.setores[0] && `setor ${p.setores[0].rotulo}`].filter(Boolean),
        detalhe: { ...detalheDasVendas(comoContados(faltam), regra, quem) },
    };
};

// ---------- PAGAMENTO APROVADO? ----------
const pagamento = async (p, ctx, escopo) => {
    const { unidades, periodo } = escopo;
    let mes;
    if (escopo.periodoDito) {
        if (periodo.inicio.slice(0, 7) !== periodo.fim.slice(0, 7)) return { texto: 'O pagamento é aprovado por mês. Pergunte um mês só (ex.: "o pagamento de novembro foi aprovado?").' };
        mes = periodo.inicio.slice(0, 7);
    } else {
        const d = deIso(iso(ctx.agora));
        mes = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
    }
    const lista = await ctx.ler.pagamentos({ mes });
    const situacao = unidades.map(u => {
        const inteiro = pagamentoDe(u, mes, lista);
        const setores = pagamentosDeSetor(u, mes, lista);
        const quando = (x) => `${ddmm(iso(new Date(x.aprovado_em)))}${x.aprovado_por ? ` por ${x.aprovado_por}` : ''}`;
        if (inteiro) return { nome: nomeUnidade(u), marca: '✅', valor: `aprovado em ${quando(inteiro)}` };
        if (setores.length) return { nome: nomeUnidade(u), marca: '🟡', valor: `só ${setores.map(x => x.setor_nome || x.setor).join(', ')}`, sub: `último em ${quando(setores[0])}` };
        return { nome: nomeUnidade(u), marca: '🔴', valor: 'não aprovado' };
    });
    const aprovadas = situacao.filter(s => s.marca === '✅').length;
    const emAndamento = !mesJaTerminou(mes, ctx.agora);
    const um = situacao[0];
    return {
        texto: emAndamento ? `${nomeDoMesIso(mes)} ainda não terminou: o pagamento só pode ser aprovado depois que o mês fecha.`
            : unidades.length === 1 ? (um.marca === '✅' ? `Sim: o pagamento de ${nomeDoMesIso(mes)} de ${um.nome} foi ${um.valor}.` : um.marca === '🟡' ? `Só em parte: ${um.nome}, ${nomeDoMesIso(mes)}, aprovado ${um.valor}.` : `Não: o pagamento de ${nomeDoMesIso(mes)} de ${um.nome} ainda não foi aprovado.`)
                : `${aprovadas} de ${unidades.length} unidades com o pagamento de ${nomeDoMesIso(mes)} aprovado.`,
        emoji: '💳', titulo: `PAGAMENTO DAS COMISSÕES – ${nomeDoMesIso(mes).toUpperCase()}`,
        blocos: emAndamento ? [] : [bloco('🏢', '', situacao.map(s => item(s.marca, s.nome, s.valor, { sub: s.sub })))],
        periodoMostrado: true, periodoDaTela: periodo,
        detalhe: { regra: 'Aprovação feita em Fechamento, aba Comissões (Admin ou Mentor). Não é o comprovante do banco.', vendas: [] },
    };
};

// ---------- COMISSÃO ----------
const comissao = async (p, ctx, escopo) => {
    const { unidades, periodo, pessoa, onde } = escopo;
    const { quem, setor, curtos } = criarQuemVendeu(ctx.equipe);
    const { vendas: doPeriodo } = await lerVendasDoPeriodo(ctx, unidades, periodo);
    const vendas = filtrarPessoaESetor(doPeriodo, p, pessoa, quem, setor).filter(v => valor(v) > 0);
    const conferidas = vendas.filter(v => v.conferiu === true);
    const semConferir = vendas.filter(v => v.conferiu !== true);
    const nome = pessoa ? (curtos.get(pessoa.nome) || pessoa.nome) : p.setores[0]?.rotulo || '';
    const varias = unidades.length > 1;
    const quando = periodo.frase;
    const titulo = `COMISSÃO${nome ? ` – ${nome.toUpperCase()}` : ''} – ${tituloPeriodo(periodo, ctx.agora)}${varias ? '' : ` – ${nomeUnidade(unidades[0])}`}`;
    if (!vendas.length) return { texto: `Nenhuma venda com comissão${nome ? ` de ${nome}` : ''} ${quando} ${onde}.`, emoji: '💵', titulo, semZap: true };

    const texto = `${nome ? `${nome}: ` : ''}${dinheiro(soma(conferidas))} de comissão conferida ${quando}${pessoa ? '' : ` ${onde}`}.${semConferir.length ? ` Ainda há ${dinheiro(soma(semConferir))} sem conferir (${plural(semConferir.length, 'venda', 'vendas')}).` : ' Não tem nada sem conferir.'}`;
    const linhas = (grupos) => grupos.map(g => ({ ...g, conf: soma(g.vs.filter(v => v.conferiu === true)), sem: soma(g.vs.filter(v => v.conferiu !== true)) }))
        .sort((a, b) => b.conf - a.conf || b.sem - a.sem || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map((g, i, l) => item(medalhas(l.map(x => x.conf))[i], g.nome, dinheiro(g.conf), { sub: g.sem ? `+ ${dinheiro(g.sem)} sem conferir` : undefined, barra: g.conf / (l[0].conf || 1), soTela: true }));
    let blocos;
    if (varias && !pessoa) blocos = [bloco('🏢', 'POR UNIDADE', linhas(unidades.map(u => ({ nome: nomeUnidade(u), vs: vendas.filter(v => mesmaUnidade(v.unidade, u)) }))), `conferida ${dinheiro(soma(conferidas))}`)];
    else if (!pessoa) blocos = [bloco('👤', 'POR PESSOA', linhas(agrupar(comoContados(vendas), v => quem(v)).map(g => ({ nome: g.nome, vs: g.lista.map(x => x.venda) }))), `conferida ${dinheiro(soma(conferidas))}`)];
    else blocos = [bloco('💵', '', [item('✅', 'Conferida (entra no pagamento)', dinheiro(soma(conferidas)), { soTela: true }), item('🟡', 'Sem conferir', dinheiro(soma(semConferir)), { soTela: true })])];
    return {
        texto, emoji: '💵', titulo, blocos, semZap: true,
        avisos: ['A comissão não vai para mensagem de WhatsApp: para mandar o pagamento, use a aba Comissões do Fechamento.'],
        considerei: [p.setores[0] && `setor ${p.setores[0].rotulo}`].filter(Boolean),
        detalhe: detalheDasVendas(comoContados(conferidas), 'A pagar = comissão das vendas já conferidas, igual à aba Comissões do Fechamento.', quem),
    };
};

export const ASSUNTO_FECHAMENTO = {
    id: 'fechamento',
    nome: 'Fechamento',
    permitido: (ctx) => ctx.pode('004'),
    telaDaPermissao: 'Fechamento',
    palavras: DO_FECHAMENTO,
    porPessoa: true,
    semCategoria: true, // também não separa por plano, produto ou serviço
    aceitaSetor: () => true,
    semItem: 'O Fechamento aqui não separa',
    avisoDeFora: (pessoa, onde) => `${pessoa.nome} é da equipe de ${pessoa.unidade || 'outra unidade'}. Aqui entram só as vendas feitas ${onde}.`,
    prefixo: (antes) => (antes.tem(/\bconfer\w+/) ? 'conferência' : 'comissão'),
    perguntaDaPessoa: (quem, artigo, resto) => `quanto de comissão ${artigo ? `${artigo} ` : ''}${quem} tem ${resto}?`,
    serve: (p) => p.tem(/\b(comiss\w+|confer\w+|pagamentos?)\b/) || (p.tem(/\b(pagar|pag[oa]s?|receber)\b/) && !p.tem(/\b(meta|fatur)\w*/)),
    modelos: ['o que falta conferir?', 'quanto vai de comissão {periodo}?', 'quanto {pessoa} tem de comissão {periodo}?', 'o pagamento das comissões foi aprovado?'],
    grupo: { emoji: '🧾', nome: 'Fechamento' },
    exemplos: (ctx) => [
        ['🧾', 'O que falta conferir?'],
        ...(ctx.verComissao ? [['💵', 'Quanto vai de comissão este mês?']] : []),
    ],
    responder: async (p, ctx, escopo) => {
        if (querConferencia(p)) return conferencia(p, ctx, escopo);
        if (!ctx.verComissao) return { texto: 'Seu acesso não mostra as Comissões, então também não posso responder aqui.' };
        return querPagamento(p) ? pagamento(p, ctx, escopo) : comissao(p, ctx, escopo);
    },
};
