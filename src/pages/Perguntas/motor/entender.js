// ==========================================
// ABA PERGUNTAS — entende a frase: período, unidade, pessoa, setor e item do catálogo
// REGRA DE OURO (decisão do dono): nunca chutar. Palavra que sobrou e que o motor não conhece = a pergunta NÃO é
// respondida ("não achei ..."), em vez de responder com o total de todo mundo. Nome repetido = pergunta qual é.
// ==========================================
import { limpar, palavras, parecida, distanciaAteUm, formasNoSingular } from './texto.js';
import { lerPeriodos } from './periodos.js';
import { PALAVRA_DE_ASSUNTO } from '../assuntos/palavras.js';

// Trocas comuns do ditado por voz (só palavra inteira). O dicionário do Admin vem por cima, no ensino.js.
const DITADO = [
    ['uei|uey|wey|wei|whei|uai protein|way protein', 'whey'], ['enerji|enerdi|enerd|energi|enegy|enerjy', 'energy'],
    ['fiti|fite|feet|fitt|fitness', 'fit'], ['pluis|plas|plusi|pluz|pluss', 'plus'], ['nutre|nutris|nutricionistas?|nutry|nutricao|neutrons?|neutri|neutro', 'nutri'],
    ['personals|personais|personau|personal trainers?', 'personal'], ['spining|espinin|espining|spinin|espini', 'spinning'],
    ['oiapoc|oiapoqui|oyapoque', 'oiapoque'], ['si ?1|santa ines um|santa ines i', 'santa ines 1'], ['si ?2|si ?02|santa ines dois|santa ines ii', 'santa ines 2'],
    ['black friday', 'blackfriday'], ['qtos', 'quantos'], ['qtas', 'quantas'], ['qto', 'quanto'], ['vc', 'voce'], ['cancelametos?|cansela\\w*', 'cancelamentos'],
].map(([de, para]) => [new RegExp(`(^|[^a-z0-9])(?:${de})(?![a-z0-9])`, 'g'), para]);
export const trocarDitado = (s) => DITADO.reduce((t, [de, para]) => t.replace(de, `$1${para}`), s);

// Palavras que não mudam o sentido da pergunta
const VAZIAS = new Set((`a o as os um uma uns umas e de da do das dos em no na nos nas num numa ao aos que qual quais quem quanto quanta quantos quantas alguma algum algumas alguns
 me mim pra pro para por favor ai la aqui ta tao esta estao estava foi foram fui e era eram ser sao tem tinha teve tiveram ter temos ha so ate agora ja ainda
 com sem como porfa favor apenas somente voce pode consegue dizer diz fala fale falar conta conte mostra mostre mostrar ver quero queria gostaria saber sabe preciso informa informar
 claude robo assistente sistema oi ola bom boa tarde noite obrigado obrigada por gentileza se tudo toda todo todas todos geral total totais soma somando numero numeros quantidade resumo resultado resultados valor
 ne entao tipo bem muito mais menos maior menor melhor pior primeiro primeira lugar dele isso esse essa esses essas este esta desse dessa deste desta nesse nessa neste nesta
 foi sido deu dei deram fez fizeram feito feitos feitas faz fazer fizemos tivemos rolou fechou fecharam fechado fechados beleza blz ok opa uai hein cara assim saiu sairam sai saem ficou ficaram fica vai vou vao vamos indo anda andam
 unidade unidades academia academias rede pratique loja nossa nosso nossas nossos minha meu minhas meus gente nos eu equipe time pessoal galera turma
 vendeu vendeo vendi vendemos venderam vende vendem vendendo vender venda vendas vendido vendida vendidos vendidas lancado lancada lancados lancadas lancamento lancamentos comprou compraram comprado comprados
 plano planos produto produtos fisico fisicos complemento complementos suplemento suplementos servico servicos avulso avulsos item itens sabor sabores dose doses unica unicas assinatura assinaturas contrato contratos novo novos nova novas
 ranking campeao campea top lista liste listar relacao cada vendedor vendedora vendedores consultor consultora consultores colaborador colaboradora colaboradores funcionario funcionaria funcionarios pessoa pessoas trainer
 produtividade adicional adicionais nao nenhum nenhuma ninguem nada zerado zerada zerados
 meta metas start mensal bater bateu batem bati batemos bateram batendo batida batidas falta faltam faltando faltou perto ritmo previsao projecao fechar fecha esperado
 faturamento faturou faturar faturamos faturado fatura entrou entraram entrada entradas dinheiro cancelamento cancelamentos cancelou cancelaram cancelado cancelados saida saidas saldo
 ativo ativos aluno alunos movimentacao movimento lancou lancaram lancar preencheu preencheram preenchido`).split(/\s+/).filter(Boolean));
