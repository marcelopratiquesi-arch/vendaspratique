// Faixa "o dia que fez e o dia que não fez" da importação do Faturamento (decisão do dono, 12/12/2026).
// Os últimos 7 dias úteis da unidade: verde = a planilha já cobre aquele dia (com a hora e o nome de quem importou,
// quando há registro), vermelho = não cobre, cinza = antes de 11/12 (ainda não se cobrava). Só leitura. Regras em importacaoTecace.js.
import React from 'react';
import { tx } from '../../i18n/traduzir.js';

const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = (iso) => SEMANA[new Date(`${iso}T12:00:00`).getDay()];
const FUSO = 'America/Sao_Paulo';
const quandoTexto = (quando) => {
    if (!quando) return '';
    const d = new Date(quando);
    const dia = d.toLocaleDateString('sv-SE', { timeZone: FUSO });
    const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: FUSO });
    const ontem = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: FUSO });
    const hora = d.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
    return `${dia === hoje ? tx('hoje') : dia === ontem ? tx('ontem') : ddmm(dia)} ${hora}`;
};
const nomeDoEmail = (email) => String(email || '').split('@')[0];

const CLASSE = {
    feito: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    falta: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    antes: 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
};

const ImportacaoHistorico = ({ historico }) => {
    if (!historico) return null;
    const { dias, ultima, temRegistro } = historico;
    return (
        <div className="mt-1.5 space-y-1">
            <div className="flex flex-wrap gap-1">
                {dias.map(d => {
                    const dica = d.estado === 'feito'
                        ? `${diaSemana(d.data)} ${ddmm(d.data)}: ${tx('planilha cobre este dia')}${d.quando ? ` — ${tx('importada {quando}', { quando: quandoTexto(d.quando) })}${d.por ? ` · ${nomeDoEmail(d.por)}` : ''}` : ''}`
                        : d.estado === 'falta' ? `${diaSemana(d.data)} ${ddmm(d.data)}: ${tx('planilha NÃO cobre este dia')}` : `${diaSemana(d.data)} ${ddmm(d.data)}: ${tx('ainda não se cobrava')}`;
                    return (
                        <span key={d.data} title={dica} aria-label={dica}
                            className={`h-5 px-1.5 rounded-md text-[10px] font-black uppercase tracking-wide inline-flex items-center gap-0.5 cursor-default ${CLASSE[d.estado]}`}>
                            {d.estado === 'feito' ? '✓' : d.estado === 'falta' ? '✗' : '·'} {tx(diaSemana(d.data))} {d.data.slice(8, 10)}
                        </span>
                    );
                })}
            </div>
            {ultima ? (
                <p className="text-[10px] font-bold text-slate-400">{tx('Última importação: {quando}', { quando: quandoTexto(ultima.quando) })}{ultima.por ? ` · ${nomeDoEmail(ultima.por)}` : ''}</p>
            ) : temRegistro ? <p className="text-[10px] font-bold text-slate-400">{tx('Nenhuma importação registrada')}</p> : null}
        </div>
    );
};

export default ImportacaoHistorico;
