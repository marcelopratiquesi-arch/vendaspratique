// Etiqueta "Tecace" embaixo do item da venda de plano (10/12/2026). Só avisa.
import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { tx } from '../../../i18n/traduzir.js';

const dia = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');

const MODELOS = {
    CONFIRMADA: { Icone: CheckCircle2, cor: 'text-emerald-600 dark:text-emerald-400', explica: 'O aluno começou um contrato no Tecace (parcela 1) até 1 dia antes ou depois desta venda.' },
    MENSALIDADE: { Icone: AlertTriangle, cor: 'text-amber-700 dark:text-amber-400', explica: 'No Tecace o aluno só pagou a mensalidade de um contrato que já existia: confira se foi venda nova.' },
    NAO_ACHADA: { Icone: XCircle, cor: 'text-rose-600 dark:text-rose-400', explica: 'Nenhum pagamento de plano deste CPF no Tecace até 1 dia antes ou depois da venda: confira a venda (CPF, data ou se foi paga).' },
    AGUARDANDO: { Icone: Clock, cor: 'text-slate-500 dark:text-slate-400', explica: 'Ainda não achei no Tecace, mas a planilha importada ainda não chega ao dia seguinte a esta venda.' },
};

// Produto e serviço (5-A): o mesmo item pago no Tecace até 1 dia antes ou depois
const EXPLICA_ITEM = {
    CONFIRMADA: 'O mesmo item foi pago no Tecace (mesmo CPF) até 1 dia antes ou depois desta venda.',
    NAO_ACHADA: 'Nenhum pagamento deste item no Tecace (mesmo CPF) até 1 dia antes ou depois: confira a venda (CPF, data ou se foi paga). O nome pode estar escrito diferente nos dois sistemas.',
    AGUARDANDO: 'Ainda não achei no Tecace, mas a planilha importada ainda não chega ao dia seguinte a esta venda.',
};

const textoDe = (info) => {
    const p = info.pagamento;
    if (info.item && info.estado === 'CONFIRMADA') return tx('Tecace: confirmado · {plano} pago em {dia}', { plano: p.plano, dia: dia(p.data) });
    if (info.item && info.estado === 'NAO_ACHADA') return tx('Tecace: não achado');
    if (info.estado === 'CONFIRMADA') return tx('Tecace: confirmada · {plano} pago em {dia}', { plano: p.plano, dia: dia(p.data) });
    if (info.estado === 'MENSALIDADE') return tx('Tecace: só mensalidade (parcela {p} de {n}, {dia})', { p: p.parcela || 1, n: p.parcelas || 1, dia: dia(p.data) });
    if (info.estado === 'NAO_ACHADA') return tx('Tecace: não achada');
    return tx('Tecace: aguardando a importação');
};

const EtiquetaTecace = ({ info }) => {
    if (!info) return null;
    const m = MODELOS[info.estado];
    if (!m) return null;
    const { Icone } = m;
    return (
        <p className={`mt-1 flex items-start gap-1 text-[10px] font-bold whitespace-normal max-w-[320px] ${m.cor}`} title={tx((info.item && EXPLICA_ITEM[info.estado]) || m.explica)}>
            <Icone className="w-3 h-3 shrink-0 mt-0.5" />
            <span>{textoDe(info)}</span>
        </p>
    );
};

export default EtiquetaTecace;
