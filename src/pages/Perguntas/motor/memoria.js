// ==========================================
// ABA PERGUNTAS — memória da conversa (etapa 2, 14/12/2026; decisão do dono 3-A: esquece em 15 minutos)
// "Quantos planos a Fulana vendeu hoje?" → "e ontem?" → "e de Whey?" → "quanto ela vendeu no mês?"
// Como funciona: a pergunta curta é COMPLETADA com a anterior e vira uma pergunta inteira ("quantos planos a Fulana
// vendeu ontem?"). Quem responde é o mesmo motor de sempre, e é essa pergunta inteira que vai para o caderno.
// O que a pergunta nova diz, troca; o que ela não diz, vem da anterior. Pergunta completa começa assunto novo.
//
// memoria = { pergunta, escolhas: { pessoa?, unidade? }, pessoas: [{ id, nome }], quando }
// ==========================================
import { limpar, palavras } from './texto.js';
import { entender, comoEscreveu } from './entender.js';
import { ASSUNTOS } from '../assuntos/index.js';
import { SEM_FICHA, PEDE_DADO_PESSOAL } from '../assuntos/futuros.js';

export const MINUTOS_DE_MEMORIA = 15;
export const memoriaViva = (m, agora = Date.now()) => (m && agora - m.quando < MINUTOS_DE_MEMORIA * 60000 ? m : null);

// "e ontem?", "tá, e a Fulana?". O "É" com acento não é "E", e "e aí, ..." é só jeito de falar
const LIGACAO = /^\s*(?:(?:t[áa]|ok|certo|beleza|legal|entendi|sim|mas|agora)[\s,.!]+)*e\s+(?!(?:a[ií]|ent[ãa]o)(?:[\s,.!?]|$))/i;
export const comecaComE = (s) => LIGACAO.test(String(s));
// A frase já diz sozinha o que quer saber
const INTENCAO = /\b(quem|qual|quais|ranking|top|campeao|campea|por (?:unidade|pessoa|dia|item|sabor|produto|plano|vendedor\w*|consultor\w*)|cada|produtividade|metas?|falta\w*|comiss\w*|confer\w*|pagamentos?|pendenc\w*|atrasad\w*|relatorios?|crm|contat\w*|ligac\w*|whats\w*|bat(?:er|eu|em|i|emos|eram|endo|ida|idas)|fatur\w*|cancel\w*|saidas?|saldo|ativos?|entradas?|movimenta\w*|movimento|lanc\w*|vend\w*|compr(?:ou|aram)|sai|saiu|sairam|ninguem)\b/;
const LISTA_DE_PESSOAS = /\b(quem|qual|quais|ranking|top|campeao|campea|ninguem|por|cada|nao)\b/;
const TOTAL = /\b(no total|no geral|ao todo|geral|total|todo mundo|todas?|todos)\b/;
const CATEGORIA = /\b(planos?|assinaturas?|contratos?|produtos?|complementos?|suplementos?|servicos?|doses? unicas?|doses?)\b/g;
const SETOR = /\b(recepcao|recepcionistas?|recepcoes|savers?|musculacao|professor\w*|bem[ -]estar|lider(?:es|anca)?)\b/g;
const PULA = new Set(['de', 'da', 'do', 'das', 'dos', 'mais', 'com']);

// Troca um trecho (palavras inteiras, sem ligar para acento) por outro texto. null = o trecho não está na frase
export const trocar = (frase, trecho, novo) => {
    const alvo = palavras(trecho);
    const ps = [...frase.matchAll(/[\p{L}\d]+/gu)].map(m => ({ p: limpar(m[0]), de: m.index, ate: m.index + m[0].length }));
    for (let i = 0; alvo.length && i < ps.length; i++) {
        let j = i, k = 0;
        while (j < ps.length && k < alvo.length) {
            if (ps[j].p === alvo[k]) { k++; j++; } else if (k && PULA.has(ps[j].p)) j++; else break;
        }
        if (k === alvo.length) return frase.slice(0, ps[i].de) + novo + frase.slice(ps[j - 1].ate);
    }
    return null;
};
const arrumar = (s) => s.replace(/\s+/g, ' ').replace(/\s+([?!.,])/g, '$1').trim();
const acrescentar = (frase, resto) => (resto ? `${frase.replace(/[\s?!.,]+$/, '')} ${resto}?` : frase);
const tirar = (frase, trecho) => arrumar((trocar(frase, trecho, '§') ?? frase).replace(/(?:(?:\s+(?:e|ou)\s+|,\s*)(?:quant[oa]s?\s+)?|^|\s)(?:(?:da|do|de|das|dos|a|o|as|os|em|no|na|com)\s+)*§/i, ' '));
const juntar = (l) => l.join(' e ');

