import React, { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { temas, EM_BREVE } from './temas.js';

// As perguntas por tema, atrás do botão "Temas" (a conversa ocupa a janela; pedido do dono, 14/12/2026).
// Abre por cima da conversa: no computador de lado, no celular na largura toda
const Temas = ({ ctx, desligado, aoPerguntar, aoFechar }) => {
    const [aberto, setAberto] = useState('manual');
    return (
        <aside aria-label={tx('Temas')} className="absolute inset-y-0 left-0 z-10 w-full md:w-80 overflow-y-auto custom-scrollbar border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shadow-xl p-2">
            <div className="flex items-center justify-between gap-2">
                <p className="px-2 py-1.5 text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx('Temas')}</p>
                <button type="button" onClick={aoFechar} aria-label={tx('Fechar temas')} className="w-10 h-10 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"><X className="w-4 h-4" /></button>
            </div>
            {temas(ctx).map(t => (
                <div key={t.id}>
                    <button type="button" aria-expanded={aberto === t.id} onClick={() => setAberto(a => (a === t.id ? null : t.id))}
                        className={`w-full h-9 px-2 rounded-lg flex items-center gap-2 text-[13px] font-bold text-left ${aberto === t.id ? 'bg-blue-600 text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'}`}>
                        <span aria-hidden="true">{t.emoji}</span><span className="flex-1 truncate">{tx(t.nome)}</span>
                        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${aberto === t.id ? 'rotate-180' : ''}`} />
                    </button>
                    {aberto === t.id && (
                        <div className="py-1.5 pl-2 space-y-1">
                            {t.itens.map(pergunta => (
                                <button key={pergunta} type="button" disabled={desligado} onClick={() => aoPerguntar(pergunta)}
                                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] font-semibold text-left text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 disabled:opacity-50">
                                    {pergunta}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            ))}
            <p className="px-2 pt-4 pb-1.5 text-[11px] font-black uppercase tracking-widest text-slate-400">{tx('Ainda aprendendo')}</p>
            <p className="px-2 pb-2 flex flex-wrap gap-1">
                {EM_BREVE.map(n => <span key={n} className="px-2 py-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-400">{tx(n)}</span>)}
            </p>
        </aside>
    );
};

export default Temas;
