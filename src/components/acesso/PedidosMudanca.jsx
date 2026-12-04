import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../avisar.js';
import { responderMudanca, cancelarMudanca } from './acessoBanco.js';
import { NOME_FUNCAO } from './regrasFuncoes.js';
import { dataBr } from './regrasAcesso.js';

// Pedidos de mudança de unidade (03/12/2026, etapa 3): em cima de "Líderes por unidade". Esperando e os
// respondidos nos últimos 7 dias. O banco diz quem pode aprovar/recusar e quem pode cancelar.
const SITUACAO = { AGUARDANDO: 'Aguardando aprovação', APROVADO: 'Aprovado', RECUSADO: 'Recusado', CANCELADO: 'Cancelado' };
const botao = 'h-8 max-md:h-10 px-3 rounded-lg border text-[11px] font-black uppercase';

const PedidosMudanca = ({ pedidos = [], onAprovar, onMudou }) => {
    if (!pedidos.length) return null;
    const agir = async (acao, mensagem) => {
        try { await acao(); avisar(mensagem, 'sucesso'); onMudou(); }
        catch (e) { avisar(e.message || tx('Não foi possível concluir.'), 'erro'); }
    };
    const recusar = (p) => {
        const motivo = window.prompt(tx('Motivo para recusar a mudança de {nome}:', { nome: p.nome }));
        if (motivo === null) return;
        agir(() => responderMudanca({ id: p.id, aprovar: false, resposta: motivo.trim() }), tx('Pedido recusado. Nada mudou.'));
    };
    const cancelar = (p) => {
        if (!window.confirm(tx('Cancelar o pedido de mudança de {nome}?', { nome: p.nome }))) return;
        agir(() => cancelarMudanca(p.id), tx('Pedido cancelado.'));
    };
    return (
        <div className="bg-white rounded-2xl border border-amber-200 overflow-hidden dark:bg-slate-900 dark:border-amber-500/30">
            <p className="px-4 py-2 bg-amber-50 text-[11px] font-black uppercase tracking-widest text-amber-800 flex items-center gap-1.5 dark:bg-amber-500/10 dark:text-amber-300">
                <ArrowRightLeft className="w-4 h-4" />{tx('Pedidos de mudança de unidade')}
            </p>
            {pedidos.map(p => (
                <div key={p.id} className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 dark:border-slate-800">
                    <div className="min-w-0">
                        <p className="text-[13px] font-black uppercase text-slate-800 dark:text-white">{p.nome} · {p.de_unidade} → {p.para_unidade} ({tx(NOME_FUNCAO[p.para_posto])})</p>
                        <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">{tx('Pedido por {quem} em {data}', { quem: p.pedido_por_nome, data: dataBr(String(p.criado_em).slice(0, 10)) })} · {p.motivo}</p>
                        <p className={`text-[12px] font-black ${p.status === 'APROVADO' ? 'text-emerald-600' : p.status === 'RECUSADO' ? 'text-rose-600' : 'text-amber-600'}`}>
                            {tx(SITUACAO[p.status])}{p.decidido_por ? ` · ${p.decidido_por}` : ''}{p.resposta ? ` · ${p.resposta}` : ''}
                        </p>
                    </div>
                    <span className="inline-flex flex-wrap gap-1.5">
                        {p.pode_decidir && <button type="button" onClick={() => onAprovar(p)} className={`${botao} bg-blue-600 border-blue-600 text-white hover:bg-blue-700`}>{tx('Aprovar')}</button>}
                        {p.pode_decidir && <button type="button" onClick={() => recusar(p)} className={`${botao} border-rose-200 text-rose-600 dark:border-rose-500/30 dark:text-rose-300`}>{tx('Recusar')}</button>}
                        {p.pode_cancelar && <button type="button" onClick={() => cancelar(p)} className={`${botao} border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300`}>{tx('Cancelar pedido')}</button>}
                    </span>
                </div>
            ))}
        </div>
    );
};

export default PedidosMudanca;
