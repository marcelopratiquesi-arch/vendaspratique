import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ThumbsDown, ThumbsUp } from 'lucide-react';
import { avisar } from '../../components/avisar.js';
import { localeAtual, tx } from '../../i18n/traduzir.js';
import { votarPergunta } from './bancoPerguntas.js';

// ABA PERGUNTAS — um balão de resposta: texto, linhas, "Considerei", avisos, botões, a conta aberta e o voto
const MAX_LINHAS = 12;
const ddmmaa = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : '');

// "Ajudou / Não ajudou". registro = promessa do número no caderno (a resposta aparece antes de gravar)
const Voto = ({ registro }) => {
    const [voto, setVoto] = useState('');
    const [esperado, setEsperado] = useState('');
    const [enviado, setEnviado] = useState(false);
    const gravar = async (v, texto) => {
        const antes = voto;
        setVoto(v);
        try {
            await votarPergunta(await registro, v, texto);
            return true;
        } catch (e) {
            console.warn('Perguntas: voto não gravado', e?.message || e);
            setVoto(antes);
            avisar(tx('Não consegui guardar o seu voto agora.'), 'atencao');
            return false;
        }
    };
    const enviar = async (e) => {
        e.preventDefault();
        if (esperado.trim() && await gravar('nao', esperado.trim())) setEnviado(true);
    };
    const botao = (ativo, cor) => `h-10 md:h-7 px-3 md:px-2.5 rounded-lg border text-[12px] md:text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${ativo ? `${cor} text-white border-transparent` : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400'}`;
    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <button type="button" aria-pressed={voto === 'sim'} onClick={() => gravar('sim')} className={botao(voto === 'sim', 'bg-emerald-600')}><ThumbsUp className="w-3.5 h-3.5" />{tx('Ajudou')}</button>
                <button type="button" aria-pressed={voto === 'nao'} onClick={() => { setEnviado(false); gravar('nao'); }} className={botao(voto === 'nao', 'bg-rose-600')}><ThumbsDown className="w-3.5 h-3.5" />{tx('Não ajudou')}</button>
            </div>
            {voto === 'nao' && enviado && <p className="text-[12px] font-bold text-emerald-600 dark:text-emerald-400">{tx('Obrigado! O Admin vai ver e me ensinar.')}</p>}
            {voto === 'nao' && !enviado && (
                <form className="flex gap-2 max-w-xl" onSubmit={enviar}>
                    <input value={esperado} onChange={(e) => setEsperado(e.target.value)} maxLength={300} placeholder={tx('O que você esperava de resposta?')} aria-label={tx('O que você esperava de resposta?')}
                        className="flex-1 min-w-0 h-10 md:h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[13px] font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500" />
                    <button type="submit" disabled={!esperado.trim()} className="h-10 md:h-9 px-3 rounded-xl text-[12px] font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700">{tx('Enviar')}</button>
                </form>
            )}
        </div>
    );
};

// "Como cheguei nesse número": a regra usada e as vendas somadas. O nome do aluno só existe aqui (decisão 4-A)
const ComoCheguei = ({ detalhe }) => {
    const [aberto, setAberto] = useState(false);
    const [quantas, setQuantas] = useState(50);
    const faltam = detalhe.vendas.length - quantas;
    return (
        <div>
            <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto} className="h-10 md:h-7 inline-flex items-center gap-1 text-[12px] md:text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline">
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${aberto ? 'rotate-180' : ''}`} />{tx('Como cheguei nesse número')}
            </button>
            {aberto && (
                <div className="mt-1 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-[12px]">
                    {detalhe.regra && <p className="px-3 py-2 font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60">{detalhe.regra}</p>}
                    {detalhe.vendas.length > 0 && (<>
                        <div className="max-h-64 overflow-auto custom-scrollbar">
                            <table className="w-full min-w-[560px]">
                                <thead><tr className="text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    {['Dia', 'Item', 'Qtd', 'Aluno', 'Consultor', 'Unidade'].map(c => <th key={c} className="px-3 py-1.5">{tx(c)}</th>)}
                                </tr></thead>
                                <tbody>{detalhe.vendas.slice(0, quantas).map((v, i) => (
                                    <tr key={`${v.id}-${i}`} className="border-t border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-medium">
                                        <td className="px-3 py-1.5 whitespace-nowrap">{ddmmaa(v.dia)}</td><td className="px-3 py-1.5">{v.produto}</td><td className="px-3 py-1.5 font-bold">{v.qtd}</td>
                                        <td className="px-3 py-1.5">{v.aluno}</td><td className="px-3 py-1.5">{v.vendedor}</td><td className="px-3 py-1.5">{v.unidade}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                        <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 font-bold text-slate-600 dark:text-slate-300">
                            <span>{tx('Total: {n}', { n: Number(detalhe.total).toLocaleString(localeAtual()) })}</span>
                            {faltam > 0 && <button type="button" onClick={() => setQuantas(q => q + 200)} className="text-blue-600 dark:text-blue-400 hover:underline">{tx('Ver mais {n}', { n: Math.min(200, faltam) })}</button>}
                        </div>
                    </>)}
                </div>
            )}
        </div>
    );
};

export const BalaoResposta = ({ r, children }) => {
    const [tudo, setTudo] = useState(false);
    const linhas = tudo ? r.linhas : r.linhas.slice(0, MAX_LINHAS);
    return (
        <div className="max-w-[95%] md:max-w-[88%] w-fit rounded-2xl rounded-tl-sm bg-slate-100 dark:bg-slate-800 px-4 py-3 text-slate-800 dark:text-slate-100">
            <p className="text-[15px] font-bold whitespace-pre-line leading-snug break-words">{r.texto}</p>
            {linhas.length > 0 && <ul className="mt-2 text-[13px] font-medium">{linhas.map((l, i) => <li key={i} className="border-t border-slate-200 dark:border-slate-700 py-1">{l}</li>)}</ul>}
            {r.linhas.length > linhas.length && <button type="button" onClick={() => setTudo(true)} className="mt-1 h-10 md:h-7 text-[12px] font-bold text-blue-600 dark:text-blue-400 hover:underline">{tx('Ver mais {n}', { n: r.linhas.length - linhas.length })}</button>}
            {r.avisos.map(a => <p key={a} className="mt-2 flex gap-1.5 text-[12px] font-semibold text-amber-700 dark:text-amber-400"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{a}</p>)}
            {r.considerei.length > 0 && <p className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{tx('Considerei:')} {r.considerei.join(' · ')}</p>}
            {r.ensinada && <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{tx('Resposta ensinada pelo Admin.')}</p>}
            {children}
        </div>
    );
};

const Resposta = ({ item, aoEscolher }) => {
    const { r, registro } = item;
    return (
        <div className="space-y-2">
            <BalaoResposta r={r} />
            {r.opcoes.length > 0 && !item.escolhida && (
                <div className="flex flex-wrap gap-2">
                    {r.opcoes.map((o, i) => (
                        <button key={i} type="button" onClick={() => aoEscolher(item, o)} className="min-h-10 md:min-h-8 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-500/10 text-[12px] font-bold text-left text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/20">{o.rotulo}</button>
                    ))}
                </div>
            )}
            {r.detalhe && <ComoCheguei detalhe={r.detalhe} />}
            {registro && !r.duvida && <Voto registro={registro} />}
        </div>
    );
};

export default Resposta;
