// Regras puras do colaborador em várias unidades (sem banco; testadas em scripts/teste-equipe-varias-unidades.mjs).
import { setorDoColaborador } from '../Lancamentos/seletores/setoresEquipe.js';

export const maiusc = (u) => String(u || '').trim().toUpperCase();
export const mesmaUnidade = (a, b) => maiusc(a) === maiusc(b);

// Setores que têm turno (decisão do dono, 15/12/2026: Recepção e Bem-estar)
export const setorTemTurno = (role) => ['RECEPCAO', 'BEM_ESTAR'].includes(setorDoColaborador({ role }).chave);

/**
 * Uma linha por unidade da pessoa. A linha da unidade principal é a original; as outras ganham `vinculoExtra: true`,
 * `unidadePrincipal` e a lista `unidades` (todas, com a principal primeiro) em todas as linhas.
 * opcoes.unidade = só as linhas dessa unidade (unidade escolhida no topo); opcoes.permitidas = só as dessas unidades
 * (Líder/Mentor: não mostra a linha da unidade principal quando ela não é dele).
 */
export const expandirEquipe = (linhas = [], vinculos = [], opcoes = {}) => {
    const extras = new Map();
    for (const v of vinculos) {
        if (v?.colaborador_id == null || !v.unidade) continue;
        if (!extras.has(v.colaborador_id)) extras.set(v.colaborador_id, []);
        extras.get(v.colaborador_id).push(v.unidade);
    }
    const saida = [];
    for (const c of linhas) {
        if (!c) continue;
        const outras = (extras.get(c.id) || []).filter((u, i, l) => !mesmaUnidade(u, c.unidade) && l.findIndex(x => mesmaUnidade(x, u)) === i);
        const unidades = c.unidade ? [c.unidade, ...outras] : outras;
        const base = { ...c, unidades };
        saida.push(base);
        outras.forEach(u => saida.push({ ...base, unidade: u, unidadePrincipal: c.unidade, vinculoExtra: true }));
    }
    const permitidas = opcoes.permitidas ? new Set(opcoes.permitidas.map(maiusc)) : null;
    return saida.filter(c => (!opcoes.unidade || mesmaUnidade(c.unidade, opcoes.unidade)) && (!permitidas || permitidas.has(maiusc(c.unidade))));
};

/** A linha "de verdade" do cadastro (a da unidade principal), mesmo quando a pessoa clicou na linha de uma unidade extra. */
export const cadastroBase = (lista = [], c) => lista.find(x => x.id === c?.id && !x.vinculoExtra) || c;

/** Troca o cadastro na lista da tela depois de salvar, mantendo as linhas das outras unidades. */
export const mesclarColaborador = (lista = [], novo) => {
    if (!novo) return lista;
    const unidades = lista.find(c => c.id === novo.id && !c.vinculoExtra)?.unidades;
    return lista.map(c => {
        if (c.id !== novo.id) return c;
        const base = { ...novo, unidades: unidades || (novo.unidade ? [novo.unidade] : []) };
        return c.vinculoExtra ? { ...base, unidade: c.unidade, unidadePrincipal: novo.unidade, vinculoExtra: true } : base;
    });
};