// Palavras importantes que podem vir com uma letra errada ("cancelamentu", "produtus")
const CONSERTAVEIS = ['vendeu', 'venderam', 'vendas', 'planos', 'produtos', 'servicos', 'quantos', 'quantas', 'quanto', 'faturamento', 'cancelamentos', 'movimentacao', 'ranking', 'produtividade', 'unidade', 'unidades', 'ativos', 'entradas', 'doses'].filter(p => p.length >= 6);

const PREPOSICOES = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const SETORES = [
    ['RECEPCAO', 'Recepção', /^(recepcao|recepcionistas?|recepcoes)$/], ['SAVER', 'Saver', /^savers?$/],
    ['MUSCULACAO', 'Musculação', /^(musculacao|professor|professora|professores|professoras)$/], ['BEM_ESTAR', 'Bem-estar', /^bemestar$/], ['LIDER', 'Líder', /^(lider|lideres|lideranca)$/],
];

// ---------- ITENS DO CATÁLOGO ----------
const GRUPOS = { plus: 'PLUS', fit: 'FIT', personal: 'PERSONAL CLASS', class: 'PERSONAL CLASS', nutri: 'NUTRI' };
// Palavras do catálogo que sozinhas não apontam item nenhum (também são palavras comuns, setor ou unidade)
const FRACAS = new Set('melhor saude pratique saver neves bh pre 1 2 3'.split(' '));
// Sem "de", "da"...: "sabor de whey" não pode virar só o WHEY IOGURTE DE MORANGO
const tokensDoItem = (nome) => palavras(nome).filter(p => !['dose', 'unica', 'de', 'da', 'do', 'em', 'com', 'e', 'dias'].includes(p) && !/^\d+g$/.test(p));

export const prepararCatalogo = ({ planos = [], produtos = [], servicos = [] }) => {
    const nomes = [...new Set([...planos, ...produtos, ...servicos].map(i => String(i.nome || '').trim().toUpperCase()).filter(Boolean))];
    const itens = nomes.map(nome => ({ nome, tokens: new Set(tokensDoItem(nome)) }));
    return { itens, palavras: new Set(itens.flatMap(i => [...i.tokens]).concat(Object.keys(GRUPOS))) };
};

const palavraDoCatalogo = (t, catalogo, certa) => {
    const exata = formasNoSingular(t).find(f => catalogo.palavras.has(f));
    if (exata || certa || t.length < 6) return exata || null;
    return [...catalogo.palavras].find(p => p.length >= 6 && distanciaAteUm(t, p)) || null;
};

// Sequência de palavras do catálogo → filtro de item (ou null)
const filtroDoTrecho = (ts, catalogo) => {
    if (ts.every(t => GRUPOS[t])) {
        const grupos = [...new Set(ts.map(t => GRUPOS[t]))];
        const bases = grupos.filter(g => g !== 'NUTRI');
        if (bases.length > 1) return null;
        const nutri = grupos.includes('NUTRI');
        if (!bases.length) return { tipo: 'nutri', rotulo: 'Nutri' };
        const nome = { PLUS: 'Plus', FIT: 'Fit', 'PERSONAL CLASS': 'Personal Class' }[bases[0]];
        return { tipo: 'grupo', base: bases[0], nutri, rotulo: nutri ? `${nome} + Nutri` : nome };
    }
    const achados = catalogo.itens.filter(i => ts.every(t => i.tokens.has(t)));
    if (!achados.length) return null;
    return { tipo: 'itens', nomes: achados.map(i => i.nome), rotulo: achados.length === 1 ? achados[0].nome : ts.join(' ').toUpperCase(), palavras: ts };
};

const lerItens = (tokens, catalogo, ehNome) => {
    const achados = [];
    for (let i = 0; i < tokens.length; i++) {
        const trecho = [];
        for (let j = i; j < tokens.length; j++) {
            const t = tokens[j];
            if (t.usado) break;
            if (trecho.length && ['de', 'da', 'mais', 'com'].includes(t.p) && tokens[j + 1] && !tokens[j + 1].usado && palavraDoCatalogo(tokens[j + 1].p, catalogo, true)) continue;
            const p = palavraDoCatalogo(t.p, catalogo, ehNome(t.p));
            // Palavra fraca só COMEÇA um item quando a próxima também é do catálogo ("melhor idade", "pratique med")
            if (!p) break;
            trecho.push({ t, p, j });
        }
        // Do maior pedaço para o menor, até achar um item de verdade
        for (let n = trecho.length; n > 0; n--) {
            const parte = trecho.slice(0, n);
            const ts = parte.map(x => x.p);
            if (ts.every(p => FRACAS.has(p)) && !(n > 1 && filtroDoTrecho(ts, catalogo))) continue;
            const filtro = filtroDoTrecho(ts, catalogo);
            if (!filtro) continue;
            parte.forEach(x => { x.t.usado = 'item'; });
            achados.push({ ...filtro, trecho: parte.map(x => x.t.p).join(' ') });
            i = parte[parte.length - 1].j;
            break;
        }
    }
    return achados;
};

