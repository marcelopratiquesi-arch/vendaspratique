// ==========================================
// Ficha do aluno → aba Planos: "Plano no Tecace" (10/12/2026, decisões do dono 1-A e 2-B)
// Plano de agora (com Nutri, parcela, renovação) + histórico de pagamentos importados da planilha de Faturamento.
// Só leitura. Não é venda nem comissão (as compras do sistema continuam na tabela de baixo).
// ==========================================
import React, { useState } from 'react';
import { Receipt, Loader2 } from 'lucide-react';
import { resumoPlanoTecace, nomePlanoResumo, GRUPOS_TECACE, tipoItemTecace, ehPago } from '../faturamentoTecace.js';
import { dinheiro, dataCurta, textoAvisoSemSql } from '../planoTecaceTela.js';
import { tx } from '../../../i18n/traduzir.js';

const hojeIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Etiqueta de cada pagamento pelo tipo (decisão do dono 1-A e 2-B, 10/12/2026)
const EtiquetaTipo = ({ tipo }) => {
    if (tipo === 'PLANO') return null;
    const convenio = tipo === 'NUTRI_CONVENIO';
    return (
        <span title={convenio
            ? tx("Nutri de convênio (Gympass, Wellhub...): conta como Nutri, mas não deixa o aluno ativo. A academia é paga pelo convênio, não pelo Tecace.")
            : tx("Produto, diária, taxa ou convênio: fica guardado, mas não conta como plano nem deixa o aluno ativo.")}
            className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-black normal-case ${convenio ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
            {convenio ? tx("Nutri · convênio") : tx("produto")}
        </span>
    );
};

// aba = 'planos' (planos e Nutri) ou 'produtos' (o resto). "Ver tudo" mostra os dois juntos.
const QuadroPlanoTecace = ({ estado, aba = 'planos' }) => {
    const [verTodos, setVerTodos] = useState(false);
    const [verTudo, setVerTudo] = useState(false);

    const { carregando, pagamentos = [], faltaSql, erro } = estado || {};
    if (carregando) {
        return <div className="mb-4 flex items-center gap-2 text-[11px] font-bold text-slate-400"><Loader2 className="w-4 h-4 animate-spin" />{tx("Lendo o plano do Tecace...")}</div>;
    }
    if (faltaSql) return <p className="mb-4 text-[11px] font-bold text-amber-600 dark:text-amber-400">{textoAvisoSemSql()}</p>;
    if (erro || pagamentos.length === 0) return null; // sem planilha importada: a aba continua como sempre

    const daAba = (p) => {
        const tipo = tipoItemTecace(p.plano, p.parcelas);
        return aba === 'produtos' ? tipo === 'PRODUTO' : tipo !== 'PRODUTO';
    };
    const filtrados = verTudo ? pagamentos : pagamentos.filter(daAba);
    const escondidos = pagamentos.length - pagamentos.filter(daAba).length;

    const resumo = (aba === 'planos' || verTudo) ? resumoPlanoTecace(pagamentos, hojeIso()) : null;
    const grupo = resumo ? (GRUPOS_TECACE[resumo.grupo] || GRUPOS_TECACE.OUTROS) : GRUPOS_TECACE.OUTROS;
    const lista = verTodos ? filtrados : filtrados.slice(0, 6);
    const itens = resumo ? [
        { rotulo: tx("Parcela"), valor: resumo.parcelas > 1 ? tx("{p} de {n}", { p: resumo.parcela, n: resumo.parcelas }) : tx("única") },
        { rotulo: tx("Mensalidade"), valor: dinheiro(resumo.valorTotal) },
        { rotulo: tx("Último pagamento"), valor: dataCurta(resumo.ultimoPagamento), alerta: resumo.semPagamento },
        { rotulo: tx("Renova por volta de"), valor: resumo.renovaEm ? dataCurta(resumo.renovaEm) : '—', aviso: resumo.ultimaParcela },
        { rotulo: tx("Pagamento"), valor: resumo.forma || '—' },
    ] : [];

    return (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:bg-slate-900 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 mb-3">
                <Receipt className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{aba === 'produtos' && !verTudo ? tx("Produtos no Tecace") : tx("Plano no Tecace")}</h4>
                {resumo && <span className={`px-2 py-0.5 rounded border text-[10px] font-black uppercase tracking-widest ${grupo.cor}`}>{nomePlanoResumo(resumo)}</span>}
                {resumo?.semPagamento && <span className="px-2 py-0.5 rounded border text-[10px] font-black uppercase tracking-widest bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30">{tx("sem pagamento há {dias} dias", { dias: resumo.diasSemPagar })}</span>}
                {resumo?.convenio && <span title={tx("Nutri de convênio (Gympass, Wellhub...): conta como Nutri, mas não deixa o aluno ativo. A academia é paga pelo convênio, não pelo Tecace.")} className="px-2 py-0.5 rounded border text-[10px] font-black uppercase tracking-widest bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700">{tx("convênio · não deixa ativo")}</span>}
                {resumo?.ultimaParcela && resumo.ativoPeloPagamento && <span className="px-2 py-0.5 rounded border text-[10px] font-black uppercase tracking-widest bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30">{tx("última parcela")}</span>}
                {(escondidos > 0 || verTudo) && (
                    <button type="button" onClick={() => setVerTudo(v => !v)} className="ml-auto text-[10px] font-black uppercase tracking-widest text-blue-600 hover:underline dark:text-blue-400">
                        {verTudo ? (aba === 'produtos' ? tx("Ver só produtos") : tx("Ver só planos")) : tx("Ver tudo (+{qtd})", { qtd: escondidos })}
                    </button>
                )}
            </div>
            {resumo && (
                <div className="flex flex-wrap gap-x-6 gap-y-2 mb-3">
                    {itens.map(it => (
                        <div key={it.rotulo}>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{it.rotulo}</p>
                            <p className={`text-sm font-black ${it.alerta ? 'text-rose-600 dark:text-rose-400' : it.aviso ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-white'}`}>{it.valor}</p>
                        </div>
                    ))}
                </div>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
                <table className="w-full text-left whitespace-nowrap text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/60">
                        <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <th className="px-3 py-2">{tx("Data")}</th>
                            <th className="px-3 py-2">{tx("Plano / Produto")}</th>
                            <th className="px-3 py-2">{tx("Parcela")}</th>
                            <th className="px-3 py-2 text-right">{tx("Valor pago")}</th>
                            <th className="px-3 py-2">{tx("Pagamento")}</th>
                            <th className="px-3 py-2">{tx("Situação")}</th>
                            <th className="px-3 py-2">{tx("Unidade")}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {lista.length === 0 && (
                            <tr><td colSpan={7} className="px-3 py-3 text-center font-bold text-slate-400">{aba === 'produtos' ? tx("Nenhum produto no Tecace.") : tx("Nenhum plano no Tecace.")}</td></tr>
                        )}
                        {lista.map((p, i) => (
                            <tr key={i} className="font-bold text-slate-600 dark:text-slate-300">
                                <td className="px-3 py-2">{dataCurta(p.data)}{p.hora ? ` ${p.hora}` : ''}</td>
                                <td className="px-3 py-2 uppercase text-slate-800 dark:text-white">{p.plano}<EtiquetaTipo tipo={tipoItemTecace(p.plano, p.parcelas)} /></td>
                                <td className="px-3 py-2">{p.parcelas > 1 ? `${p.parcela}/${p.parcelas}` : '1/1'}</td>
                                <td className="px-3 py-2 text-right">{dinheiro(p.valor)}</td>
                                <td className="px-3 py-2 uppercase">{p.forma || '—'}</td>
                                <td className={`px-3 py-2 uppercase ${ehPago(p.status) ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{p.status}</td>
                                <td className="px-3 py-2 uppercase">{p.unidade}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-slate-400">{tx("Vem do Tecace (planilha de Faturamento). Não é venda nem comissão.")}</p>
                {filtrados.length > 6 && (
                    <button type="button" onClick={() => setVerTodos(v => !v)} className="text-[10px] font-black uppercase tracking-widest text-blue-600 hover:underline dark:text-blue-400">
                        {verTodos ? tx("Ver menos") : tx("Ver todos ({qtd})", { qtd: filtrados.length })}
                    </button>
                )}
            </div>
        </div>
    );
};

export default QuadroPlanoTecace;
