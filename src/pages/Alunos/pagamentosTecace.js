// ==========================================
// PAGAMENTOS DO TECACE no banco (tabela alunos_pagamentos_tecace; SQL sql/2026-12-10-plano-tecace/)
// Só leitura e inclusão. Sem o SQL rodado, tudo funciona como antes e a tela avisa (faltaSql).
// Regras (sem banco) em faturamentoTecace.js.
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { chaveDocumento } from '../../components/documento.js';
import { resumoPlanoTecace } from './faturamentoTecace.js';

const TABELA = 'alunos_pagamentos_tecace';
const COLUNAS = 'cpf, nome, matricula, unidade, data, hora, status, plano, parcela, parcelas, valor_pago, forma';
// Para o "plano de agora" bastam os pagamentos recentes (economia de dados): 400 dias
const DIAS_LEITURA = 400;

export const ehFaltaTabela = (erro) => Boolean(erro) && (
    erro.code === '42P01' || erro.code === 'PGRST205' || /does not exist|schema cache|Could not find the table/i.test(erro.message || '')
);

const doBanco = (r) => ({ ...r, valor: r.valor_pago == null ? 0 : Number(r.valor_pago) });
const desdeIso = (dias) => {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return d.toISOString().slice(0, 10);
};
const hojeIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Grava os pagamentos (repetidos são ignorados pelo banco). Devolve { gravados (só os novos), faltaSql, erro }. */
export const gravarPagamentosTecace = async (linhas = []) => {
    let gravados = 0;
    for (let i = 0; i < linhas.length; i += 500) {
        const lote = linhas.slice(i, i + 500);
        const { data, error } = await supabase.from(TABELA)
            .upsert(lote, { onConflict: 'cpf,data,plano,parcela,valor_pago', ignoreDuplicates: true })
            .select('id');
        if (error) {
            if (ehFaltaTabela(error)) return { gravados, faltaSql: true, erro: null };
            return { gravados, faltaSql: false, erro: error.message || String(error) };
        }
        gravados += (data || []).length; // o banco devolve só os que entraram agora (repetidos não contam)
    }
    return { gravados, faltaSql: false, erro: null };
};

// Formas de CPF para consultar (o cadastro pode ter o CPF com ou sem pontos)
const formasDoCpf = (cpf) => {
    const chave = chaveDocumento(cpf);
    return [...new Set([chave, String(cpf || '').trim()].filter(Boolean))];
};

/**
 * Pagamentos de vários alunos (uma página da lista). Devolve { porCpf: Map(chave → resumo), faltaSql }.
 */
export const buscarPlanosTecace = async (cpfs = [], { sinal } = {}) => {
    const formas = [...new Set(cpfs.flatMap(formasDoCpf))];
    const porCpf = new Map();
    if (formas.length === 0) return { porCpf, faltaSql: false };
    const brutos = new Map();
    for (let i = 0; i < formas.length; i += 150) {
        let q = supabase.from(TABELA).select(COLUNAS).in('cpf', formas.slice(i, i + 150)).gte('data', desdeIso(DIAS_LEITURA)).limit(5000);
        if (sinal) q = q.abortSignal(sinal);
        const { data, error } = await q;
        if (error) {
            if (ehFaltaTabela(error)) return { porCpf, faltaSql: true };
            throw error;
        }
        (data || []).forEach(r => {
            const chave = chaveDocumento(r.cpf);
            if (!brutos.has(chave)) brutos.set(chave, []);
            brutos.get(chave).push(doBanco(r));
        });
    }
    const hoje = hojeIso();
    brutos.forEach((lista, chave) => { const r = resumoPlanoTecace(lista, hoje); if (r) porCpf.set(chave, r); });
    return { porCpf, faltaSql: false };
};

/** Todos os pagamentos de um aluno (ficha), mais novos primeiro. Devolve { pagamentos, faltaSql }. */
export const buscarPagamentosDoAluno = async (cpf) => {
    const formas = formasDoCpf(cpf);
    if (formas.length === 0) return { pagamentos: [], faltaSql: false };
    const { data, error } = await supabase.from(TABELA).select(COLUNAS).in('cpf', formas)
        .order('data', { ascending: false }).order('hora', { ascending: false }).limit(500);
    if (error) {
        if (ehFaltaTabela(error)) return { pagamentos: [], faltaSql: true };
        throw error;
    }
    return { pagamentos: (data || []).map(doBanco), faltaSql: false };
};

/**
 * Resumo do plano de cada aluno de uma unidade (ou de todas: unidade vazia), para a janela de renovações.
 * Lê só os últimos 120 dias (basta para saber o último pagamento de quem renova ou parou de pagar).
 */
export const buscarResumosDaUnidade = async (unidade, onProgresso, unidadesPermitidas = []) => {
    const brutos = new Map();
    const nomes = new Map();
    const desde = desdeIso(120);
    for (let de = 0; ; de += 1000) {
        let q = supabase.from(TABELA).select(COLUNAS).gte('data', desde).order('id', { ascending: true }).range(de, de + 999);
        if (unidade) q = q.eq('unidade', unidade);
        // "Todas": só as unidades que a pessoa enxerga (Mentor = as dele), para não baixar a rede inteira (360 de 10/12)
        else if (unidadesPermitidas.length) q = q.in('unidade', unidadesPermitidas.map(u => String(u).toUpperCase().trim()));
        const { data, error } = await q;
        if (error) {
            if (ehFaltaTabela(error)) return { alunos: [], faltaSql: true };
            throw error;
        }
        (data || []).forEach(r => {
            const chave = chaveDocumento(r.cpf);
            if (!brutos.has(chave)) brutos.set(chave, []);
            brutos.get(chave).push(doBanco(r));
            nomes.set(chave, { cpf: r.cpf, nome: r.nome, matricula: r.matricula, unidade: r.unidade });
        });
        onProgresso?.(de + (data || []).length);
        if (!data || data.length < 1000) break;
    }
    const hoje = hojeIso();
    const alunos = [];
    brutos.forEach((lista, chave) => {
        const resumo = resumoPlanoTecace(lista, hoje);
        if (resumo) alunos.push({ ...nomes.get(chave), chave, resumo });
    });
    return { alunos, faltaSql: false };
};