// ---------- UNIDADES ----------
const lerUnidades = (tokens, unidades) => {
    const achadas = [];
    const semNumero = (n) => n.replace(/ \d+$/, '');
    const formas = [];
    unidades.forEach(u => {
        const n = limpar(u);
        const base = semNumero(n);
        formas.push({ ps: palavras(n), unidades: [u] });
        if (base !== n) formas.push({ ps: palavras(base), unidades: unidades.filter(x => semNumero(limpar(x)) === base) });
        const ps = palavras(n);
        if (ps.length === 3 && !/\d/.test(ps[2])) formas.push({ ps: ps.slice(0, 2), unidades: [u] });
        if (ps.length === 2 && ps[0] === 'santo') formas.push({ ps: [ps[1]], unidades: [u] });
    });
    formas.sort((a, b) => b.ps.length - a.ps.length);
    for (let i = 0; i < tokens.length; i++) {
        // palavra comum ("saber") não vira unidade por parecença ("Serra"): só escrita igual
        const forma = formas.find(f => f.ps.every((p, k) => tokens[i + k] && !tokens[i + k].usado && (tokens[i + k].p === p || (!VAZIAS.has(tokens[i + k].p) && parecida(tokens[i + k].p, p)))));
        if (!forma || tokens[i - 1]?.p === 'prefeitura') continue; // PREFEITURA NEVES é plano, não a unidade Neves
        const trecho = forma.ps.map((_, k) => tokens[i + k].p).join(' ');
        forma.ps.forEach((_, k) => { tokens[i + k].usado = 'unidade'; });
        achadas.push({ unidades: forma.unidades, trecho });
        i += forma.ps.length - 1;
    }
    return achadas;
};

// ---------- PESSOAS ----------
export const prepararPessoas = (pessoas = []) => pessoas.map(p => ({ ...p, tokens: palavras(p.nome).filter(t => !PREPOSICOES.has(t)) })).filter(p => p.tokens.length);

const lerPessoas = (tokens, pessoas, conhecida, soCompostas) => {
    const achadas = [];
    for (let i = 0; i < tokens.length; i++) {
        if (tokens[i].usado) continue;
        const seguidas = [];
        for (let j = i; j < tokens.length && !tokens[j].usado; j++) {
            if (seguidas.length && PREPOSICOES.has(tokens[j].p)) { if (tokens[j].p === 'e') break; continue; }
            if (PREPOSICOES.has(tokens[j].p)) break;
            seguidas.push({ t: tokens[j], j });
        }
        if (!seguidas.length) continue;
        const primeiro = seguidas[0].t.p;
        if (conhecida(primeiro) && !(seguidas.length > 1)) continue;
        // 1º nome igual; depois escrito parecido; depois sobrenome igual
        const niveis = [
            pessoas.filter(p => p.tokens[0] === primeiro),
            conhecida(primeiro) ? [] : pessoas.filter(p => parecida(primeiro, p.tokens[0])),
            conhecida(primeiro) || soCompostas ? [] : pessoas.filter(p => p.tokens.slice(1).includes(primeiro)),
        ];
        const nivel = niveis.findIndex(n => n.length);
        if (nivel < 0) continue;
        let candidatos = niveis[nivel];
        let usados = 1;
        for (let k = 1; k < seguidas.length; k++) {
            const p = seguidas[k].t.p;
            const filtrados = candidatos.filter(c => c.tokens.slice(1).some(t => t === p || (!conhecida(p) && parecida(p, t))));
            if (!filtrados.length) break;
            candidatos = filtrados; usados = k + 1;
        }
        if (soCompostas && usados < 2) continue;
        if (usados === 1 && conhecida(primeiro)) continue;
        seguidas.slice(0, usados).forEach(x => { x.t.usado = 'pessoa'; });
        achadas.push({ candidatos, trecho: seguidas.slice(0, usados).map(x => x.t.p).join(' '), parecido: nivel === 1 });
        i = seguidas[usados - 1].j;
    }
    return achadas;
};

