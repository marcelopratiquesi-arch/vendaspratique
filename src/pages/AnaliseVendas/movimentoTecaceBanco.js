// Leitura no banco da conferência Movimentação × Tecace (regras em movimentoTecace.js). Só leitura.
import { supabase } from '../../supabaseClient.js';
import { normalizar, unidadeComAvisoTecace, diaAnterior, conferirComTecace, preenchimentoTecace } from './movimentoTecace.js';

// ---------- leitura no banco (só leitura) ----------
/** Último dia que a planilha do Tecace da unidade cobre (null = nunca importada ou sem a tabela). */
export const buscarImportadoAte = async (unidade) => {
    const { data, error } = await supabase.from('alunos_pagamentos_tecace').select('data')
        .eq('unidade', normalizar(unidade)).order('data', { ascending: false }).limit(1);
    if (error) { console.warn('Movimentação × Tecace: leitura indisponível:', error.message || error); return null; }
    return data?.[0]?.data || null;
};

/** Pagamentos do mês da data, até a data (no máximo um mês: ~1.300 linhas na Santa Inês 2). */
export const buscarPagamentosDoMes = async (unidade, data) => {
    const linhas = [];
    for (let de = 0; ; de += 1000) {
        const { data: lote, error } = await supabase.from('alunos_pagamentos_tecace')
            .select('id, data, status, plano, parcela, parcelas, valor_pago')
            .eq('unidade', normalizar(unidade)).gte('data', `${data.slice(0, 8)}01`).lte('data', data)
            .order('id', { ascending: true }).range(de, de + 999);
        if (error) { console.warn('Movimentação × Tecace: leitura indisponível:', error.message || error); return null; }
        linhas.push(...(lote || []));
        if (!lote || lote.length < 1000) break;
    }
    return linhas;
};

/** Lê e confere de uma vez (card e Monitoramento). Sem a tabela ou com erro = 'SEM_IMPORTACAO'. */
export const conferirLancamentoNoBanco = async ({ unidade, data, faturamento, nutri }) => {
    if (!unidadeComAvisoTecace(unidade) || !data) return conferirComTecace({ unidade, data });
    const importadoAte = await buscarImportadoAte(unidade);
    if (!importadoAte || importadoAte < diaAnterior(data)) return conferirComTecace({ unidade, data, importadoAte });
    const pagamentos = await buscarPagamentosDoMes(unidade, data);
    if (!pagamentos) return conferirComTecace({ unidade, data, importadoAte: null });
    return conferirComTecace({ unidade, data, faturamento, nutri, pagamentos, importadoAte });
};

/** Valores do Tecace para preencher o card (só Santa Inês 2). null = não preenche (fora, sem importação ou erro). */
export const buscarPreenchimentoTecace = async (unidade, data) => {
    if (!unidadeComAvisoTecace(unidade) || !data) return null;
    const importadoAte = await buscarImportadoAte(unidade);
    if (!importadoAte || importadoAte < diaAnterior(data)) return null;
    const pagamentos = await buscarPagamentosDoMes(unidade, data);
    if (!pagamentos) return null;
    return preenchimentoTecace({ unidade, data, pagamentos, importadoAte });
};
