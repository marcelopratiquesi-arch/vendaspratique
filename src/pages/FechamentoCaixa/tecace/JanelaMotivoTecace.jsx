// Janela "Conferir venda com ⚠️ do Tecace" (10/12/2026, decisão do dono 4-B): só confere com um motivo.
// Usada no Fechamento → Conferência e na ficha do aluno (botão Verificar). Motivos em conferirComTecace.js.
import React, { useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import Janela from '../../../components/celular/Janela.jsx';
import EtiquetaTecace from '../../HistoricoVendas/tecace/EtiquetaTecace.jsx';
import { tx } from '../../../i18n/traduzir.js';
import { MOTIVOS_TECACE, MOTIVOS_RENOVACAO, OUTRO_MOTIVO, motivoFinal } from './conferirComTecace.js';

const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

const JanelaMotivoTecace = ({ venda, info, onConfirmar, onFechar }) => {
    // Motivo já encontrado (11/12/2026): pago em outro dia vem marcado
    const renovacao = Boolean(info?.renovacao);
    const motivos = renovacao ? MOTIVOS_RENOVACAO : MOTIVOS_TECACE;
    const [escolhido, setEscolhido] = useState(!renovacao && info?.motivo?.tipo === 'OUTRO_DIA' ? MOTIVOS_TECACE[0] : '');
    const [texto, setTexto] = useState('');
    const [salvando, setSalvando] = useState(false);
    const motivo = motivoFinal(escolhido, texto);

    const confirmar = async () => {
        if (!motivo || salvando) return;
        setSalvando(true);
        try { await onConfirmar(motivo); } finally { setSalvando(false); }
    };

    return (
        <Janela titulo={tx('Conferir venda com ⚠️ no Tecace')} icone={AlertTriangle} onFechar={onFechar} largura={520} modoCelular="baixo"
            rodape={(
                <div className="flex gap-2 justify-end">
                    <button type="button" onClick={onFechar} className="h-11 px-4 rounded-xl border border-slate-200 text-[11px] font-black uppercase tracking-widest text-slate-600 dark:border-slate-700 dark:text-slate-300">{tx('Cancelar')}</button>
                    <button type="button" onClick={confirmar} disabled={!motivo || salvando}
                        className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black uppercase tracking-widest flex items-center gap-1.5">
                        <Check className="w-4 h-4" />{salvando ? tx('Salvando...') : tx('Conferir com este motivo')}
                    </button>
                </div>
            )}>
            <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <p className="text-xs font-black uppercase text-slate-800 dark:text-white">{venda?.nome_aluno || venda?.nome}</p>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{venda?.produto} · {dataBR(venda?.data)} · {venda?.vendedor}</p>
                    <EtiquetaTecace info={info} venda={venda} />
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {renovacao
                        ? tx('No Tecace o aluno já pagava plano antes: pode ser renovação ou troca de plano, que não têm comissão. Se foi venda de verdade, diga o motivo (fica registrado com o seu nome). Se for renovação, não confira: apague a venda no Histórico, com o motivo.')
                        : tx('O Tecace não confirma esta venda. Para conferir, diga o motivo (fica registrado com o seu nome).')}
                </p>
                <div className="space-y-2">
                    {motivos.map(m => (
                        <label key={m} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer text-sm font-bold ${escolhido === m ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'}`}>
                            <input type="radio" name="motivo-tecace" checked={escolhido === m} onChange={() => setEscolhido(m)} className="accent-blue-600" />
                            {tx(m)}
                        </label>
                    ))}
                    {escolhido === OUTRO_MOTIVO && (
                        <input type="text" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200}
                            placeholder={tx('Escreva o motivo')}
                            className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white" />
                    )}
                </div>
            </div>
        </Janela>
    );
};

export default JanelaMotivoTecace;