// Frase → peças. ctx = { agora, unidadesTodas, pessoas (preparadas), catalogo (preparado) }
export const entender = (textoOriginal, ctx) => {
    const original = String(textoOriginal ?? '');
    const ditado = trocarDitado(limpar(original.replace(/mar[çÇ]o/gi, 'mesmarco')).replace(/bem[ -]estar/g, 'bemestar'));
    const { periodos, resto } = lerPeriodos(ditado, ctx.agora, { nomeMarco: ctx.pessoas.some(p => p.tokens[0] === 'marco') });
    const tokens = resto.split(/[^a-z0-9|]+/).filter(Boolean).map(p => ({ p, usado: p === '|' ? 'periodo' : null }));

    const nomes = new Set(ctx.pessoas.flatMap(p => p.tokens));
    const conhecida = (p) => VAZIAS.has(p) || SETORES.some(([, , r]) => r.test(p));
    tokens.forEach(t => {
        if (t.usado || conhecida(t.p) || nomes.has(t.p) || palavraDoCatalogo(t.p, ctx.catalogo, true)) return;
        const certa = t.p.length >= 6 && CONSERTAVEIS.find(c => distanciaAteUm(t.p, c));
        if (certa) t.p = certa;
    });

    // "dias" sozinho nunca é o sobrenome Dias; "pago" e "contato" também não são nome de ninguém
    const naoEhNome = (p) => conhecida(p) || /^dias?$/.test(p) || PALAVRA_DE_ASSUNTO.test(p);
    const compostas = lerPessoas(tokens, ctx.pessoas, naoEhNome, true); // "Ana Prado" é pessoa, não a unidade Prado
    const unidades = lerUnidades(tokens, ctx.unidadesTodas);
    const itens = lerItens(tokens, ctx.catalogo, (p) => nomes.has(p));
    const setores = [];
    tokens.forEach(t => { const s = !t.usado && SETORES.find(([, , r]) => r.test(t.p)); if (s) { t.usado = 'setor'; if (!setores.some(x => x.chave === s[0])) setores.push({ chave: s[0], rotulo: s[1] }); } });
    const pessoas = [...compostas, ...lerPessoas(tokens, ctx.pessoas, naoEhNome, false)];
    // Número solto só vale em "top 5" / "os 3 que mais venderam"; fora disso a pergunta tem algo que eu não entendi
    tokens.forEach((t, i) => { if (!t.usado && /^\d+$/.test(t.p) && (tokens[i - 1]?.p === 'top' || /^(que|mais|melhores|primeiros|maiores)$/.test(tokens[i + 1]?.p || ''))) t.usado = 'numero'; });
    // "dia" só vale em "qual dia vendeu mais"; "quantos dias..." eu não sei responder
    tokens.forEach((t, i) => { if (!t.usado && /^dias?$/.test(t.p) && tokens.slice(Math.max(0, i - 3), i).some(x => /^(qual|quais|que|por|cada|melhor|pior)$/.test(x.p))) t.usado = 'dia'; });
    const sobraram = tokens.filter(t => !t.usado && !conhecida(t.p) && (t.p.length > 1 || /\d/.test(t.p))).map(t => t.p);

    const texto = tokens.map(t => t.p).join(' ').replace(/ \| /g, ' ');
    const limpoTodo = limpar(original);
    return {
        original, limpo: limpoTodo, ditado: ditado.replace(/mesmarco/g, 'marco').replace(/bemestar/g, 'bem-estar'), texto, periodos, unidades, itens, setores, pessoas, sobraram,
        tem: (r) => r.test(texto),
        // "eu" = a própria pessoa ("quanto eu vendi"), não "eu quero saber"
        eu: /\beu\b(?! (quero|queria|gostaria|preciso|posso|vou|sei))|\bvendi\b|\b(minhas? vendas?|meus? (planos|produtos|servicos|itens))\b/.test(texto),
        pronome: (limpoTodo.match(/\b(ele|ela|eles|elas|dele|dela|deles|delas)\b/) || [])[0] || null,
    };
};

// O trecho como a pessoa escreveu, com acento ("reavaliacoes" → "reavaliações")
export const comoEscreveu = (trecho, original) => {
    const alvo = palavras(trecho);
    const ps = String(original).split(/\s+/).map(x => x.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''));
    for (let i = 0; i + alvo.length <= ps.length; i++) if (alvo.every((a, k) => limpar(ps[i + k]) === a)) return ps.slice(i, i + alvo.length).join(' ');
    return trecho;
};

// A mesma frase com as peças trocadas por marcas, para o "ensinar com lacuna" (ensino.js)
export const pecasDaFrase = (p) => [
    ...p.periodos.map(x => ['periodo', x.trecho]), ...p.unidades.map(x => ['unidade', x.trecho]),
    ...p.pessoas.map(x => ['pessoa', x.trecho]), ...p.itens.map(x => ['item', x.trecho]),
];
