// ==========================================
// ABA PERGUNTAS — contas que os assuntos dividem. NADA é recalculado aqui: tudo usa as funções das telas
// (contarPlanosDoCard, getCategoriaItem, aplicarLimiteDoses, vendaNoPeriodo, familiaDoProduto).
// ==========================================
import { contarPlanosDoCard, getCategoriaItem } from '../../AnaliseVendas/utils.js';
import { aplicarLimiteDoses, qtdValidaProduto, ehDoseUnica } from '../../AnaliseVendas/limiteDoses.js';
import { familiaDoProduto } from '../../AnaliseVendas/familiasProdutos.js';
import { vendaNoPeriodo } from '../../AnaliseVendas/filtroVendasPeriodo.js';
import { diaDaVenda } from '../../AnaliseVendas/painel/calculosPainel.js';
import { criarPessoaDaVenda, AMBIGUO } from '../../FechamentoCaixa/pessoaDaVenda.js';
import { criarLocalizadorDeSetor } from '../../FechamentoCaixa/setorDaVenda.js';
import { montarNomesCurtos } from '../../Lancamentos/seletores/setoresEquipe.js';
import { limpar, normalizarNome } from '../motor/texto.js';

export const INICIO_VENDAS = '2026-07-01'; // antes disto o sistema não tem venda lançada
export const quantidade = (v) => parseInt(v.quantidade) || 1;
export const valorDe = (v) => Number(v.comissao ?? v.valor) || 0;
export const mesmaUnidade = (a, b) => limpar(a) === limpar(b);
export const nomeUnidade = (u) => String(u || '').trim().toUpperCase();

// "Quem não vendeu?" (e "sem venda", "ninguém vendeu"...) e o pedido claro por PESSOAS
export const perguntaQuemNaoVendeu = (p) => p.tem(/\b(nao (vendeu|venderam|vendi|fez|fizeram|lancou|lancaram)|sem vend\w*|zerad\w+|ninguem vendeu|nenhuma? vend\w*)\b/);
export const querPessoas = (p) => p.tem(/\b(pessoas?|vendedor\w*|consultor\w*|colaborador\w*|funcionari\w*|equipe|time|galera|turma)\b/);

// Período entendido → o filtro de data do Dashboard
export const filtroDoPeriodo = (p) => {
    if (p.tipo === 'mes') return { tipoFiltro: 'mes', filtroMes: p.mes, filtroAno: p.ano };
    if (p.tipo === 'dia') return { tipoFiltro: 'dia', diaEspecifico: p.inicio };
    return { tipoFiltro: 'periodo', dataInicio: p.inicio, dataFim: p.fim };
};

// Vendas do período + doses que contam (o limite de 10 é do MÊS: por isso lê o mês inteiro, sem filtro)
export const lerVendasDoPeriodo = async (ctx, unidades, periodo) => {
    const inicioMes = `${periodo.inicio.slice(0, 7)}-01`;
    const [a, m] = periodo.fim.split('-').map(Number);
    const fimMes = `${periodo.fim.slice(0, 7)}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`;
    const todas = (await ctx.ler.vendas({ inicio: inicioMes, fim: fimMes, unidades })).filter(v => unidades.some(u => mesmaUnidade(u, v.unidade)));
    const filtro = filtroDoPeriodo(periodo);
    return { vendas: todas.filter(v => vendaNoPeriodo(v, filtro)), doses: aplicarLimiteDoses(todas, ctx.planos, ctx.produtos) };
};

// Quem vendeu: pelo CPF guardado na venda e, sem ele, pelo nome EXATO (a mesma regra da aba Comissões)
export const criarQuemVendeu = (equipe = []) => {
    const achar = criarPessoaDaVenda(equipe);
    const setor = criarLocalizadorDeSetor(equipe);
    const curtos = montarNomesCurtos(equipe);
    const quem = (v) => {
        const c = achar(v);
        if (c && c !== AMBIGUO) return { chave: `id:${c.id ?? c.nome}`, nome: curtos.get(c.nome) || c.nome, completo: c.nome };
        const nome = String(v.vendedor || 'SEM VENDEDOR').trim().toUpperCase();
        return { chave: `nome:${normalizarNome(nome)}`, nome, completo: nome };
    };
    return { quem, setor, curtos };
};

