// ==========================================
// FICHA DO ALUNO: peças de cada venda nas abas Planos e Produtos (10/12/2026)
// - EtiquetaTecace: "✓ Tecace" (achou o pagamento) ou "⚠️ Não achei no Tecace" (só avisa). Regra em bateTecace.js.
// - BotoesVenda: Editar / Apagar (mesmas regras do Histórico) ou o cadeado "Pago" (mês com comissão aprovada).
// ==========================================
import React from 'react';
import { CheckCircle2, AlertTriangle, Edit3, Trash2, Lock } from 'lucide-react';
import { tx } from '../../../i18n/traduzir.js';
import { situacaoTecaceDaVenda } from './bateTecace.js';

export const EtiquetaTecace = ({ venda, pagamentos }) => {
    const situacao = situacaoTecaceDaVenda(venda, pagamentos);
    if (!situacao) return null;
    if (situacao === 'bate') {
        return (
            <span title={tx("Achei este item no Tecace (planilha de Faturamento) na mesma data, com 1 dia de folga.")}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />{tx("Tecace")}
            </span>
        );
    }
    return (
        <span title={tx("Não achei este item no Tecace na mesma data (com 1 dia de folga). Pode ser venda lançada errada, ou o nome escrito diferente nos dois sistemas. Só um aviso: confira.")}
            className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="w-3 h-3" />{tx("Não achei no Tecace")}
        </span>
    );
};

// acoes = { podeEditar(v), podeApagar(v), travada(v), onEditar(v), onApagar(v) }

export const BotoesVenda = ({ venda, acoes }) => {
    if (!acoes) return null;
    if (acoes.travada?.(venda)) {
        return (
            <span title={tx("Comissão deste mês já foi aprovada para pagamento: a venda não pode ser alterada. Só o Admin reabre o pagamento.")}
                className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
                <Lock className="w-3 h-3" />{tx("Pago")}
            </span>
        );
    }
    const editar = acoes.podeEditar?.(venda);
    const apagar = acoes.podeApagar?.(venda);
    if (!editar && !apagar) return null;
    return (
        <div className="inline-flex items-center gap-1.5">
            {editar && (
                <button type="button" onClick={() => acoes.onEditar(venda)} title={tx("Editar venda")}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-blue-200 bg-white text-[10px] font-black uppercase tracking-widest text-blue-600 hover:bg-blue-50 dark:bg-slate-900 dark:border-blue-500/30 dark:text-blue-400 dark:hover:bg-blue-500/10">
                    <Edit3 className="w-3 h-3" />{tx("Editar")}
                </button>
            )}
            {apagar && (
                <button type="button" onClick={() => acoes.onApagar(venda)} title={tx("Apagar venda (vai para a Lixeira, com motivo)")}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-rose-200 bg-white text-[10px] font-black uppercase tracking-widest text-rose-500 hover:bg-rose-50 dark:bg-slate-900 dark:border-rose-500/30 dark:hover:bg-rose-500/10">
                    <Trash2 className="w-3 h-3" />{tx("Apagar")}
                </button>
            )}
        </div>
    );
};