// "Lorrane Invento Teste" → "Lorrane Invento"
export const nomeCurto = (nome) => {
    const ps = String(nome).trim().split(/\s+/);
    const segundo = ps.slice(1).find(x => !PULA.has(limpar(x)) && limpar(x) !== 'e');
    return [ps[0], segundo].filter(Boolean).map(x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join(' ');
};

const achados = (p, r) => [...new Set([...p.ditado.matchAll(r)].map(m => m[0]))];
const fichaDe = (p) => ASSUNTOS.find(a => a.serve(p)) || null;
const assuntoDe = (p) => fichaDe(p)?.id || null;

// As peças de uma pergunta, escritas como a pessoa escreveu
const pecasDe = (p) => {
    const escrito = (t) => comoEscreveu(t, p.original);
    const categorias = achados(p, CATEGORIA).filter(c => !p.itens.some(i => i.trecho.includes(c)));
    return {
        periodos: p.periodos.map(x => escrito(x.trecho)), unidades: p.unidades.map(x => escrito(x.trecho)), pessoas: p.pessoas.map(x => escrito(x.trecho)),
        setores: p.setores.length ? achados(p, SETOR).map(escrito) : [], itens: p.itens.map(x => escrito(x.trecho)), categorias: categorias.map(escrito),
    };
};

// "o Marco" / "do Marco": leva o artigo que a pessoa usou; sem artigo, não inventa
const artigoDe = (frase, trecho) => ((trocar(frase, trecho, '§')?.match(/(?:^|\s)(a|o|as|os|da|do|das|dos)\s+§/i) || [])[1] || '').toLowerCase().replace(/^d/, '');
const trocarQuem = (frase, antigo, novo, artigo) => {
    const comMarca = trocar(frase, antigo, '§');
    if (comMarca === null) return acrescentar(frase, novo);
    return arrumar(comMarca.replace(/(^|\s)(?:(a|o|as|os|da|do|das|dos|de)\s+)?§/i, (_, antes, tinha) => {
        const usar = tinha && /^d/i.test(tinha) ? (artigo ? `d${artigo}` : 'de') : artigo;
        return `${antes}${usar ? `${usar} ` : ''}${novo}`;
    }));
};

/**
 * Completa a pergunta nova com a de antes.
 * → { pergunta, escolhas, continuou } | { duvida: { texto, opcoes } } (pronome que pode ser duas pessoas)
 */
export const completar = (bruta, memoria, ctx) => {
    const inteira = { pergunta: bruta, escolhas: {}, continuou: false };
    if (!memoria) return inteira;
    const p = entender(bruta, ctx);
    // Assunto que ainda não sei, ou dado pessoal: a pergunta fica como está (a resposta é a mesma)
    if (PEDE_DADO_PESSOAL.test(p.limpo) || SEM_FICHA.some(s => s.r.test(p.limpo) && !s.exceto?.test(p.limpo))) return inteira;

    const comE = comecaComE(bruta);
    const nova = comE ? bruta.replace(LIGACAO, '') : bruta;
    const n = pecasDe(p);
    const temIntencao = p.tem(INTENCAO);
    const lugar = /(^|[^\p{L}])(lá|(?:nessa|na) (?:mesma )?unidade)(?!\p{L})/iu.test(bruta);
    const oQue = n.itens.length + n.categorias.length;
    const deQuem = n.pessoas.length + n.setores.length;
    const pecas = n.periodos.length + n.unidades.length + oQue + deQuem > 0 || p.eu;
    const total = !oQue && !deQuem && !n.unidades.length && TOTAL.test(p.texto);
    const curta = !temIntencao && palavras(bruta).length <= 5 && (pecas || total) && !(n.periodos.length && (oQue || deQuem));
    if (!comE && !p.pronome && !lugar && !curta) return inteira;

    // ---- Ele, ela, dele, dela ----
    const escolhas = {};
    let citada = null;
    if (p.pronome && !p.pessoas.length) {
        const pessoas = memoria.pessoas || [];
        if (!pessoas.length) return inteira;
        if (pessoas.length > 1) {
            const opcoes = pessoas.slice(0, 10).map(x => { const c = completar(bruta, { ...memoria, pessoas: [x] }, ctx); return { rotulo: x.nome, pergunta: c.pergunta, escolhas: c.escolhas }; });
            return { duvida: { texto: `De quem você está falando com "${p.pronome}"?`, opcoes } };
        }
        citada = pessoas[0];
        escolhas.pessoa = citada.id;
    }
    const comNome = (frase) => (citada ? frase.replace(/(^|[^\p{L}])(d?)(?:eles?|elas?)(?!\p{L})/iu, (_, antes, de) => `${antes}${de ? 'de ' : ''}${nomeCurto(citada.nome)}`) : frase);

    const a = entender(memoria.pergunta, ctx);
    const v = pecasDe(a);
    const antesId = assuntoDe(a);
    const antesQuem = v.pessoas.length ? v.pessoas : v.setores;
    const antesOQue = [...v.categorias, ...v.itens];
    const oQueAntes = juntar(v.itens.length ? v.itens : v.categorias);
    const herdarUnidade = () => { if (memoria.escolhas?.unidade) escolhas.unidade = memoria.escolhas.unidade; };
    const herdarPessoa = () => { if (memoria.escolhas?.pessoa) escolhas.pessoa = memoria.escolhas.pessoa; };
    const pronta = (frase) => ({ pergunta: arrumar(frase).replace(/^./u, c => c.toUpperCase()), escolhas, continuou: true });

    // ---- 1. A pergunta nova já diz o que quer ("e quem vendeu mais?", "quanto ela vendeu no mês?"): só completa ----
    if (temIntencao || (citada && !comE && oQue)) {
        // "e por unidade?" continua falando de vendas
        const id = assuntoDe(p) || antesId;
        // Sem a palavra do assunto ("e quem não fez?"), leva a de antes para a pergunta continuar no mesmo lugar
        const prefixo = !assuntoDe(p) && (antesId === 'vendas' ? 'vendas' : fichaDe(a)?.prefixo?.(a));
        let frase = prefixo ? `${prefixo} ${comNome(nova)}` : comNome(nova);
        const porUnidade = p.tem(/\b(unidades?|academias?)\b/) && !lugar;
        // "quantos ela vendeu?" e "quem vendeu mais?" falam do mesmo item; "quanto ela vendeu?" é tudo
        const mesmoItem = !oQue && antesOQue.length && antesId !== 'movimento' && (id === 'vendas' || (id === 'metas' && antesId === 'metas'))
            && (comE || p.tem(/\bquant[oa]s\b/)) && !p.tem(/\bquanto\b|\bprodutividade\b/);
        if (mesmoItem) frase = acrescentar(frase, `de ${oQueAntes}`);
        if (comE && id === 'vendas' && antesId === 'vendas' && !deQuem && !citada && !p.eu) {
            if (v.setores.length && !v.pessoas.length) frase = acrescentar(frase, juntar(v.setores));
            else if (!p.tem(/\b(quem|ranking|campeao|campea|top|ninguem|pessoas?|unidades?|academias?|vendedor\w*|consultor\w*)\b/) && (v.pessoas.length || a.eu)) {
                frase = acrescentar(frase, v.pessoas.length ? juntar(v.pessoas) : 'eu');
                herdarPessoa();
            }
        }
        if (!n.unidades.length && v.unidades.length && !porUnidade) { frase = acrescentar(frase, `em ${juntar(v.unidades)}`); herdarUnidade(); }
        if (!n.periodos.length && v.periodos.length) frase = acrescentar(frase, juntar(v.periodos));
        return pronta(frase);
    }

    // ---- 2. Só um pedaço ("e ontem?", "e de Whey?", "Thaís"): troca esse pedaço na pergunta de antes ----
    const desconhecidas = p.sobraram.filter(x => !/^(ele|ela|eles|elas)$/.test(x)).map(x => comoEscreveu(x, p.original)).join(' ');
    if (!pecas && !total && !citada) return desconhecidas ? pronta(acrescentar(memoria.pergunta, desconhecidas)) : inteira;
    const todas = [...v.periodos, ...v.unidades, ...v.pessoas, ...v.setores, ...antesOQue];
    let frase = todas.every(t => trocar(memoria.pergunta, t, '§') !== null) ? memoria.pergunta : a.ditado;
    const quando = juntar(n.periodos.length ? n.periodos : v.periodos);
    const onde = n.unidades.length ? `em ${juntar(n.unidades)}` : v.unidades.length ? `em ${juntar(v.unidades)}` : '';

    if (total) { // "e no total?" tira pessoa, setor, item e unidade
        if (antesId === 'vendas') return pronta(`quanto vendeu no total ${quando}?`);
        [...v.unidades, ...antesOQue].forEach(t => { frase = tirar(frase, t); });
        return pronta(n.periodos.length && v.periodos.length ? trocar(frase, v.periodos[0], quando) : frase);
    }
    if (!n.unidades.length) herdarUnidade();
    const quem = citada ? nomeCurto(citada.nome) : p.eu ? 'eu' : juntar(n.pessoas.length ? n.pessoas : n.setores);
    const artigo = deQuem ? artigoDe(nova, n.pessoas[0] || n.setores[0]) : '';
    // "quem não fez o CRM?" + "e a Thaís?" → a pergunta daquele assunto, só dela
    const daPessoa = quem && (n.pessoas.length || citada) && fichaDe(a)?.perguntaDaPessoa;
    if (daPessoa && !oQue) return pronta(daPessoa(quem, artigo, `${onde} ${quando}`.trim() || 'hoje'));
    // "quem vendeu mais?" + "e a Thaís?" → "quanto a Thaís vendeu ...?" (a pergunta de antes não serve para uma pessoa só)
    const naoServe = (quem && (antesId !== 'vendas' || a.eu || p.eu || (a.tem(LISTA_DE_PESSOAS) && !a.tem(/\bprodutividade\b/)))) || (oQue && antesId === 'movimento')
        || (n.unidades.length && a.tem(/\b(qual|quais|que|por|cada) (?:a |as )?(unidades?|academias?)\b/));
    if (naoServe) {
        const item = oQue ? juntar([...n.itens, ...n.categorias]) : antesId === 'vendas' ? oQueAntes : '';
        return pronta(`quanto ${quem ? `${artigo} ${quem}` : ''} ${p.eu && !citada ? 'vendi' : 'vendeu'} ${item && `de ${item}`} ${onde} ${quando} ${desconhecidas}?`);
    }

    if (oQue) {
        const novo = juntar([...n.itens, ...n.categorias]);
        // Na ordem em que aparecem na frase: o primeiro é trocado, os outros saem
        const ordem = antesOQue.map(t => ({ t, pos: trocar(frase, t, '§').indexOf('§') })).sort((x, y) => x.pos - y.pos).map(x => x.t);
        frase = ordem.length ? trocar(ordem.slice(1).reduceRight((f, t) => tirar(f, t), frase), ordem[0], novo) : acrescentar(frase, `de ${novo}`);
    }
    if (quem) {
        antesQuem.slice(1).forEach(t => { frase = tirar(frase, t); });
        frase = antesQuem.length ? trocarQuem(frase, antesQuem[0], quem, artigo) : acrescentar(frase, quem);
    } else herdarPessoa();
    if (n.unidades.length) {
        v.unidades.slice(1).forEach(t => { frase = tirar(frase, t); });
        frase = v.unidades.length ? arrumar(trocar(frase, v.unidades[0], '§').replace(/(^|\s)(?:(?:em|na|no|da|do|de)\s+)?§/i, (_, x) => `${x}${onde}`)) : acrescentar(frase, onde);
    }
    if (n.periodos.length) {
        v.periodos.slice(1).forEach(t => { frase = tirar(frase, t); });
        frase = v.periodos.length ? trocar(frase, v.periodos[0], quando) : acrescentar(frase, quando);
    }
    return pronta(acrescentar(frase, desconhecidas));
};

// "quantos planos vendeu hoje e quem vendeu mais?" → as duas perguntas (a segunda é completada pela primeira)
export const separarPerguntas = (frase, ctx) => {
    const partes = frase.split(/\?\s+(?=\S)|(?:,\s*|\s+)e\s+(?=(?:quem|qual|quais|quant[oa]s?|j[áa])\s)/i).map(x => x.trim()).filter(Boolean);
    if (partes.length < 2 || partes.length > 3) return null;
    const lidas = partes.map(x => entender(x, ctx));
    if (!lidas.every(p => p.tem(INTENCAO) && assuntoDe(p))) return null;
    // "quantos cancelamentos e quanto faturou este mês": o período do fim vale para as duas
    const quando = lidas.map(p => p.periodos[0] && comoEscreveu(p.periodos[0].trecho, p.original)).find(Boolean);
    return partes.map((x, i) => (i === 0 && !lidas[0].periodos.length && quando ? acrescentar(x, quando) : x));
};
