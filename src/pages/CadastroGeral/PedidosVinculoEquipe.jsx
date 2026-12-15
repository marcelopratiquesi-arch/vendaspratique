import React, { useEffect, useState, useCallback } from 'react';
import { Link2, Check, X, Clock } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { avisar } from '../../components/avisar.js';
import { listarPedidos, decidirPedido, avisarEquipeMudou, EVENTO_EQUIPE_MUDOU } from './vinculosEquipe.js';

// ==========================================
// PEDIDOS PARA VINCULAR COLABORADOR A OUTRA UNIDADE (15/12/2026, decisão do dono)
// O Líder vê que a pessoa já é de outra unidade e PEDE; o Admin ou o Mentor (das unidades envolvidas) aprovam ou recusam.
// Quem pediu vê o andamento. Só aparece quando há pedido aguardando ou respondido nos últimos 7 dias.
// ==========================================
const diasAtras = (iso) => {
    const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return d <= 0 ? tx('hoje') : d === 1 ? tx('ontem') : tx('há {qtd} dias', { qtd: d });
};

const PedidosVinculoEquipe = () => {
    const [pedidos, setPedidos] = useState([]);
    const [ocupado, setOcupado] = useState(null);

    const ler = useCallback(async () => { setPedidos(await listarPedidos()); }, []);
    useEffect(() => {
        ler();
        window.addEventListener(EVENTO_EQUIPE_MUDOU, ler);
        return () => window.removeEventListener(EVENTO_EQUIPE_MUDOU, ler);
    }, [ler]);

    const responder = async (p, aprovar) => {
        let resposta = null;
        if (!aprovar) { resposta = window.prompt(tx('Motivo da recusa (opcional):')); if (resposta === null) return; }
        setOcupado(p.id);
        try {
            await decidirPedido(p.id, aprovar, resposta);
            avisar(aprovar ? tx('{nome} agora também trabalha em {destino}.', { nome: p.colaborador_nome, destino: p.unidade_destino }) : tx('Pedido recusado.'), aprovar ? 'sucesso' : 'atencao');
            avisarEquipeMudou();
        } catch (e) {
            avisar(tx('Não foi possível responder: {erro}', { erro: e.message }), 'erro');
        } finally {
            setOcupado(null);
            ler();
        }
    };

    if (!pedidos.length) return null;
    const aguardando = pedidos.filter(p => p.status === 'AGUARDANDO');
    return (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 dark:bg-blue-500/10 dark:border-blue-500/30">
            <p className="text-[11px] font-black text-blue-800 uppercase tracking-widest inline-flex items-center gap-1.5 dark:text-blue-300">
                <Link2 className="w-3.5 h-3.5" />
                {aguardando.length ? tx('{qtd} pedido(s) para vincular colaborador a outra unidade', { qtd: aguardando.length }) : tx('Pedidos de vínculo (últimos 7 dias)')}
            </p>
            <ul className="mt-2 space-y-1.5">
                {pedidos.map(p => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-slate-700 dark:text-slate-200">
                        <span className="font-black uppercase">{p.colaborador_nome}</span>
                        <span className="text-slate-500 dark:text-slate-400">{p.unidade_origem || '—'} → <span className="text-blue-700 dark:text-blue-300">{p.unidade_destino}</span></span>
                        <span className="text-slate-400 text-[11px] font-semibold">{tx('pedido por {quem}', { quem: p.pedido_por_nome || p.pedido_por })} · {diasAtras(p.criado_em)}</span>
                        {p.motivo && <span className="text-slate-500 text-[11px] font-semibold">“{p.motivo}”</span>}
                        <span className="flex-1" />
                        {p.status === 'AGUARDANDO' && p.pode_decidir && (
                            <span className="inline-flex gap-1.5">
                                <button type="button" disabled={ocupado === p.id} onClick={() => responder(p, true)} className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1 disabled:opacity-50"><Check className="w-3.5 h-3.5" />{tx('Aprovar')}</button>
                                <button type="button" disabled={ocupado === p.id} onClick={() => responder(p, false)} className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1 disabled:opacity-50 dark:bg-slate-900 dark:border-rose-500/30"><X className="w-3.5 h-3.5" />{tx('Recusar')}</button>
                            </span>
                        )}
                        {p.status === 'AGUARDANDO' && !p.pode_decidir && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-300"><Clock className="w-3.5 h-3.5" />{tx('Aguardando o Mentor ou o Admin')}</span>
                        )}
                        {p.status === 'APROVADO' && <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-300">{tx('Aprovado')}</span>}
                        {p.status === 'RECUSADO' && <span className="text-[10px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-300">{tx('Recusado')}{p.resposta ? ` · ${p.resposta}` : ''}</span>}
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default PedidosVinculoEquipe;
