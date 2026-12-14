import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ClipboardCheck, ListChecks, Pencil, Plus, Trash2, XCircle } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import { avisar } from '../../components/avisar.js';
import { localeAtual, tx } from '../../i18n/traduzir.js';
import { responder } from './motor/responder.js';
import { chaveDaPergunta, lacunasDe, preencherLacunas } from './motor/ensino.js';
import { limpar } from './motor/texto.js';
import { fazerProva } from './prova.js';
import { mudancasNaProva } from './fila.js';
import { apagarEnsino, apagarPerguntas, marcarResolvidas, salvarEnsino } from './bancoPerguntas.js';
import { BalaoResposta } from './Resposta.jsx';

// ==========================================
// ABA PERGUNTAS — ENSINAR (só o Admin, permissão 015)
// Prova · perguntas esperando · dicionário · o que já foi ensinado · as últimas 100 do caderno.
// Antes de salvar, refaz a prova com a novidade: se ela estraga uma resposta certa, avisa com um exemplo.
// ==========================================
const PUBLICOS = { TODOS: 'Todos', GESTAO: 'Só gestão', ADMIN: 'Só Admin' };
const campo = 'w-full h-11 md:h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[13px] font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500';
const azul = 'h-11 md:h-9 px-4 rounded-xl text-[12px] font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 inline-flex items-center justify-center gap-1.5';
const claro = 'h-10 md:h-8 px-3 rounded-lg text-[12px] font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1.5';
const icone = 'w-10 h-10 md:w-8 md:h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800';

