// ==========================================
// FICHA DO ALUNO: peças de cada venda nas abas Planos e Produtos (10/12/2026)
// - EtiquetaTecace: a mesma do Histórico e do Fechamento (regra única em HistoricoVendas/tecace/conferenciaTecace.js).
// - BotoesVenda: Verificar (= conferir no Fechamento, decisões 2-B e 3-A) · Editar / Apagar (mesmas regras do Histórico)
//   ou o cadeado "Pago" (mês com comissão aprovada).
// ==========================================
import React from 'react';
import { Edit3, Trash2, Lock, CheckCircle2, ShieldCheck } from 'lucide-react';
import { tx } from '../../../i18n/traduzir.js';
import EtiquetaTecaceUnica from '../../HistoricoVendas/tecace/EtiquetaTecace.jsx';

// A MESMA etiqueta do Histórico e do Fechamento (regra única, decisão do dono 1-A, 10/12/2026)
export const EtiquetaTecace = ({ venda, etiquetas }) => <EtiquetaTecaceUnica info={etiquetas?.[venda?.id]} venda={venda} />;

// acoes = { podeEditar(v), podeApagar(v), podeConferir(v), travada(v), onEditar(v), onApagar(v), onConferir(v) }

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
    const conferir = !venda.conferiu && acoes.podeConferir?.(venda);
    if (!editar && !apagar && !conferir && !venda.conferiu) return null;
    return (
        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
            {venda.conferiu && (
                <span title={tx('Conferida no Fechamento por {quem}', { quem: venda.conferido_por || '—' })}
                    className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />{tx('Conferida')}
                </span>
            )}
            {conferir && (
                <button type="button" onClick={() => acoes.onConferir(venda)} title={tx('Marcar como conferida (a mesma marca da Conferência do Fechamento)')}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-emerald-200 bg-white text-[10px] font-black uppercase tracking-widest text-emerald-600 hover:bg-emerald-50 dark:bg-slate-900 dark:border-emerald-500/30 dark:text-emerald-400 dark:hover:bg-emerald-500/10">
                    <ShieldCheck className="w-3 h-3" />{tx('Verificar')}
                </button>
            )}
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
