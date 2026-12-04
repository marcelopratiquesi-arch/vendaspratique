// Aviso de plano repetido da Nova Venda (faixa embaixo da linha e janela do motivo). Decisão do dono, 03/12/2026.
import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import { tx } from '../../i18n/traduzir.js';
import { extrairHoraCriacao, toTitleCase } from '../HistoricoVendas/utils.js';
import { DIAS_PLANO_REPETIDO, MOTIVOS_REPETICAO } from './planoRepetido.js';

const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const haQuanto = (dias) => (dias === 0 ? tx('no mesmo dia') : dias === 1 ? tx('há 1 dia') : tx('há {n} dias', { n: dias }));

const Detalhes = ({ aviso }) => (
    <ul className="mt-1 space-y-0.5">
        {aviso.naVenda && <li>• {tx('O mesmo plano está duas vezes nesta venda (ou com quantidade maior que 1).')}</li>}
        {aviso.anteriores.slice(0, 4).map((a, i) => (
            <li key={a.id ?? i}>
                • <strong className="uppercase">{a.produto}</strong>, {haQuanto(a.dias)} ({dataBR(a.dia)}{a.created_at ? ` · ${extrairHoraCriacao(a.created_at)}` : ''}), {a.unidade}{a.vendedor ? `, ${toTitleCase(a.vendedor)}` : ''}
            </li>
        ))}
        {aviso.anteriores.length > 4 && <li>• {tx('e mais {n}', { n: aviso.anteriores.length - 4 })}</li>}
    </ul>
);

const cor = (igual) => (igual
    ? 'text-rose-800 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-500/10 dark:border-rose-500/30'
    : 'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-500/10 dark:border-amber-500/30');

const titulo = (aviso) => (aviso.igual
    ? tx('⚠️ Atenção: este plano já foi lançado para este aluno. Pode ser venda em duplicidade.')
    : tx('⚠️ Este aluno já comprou outro plano nos últimos {dias} dias. Pode ser troca de plano.', { dias: DIAS_PLANO_REPETIDO }));

export const FaixaPlanoRepetido = ({ aviso }) => (
    <div role="alert" className={`order-last w-full basis-full text-[12px] font-semibold border rounded-lg px-3 py-2 ${cor(aviso.igual)}`}>
        <p className="font-bold">{titulo(aviso)}</p>
        <Detalhes aviso={aviso} />
        <p className="mt-1">{tx('O mesmo plano não deve ser relançado antes de {dias} dias da última compra.', { dias: DIAS_PLANO_REPETIDO })}</p>
    </div>
);

// linhas = [{ id, nomeItem, aviso }]
export const JanelaMotivoRepeticao = ({ linhas, onVoltar, onConfirmar }) => {
    const [motivo, setMotivo] = useState('');
    const [detalhe, setDetalhe] = useState('');
    const pronto = motivo && (motivo !== 'OUTRO' || detalhe.trim().length >= 3);
    return (
        <Janela titulo={tx('Lançar mesmo assim?')} icone={AlertTriangle} onFechar={onVoltar} fecharNoFundo={false}
            rodape={<>
                <button type="button" onClick={onVoltar} className="h-11 px-5 rounded-xl border border-slate-300 text-slate-700 text-[13px] font-black uppercase tracking-widest hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{tx('Voltar e conferir')}</button>
                <button type="button" disabled={!pronto} onClick={() => onConfirmar(motivo, detalhe.trim())} className="h-11 px-5 rounded-xl bg-blue-600 text-white text-[13px] font-black uppercase tracking-widest hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed">{tx('Lançar mesmo assim')}</button>
            </>}>
            <div className="space-y-3">
                {linhas.map(l => (
                    <div key={l.id} className={`text-[12px] font-semibold border rounded-xl px-3 py-2 ${cor(l.aviso.igual)}`}>
                        <p className="font-black uppercase">{tx('Lançando agora:')} {l.nomeItem}</p>
                        <Detalhes aviso={l.aviso} />
                    </div>
                ))}
                <fieldset>
                    <legend className="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-2 dark:text-slate-400">{tx('Qual é o motivo?')} *</legend>
                    <div className="space-y-1.5">
                        {MOTIVOS_REPETICAO.map(m => (
                            <label key={m.id} className={`flex items-center gap-2.5 min-h-11 px-3 rounded-xl border cursor-pointer text-[13px] font-bold ${motivo === m.id ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-300' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'}`}>
                                <input type="radio" name="motivo-repeticao" checked={motivo === m.id} onChange={() => setMotivo(m.id)} />{tx(m.rotulo)}
                            </label>
                        ))}
                    </div>
                    {motivo === 'OUTRO' && (
                        <input type="text" autoFocus value={detalhe} onChange={e => setDetalhe(e.target.value)} maxLength={200} placeholder={tx('Escreva o motivo')} aria-label={tx('Escreva o motivo')}
                            className="mt-2 w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13px] outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-700 dark:text-white" />
                    )}
                </fieldset>
            </div>
        </Janela>
    );
};
