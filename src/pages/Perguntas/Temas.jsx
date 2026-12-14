import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { temas, EM_BREVE } from './temas.js';

// Barra lateral com as perguntas por tema. Só no computador: no celular a tela de abertura já basta (dono, 14/12/2026)
const Temas = ({ ctx, desligado, aoPerguntar }) => {
    const [aberto, setAberto] = useState('dashboard');
    return (
        <aside aria-label={tx('Temas')} className="hidden md:block w-72 shrink-0 overflow-y-auto custom-scrollbar border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-2">
            <p className="px-2 py-1.5 text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx('Temas')}</p>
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
