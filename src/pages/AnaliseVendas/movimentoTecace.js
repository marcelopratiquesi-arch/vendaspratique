// ==========================================
// MOVIMENTAÇÃO × TECACE (regra 35, item 4; decisões do dono 1-A a 7-A, 10/12/2026)
// O Líder continua DIGITANDO o Faturamento e o Nutri do mês. O sistema só AVISA quando o digitado
// não bate com a planilha de Faturamento do Tecace importada (tabela alunos_pagamentos_tecace).
//   - Faturamento certo = soma do "Valor Pago" (só PAGO) do mês na unidade.
//   - Nutri certo = pagamentos de Nutri com PARCELA 1 (começou no mês).
//   - O Líder digita no lançamento do dia D o acumulado até ONTEM (1-A); às vezes já inclui parte do dia.
//     Por isso vale qualquer número entre o Tecace "até ontem" e o Tecace "até o dia", com folga.
//   - Folga do faturamento (2-A): só avisa se a diferença passar de 3% E de R$ 500.
//   - Folga do Nutri (3-A): só avisa com diferença de 3 ou mais.
//   - Tecace não importado até ontem = não compara (5-A).
//   - Só a Santa Inês 2 por enquanto (6-A). Unidade nova entra na lista UNIDADES_AVISO_TECACE.
// Só leitura: nunca muda o que o Líder digitou, venda nem comissão.
//
// PREENCHIMENTO PELO TECACE (decisão do dono, 11/12/2026; experimento só na SANTA INES 2, mesma lista):
//   - Faturamento e Nutri do card Movimentação vêm preenchidos com o Tecace "até ontem" e o Líder confere e grava.
//     As outras unidades continuam digitando.
//   - Entradas: o número principal é o Tecace (contratos com PARCELA 1 no mês) e ao lado "X lançadas" (vendas
//     do sistema, que geram comissão). Conta plano (ehPlanoTecace), Spinning, Pilates e Single Body;
//     NÃO conta diária, Nutri sozinho (é adicional) nem produto.
// ==========================================
import { ehPlanoTecace, ehSoNutriTecace, ehNutriConvenioTecace } from '../Alunos/faturamentoTecace.js';
export const UNIDADES_AVISO_TECACE = ['SANTA INES 2'];
export const FOLGA_FATURAMENTO_PCT = 0.03;
export const FOLGA_FATURAMENTO_REAIS = 500;
export const FOLGA_NUTRI = 2; // diferença de até 2 é normal; 3 ou mais avisa

export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
export const unidadeComAvisoTecace = (unidade) => UNIDADES_AVISO_TECACE.includes(normalizar(unidade));

const isoDe = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
export const diaAnterior = (iso) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return isoDe(d); };

const ehPagoTecace = (status) => normalizar(status || 'PAGO') === 'PAGO';
export const ehNutriInicio = (p) => /\bNUTRI\b/.test(normalizar(p.plano)) && Number(p.parcela) === 1;

/**
 * Totais do Tecace para o lançamento do dia `data` (mês da data).
 * pagamentos = linhas do mês da unidade ({ data, status, plano, parcela, valor_pago }).
 * Devolve { fatOntem, fatDia, nutriOntem, nutriDia }.
 */
export const totaisTecaceDoLancamento = (pagamentos = [], data) => {
    const inicioMes = `${data.slice(0, 8)}01`;
    const t = { fatOntem: 0, fatDia: 0, nutriOntem: 0, nutriDia: 0 };
    pagamentos.forEach(p => {
        if (!ehPagoTecace(p.status) || !p.data || p.data < inicioMes || p.data > data) return;
        const valor = Number(p.valor_pago) || 0;
        const nutri = ehNutriInicio(p) ? 1 : 0;
        t.fatDia += valor; t.nutriDia += nutri;
        if (p.data < data) { t.fatOntem += valor; t.nutriOntem += nutri; }
    });
    t.fatOntem = Math.round(t.fatOntem * 100) / 100;
    t.fatDia = Math.round(t.fatDia * 100) / 100;
    return t;
};

