// ==========================================
// "PLANO (TECACE)" na tela (10/12/2026, decisão do dono 1-A): coluna própria, ao lado do Plano das vendas.
// Lê a tabela alunos_pagamentos_tecace (importada pelo Smart Paste com a planilha de Faturamento).
// Não é venda nem comissão: o valor é a mensalidade que o aluno pagou (todos veem, decisão 4-B).
// ==========================================
import React from 'react';
import { GRUPOS_TECACE, nomePlanoResumo, mesCurto } from './faturamentoTecace.js';
import { dinheiro, dataCurta } from './planoTecaceTela.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

// Etiqueta do plano com parcela e renovação (lista de alunos)
export const EtiquetaPlanoTecace = ({ resumo, compacta = false }) => {
    if (!resumo) return <span className="text-[13px] font-medium text-slate-300 dark:text-slate-600" title={tx("Sem pagamento importado do Tecace (Smart Paste com a planilha de Faturamento)")}>—</span>;
    const grupo = GRUPOS_TECACE[resumo.grupo] || GRUPOS_TECACE.OUTROS;
    const parou = !resumo.ativoPeloPagamento;
    const detalhe = [
        resumo.parcelas > 1 ? tx("parcela {p} de {n}", { p: resumo.parcela, n: resumo.parcelas }) : tx("parcela única"),
        dinheiro(resumo.valorTotal),
    ].join(' · ');
    const dica = [
        nomePlanoResumo(resumo),
        detalhe,
        tx("Último pagamento: {data}", { data: dataCurta(resumo.ultimoPagamento) }),
        resumo.renovaEm ? tx("Renova por volta de {data}", { data: dataCurta(resumo.renovaEm) }) : '',
        tx("Vem do Tecace (planilha de Faturamento). Não é venda nem comissão."),
    ].filter(Boolean).join('\n');
    return (
        <div className="flex flex-col items-start gap-0.5" title={dica}>
            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border ${grupo.cor} ${compacta ? 'break-words' : 'max-w-[190px] truncate'}`}>{nomePlanoResumo(resumo)}</span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">{detalhe}</span>
            {parou ? (
                <span className="text-[10px] font-black text-rose-600 dark:text-rose-400">{tx("sem pagamento há {dias} dias", { dias: resumo.diasSemPagar })}</span>
            ) : resumo.ultimaParcela ? (
                <span className="text-[10px] font-black text-amber-600 dark:text-amber-400">{tx("última parcela · renova {mes}", { mes: mesCurto(resumo.renovaEm, localeAtual()) })}</span>
            ) : resumo.renovaEm ? (
                <span className="text-[10px] font-medium text-slate-400">{tx("renova {mes}", { mes: mesCurto(resumo.renovaEm, localeAtual()) })}</span>
            ) : null}
        </div>
    );
};