const Bloco = ({ Icone, titulo, dica, children }) => (
    <section className="space-y-2">
        <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5"><Icone className="w-4 h-4 text-blue-600 dark:text-blue-400" />{titulo}</h3>
        {dica && <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">{dica}</p>}
        {children}
    </section>
);

const tentar = async (fn, sucesso) => {
    try { await fn(); if (sucesso) avisar(sucesso, 'sucesso'); return true; } catch (e) { console.error('Perguntas:', e); avisar(tx('Erro: não foi possível gravar. {m}', { m: e?.message || '' }), 'erro'); return false; }
};

// Aviso "isto estraga respostas que já estavam certas": só segue depois do sim
const deixaPassar = async (antes, depois) => {
    const estragou = await mudancasNaProva(antes, depois);
    if (!estragou.length) return true;
    return window.confirm(tx('Atenção: isto estraga {n} resposta(s) que hoje estão certas. Exemplo: "{p}". Salvar mesmo assim?', { n: estragou.length, p: estragou[0].pergunta }));
};

// ---------- JANELA DE ENSINAR UMA PERGUNTA ----------
const JanelaEnsinar = ({ inicio, ctx, ensino, nome, onFechar, aoSalvar }) => {
    const [pergunta, setPergunta] = useState(inicio.pergunta || '');
    const [modo, setModo] = useState(inicio.modo || 'igual');
    const [valor, setValor] = useState(inicio.valor || inicio.sugestao || '');
    const [publico, setPublico] = useState(inicio.publico || 'TODOS');
    const [previa, setPrevia] = useState(null);
    const [salvando, setSalvando] = useState(false);

    const linha = useMemo(() => ({ tipo: 'resposta', pergunta: pergunta.trim(), modo, valor: valor.trim(), publico }), [pergunta, modo, valor, publico]);
    const ensinoNovo = useMemo(() => ({ ...ensino, respostas: [...ensino.respostas.filter(r => r.id !== inicio.id), linha] }), [ensino, inicio.id, linha]);
    const lacunas = lacunasDe(linha.pergunta);
    const faltando = modo === 'igual' ? lacunasDe(linha.valor).filter(l => !lacunas.includes(l)) : [];
    const repetida = ensino.respostas.find(r => r.id !== inicio.id && limpar(r.pergunta) === limpar(linha.pergunta));
    // Com lacuna, mostra a resposta com um exemplo de verdade
    const exemplo = useMemo(() => {
        const pessoa = ctx.pessoas.find(p => p.ativo !== false && !p.foraDaEquipe) || ctx.pessoas[0];
        return preencherLacunas(linha.pergunta, { pessoa: pessoa?.nome, periodo: 'este mês', unidade: ctx.unidadeTopo || ctx.unidadesPermitidas[0], item: 'Plus' });
    }, [ctx, linha.pergunta]);

    useEffect(() => {
        setPrevia(null);
        if (!linha.pergunta || !linha.valor) return undefined;
        let vivo = true;
        const espera = setTimeout(() => responder(exemplo, ctx, { ...ensinoNovo, respostas: [linha] }).then(r => { if (vivo) setPrevia(r); }), 400);
        return () => { vivo = false; clearTimeout(espera); };
    }, [linha, ensinoNovo, exemplo, ctx]);

    const serve = previa && previa.ensinada && previa.entendeu && !previa.falhou && !faltando.length && !repetida;
    const salvar = async () => {
        setSalvando(true);
        if (await deixaPassar(ensino, ensinoNovo)) {
            const deu = await tentar(async () => {
                await salvarEnsino({ ...linha, quem: nome || null }, inicio.id);
                if (inicio.ids?.length) await marcarResolvidas(inicio.ids);
            }, tx('Ensinado! Já vale para quem perguntar.'));
            if (deu) { aoSalvar(); return; }
        }
        setSalvando(false);
    };

    return (
        <Janela titulo={inicio.id ? tx('Editar o que ensinei') : tx('Ensinar')} largura={620} camada="z-[210]" fecharNoFundo={false} onFechar={onFechar}
            rodape={<><button type="button" onClick={onFechar} className={claro}>{tx('Cancelar')}</button><button type="button" onClick={salvar} disabled={!serve || salvando} className={azul}>{tx('Salvar')}</button></>}>
            <div className="space-y-4 text-[13px] font-medium text-slate-700 dark:text-slate-200">
                {inicio.esperado && <p className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold">{tx('A pessoa esperava:')} {inicio.esperado}</p>}
                <label className="block space-y-1">
                    <span className="font-bold">{tx('Quando perguntarem')}</span>
                    <input value={pergunta} onChange={(e) => setPergunta(e.target.value)} maxLength={300} className={campo} />
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{tx('Para valer para qualquer um, troque o nome por [pessoa], a data por [período], a unidade por [unidade] ou o item por [item].')}</span>
                </label>
                <div className="space-y-2">
                    <span className="font-bold">{tx('Responda')}</span>
                    <div className="flex flex-wrap gap-2">
                        {[['igual', 'Igual a outra pergunta'], ['texto', 'Com um texto escrito']].map(([m, rotulo]) => (
                            <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)} className={`h-10 md:h-8 px-3 rounded-lg text-[12px] font-bold border ${modo === m ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>{tx(rotulo)}</button>
                        ))}
                    </div>
                    {modo === 'igual'
                        ? <input value={valor} onChange={(e) => setValor(e.target.value)} maxLength={300} placeholder={tx('Ex.: quantos planos vendeu este mês?')} className={campo} />
                        : <textarea value={valor} onChange={(e) => setValor(e.target.value)} maxLength={1500} rows={4} className={`${campo} h-auto md:h-auto py-2`} />}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{modo === 'igual'
                        ? tx('A conta é refeita toda vez. Use este para tudo que tem número.')
                        : tx('Só para regras e explicações. Não escreva números aqui: o texto não muda sozinho.')}</p>
                </div>
                <div className="space-y-2">
                    <span className="font-bold">{tx('Quem pode ver')}</span>
                    <div className="flex flex-wrap gap-2">{Object.entries(PUBLICOS).map(([p, rotulo]) => (
                        <button key={p} type="button" aria-pressed={publico === p} onClick={() => setPublico(p)} className={`h-10 md:h-8 px-3 rounded-lg text-[12px] font-bold border ${publico === p ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>{tx(rotulo)}</button>
                    ))}</div>
                </div>
                {repetida && <p className="font-bold text-rose-600 dark:text-rose-400">{tx('Essa pergunta já foi ensinada. Edite a que existe.')}</p>}
                {faltando.length > 0 && <p className="font-bold text-rose-600 dark:text-rose-400">{tx('A resposta usa uma lacuna que não está na pergunta.')}</p>}
                {previa && (
                    <div className="space-y-1">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">{tx('Como vai responder')}{lacunas.length > 0 && ` · ${exemplo}`}</p>
                        {(previa.partes || [previa]).map((parte, i) => <BalaoResposta key={i} r={parte} />)}
                        {!(previa.ensinada && previa.entendeu) && <p className="font-bold text-rose-600 dark:text-rose-400">{tx('Também não entendo essa outra pergunta. Escreva de um jeito que eu já sei responder.')}</p>}
                    </div>
                )}
            </div>
        </Janela>
    );
};

// ---------- DICIONÁRIO ----------
const Dicionario = ({ ensino, nome, recarregar }) => {
    const [de, setDe] = useState('');
    const [para, setPara] = useState('');
    const [salvando, setSalvando] = useState(false);
    const salvar = async (e) => {
        e.preventDefault();
        const novo = { tipo: 'apelido', de: de.trim(), para: para.trim() };
        if (!limpar(novo.de) || !limpar(novo.para)) return;
        if (ensino.apelidos.some(a => limpar(a.de) === limpar(novo.de))) { avisar(tx('Esse apelido já existe. Apague o antigo antes.'), 'atencao'); return; }
        setSalvando(true);
        if (await deixaPassar(ensino, { ...ensino, apelidos: [...ensino.apelidos, novo] })
            && await tentar(() => salvarEnsino({ ...novo, quem: nome || null }), tx('Apelido salvo.'))) { setDe(''); setPara(''); await recarregar(); }
        setSalvando(false);
    };
    const apagar = async (a) => { if (window.confirm(tx('Apagar o apelido "{de}"?', { de: a.de })) && await tentar(() => apagarEnsino(a.id))) recarregar(); };
    return (
        <Bloco Icone={BookOpen} titulo={tx('Dicionário')} dica={tx('Quando falarem uma palavra, entendo outra. Ex.: "marombinha" = Whey.')}>
            <form onSubmit={salvar} className="flex flex-wrap items-center gap-2">
                <input value={de} onChange={(e) => setDe(e.target.value)} maxLength={60} placeholder={tx('Quando falarem...')} aria-label={tx('Quando falarem...')} className={`${campo} flex-1 min-w-[130px]`} />
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                <input value={para} onChange={(e) => setPara(e.target.value)} maxLength={60} placeholder={tx('entenda como...')} aria-label={tx('entenda como...')} className={`${campo} flex-1 min-w-[130px]`} />
                <button type="submit" disabled={salvando || !de.trim() || !para.trim()} className={azul}><Plus className="w-4 h-4" />{tx('Salvar')}</button>
            </form>
            {ensino.apelidos.length > 0 && <ul className="flex flex-wrap gap-2">{ensino.apelidos.map(a => (
                <li key={a.id} className="inline-flex items-center gap-1 pl-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-[12px] font-bold text-slate-700 dark:text-slate-200">
                    {a.de} <ArrowRight className="w-3 h-3 text-slate-400" /> {a.para}
                    <button type="button" onClick={() => apagar(a)} title={tx('Apagar')} aria-label={tx('Apagar')} className={`${icone} hover:text-rose-600`}><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
            ))}</ul>}
        </Bloco>
    );
};

const Ensinar = ({ ctx, pronto, guardando, ensino, caderno, fila, recarregar, nome, aoEditar }) => {
    const [prova, setProva] = useState(null);
    const [verFalhas, setVerFalhas] = useState(false);
    const [aberta, setAberta] = useState(null);
    const [verUltimas, setVerUltimas] = useState(false);
    // Com a janela de ensinar aberta, o Esc fecha só ela
    useEffect(() => { aoEditar(!!aberta); return () => aoEditar(false); }, [aberta, aoEditar]);

    useEffect(() => {
        let vivo = true;
        fazerProva(ensino).then(p => { if (vivo) setProva(p); }).catch(e => console.error('Perguntas: prova', e));
        return () => { vivo = false; };
    }, [ensino]);

    const deixarDeLado = async (g) => { if (await tentar(() => marcarResolvidas(g.ids), tx('Deixada de lado.'))) recarregar(); };
    const apagarFeitas = async (ids) => { if (window.confirm(tx('Apagar do caderno? Não dá para voltar.')) && await tentar(() => apagarPerguntas(ids))) recarregar(); };
    const apagarResposta = async (r) => { if (window.confirm(tx('Apagar o que ensinei para "{p}"?', { p: r.pergunta })) && await tentar(() => apagarEnsino(r.id))) recarregar(); };

    if (!guardando) return <p className="p-6 text-[13px] font-bold text-slate-500 dark:text-slate-400">{tx('Para ensinar, primeiro rode o passo 1 do SQL 2026-12-14-perguntas no Supabase.')}</p>;
    if (!pronto || !caderno) return <p className="p-6 text-[13px] font-bold text-slate-400 animate-pulse">{tx('Carregando os dados...')}</p>;
    const tudoCerto = prova && prova.falhas.length === 0;

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-6">
            <Bloco Icone={ClipboardCheck} titulo={tx('Prova')}>
                {!prova ? <p className="text-[12px] font-bold text-slate-400 animate-pulse">{tx('Fazendo a prova...')}</p> : (
                    <div className={`rounded-xl border px-3 py-2 text-[12px] font-bold ${tudoCerto ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'}`}>
                        <p className="flex items-center gap-1.5">{tudoCerto ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}{tx('{c} de {t} perguntas certas', { c: prova.certas, t: prova.total })}</p>
                        <p className="mt-1 font-semibold opacity-80">{Object.entries(prova.porAssunto).map(([a, n]) => `${tx(a)} ${n.certas}/${n.total}`).join(' · ')}</p>
                        {!tudoCerto && <button type="button" onClick={() => setVerFalhas(v => !v)} className="mt-1 underline">{verFalhas ? tx('Esconder') : tx('Ver o que falhou')}</button>}
                        {verFalhas && <ul className="mt-1 space-y-1 font-medium">{prova.falhas.map((f, i) => <li key={i}>"{f.pergunta}" → {f.recebido.split('\n')[0]}</li>)}</ul>}
                    </div>
                )}
            </Bloco>

            <Bloco Icone={ListChecks} titulo={`${tx('Esperando você ensinar')} (${fila.length})`}>
                {fila.length === 0 && <p className="text-[12px] font-bold text-emerald-600 dark:text-emerald-400">{tx('Nenhuma pergunta esperando.')}</p>}
                <ul className="space-y-2">{fila.map(g => (
                    <li key={g.ids[0]} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                        <p className="text-[13px] font-bold text-slate-800 dark:text-white break-words">{g.pergunta}</p>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {[g.ids.length > 1 && tx('perguntada {n} vezes', { n: g.ids.length }), g.voto === 'nao' ? tx('não ajudou') : tx('não entendi'), g.quem, g.unidade, new Date(g.criado_em).toLocaleDateString(localeAtual())].filter(Boolean).join(' · ')}
                        </p>
                        {g.esperado && <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-400">{tx('A pessoa esperava:')} {g.esperado}</p>}
                        {g.sugestao && <p className="text-[12px] font-semibold text-blue-700 dark:text-blue-300">{tx('A pessoa quis dizer:')} {g.sugestao}</p>}
                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => setAberta({ pergunta: g.pergunta, sugestao: g.sugestao, esperado: g.esperado, ids: g.ids })} className={azul}>{tx('Ensinar')}</button>
                            <button type="button" onClick={() => deixarDeLado(g)} className={claro}>{tx('Deixar de lado')}</button>
                            <button type="button" onClick={() => apagarFeitas(g.ids)} title={tx('Apagar')} aria-label={tx('Apagar')} className={`${icone} hover:text-rose-600`}><Trash2 className="w-4 h-4" /></button>
                        </div>
                    </li>
                ))}</ul>
            </Bloco>

            <Dicionario ensino={ensino} nome={nome} recarregar={recarregar} />

            <Bloco Icone={CheckCircle2} titulo={`${tx('O que já ensinei')} (${ensino.respostas.length})`}>
                <button type="button" onClick={() => setAberta({})} className={claro}><Plus className="w-4 h-4" />{tx('Ensinar uma pergunta nova')}</button>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">{ensino.respostas.map(r => (
                    <li key={r.id} className="py-2 flex items-start gap-2">
                        <div className="flex-1 min-w-0 text-[13px]">
                            <p className="font-bold text-slate-800 dark:text-white break-words">{r.pergunta}</p>
                            <p className="font-medium text-slate-500 dark:text-slate-400 break-words">{r.modo === 'igual' ? tx('igual a:') : tx('texto:')} {r.valor}{r.publico !== 'TODOS' && <span className="ml-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">({tx(PUBLICOS[r.publico])})</span>}</p>
                        </div>
                        <button type="button" onClick={() => setAberta(r)} title={tx('Editar')} aria-label={tx('Editar')} className={`${icone} hover:text-blue-600`}><Pencil className="w-4 h-4" /></button>
                        <button type="button" onClick={() => apagarResposta(r)} title={tx('Apagar')} aria-label={tx('Apagar')} className={`${icone} hover:text-rose-600`}><Trash2 className="w-4 h-4" /></button>
                    </li>
                ))}</ul>
            </Bloco>

            <Bloco Icone={BookOpen} titulo={tx('Caderno: as últimas 100 perguntas')} dica={tx('O caderno guarda 12 meses. CPF, telefone e e-mail são escondidos antes de gravar.')}>
                <button type="button" onClick={() => setVerUltimas(v => !v)} className={claro}>{verUltimas ? tx('Esconder') : tx('Ver o caderno')}</button>
                {verUltimas && <ul className="divide-y divide-slate-100 dark:divide-slate-800">{caderno.ultimas.map(p => (
                    <li key={p.id} className="py-2 flex items-start gap-2 text-[12px]">
                        <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-800 dark:text-white break-words">{p.pergunta}</p>
                            <p className="font-medium text-slate-500 dark:text-slate-400 break-words">{p.resposta}</p>
                            <p className="text-[11px] font-semibold text-slate-400">{[new Date(p.criado_em).toLocaleString(localeAtual(), { dateStyle: 'short', timeStyle: 'short' }), p.quem, p.unidade, !p.respondida && tx('não entendi'), p.voto === 'sim' && tx('ajudou'), p.voto === 'nao' && tx('não ajudou')].filter(Boolean).join(' · ')}</p>
                        </div>
                        <button type="button" onClick={() => setAberta({ pergunta: p.pergunta, sugestao: p.sugestao, esperado: p.esperado, ids: [p.id] })} className={claro}>{tx('Ensinar')}</button>
                        <button type="button" onClick={() => apagarFeitas([p.id])} title={tx('Apagar')} aria-label={tx('Apagar')} className={`${icone} hover:text-rose-600`}><Trash2 className="w-4 h-4" /></button>
                    </li>
                ))}</ul>}
            </Bloco>

            {aberta && <JanelaEnsinar key={aberta.id || chaveDaPergunta(aberta.pergunta || '') || 'nova'} inicio={aberta} ctx={ctx} ensino={ensino} nome={nome}
                onFechar={() => setAberta(null)} aoSalvar={() => { setAberta(null); recarregar(); }} />}
        </div>
    );
};

export default Ensinar;
