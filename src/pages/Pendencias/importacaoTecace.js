// ==========================================
// IMPORTAÇÃO DO FATURAMENTO DO TECACE — cobrança nas Pendências (decisão do dono, 12/12/2026)
// Todo dia útil (segunda a sexta), a partir das 7h, a planilha "Faturamento" do Tecace de cada unidade tem que estar
// importada (Alunos → Smart Paste) ATÉ ONTEM (na segunda, até a sexta). Vale a partir de 11/12/2026 (todas as unidades).
// Como o sistema sabe: pela data de pagamento MAIS RECENTE guardada da unidade (alunos_pagamentos_tecace). Subir um
// arquivo velho não resolve, e subir o mesmo arquivo de novo também não muda nada. Só leitura: nada aqui grava.
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { normalizar } from '../AnaliseVendas/movimentoTecace.js';
import { EVENTO_TECACE_IMPORTADO, ehFaltaTabela } from '../Alunos/pagamentosTecace.js';

export const INICIO_COBRANCA_IMPORTACAO = '2026-12-11';
export const HORA_COBRANCA_IMPORTACAO = 7;

const paraIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Dia que a planilha precisa cobrir agora (iso), ou null se hoje não é cobrado (antes das 7h, sábado, domingo, antes do início). */
export const diaExigidoImportacao = (agora = new Date()) => {
    const dow = agora.getDay(); // 0 domingo ... 6 sábado
    if (dow === 0 || dow === 6 || agora.getHours() < HORA_COBRANCA_IMPORTACAO) return null;
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    d.setDate(d.getDate() - (dow === 1 ? 3 : 1)); // segunda: até a sexta
    const iso = paraIso(d);
    return iso >= INICIO_COBRANCA_IMPORTACAO ? iso : null;
};

/** Pendência da unidade: null = em dia (ou hoje não é cobrado). `ate` = último dia importado (null = nunca importou). */
// (o `ate` já considera o que a planilha trazia, ver `ateDaUnidade`)
export const importacaoDaUnidade = (ate, agora = new Date()) => {
    const exigido = diaExigidoImportacao(agora);
    if (!exigido) return null;
    const ultimo = ate ? String(ate).slice(0, 10) : null;
    if (ultimo && ultimo >= exigido) return null;
    return { exigido, ate: ultimo, nunca: !ultimo };
};

const DIAS_DO_REGISTRO = 20;

/**
 * Lê o que o sistema sabe das importações: { ate: { UNIDADE: 'aaaa-mm-dd' | null }, log: [linhas do registro] | null }.
 * - ate = pagamento mais recente guardado da unidade (null = nunca importou);
 * - log = registro de cada importação (tabela tecace_importacoes; null = SQL ainda não rodado: a tela funciona sem ele).
 * Devolve null se nem o banco de pagamentos pôde ser lido (aí não cobra, para não acusar à toa).
 */
export const lerImportacoes = async (unidades = []) => {
    try {
        const pares = await Promise.all(unidades.map(async (nome) => {
            const { data, error } = await supabase.from('alunos_pagamentos_tecace').select('data')
                .eq('unidade', normalizar(nome)).order('data', { ascending: false }).limit(1);
            if (error) throw error;
            return [normalizar(nome), data?.[0]?.data || null];
        }));
        const desde = new Date(); desde.setDate(desde.getDate() - DIAS_DO_REGISTRO);
        const { data: log, error: erroLog } = await supabase.from('tecace_importacoes')
            .select('unidade, quando, dia, por, ate, linhas').gte('dia', paraIso(desde)).order('quando', { ascending: true }).limit(5000);
        if (erroLog && !ehFaltaTabela(erroLog)) console.warn('Pendências: não deu para ler o registro de importações', erroLog.message || erroLog);
        return { ate: Object.fromEntries(pares), log: erroLog ? null : (log || []) };
    } catch (e) {
        console.warn('Pendências: não deu para ler as importações do Tecace', e?.message || e);
        return null;
    }
};