// ---------- CONTAR ----------
// O que a pergunta quer contar → { rotulo: [um, varios], contar(vendas) → [{ venda, qtd }], entra(venda) }
export const medidaDaPergunta = ({ item, categoria }, ctx) => {
    const cat = (v) => getCategoriaItem(v.produto, ctx.planos, ctx.produtos);
    const contagem = (vs) => contarPlanosDoCard(vs, ctx.planos, ctx.produtos);
    if (item?.tipo === 'nutri') return { tipo: 'nutri', rotulo: ['Nutri', 'Nutri'], contar: vs => contagem(vs).nutri.contados, regra: 'Nutri é adicional, não plano: entra o Nutri dos combos (ex.: PLUS + NUTRI) e o Nutri vendido sozinho.' };
    if (item?.tipo === 'grupo') {
        return {
            tipo: 'plano', rotulo: [item.rotulo, item.rotulo],
            contar: vs => contagem(vs).contados.filter(c => c.base === item.base && (!item.nutri || c.nutri)),
            regra: item.nutri ? `Só os combos ${item.rotulo}.` : `Todo plano do grupo ${item.rotulo}, com ou sem Nutri. O mesmo plano repetido no mesmo dia para o mesmo aluno conta 1.`,
        };
    }
    if (item?.tipo === 'itens') {
        // "whey" e "energy" seguem a família da tela Produtos / Complementos
        const familia = item.palavras?.length === 1 && item.nomes.map(familiaDoProduto).find(f => f && limpar(f.familia.nome) === item.palavras[0])?.familia;
        const nomes = new Set(familia ? item.nomes.filter(n => familiaDoProduto(n)?.familia === familia) : item.nomes);
        const ehDele = (v) => nomes.has(String(v.produto || '').trim().toUpperCase());
        const lista = [...nomes];
        return {
            tipo: 'item', nomes: lista, rotulo: [familia ? familia.nome : item.rotulo, familia ? familia.nome : item.rotulo],
            contar: vs => {
                const dele = vs.filter(ehDele);
                // Plano usa a contagem do card (repetido no mesmo dia conta 1); produto e serviço somam a quantidade
                const c = contagem(dele);
                const planos = new Map([...c.contados, ...c.nutri.contados].map(x => [x.venda, x.qtd]));
                return dele.map(v => ({ venda: v, qtd: cat(v) === 'PLANO' ? (planos.get(v) || 0) : quantidade(v) })).filter(x => x.qtd > 0);
            },
            regra: lista.length > 1 ? `Somei: ${lista.join(', ')}.` : '',
        };
    }
    const somaCategoria = (chave) => vs => vs.filter(v => cat(v) === chave).map(v => ({ venda: v, qtd: quantidade(v) }));
    if (categoria === 'planos') return { tipo: 'plano', rotulo: ['plano', 'planos'], contar: vs => contagem(vs).contados, regra: 'Nutri é adicional e não entra como plano. O mesmo plano repetido no mesmo dia para o mesmo aluno conta 1, igual ao Dashboard.' };
    if (categoria === 'produtos') return { tipo: 'produto', rotulo: ['produto', 'produtos'], contar: somaCategoria('PRODUTO'), regra: 'Soma da quantidade de cada venda de produto.' };
    if (categoria === 'servicos') return { tipo: 'servico', rotulo: ['serviço', 'serviços'], contar: somaCategoria('SERVICO'), regra: 'Soma da quantidade de cada venda de serviço (a reavaliação é serviço).' };
    if (categoria === 'doses') return { tipo: 'dose', rotulo: ['dose única', 'doses únicas'], contar: vs => vs.filter(v => cat(v) === 'PRODUTO' && ehDoseUnica(v.produto)).map(v => ({ venda: v, qtd: quantidade(v) })), regra: 'Whey e Energy em dose única, qualquer sabor.' };
    return { tipo: 'tudo', rotulo: ['item', 'itens'], contar: vs => vs.map(v => ({ venda: v, qtd: quantidade(v) })), regra: 'Soma da quantidade de todas as vendas: planos, produtos e serviços.' };
};

export const somaQtd = (lista) => lista.reduce((s, x) => s + x.qtd, 0);
// Comissão de uma lista contada, sem repetir venda
export const comissaoDe = (lista) => [...new Set(lista.map(x => x.venda))].reduce((s, v) => s + valorDe(v), 0);
export const validasNaMeta = (lista, doses) => lista.reduce((s, x) => s + qtdValidaProduto(x.venda, doses), 0);

export const agrupar = (lista, chaveDe) => {
    const mapa = new Map();
    lista.forEach(x => {
        const g = chaveDe(x.venda);
        const atual = mapa.get(g.chave) || { ...g, qtd: 0, lista: [] };
        atual.qtd += x.qtd; atual.lista.push(x);
        mapa.set(g.chave, atual);
    });
    return [...mapa.values()].sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome, 'pt-BR'));
};

// "Como cheguei nesse número" (ideia 9): as vendas somadas. O nome do aluno só existe aqui, na lista aberta
// (decisão do dono, 4-A): nunca vai para o texto da resposta nem para o caderno.
export const detalheDasVendas = (lista, regra, quem) => ({
    regra,
    total: somaQtd(lista),
    vendas: [...lista].sort((a, b) => diaDaVenda(b.venda).localeCompare(diaDaVenda(a.venda))).map(({ venda: v, qtd }) => ({
        id: v.id, dia: diaDaVenda(v), produto: v.produto || '', vendedor: quem(v).nome, unidade: v.unidade || '', aluno: v.nome_aluno || v.nome || '', qtd,
    })),
});
