// ==========================================
// TECACE × CATÁLOGO: tabela de ligação (decisões do dono 1-A, 3-A, 4-A, 5-A, 10/12/2026)
// "Nome no Tecace" → item do NOSSO catálogo, ou "Não é venda" (ignorar). Guardada no banco (tecace_catalogo),
// só o Admin altera (Cadastros → Catálogo Geral → Tecace). Os nomes do catálogo NÃO são trocados (4-A).
// Quem usa: mesmoItem (bateTecace.js) → regra única do Tecace (Histórico, ficha do aluno, Fechamento) e a lista
// "pago no Tecace sem venda" de diária, reavaliação e produto.
// Nome do Tecace SEM ligação continua com a regra antiga (palavra importante em comum) e aparece na aba como "novo".
// Só regras (sem tela e sem banco): teste em scripts/teste-tecace-catalogo.mjs
// ==========================================
import { normalizar } from '../../FechamentoCaixa/tecace/cruzarTecace.js';
import { decomporPlano } from '../../AnaliseVendas/utils.js';

export const chaveNomeTecace = (nome) => normalizar(nome);

let ligacoes = new Map();
let versao = 0;
const ouvintes = new Set();

/** linhas = [{ nome_tecace, catalogo_id, ignorar, catalogo: { nome, tipo } }] (como vêm do banco). */
export const definirLigacoesTecace = (linhas = []) => {
    ligacoes = new Map(linhas.filter(l => l?.nome_tecace).map(l => [chaveNomeTecace(l.nome_tecace), {
        nomeTecace: l.nome_tecace,
        ignorar: Boolean(l.ignorar),
        catalogoId: l.catalogo_id ?? null,
        catalogoNome: l.catalogo?.nome ?? l.catalogoNome ?? null,
        tipo: l.catalogo?.tipo ?? l.tipo ?? null,
    }]));
    versao += 1;
    ouvintes.forEach(f => f(versao));
};

export const ligacaoDoTecace = (nomeTecace) => ligacoes.get(chaveNomeTecace(nomeTecace)) || null;
export const ignoradoNoTecace = (nomeTecace) => ligacaoDoTecace(nomeTecace)?.ignorar === true;
export const versaoLigacoesTecace = () => versao;
export const ouvirLigacoesTecace = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };

const BASES_DE_PLANO = new Set(['PLUS', 'FIT', 'PERSONAL CLASS']);

/**
 * A venda (nome do nosso catálogo gravado na venda) é o item ligado a este nome do Tecace?
 * - nome igual ao item ligado;
 * - combo antigo ("PLUS + NUTRI") com uma das partes igual ao item;
 * - plano com a mesma base e o mesmo Nutri (ex.: "PLUS - BLACKFRIDAY" x PLUS SLIM → PLUS). "Outros planos" só pelo nome;
 * - item ligado só de Nutri: qualquer venda com Nutri.
 */
export const vendaBateComLigacao = (nomeVenda, lig) => {
    if (!lig || lig.ignorar || !lig.catalogoNome) return false;
    const a = normalizar(nomeVenda);
    const b = normalizar(lig.catalogoNome);
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.includes('+') && a.split('+').map(s => s.trim()).some(p => p === b)) return true;
    if (lig.tipo === 'plano' || /\bNUTRI\b/.test(b)) {
        const da = decomporPlano(nomeVenda);
        const db = decomporPlano(lig.catalogoNome);
        if (da?.base && BASES_DE_PLANO.has(da.base) && da.base === db?.base && Boolean(da.nutri) === Boolean(db?.nutri)) return true;
        // Item ligado é só o Nutri (PRATIQUE NUTRI): qualquer venda com Nutri serve (ex.: o combo antigo "PLUS + NUTRI")
        if (db && !db.base && db.nutri && da?.nutri) return true;
    }
    return false;
};

// Grupo do item na lista "pago sem venda" (pelo item ligado; sem ligação = "SEM_LIGACAO")
export const grupoDoItemTecace = (nomeTecace) => {
    const lig = ligacaoDoTecace(nomeTecace);
    if (!lig || !lig.catalogoNome) return 'SEM_LIGACAO';
    const n = normalizar(lig.catalogoNome);
    if (/\bDIARIA/.test(n)) return 'DIARIA';
    if (/REAVALIA/.test(n)) return 'REAVALIACAO';
    if (lig.tipo === 'plano') return 'PLANO';
    return 'PRODUTO';
};

/** Sugestão de item do catálogo para um nome novo do Tecace (palavra importante em comum). catalogo = [{ id, nome, ativo }]. */
export const sugerirItemDoCatalogo = (nomeTecace, catalogo = [], palavrasDoItem) => {
    const palavras = new Set(palavrasDoItem(nomeTecace));
    if (!palavras.size) return null;
    let melhor = null;
    catalogo.filter(c => c.ativo !== false).forEach(c => {
        const comum = palavrasDoItem(c.nome).filter(p => palavras.has(p)).length;
        if (comum && (!melhor || comum > melhor.comum)) melhor = { item: c, comum };
    });
    return melhor?.item || null;
};
