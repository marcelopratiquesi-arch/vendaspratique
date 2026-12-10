// Divide uma lista em fatias e consulta o banco com algumas fatias ao mesmo tempo (10/12/2026).
// Antes era uma fatia por vez: com 1.200 linhas, a importação fazia dezenas de idas ao banco em fila.
// Limite de 4 ao mesmo tempo para não sobrecarregar o banco.

export const fatiar = (lista, tamanho = 200) => {
    const fatias = [];
    for (let i = 0; i < lista.length; i += tamanho) fatias.push(lista.slice(i, i + tamanho));
    return fatias;
};

// Roda fn(fatia, indice) em todas as fatias, no máximo `limite` ao mesmo tempo.
// Devolve os resultados na mesma ordem das fatias. Um erro para tudo (como antes).
export const emParalelo = async (fatias, fn, limite = 4) => {
    const resultados = new Array(fatias.length);
    let proxima = 0;
    const trabalhador = async () => {
        while (proxima < fatias.length) {
            const i = proxima++;
            resultados[i] = await fn(fatias[i], i);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limite, fatias.length) }, trabalhador));
    return resultados;
};
