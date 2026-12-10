// Ajudantes do filtro de caixinhas (FiltroMultiplo / FiltroUnico em pages/HistoricoVendas/FiltrosCompactos.jsx).
// Padrão do sistema desde 10/12/2026 (decisão do dono): listas sempre em ordem alfabética; estado = os ESCONDIDOS.
export const ordenarAlfabetico = (lista = [], rotuloDe = (o) => o) =>
    [...lista].sort((a, b) => String(rotuloDe(a)).localeCompare(String(rotuloDe(b)), 'pt-BR', { sensitivity: 'base', numeric: true }));

// Opções marcadas (as que não estão escondidas) e se está tudo marcado
export const marcadosDe = (options = [], ocultos = []) => options.filter((o) => !ocultos.includes(o));
export const todosMarcados = (options = [], ocultos = []) => options.every((o) => !ocultos.includes(o));
// Uma só marcada (e há mais de uma opção): devolve ela; senão null
export const unicoMarcado = (options = [], ocultos = []) => {
    const m = marcadosDe(options, ocultos);
    return m.length === 1 && options.length > 1 ? m[0] : null;
};