/** Último dia coberto pela unidade: o maior entre o pagamento mais recente e o que o registro diz que a planilha trazia. */
export const ateDaUnidade = (importacoes, unidade) => {
    if (!importacoes) return null;
    const k = normalizar(unidade);
    const doRegistro = (importacoes.log || []).filter(l => l.unidade === k).map(l => String(l.ate || '').slice(0, 10)).filter(Boolean);
    return [importacoes.ate?.[k] ? String(importacoes.ate[k]).slice(0, 10) : null, ...doRegistro].filter(Boolean).sort().pop() || null;
};

const diasUteisAnteriores = (agora, qtd) => {
    const dias = [];
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    while (dias.length < qtd) {
        d.setDate(d.getDate() - 1);
        if (d.getDay() !== 0 && d.getDay() !== 6) dias.push(paraIso(d));
    }
    return dias.reverse();
};

/**
 * Histórico da unidade: os últimos 7 dias úteis (antes de hoje) e, para cada um, se a planilha já cobre aquele dia.
 * Um dia está "feito" quando alguma importação trouxe pagamentos até ele (mostra quem e quando, se houver registro);
 * sem registro, vale o pagamento mais recente guardado. Antes de 11/12/2026 não se cobrava ("antes").
 * Também devolve a última importação (quando e quem). Aparece todos os dias, inclusive sábado e domingo (sem cobrar).
 */
export const historicoDaUnidade = (importacoes, unidade, agora = new Date()) => {
    if (!importacoes) return null;
    const k = normalizar(unidade);
    const log = (importacoes.log || []).filter(l => l.unidade === k); // já em ordem de hora
    const bancoAte = importacoes.ate?.[k] ? String(importacoes.ate[k]).slice(0, 10) : null;
    const dias = diasUteisAnteriores(agora, 7).map(data => {
        if (data < INICIO_COBRANCA_IMPORTACAO) return { data, estado: 'antes' };
        const imp = log.find(l => l.ate && String(l.ate).slice(0, 10) >= data);
        if (imp) return { data, estado: 'feito', quando: imp.quando, por: imp.por };
        if (bancoAte && bancoAte >= data) return { data, estado: 'feito' };
        return { data, estado: 'falta' };
    });
    const ultima = log.length ? log[log.length - 1] : null;
    return { dias, ultima, temRegistro: importacoes.log !== null };
};

/**
 * Anota a importação no registro (uma linha por unidade da planilha). Nunca atrapalha a importação:
 * sem a tabela (SQL não rodado) ou com erro, só avisa no console. Devolve true se gravou.
 */
export const registrarImportacao = async (linhasPagamento = []) => {
    const porUnidade = {};
    linhasPagamento.forEach(l => {
        const u = normalizar(l.unidade);
        if (!u) return;
        const x = (porUnidade[u] ||= { unidade: u, ate: null, linhas: 0 });
        x.linhas += 1;
        const dia = String(l.data || '').slice(0, 10);
        if (dia && (!x.ate || dia > x.ate)) x.ate = dia;
    });
    const linhas = Object.values(porUnidade);
    if (!linhas.length) return false;
    const { error } = await supabase.from('tecace_importacoes').insert(linhas);
    if (error) { if (!ehFaltaTabela(error)) console.warn('Importação Tecace: não deu para anotar no registro', error.message || error); return false; }
    try { window.dispatchEvent(new Event(EVENTO_TECACE_IMPORTADO)); } catch { /* fora do navegador */ }
    return true;
};

// Pedido para abrir o Smart Paste (botão "Importar" da cobrança): a tela Alunos consome ao abrir ou ao receber o aviso
let importacaoPedida = false;
export const EVENTO_PEDIR_IMPORTACAO = 'pedir-importacao-alunos';
export const pedirImportacaoAlunos = () => { importacaoPedida = true; window.dispatchEvent(new Event(EVENTO_PEDIR_IMPORTACAO)); };
export const consumirImportacaoPedida = () => { const p = importacaoPedida; importacaoPedida = false; return p; };
