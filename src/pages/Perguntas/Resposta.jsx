import React, { useState } from 'react';
import { AlertTriangle, Bot, Check, ChevronDown, Copy, ExternalLink, ThumbsDown, ThumbsUp } from 'lucide-react';
import { paraWhatsApp, tomDaMarca } from './motor/cartao.js';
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
    const botao = (ativo, cor) => `w-10 h-10 md:w-7 md:h-7 rounded-full inline-flex items-center justify-center transition-colors ${ativo ? `${cor} text-white` : 'text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400'}`;
    return (
        <>
            <span className="ml-auto inline-flex gap-0.5">
                <button type="button" aria-pressed={voto === 'sim'} title={tx('Ajudou')} aria-label={tx('Ajudou')} onClick={() => gravar('sim')} className={botao(voto === 'sim', 'bg-emerald-600')}><ThumbsUp className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
                <button type="button" aria-pressed={voto === 'nao'} title={tx('Não ajudou')} aria-label={tx('Não ajudou')} onClick={() => { setEnviado(false); gravar('nao'); }} className={botao(voto === 'nao', 'bg-rose-600')}><ThumbsDown className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
            </span>
            {voto === 'nao' && enviado && <p className="basis-full text-[12px] font-bold text-emerald-600 dark:text-emerald-400">{tx('Obrigado! O Admin vai ver e me ensinar.')}</p>}
            {voto === 'nao' && !enviado && (
                <form className="basis-full flex gap-2 max-w-xl" onSubmit={enviar}>
                    <input value={esperado} onChange={(e) => setEsperado(e.target.value)} maxLength={300} placeholder={tx('O que você esperava de resposta?')} aria-label={tx('O que você esperava de resposta?')}
                        className="flex-1 min-w-0 h-10 md:h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[13px] font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500" />
                    <button type="submit" disabled={!esperado.trim()} className="h-10 md:h-9 px-3 rounded-xl text-[12px] font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700">{tx('Enviar')}</button>
                </form>
            )}
        </>
    );
};

// "Como cheguei nesse número": a regra usada e as vendas somadas. O nome do aluno só existe aqui (decisão 4-A)
const ComoCheguei = ({ detalhe }) => {
    const [aberto, setAberto] = useState(false);
    const [quantas, setQuantas] = useState(50);
    const faltam = detalhe.vendas.length - quantas;
    return (
        <div className={aberto ? 'basis-full min-w-0' : ''}>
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

// Cores de cada linha: barra e fundo (a marca colorida já vem no texto)
const CORES = {
    verde: ['bg-emerald-500', 'bg-emerald-50 dark:bg-emerald-500/10'], amarelo: ['bg-amber-400', 'bg-amber-50 dark:bg-amber-500/10'],
    laranja: ['bg-orange-500', 'bg-orange-50 dark:bg-orange-500/10'], vermelho: ['bg-rose-500', 'bg-rose-50 dark:bg-rose-500/10'],
    azul: ['bg-blue-500', 'bg-blue-50 dark:bg-blue-500/10'], roxo: ['bg-violet-500', 'bg-violet-50 dark:bg-violet-500/10'],
    rosa: ['bg-pink-500', 'bg-pink-50 dark:bg-pink-500/10'], cinza: ['bg-slate-400', 'bg-slate-50 dark:bg-slate-800/60'],
};

const Linha = ({ i }) => {
    const [barra, fundo] = CORES[tomDaMarca(i.marca)];
    return (
        <li className={`rounded-xl px-3 py-1.5 ${fundo}`}>
            {/* valor comprido desce para a linha de baixo, em vez de espremer o nome */}
            <div className="flex flex-wrap items-baseline gap-x-2">
                <span aria-hidden="true" className="shrink-0 text-[13px]">{i.marca}</span>
                <span className="flex-1 min-w-[40%] text-[13px] font-bold break-words">{i.nome}</span>
                {i.valor !== '' && <span className="ml-auto max-w-full text-[14px] font-black text-right tabular-nums">{i.valor}</span>}
            </div>
            {i.barra !== undefined && <div className="mt-1 h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-700 overflow-hidden"><div className={`h-full rounded-full ${barra}`} style={{ width: `${Math.min(100, Math.max(0, i.barra * 100))}%` }} /></div>}
            {(i.sub || i.extra) && <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{[i.extra, i.sub].filter(Boolean).join(' · ')}</p>}
        </li>
    );
};

const Bloco = ({ b }) => {
    const [tudo, setTudo] = useState(false);
    const itens = tudo ? b.itens : b.itens.slice(0, MAX_LINHAS);
    return (
        <div className="space-y-1">
            {b.titulo && <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                <span aria-hidden="true" className="text-[14px]">{b.emoji}</span>{b.titulo}
                {b.nota && <span className="ml-auto normal-case tracking-normal rounded-lg bg-blue-600 text-white px-2 py-0.5 text-[11px]">{b.nota}</span>}
            </p>}
            <ul className="space-y-1">{itens.map((i, n) => <Linha key={n} i={i} />)}</ul>
            {b.itens.length > itens.length && <button type="button" onClick={() => setTudo(true)} className="h-10 md:h-7 text-[12px] font-bold text-blue-600 dark:text-blue-400 hover:underline">{tx('Ver mais {n}', { n: b.itens.length - itens.length })}</button>}
        </div>
    );
};

export const BalaoResposta = ({ r }) => {
    const cartao = !!r.titulo || r.blocos.length > 0;
    return (
        <div className={`max-w-full rounded-2xl rounded-tl-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm p-2.5 space-y-2.5 ${cartao ? 'w-full md:w-[520px]' : 'w-fit'}`}>
            <p className="px-1.5 pt-0.5 text-[15px] font-semibold whitespace-pre-line leading-snug break-words">{r.texto}</p>
            {cartao && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    {r.titulo && <p className="px-3 py-2 bg-gradient-to-r from-[#0B1F4B] to-blue-600 text-white text-[12px] font-black uppercase tracking-wide break-words">{r.emoji} {r.titulo}</p>}
                    {r.blocos.length > 0 && <div className="p-2 space-y-3">{r.blocos.map((b, i) => <Bloco key={`${b.titulo}-${i}`} b={b} />)}</div>}
                </div>
            )}
            {r.avisos.map(a => <p key={a} className="px-1.5 flex gap-1.5 text-[12px] font-semibold text-amber-700 dark:text-amber-400"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{a}</p>)}
            {r.considerei.length > 0 && <p className="px-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">{tx('Considerei:')} {r.considerei.join(' · ')}</p>}
            {r.ensinada && <p className="px-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">{tx('Resposta ensinada pelo Admin.')}</p>}
        </div>
    );
};

// Só copia: o sistema nunca envia nada sozinho
const copiarTexto = async (texto) => {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto);
    const area = document.createElement('textarea');
    area.value = texto;
    area.style.position = 'fixed';
    area.style.left = '-999999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copiar não funcionou');
};

