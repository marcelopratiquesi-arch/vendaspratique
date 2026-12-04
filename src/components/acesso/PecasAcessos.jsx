import React, { useEffect, useState } from 'react';
import { MoreHorizontal, Search } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import CopyButton from '../../pages/HistoricoVendas/CopyButton.jsx';
import { telefoneBonito } from './regrasAcesso.js';

// ==========================================
// PEÇAS DA TELA DE ACESSOS (04/12/2026): o mesmo padrão em todas as abas — pessoa com as iniciais, ações no "⋯",
// filtros em botões redondos com a busca ao lado e a tabela de uma linha por pessoa.
// ==========================================

const iniciais = (nome) => String(nome || '?').trim().split(/\s+/).filter((p, i, a) => i === 0 || i === a.length - 1).map(p => p[0]).join('').toUpperCase();
const soNumeros = (t) => String(t || '').replace(/\D/g, '');

export const Cartao = ({ pessoa, etiqueta, detalhe, menu, children }) => {
    const nome = pessoa.nome || pessoa.email;
    return (
        <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-full bg-blue-100 text-blue-700 text-[12px] font-black inline-flex items-center justify-center dark:bg-blue-500/20 dark:text-blue-300">{iniciais(nome)}</div>
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] font-black uppercase text-slate-800 truncate max-md:whitespace-normal dark:text-white">{nome}</span>
                    {etiqueta}
                </p>
                {pessoa.email && <p className="flex items-center gap-1 min-w-0 text-[12px] font-medium text-slate-500 dark:text-slate-400"><span className="truncate max-md:break-all max-md:whitespace-normal">{pessoa.email}</span><CopyButton textToCopy={pessoa.email} label={tx('Copiar e-mail')} /></p>}
                {(pessoa.telefone || detalhe) && (
                    <p className="flex flex-wrap items-center gap-x-1 text-[12px] font-medium text-slate-500 dark:text-slate-400">
                        {pessoa.telefone && <><span className="whitespace-nowrap">{telefoneBonito(pessoa.telefone)}</span><CopyButton textToCopy={soNumeros(pessoa.telefone)} label={tx('Copiar telefone')} />{detalhe && <span>·</span>}</>}
                        {detalhe}
                    </p>
                )}
                {children}
            </div>
            {menu}
        </div>
    );
};

// Botão "⋯" com o menu da pessoa. Fecha ao clicar fora ou com Esc. Sem itens, não aparece.
// A linha que tem o menu não pode ter overflow-hidden nem opacity (o menu ficaria cortado ou por baixo).
export const Menu = ({ itens, nome }) => {
    const [aberto, setAberto] = useState(false);
    useEffect(() => {
        if (!aberto) return undefined;
        const tecla = (e) => { if (e.key === 'Escape') setAberto(false); };
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [aberto]);
    if (!itens.length) return null;
    return (
        <div className="relative shrink-0">
            <button type="button" onClick={() => setAberto(v => !v)} aria-expanded={aberto} aria-label={tx('Ações de {nome}', { nome })}
                className={`w-9 h-9 max-md:w-10 max-md:h-10 rounded-lg border inline-flex items-center justify-center ${aberto ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                <MoreHorizontal className="w-4 h-4" />
            </button>
            {aberto && (<>
                <div className="fixed inset-0 z-30" onClick={() => setAberto(false)} />
                <div role="menu" className="absolute right-0 top-full mt-1 z-40 w-64 p-1.5 rounded-xl bg-white border border-slate-200 shadow-xl dark:bg-slate-900 dark:border-slate-700">
                    {itens.map(item => (
                        <button key={item.rotulo} type="button" role="menuitem" onClick={() => { setAberto(false); item.acao(); }}
                            className={`w-full min-h-[38px] px-3 rounded-lg text-left text-[13px] font-bold ${item.perigo
                                ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                            {item.rotulo}
                        </button>
                    ))}
                </div>
            </>)}
        </div>
    );
};

// chips: [{ id, rotulo, qtd, alerta }]
export const Filtros = ({ chips = [], valor, onValor, busca, onBusca, placeholder, children }) => (
    <div className="flex flex-wrap items-center gap-2 p-2.5 bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
        {chips.map(c => (
            <button key={c.id} type="button" onClick={() => onValor(c.id)} aria-pressed={valor === c.id}
                className={`h-8 max-md:h-10 px-3 rounded-full text-[12px] font-black ${valor === c.id ? 'bg-blue-600 text-white'
                    : c.alerta && c.qtd ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                {c.rotulo}{c.qtd !== undefined && ` ${c.qtd}`}
            </button>
        ))}
        {onBusca && (
            <label className="ml-auto w-full sm:w-72 h-9 max-md:h-10 px-3 rounded-xl border border-slate-200 flex items-center gap-2 focus-within:ring-2 focus-within:ring-blue-500 dark:border-slate-700">
                <Search className="w-4 h-4 text-slate-400" />
                <input value={busca} onChange={e => onBusca(e.target.value)} placeholder={placeholder} className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-semibold text-slate-800 dark:text-white" />
            </label>
        )}
        {children}
    </div>
);

// Tabela de linhas (a partir de lg); abaixo disso cada linha vira um bloco. "grade" = classes lg:grid-cols-[...]
export const Tabela = ({ grade, titulos, children, className = '' }) => (
    <div className={`bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800 ${className}`}>
        <div className={`hidden lg:grid gap-4 px-4 py-2.5 rounded-t-2xl bg-slate-50 border-b border-slate-200 dark:bg-slate-800/60 dark:border-slate-800 ${grade}`}>
            {titulos.map((t, i) => <span key={i} className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{t}</span>)}
        </div>
        {children}
    </div>
);
export const LinhaTabela = ({ grade, children }) => (
    <div className={`grid grid-cols-1 gap-2 px-4 py-3 border-b border-slate-100 last:border-0 lg:gap-4 lg:items-center dark:border-slate-800 ${grade}`}>{children}</div>
);
