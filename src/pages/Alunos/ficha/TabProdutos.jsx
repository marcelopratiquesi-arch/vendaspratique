import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { formatarDataBR } from '../utils.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { CartaoCelular } from '../../../components/celular/Cartao.jsx';
import QuadroPlanoTecace from './QuadroPlanoTecace.jsx';
import { EtiquetaTecace, BotoesVenda } from './AcoesVendaFicha.jsx';
import { temAlgumaAcao } from './vendaNaFicha.js';

const formatMoney = (val) => {
    const n = parseFloat(val);
    if (isNaN(n)) return 'R$ 0,00';
    return new Intl.NumberFormat(localeAtual(), { style: 'currency', currency: 'BRL' }).format(n);
};

// tecace = pagamentos do Tecace do aluno (lidos uma vez na ficha); acoes = Editar/Apagar (10/12/2026)
const TabProdutos = ({ produtos, temVisaoGlobal, tecace: estadoTecace, acoes }) => {
    // Produtos no Tecace (10/12/2026, decisão do dono 1-A): em cima das compras do sistema (mostra tudo: a parte da aba em cima, o resto embaixo; 11/12/2026)
    const tecace = <QuadroPlanoTecace estado={estadoTecace} aba="produtos" />;
    const etiquetasTecace = estadoTecace?.etiquetas; // regra única (Histórico, Fechamento e ficha)
    const comAcoes = temAlgumaAcao(acoes);
    if (!produtos || produtos.length === 0) {
        return (
            <>
            {tecace}
            <div className="py-16 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                <ShoppingBag className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-4" />
                <h4 className="text-sm font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest">{tx("Nenhuma compra avulsa")}</h4>
                <p className="text-xs font-medium text-slate-400 mt-1">{tx("Este aluno não possui histórico de compra de produtos ou serviços.")}</p>
            </div>
            </>
        );
    }

    return (
        <>
        {tecace}
        {/* Celular (26/11/2026): um cartão por compra */}
        <div className="md:hidden space-y-2 animate-[fadeIn_0.2s_ease-out]">
            {produtos.map((p, idx) => (
                <CartaoCelular key={p.id}
                    titulo={<span className={`uppercase ${idx === 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>{String(p.quantidade || 1).padStart(2, '0')}x {p.produto}</span>}
                    subtitulo={`${formatarDataBR(p.data || p.created_at)} · ${p.vendedor || tx("Sistema")}`}
                    direita={<span className="text-sm font-black text-slate-800 dark:text-slate-200">{formatMoney(p.valor)}</span>}>
                    {temVisaoGlobal && p.unidade ? <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{p.unidade}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                        <EtiquetaTecace venda={p} etiquetas={etiquetasTecace} />
                        <BotoesVenda venda={p} acoes={acoes} />
                    </div>
                </CartaoCelular>
            ))}
        </div>
        <div className="hidden md:block animate-[fadeIn_0.2s_ease-out] overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
            <table className="w-full text-left whitespace-nowrap">
                <thead className="bg-slate-50 dark:bg-slate-800/80">
                    <tr>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Qtd")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Item")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Data")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Consultor")}</th>
                        <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right" title={tx("Comissão paga ao consultor por esta venda (não é o preço do produto).")}>{tx("Comissão")}</th>
                        {temVisaoGlobal && <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">{tx("Unidade")}</th>}
                        {comAcoes && <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">{tx("Ações")}</th>}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {produtos.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="px-5 py-4 text-xs font-black text-amber-600 dark:text-amber-400">{String(p.quantidade || 1).padStart(2, '0')}x</td>
                            <td className="px-5 py-4">
                                <div className="flex flex-wrap items-center gap-x-2">
                                    {idx === 0 && <span className="bg-amber-500 w-2 h-2 rounded-full"></span>}
                                    <span className={`text-xs font-black uppercase tracking-tight ${idx === 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>{p.produto}</span>
                                    <EtiquetaTecace venda={p} etiquetas={etiquetasTecace} />
                                </div>
                            </td>
                            <td className="px-5 py-4 text-xs font-bold text-slate-600 dark:text-slate-400">{formatarDataBR(p.data || p.created_at)}</td>
                            <td className="px-5 py-4 text-xs font-bold text-slate-600 dark:text-slate-400 uppercase">{p.vendedor || tx("Sistema")}</td>
                            <td className="px-5 py-4 text-xs font-black text-slate-800 dark:text-slate-200 text-right">{formatMoney(p.valor)}</td>
                            {temVisaoGlobal && <td className="px-5 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">{p.unidade}</td>}
                            {comAcoes && <td className="px-5 py-3 text-right"><BotoesVenda venda={p} acoes={acoes} /></td>}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
        </>
    );
};
export default TabProdutos;