const CopiarZap = ({ r }) => {
    const [copiado, setCopiado] = useState(false);
    const copiar = async () => {
        try {
            await copiarTexto(paraWhatsApp(r));
            setCopiado(true);
            avisar(tx('Copiado! Cole no WhatsApp.'), 'sucesso');
            setTimeout(() => setCopiado(false), 2000);
        } catch (e) {
            console.warn('Perguntas: não copiou', e?.message || e);
            avisar(tx('Não consegui copiar neste aparelho.'), 'erro');
        }
    };
    return (
        <button type="button" onClick={copiar} className="h-10 md:h-7 px-3 rounded-full border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-[12px] md:text-[11px] font-bold inline-flex items-center gap-1.5">
            {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{tx('Copiar para o WhatsApp')}
        </button>
    );
};

const BOTAO = 'min-h-10 md:min-h-8 px-3.5 py-1.5 rounded-full border bg-white dark:bg-slate-900 text-[12px] font-bold text-left';
const Botoes = ({ lista, aoEscolher, destaque }) => (
    <div className="flex flex-wrap gap-2">
        {lista.map((o, i) => (
            <button key={i} type="button" onClick={() => aoEscolher(o)} className={`${BOTAO} ${destaque ? 'border-blue-300 dark:border-blue-500/50 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400'}`}>{o.rotulo}</button>
        ))}
    </div>
);

// Uma resposta (ou uma das partes, quando a frase tinha duas perguntas): balão, dúvida em botões e, numa linha só,
// copiar, a conta, "Abrir na tela" e o voto
const Parte = ({ r, escolhida, aoEscolher, aoAbrir, voto }) => {
    const copia = (r.titulo || r.ensinada) && !r.semZap && r.entendeu && !r.duvida && !r.falhou;
    const telas = aoAbrir ? r.telas : [];
    return (
        <div className="space-y-1.5">
            <BalaoResposta r={r} />
            {r.opcoes.length > 0 && !escolhida && <Botoes lista={r.opcoes} aoEscolher={aoEscolher} destaque />}
            {(copia || r.detalhe || telas.length > 0 || voto) && (
                <div className="w-full md:w-[520px] max-w-full flex flex-wrap items-center gap-x-3 gap-y-1">
                    {copia && <CopiarZap r={r} />}
                    {telas.map(t => (
                        <button key={t.rotulo} type="button" onClick={() => aoAbrir(t)} className="h-10 md:h-7 inline-flex items-center gap-1 text-[12px] md:text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline">
                            <ExternalLink className="w-3.5 h-3.5" />{tx(t.rotulo)}{t.unidade ? ` (${t.unidade})` : ''}
                        </button>
                    ))}
                    {r.detalhe && <ComoCheguei detalhe={r.detalhe} />}
                    {voto}
                </div>
            )}
        </div>
    );
};

export const Avatar = () => (
    <span aria-hidden="true" className="w-7 h-7 md:w-8 md:h-8 shrink-0 rounded-full bg-gradient-to-br from-[#0B1F4B] to-blue-500 text-white flex items-center justify-center shadow-sm"><Bot className="w-4 h-4 md:w-5 md:h-5" /></span>
);

// ultima = só a última resposta mostra as próximas perguntas (as de antes já passaram)
const Resposta = ({ item, ultima, aoEscolher, aoAbrir }) => {
    const { r, registro } = item;
    const escolher = (o) => aoEscolher(item, o);
    const partes = r.partes || [r];
    const voto = registro && !r.duvida ? <Voto registro={registro} /> : null;
    return (
        <div className="flex gap-2">
            <Avatar />
            <div className="flex-1 min-w-0 space-y-2">
                {r.continuou && <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{tx('Entendi assim:')} “{r.pergunta}”</p>}
                {partes.map((parte, i) => <Parte key={i} r={parte} escolhida={item.escolhida} aoEscolher={escolher} aoAbrir={aoAbrir} voto={partes.length === 1 ? voto : null} />)}
                {partes.length > 1 && voto && <div className="w-full md:w-[520px] max-w-full flex flex-wrap items-center">{voto}</div>}
                {ultima && r.proximas.length > 0 && !item.escolhida && <Botoes lista={r.proximas} aoEscolher={escolher} />}
            </div>
        </div>
    );
};

export default Resposta;
