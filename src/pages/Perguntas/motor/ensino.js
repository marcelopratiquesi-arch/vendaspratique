// ==========================================
// ABA PERGUNTAS — o que o Admin ensinou (dicionário, respostas e lacunas)
// ensino = { apelidos: [{ id, de, para }], respostas: [{ id, pergunta, modo: 'igual' | 'texto', valor, publico }] }
// - "igual": a pergunta passa a valer como outra que o sistema já sabe. A conta é refeita toda vez.
// - "texto": resposta escrita à mão (só regras e explicações: não muda sozinha).
// - Lacuna (ideia 3): "como foi a [pessoa] em [período]?" vale para qualquer pessoa e período.
// Nada é aprendido sozinho: só vale o que o Admin salvou.
// ==========================================
import { limpar, palavras } from './texto.js';
import { entender, pecasDaFrase, trocarDitado } from './entender.js';

const ENCHIMENTO = new Set('a o as os um uma e de da do das dos em no na nos nas que eu me pra para por favor ai la ta esta foi'.split(' '));
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Troca cada apelido pelo nome certo, numa passada só (um apelido nunca mexe no resultado do outro; nunca troca pedaço de palavra)
export const aplicarDicionario = (pergunta, apelidos = []) => {
    const trocas = new Map(apelidos.map(a => [limpar(a.de), a.para]).filter(([de]) => de));
    if (!trocas.size) return pergunta;
    const opcoes = [...trocas.keys()].sort((a, b) => b.length - a.length).map(escapar).join('|');
    // Conserva o "ç" de março (mês x nome Marco)
    const base = limpar(String(pergunta).replace(/mar[çÇ]o/gi, 'mesmarco'));
    const achar = new RegExp(`(^|[^a-z0-9])(${opcoes})(?![a-z0-9])`, 'g');
    if (base.search(achar) < 0) return pergunta; // nenhum apelido aqui: a pergunta fica como foi escrita
    return base.replace(achar, (_, antes, de) => antes + trocas.get(de)).replace(/mesmarco/g, 'março');
};

// Identidade da pergunta: as mesmas palavras, sem acento, ordem, pontuação nem enchimento
export const chaveDaPergunta = (pergunta, apelidos) => {
    const ps = palavras(aplicarDicionario(pergunta, apelidos));
    const uteis = ps.filter(p => !ENCHIMENTO.has(p));
    return [...new Set(uteis.length ? uteis : ps)].sort().join(' ');
};

const LACUNAS = { pessoa: 'pessoa', nome: 'pessoa', consultor: 'pessoa', vendedor: 'pessoa', periodo: 'periodo', mes: 'periodo', data: 'periodo', dia: 'periodo', unidade: 'unidade', item: 'item', produto: 'item', plano: 'item' };
const RE_LACUNA = /\[([^\]]+)\]/g;
export const lacunasDe = (texto) => [...limpar(texto).matchAll(RE_LACUNA)].map(m => LACUNAS[m[1].trim()]).filter(Boolean);
const comMarcas = (texto) => limpar(texto).replace(RE_LACUNA, (tudo, nome) => (LACUNAS[nome.trim()] ? ` lacuna${LACUNAS[nome.trim()]} ` : tudo));

// Pergunta da pessoa × pergunta ensinada com lacuna → o texto que entra em cada lacuna (ou null)
const encaixar = (pergunta, ensinada, apelidos, ctx) => {
    const lacunas = lacunasDe(ensinada);
    const texto = aplicarDicionario(pergunta, apelidos);
    const pecas = pecasDaFrase(entender(texto, ctx));
    let frase = trocarDitado(limpar(texto));
    const valores = {};
    for (const l of lacunas) {
        const peca = pecas.find(([tipo, trecho]) => tipo === l && frase.includes(limpar(trecho)));
        if (!peca) return null;
        valores[l] = peca[1];
        frase = frase.replace(limpar(peca[1]), ` lacuna${l} `);
    }
    return chaveDaPergunta(frase) === chaveDaPergunta(comMarcas(aplicarDicionario(ensinada, apelidos))) ? valores : null;
};

const NIVEL = { TODOS: 0, GESTAO: 1, ADMIN: 2 };
export const podeVerEnsino = (publico, papel) => (NIVEL[publico || 'TODOS'] ?? 2) <= (papel === 'ADMIN' ? 2 : papel === 'MENTOR' || papel === 'LIDER' ? 1 : 0);

// A resposta ensinada que serve para esta pergunta → { resposta, valor } | null
export const acharEnsinada = (pergunta, ensino, ctx) => {
    const { apelidos = [], respostas = [] } = ensino || {};
    const visiveis = respostas.filter(r => podeVerEnsino(r.publico, ctx.papel));
    const chave = chaveDaPergunta(pergunta, apelidos);
    if (!chave) return null;
    const direta = visiveis.find(r => !lacunasDe(r.pergunta).length && chaveDaPergunta(r.pergunta, apelidos) === chave);
    if (direta) return { resposta: direta, valor: direta.valor };
    for (const r of visiveis.filter(x => lacunasDe(x.pergunta).length)) {
        const valores = encaixar(pergunta, r.pergunta, apelidos, ctx);
        if (valores) return { resposta: r, valor: r.valor.replace(RE_LACUNA, (tudo, nome) => valores[LACUNAS[limpar(nome)]] ?? tudo) };
    }
    return null;
};

// Troca cada lacuna por um valor de verdade (o Admin vê a resposta de um exemplo antes de salvar)
export const preencherLacunas = (texto, valores) => String(texto || '').replace(RE_LACUNA, (tudo, nome) => valores[LACUNAS[limpar(nome).trim()]] ?? tudo);
