// ==========================================
// PAGAMENTOS DO TECACE no banco (tabela alunos_pagamentos_tecace; SQL sql/2026-12-10-plano-tecace/)
// Só leitura e inclusão. Sem o SQL rodado, tudo funciona como antes e a tela avisa (faltaSql).
// Regras (sem banco) em faturamentoTecace.js.
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { chaveDocumento } from '../../components/documento.js';
import { resumoPlanoTecace, inicioNutriTecace } from './faturamentoTecace.js';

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

// Aviso para as telas abertas (Histórico, Fechamento): chegou planilha nova, ler de novo (11/12/2026: a janela da
// conferência continuava com a leitura de antes e dizia "histórico curto" depois de importar os meses antigos)
export const EVENTO_TECACE_IMPORTADO = 'pratique:tecace-importado';
const avisarImportacao = () => { try { window.dispatchEvent(new Event(EVENTO_TECACE_IMPORTADO)); } catch { /* fora do navegador */ } };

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
    if (gravados > 0) avisarImportacao();
    return { gravados, faltaSql: false, erro: null };
};

/**
 * Estorno (decisão 2-A do dono, 10/12/2026): pagamento que já estava guardado e voltou na planilha nova com
 * outra situação (ESTORNADO, CANCELADO...) tem a situação trocada e deixa de contar. Só manda as linhas que
 * não estão como PAGO (as PAGO já entraram pelo upsert). Função do banco: SQL 2026-12-10-plano-tecace passo 2.
 * Devolve { trocados, faltaSql, erro }.
 */
export const atualizarStatusTecace = async (linhas = []) => {
    const comMudanca = linhas.filter(l => String(l.status || 'PAGO').trim().toUpperCase() !== 'PAGO')
        .map(({ cpf, data, plano, parcela, parcelas, valor_pago, status }) => ({ cpf, data, plano, parcela, parcelas, valor_pago, status }));
    let trocados = 0;
    for (let i = 0; i < comMudanca.length; i += 500) {
        const { data, error } = await supabase.rpc('pag_tecace_atualizar_status', { p_linhas: comMudanca.slice(i, i + 500) });
        if (error) {
            const falta = error.code === 'PGRST202' || error.code === '42883' || /pag_tecace_atualizar_status/i.test(error.message || '');
            return { trocados, faltaSql: falta, erro: falta ? null : (error.message || String(error)), comMudanca: comMudanca.length };
        }
        trocados += Number(data) || 0;
    }
    if (trocados > 0) avisarImportacao();
    return { trocados, faltaSql: false, erro: null, comMudanca: comMudanca.length };
};

// Formas de CPF para consultar (o cadastro pode ter o CPF com ou sem pontos)
export const formasDoCpf = (cpf) => {
    const chave = chaveDocumento(cpf);
    const mascara = /^\d{11}$/.test(chave) ? chave.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '';
    return [...new Set([chave, mascara, String(cpf || '').trim()].filter(Boolean))];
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
        if (resumo) alunos.push({ ...nomes.get(chave), chave, resumo, inicioNutri: inicioNutriTecace(lista) });
    });
    return { alunos, faltaSql: false };
};

/**
 * Cadastro dos alunos pelo CPF (aba Migração do CRM: aluno que só aparece no Tecace).
 * Devolve Map(chave do CPF → { aluno_id, nome, cpf, telefone }). Erro = Map vazio (a aba continua como antes).
 */
export const buscarAlunosPorCpf = async (chaves = []) => {
    const mapa = new Map();
    const formas = [...new Set(chaves.flatMap(formasDoCpf))];
    for (let i = 0; i < formas.length; i += 200) {
        const { data, error } = await supabase.from('alunos').select('id, nome, cpf, telefone').in('cpf', formas.slice(i, i + 200));
        if (error) { console.warn('Migração: cadastro dos alunos do Tecace indisponível:', error.message || error); return mapa; }
        (data || []).forEach(a => mapa.set(chaveDocumento(a.cpf), { aluno_id: a.id, nome: a.nome, cpf: a.cpf, telefone: a.telefone }));
    }
    return mapa;
};
