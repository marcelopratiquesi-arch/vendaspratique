// Etiqueta "Tecace" embaixo do item da venda (10/12/2026). Desde 11/12/2026 (decisão do dono: "não é só falar que não
// tem, tem que procurar um motivo e me dar ação"): a venda com ⚠️ mostra o MOTIVO (motivosTecace.js) e o botão para
// resolver (ContextoAcoesTecace.jsx), e avisa vendedor desligado ou fora da Equipe da unidade.
import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock, CalendarCheck, Pencil, UserX, RefreshCw } from 'lucide-react';
import { tx } from '../../../i18n/traduzir.js';
import { useAcoesTecace } from './contextoTecace.js';
import { textoDoMotivo, textoDoVendedor } from './textosMotivoTecace.js';

const dia = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');

const MODELOS = {
    CONFIRMADA: { Icone: CheckCircle2, cor: 'text-emerald-600 dark:text-emerald-400', explica: 'O aluno começou um contrato no Tecace (parcela 1) até 1 dia antes ou depois desta venda.' },
    MENSALIDADE: { Icone: AlertTriangle, cor: 'text-amber-700 dark:text-amber-400', explica: 'No Tecace o aluno só pagou a mensalidade de um contrato que já existia: confira se foi venda nova.' },
    NAO_ACHADA: { Icone: XCircle, cor: 'text-rose-600 dark:text-rose-400', explica: 'Nenhum pagamento deste item no Tecace (mesmo CPF) até 1 dia antes ou depois da venda. O motivo provável aparece embaixo.' },
    AGUARDANDO: { Icone: Clock, cor: 'text-slate-500 dark:text-slate-400', explica: 'Ainda não achei no Tecace, mas a planilha importada ainda não chega ao dia seguinte a esta venda.' },
};
// Confirmada, mas o aluno já pagava plano antes (11/12/2026): renovação ou troca de plano não tem comissão
const MODELO_RENOVACAO = { Icone: RefreshCw, cor: 'text-amber-700 dark:text-amber-400', explica: 'O contrato começou no Tecace, mas o aluno já pagava plano nos 45 dias antes. Renovação e troca de plano não têm comissão: confira se foi venda de verdade.' };

const EXPLICA_ITEM = {
    CONFIRMADA: 'O mesmo item foi pago no Tecace (mesmo CPF) até 1 dia antes ou depois desta venda.',
    AGUARDANDO: 'Ainda não achei no Tecace, mas a planilha importada ainda não chega ao dia seguinte a esta venda.',
};

const textoDe = (info) => {
    const p = info.pagamento;
    if (info.renovacao) return tx('Tecace: parece renovação, conferir · já pagava {plano} (parcela {p} de {n}) em {dia}', { plano: info.renovacao.plano, p: info.renovacao.parcela || 1, n: info.renovacao.parcelas || 1, dia: dia(info.renovacao.data) });
    if (info.item && info.estado === 'CONFIRMADA') return tx('Tecace: confirmado · {plano} pago em {dia}', { plano: p.plano, dia: dia(p.data) });
    if (info.item && info.estado === 'NAO_ACHADA') return tx('Tecace: não achado');
    if (info.estado === 'CONFIRMADA') return tx('Tecace: confirmada · {plano} pago em {dia}', { plano: p.plano, dia: dia(p.data) });
    if (info.estado === 'MENSALIDADE') return tx('Tecace: só mensalidade (parcela {p} de {n}, {dia})', { p: p.parcela || 1, n: p.parcelas || 1, dia: dia(p.data) });
    if (info.estado === 'NAO_ACHADA') return tx('Tecace: não achada');
    return tx('Tecace: aguardando a importação');
};

const botao = 'inline-flex items-center gap-1 h-7 max-md:h-9 px-2 rounded-lg border text-[10px] font-black uppercase tracking-widest';

/** Botão de resolver o motivo (se a tela tiver o provedor e a pessoa puder editar a venda). */
export const BotaoMotivo = ({ info, venda }) => {
    const acoes = useAcoesTecace();
    const m = info?.motivo;
    if (!m || !acoes || !venda || !acoes.podeEditar(venda) || venda.conferiu) return null;
    if (m.tipo === 'OUTRO_DIA') return (
        <button type="button" onClick={() => acoes.corrigirData(venda, m.novaData)} className={`${botao} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300`}>
            <CalendarCheck className="w-3 h-3" />{tx('Corrigir a data para {dia}', { dia: dia(m.novaData) })}
        </button>
    );
    if (m.tipo === 'ITEM_DIFERENTE') return (
        <button type="button" onClick={() => acoes.abrirEdicao(venda, { produto: m.itemSugerido || undefined }, textoDoMotivo(info, venda))} className={`${botao} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300`}>
            <Pencil className="w-3 h-3" />{m.itemSugerido ? tx('Trocar o item para {item}', { item: m.itemSugerido }) : tx('Trocar o item')}
        </button>
    );
    if (m.tipo === 'CPF_DIFERENTE') return (
        <button type="button" onClick={() => acoes.abrirEdicao(venda, { cpf: m.cpfNovo, data: m.novaData || undefined }, textoDoMotivo(info, venda))} className={`${botao} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300`}>
            <UserX className="w-3 h-3" />{tx('Trocar o aluno da venda')}
        </button>
    );
    return null;
};

const EtiquetaTecace = ({ info, venda = null }) => {
    if (!info) return null;
    const m = info.renovacao ? MODELO_RENOVACAO : MODELOS[info.estado];
    if (!m) return null;
    const { Icone } = m;
    const motivo = textoDoMotivo(info, venda);
    const vendedor = textoDoVendedor(info, venda);
    return (
        <div className="mt-1 max-w-[340px] whitespace-normal">
            <p className={`flex items-start gap-1 text-[10px] font-bold ${m.cor}`} title={tx((info.item && EXPLICA_ITEM[info.estado]) || m.explica)}>
                <Icone className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{textoDe(info)}</span>
            </p>
            {motivo && <p className="mt-0.5 pl-4 text-[10px] font-bold leading-snug text-slate-600 dark:text-slate-300">{motivo}</p>}
            {vendedor && <p className="mt-0.5 pl-4 text-[10px] font-bold leading-snug text-amber-700 dark:text-amber-400">⚠️ {vendedor}</p>}
            <div className="pl-4 mt-1 empty:hidden"><BotaoMotivo info={info} venda={venda} /></div>
        </div>
    );
};

export default EtiquetaTecace;
