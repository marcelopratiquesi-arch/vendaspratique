import React from 'react';
import { Bookmark } from 'lucide-react';
import { formatarDataBR } from '../utils.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { CartaoCelular } from '../../../components/celular/Cartao.jsx';
import QuadroPlanoTecace from './QuadroPlanoTecace.jsx';

const formatMoney = (val) => {
    const n = parseFloat(val);
    if (isNaN(n)) return 'R$ 0,00';
    return new Intl.NumberFormat(localeAtual(), { style: 'currency', currency: 'BRL' }).format(n);
};

const TabPlanos = ({ planos, temVisaoGlobal, cpf }) => {
    // Plano no Tecace (10/12/2026): em cima das compras do sistema
    const tecace = <QuadroPlanoTecace cpf={cpf} />;
    if (!planos || planos.length === 0) {
        return (
            <>
            {tecace}
            <div className="py-16 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                <Bookmark className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-4" />
                <h4 className="text-sm font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest">{tx("Nenhum plano registado")}</h4>
                <p className="text-xs font-medium text-slate-400 mt-1">{tx("Este aluno não possui compras de planos no histórico.")}</p>
            </div>
            </>
        );
    }

    return (
        <>
        {tecace}
        {/* Celular (26/11/2026): um cartão por compra */}
        <div className="md:hidden space-y-2 animate-[fadeIn_0.2s_ease-out]">
            {planos.map((plano, idx) => (
                <CartaoCelular key={plano.id}
                    titulo={<span className={`uppercase ${idx === 0 ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>{plano.produto}</span>}
                    subtitulo={`${formatarDataBR(plano.data || plano.created_at)} · ${plano.vendedor || tx("Sistema")}`}
                    direita={<span className="text-sm font-black text-slate-800 dark:text-slate-200">{formatMoney(plano.valor)}</span>}>
                    {temVisaoGlobal && plano.unidade ? <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{plano.unidade}</p> : null}
                </CartaoCelular>
            ))}
        </div>
        <div className="hidden md:block animate-[fadeIn_0.2s_ease-out] overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
            <table className="w-full text-left whitespace-nowrap">
                <thead className="bg-slate-50 dark:bg-slate-800/80">
                    <tr>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Plano")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Data")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Consultor")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">{tx("Valor")}</th>
                        {temVisaoGlobal && <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">{tx("Unidade")}</th>}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {planos.map((plano, idx) => (
                        <tr key={plano.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="px-5 py-4">
                                <div className="flex items-center gap-2">
                                    {idx === 0 && <span className="bg-emerald-500 w-2 h-2 rounded-full"></span>}
                                    <span className={`text-xs font-black uppercase tracking-tight ${idx === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>{plano.produto}</span>
                                </div>
                            </td>
                            <td className="px-5 py-4 text-xs font-bold text-slate-600 dark:text-slate-400">{formatarDataBR(plano.data || plano.created_at)}</td>
                            <td className="px-5 py-4 text-xs font-bold text-slate-600 dark:text-slate-400 uppercase">{plano.vendedor || tx("Sistema")}</td>
                            <td className="px-5 py-4 text-xs font-black text-slate-800 dark:text-slate-200 text-right">{formatMoney(plano.valor)}</td>
                            {temVisaoGlobal && <td className="px-5 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">{plano.unidade}</td>}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
        </>
    );
};
export default TabPlanos;