// Modalidades que contam como entrada mesmo sem palavra de plano (dono, 11/12/2026)
const MODALIDADES_ENTRADA = /\b(SPINNING|SPIN|PILATES|SINGLE BODY|SINGLEBODY)\b/;
const NAO_E_ENTRADA = /\b(DIARIA|DIARIAS|DAY USE)\b/;

/** O pagamento é uma ENTRADA (começo de contrato)? Só PAGO e parcela 1. */
export const ehEntradaTecace = (p) => {
    if (!ehPagoTecace(p.status) || Number(p.parcela) !== 1) return false;
    const n = normalizar(p.plano);
    if (!n || NAO_E_ENTRADA.test(n)) return false;
    if (ehSoNutriTecace(p.plano) || ehNutriConvenioTecace(p.plano)) return false;
    if (MODALIDADES_ENTRADA.test(n)) return true;
    return ehPlanoTecace(p.plano, p.parcelas);
};

/** Entradas do Tecace no mês da data, do dia 1º até ONTEM (o lançamento do dia D é até ontem). */
export const entradasTecace = (pagamentos = [], data) => {
    const inicioMes = `${data.slice(0, 8)}01`;
    return pagamentos.filter(p => p.data && p.data >= inicioMes && p.data < data && ehEntradaTecace(p)).length;
};

/** Valores para preencher o card (Faturamento, Nutri e Entradas até ontem). null = não preenche. */
export const preenchimentoTecace = ({ unidade, data, pagamentos = [], importadoAte = null }) => {
    if (!unidadeComAvisoTecace(unidade) || !data) return null;
    if (!importadoAte || importadoAte < diaAnterior(data)) return null;
    const t = totaisTecaceDoLancamento(pagamentos, data);
    return { faturamento: t.fatOntem, nutri: t.nutriOntem, entradas: entradasTecace(pagamentos, data), ate: diaAnterior(data) };
};

const folgaFat = (v) => Math.max(v * FOLGA_FATURAMENTO_PCT, FOLGA_FATURAMENTO_REAIS);

/**
 * Confere o que foi digitado no lançamento do dia `data`.
 * importadoAte = último dia que a planilha do Tecace da unidade já cobre.
 * Devolve { situacao: 'FORA' | 'SEM_IMPORTACAO' | 'OK' | 'DIFERENTE', faturamento, nutri, totais, importadoAte }
 * (faturamento / nutri = null quando bate ou não foi digitado; senão { digitado, tecace, diferenca }).
 */
export const conferirComTecace = ({ unidade, data, faturamento = null, nutri = null, pagamentos = [], importadoAte = null }) => {
    if (!unidadeComAvisoTecace(unidade) || !data) return { situacao: 'FORA', faturamento: null, nutri: null, totais: null, importadoAte };
    if (!importadoAte || importadoAte < diaAnterior(data)) return { situacao: 'SEM_IMPORTACAO', faturamento: null, nutri: null, totais: null, importadoAte };
    const totais = totaisTecaceDoLancamento(pagamentos, data);
    let fat = null;
    if (faturamento !== null && faturamento !== undefined && !Number.isNaN(Number(faturamento))) {
        const v = Number(faturamento);
        if (v < totais.fatOntem - folgaFat(totais.fatOntem) || v > totais.fatDia + folgaFat(totais.fatDia)) {
            fat = { digitado: v, tecace: totais.fatOntem, diferenca: Math.round((v - totais.fatOntem) * 100) / 100 };
        }
    }
    let nut = null;
    if (nutri !== null && nutri !== undefined && !Number.isNaN(Number(nutri))) {
        const n = Number(nutri);
        if (n < totais.nutriOntem - FOLGA_NUTRI || n > totais.nutriDia + FOLGA_NUTRI) {
            nut = { digitado: n, tecace: totais.nutriOntem, diferenca: n - totais.nutriOntem };
        }
    }
    return { situacao: fat || nut ? 'DIFERENTE' : 'OK', faturamento: fat, nutri: nut, totais, importadoAte };
};

