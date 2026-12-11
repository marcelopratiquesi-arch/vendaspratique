// Em quais unidades um item do catálogo pode ser vendido (decisão do dono, 11/12/2026).
// Campo catalogo.unidades_permitidas (lista de nomes de unidade). Vazio ou nulo = TODAS as unidades (o padrão).
// Só a Nova Venda esconde o item; vendas já lançadas, Histórico, relatórios, metas e comissões não mudam.

const norm = (s) => String(s || '').trim().toUpperCase();

// Lista de unidades do item, limpa. Vazio = todas.
export const unidadesDoItem = (item) => (Array.isArray(item?.unidades_permitidas) ? item.unidades_permitidas.map(norm).filter(Boolean) : []);

// O item tem restrição de unidade?
export const itemTemRestricaoDeUnidade = (item) => unidadesDoItem(item).length > 0;

// O item pode ser vendido nesta unidade? (sem unidade escolhida ainda: não esconde nada)
export const itemDisponivelNaUnidade = (item, unidade) => {
    const lista = unidadesDoItem(item);
    if (lista.length === 0) return true;
    if (!norm(unidade)) return true;
    return lista.includes(norm(unidade));
};

// O banco já tem o campo? (a coluna só aparece nas linhas quando foi criada pelo SQL)
export const bancoTemUnidadesDoItem = (catalogo) => Array.isArray(catalogo) && catalogo.some(i => i && Object.prototype.hasOwnProperty.call(i, 'unidades_permitidas'));
