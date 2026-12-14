import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Bot, Building2, Eraser, GraduationCap, MessageCircleQuestion, Mic, Send, Square } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { responder } from './motor/responder.js';
import { memoriaViva, MINUTOS_DE_MEMORIA } from './motor/memoria.js';
import { montarContexto } from './dados.js';
import { gravarPergunta, lerCaderno, lerEnsino } from './bancoPerguntas.js';
import { paraEnsinar } from './fila.js';
import { useMicrofone } from './useMicrofone.js';
import Resposta, { Avatar } from './Resposta.jsx';
import Ensinar from './Ensinar.jsx';
import Temas from './Temas.jsx';
import { sugestoesDeAbertura } from './temas.js';

// ==========================================
// ABA PERGUNTAS (decisão do dono, 14/12/2026; docs/modelo-perguntas.md): conversa em balões por cima da tela atual,
// com cara de conversa (janela estreita, o assistente cumprimenta, temas atrás de um botão).
// Sem IA paga. Só lê. A resposta usa as contas das telas e o login da própria pessoa.
// Fica montada no App (fora do <main>) para a conversa não se perder ao fechar, trocar de tela ou de unidade.
// ==========================================
const ERROS_MICROFONE = {
    'not-allowed': 'O microfone está bloqueado neste aparelho. Libere no cadeado ao lado do endereço do site.',
    'service-not-allowed': 'O microfone está bloqueado neste aparelho. Libere no cadeado ao lado do endereço do site.',
    'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
    'audio-capture': 'Não achei um microfone neste aparelho.',
    network: 'Sem internet para ouvir agora. Escreva a pergunta.',
};
const SEM_ENSINO = { apelidos: [], respostas: [] };
const JanelaPerguntas = ({ aberta, onFechar, aoAbrirTela, usuario, unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo, rotuloTodas, equipe, planos, produtos, servicos, vendas, vendasProntas }) => {
    const podeEnsinar = !!usuario?.pode?.('015');
    const [texto, setTexto] = useState('');
    const [conversa, setConversa] = useState([]); // { chave, pergunta?, r?, registro?, escolhida? }
    const [memoria, setMemoria] = useState(null); // a pergunta de antes (motor/memoria.js); some em 15 minutos ou em "Nova conversa"
    const [pensando, setPensando] = useState(false);
    const [ensinando, setEnsinando] = useState(false);
    const [editando, setEditando] = useState(false);
    const [verTemas, setVerTemas] = useState(false);
    const [ensino, setEnsino] = useState(SEM_ENSINO);
    const [caderno, setCaderno] = useState(null);
    const [fila, setFila] = useState([]);
    const [guardando, setGuardando] = useState(true); // false = falta rodar o SQL
    const proximaChave = useRef(1);
    const fimRef = useRef(null);
    const ultimaRef = useRef(null);
    const campoRef = useRef(null);
    const { temMicrofone, ouvindo, ouvir, parar, largar } = useMicrofone({
        aoOuvir: setTexto,
        aoFalhar: (e) => avisar(tx(ERROS_MICROFONE[e] || 'Não consegui ouvir agora. Escreva a pergunta.'), 'atencao'),
    });

    const ctx = useMemo(() => (aberta && usuario?.pode ? montarContexto({
        dono: usuario.email, papel: usuario.role, nomeUsuario: usuario.nome, pode: usuario.pode,
        unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo, equipe, planos, produtos, servicos, vendasApp: vendas, vendasAppProntas: vendasProntas,
    }) : null), [aberta, usuario, unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo, equipe, planos, produtos, servicos, vendas, vendasProntas]);
    const pronto = !!ctx && planos.length > 0 && unidadesTodas.length > 0 && equipe.length > 0;

    const recarregar = useCallback(async () => {
        try {
            const [e, c] = await Promise.all([lerEnsino(), podeEnsinar ? lerCaderno() : null]);
            setEnsino(e); setCaderno(c); setGuardando(true);
        } catch (e) {
            console.warn('Perguntas: caderno indisponível (rodar sql/2026-12-14-perguntas/1_perguntas.sql)', e?.message || e);
            setGuardando(false);
        }
    }, [podeEnsinar]);
    useEffect(() => { if (aberta) recarregar(); else largar(); }, [aberta, recarregar, largar]);

    // Fila do Ensinar: refaz as perguntas antes de mostrar (a que ela já entende sai sozinha)
    useEffect(() => {
        if (!caderno || !pronto) return undefined;
        let vivo = true;
        paraEnsinar(caderno.aberto, ensino, ctx).then(f => { if (vivo) setFila(f); }).catch(e => console.warn('Perguntas: fila do Ensinar', e));
        return () => { vivo = false; };
    }, [caderno, ensino, ctx, pronto]);

    // Resposta pronta: mostra a partir da pergunta (resposta comprida não começa pelo fim)
    useEffect(() => {
        if (!conversa.length) return;
        const pronta = !pensando && ultimaRef.current;
        (pronta || fimRef.current)?.scrollIntoView({ block: pronta ? 'start' : 'nearest', behavior: 'smooth' });
    }, [conversa, pensando]);
    // No celular não abre o teclado sozinho
    useEffect(() => { if (aberta && !ensinando && window.matchMedia('(min-width: 768px)').matches) campoRef.current?.focus(); }, [aberta, ensinando]);

    const guardar = (dados) => {
        if (!guardando) return null;
        const promessa = gravarPergunta({ ...dados, unidade: unidadeTopo || 'TODAS' });
        promessa.catch(e => console.warn('Perguntas: não gravou no caderno', e?.message || e));
        return promessa;
    };

    // mostrar = o balão azul (o texto da pergunta ou o botão tocado); registroAnterior = linha do caderno que a escolha completa;
    // inteira = a pergunta já vem completa (botão): não junta com a de antes
    const perguntar = async (bruta, { mostrar, escolhas = {}, registroAnterior = null, inteira = false } = {}) => {
        const pergunta = String(bruta).trim().slice(0, 300);
        if (!pergunta || pensando || !pronto) return;
        largar();
        setPensando(true); setTexto(''); setVerTemas(false);
        const chave = proximaChave.current++;
        setConversa(c => [...c, { chave, pergunta: mostrar || pergunta }]);
        const antes = memoriaViva(memoria);
        const r = await responder(pergunta, ctx, ensino, escolhas, inteira ? null : antes);
        setMemoria(r.memoria || antes);
        let registro = null;
        if (!r.falhou && registroAnterior) {
            registro = registroAnterior.then(id => gravarPergunta({ id, pergunta: r.pergunta || pergunta, r }));
            registro.catch(e => console.warn('Perguntas: não gravou a escolha', e?.message || e));
        } else if (!r.falhou) registro = guardar({ pergunta: r.pergunta || pergunta, r }); // a pergunta inteira: "e ontem?" sozinho não diz nada ao Admin
        setConversa(c => c.map(x => (x.chave === chave ? { ...x, original: r.pergunta || pergunta, r, registro } : x)));
        setPensando(false);
    };

    const escolher = (item, opcao) => {
        if (pensando || !pronto) return;
        setConversa(c => c.map(x => (x.chave === item.chave ? { ...x, escolhida: true } : x)));
        // Botão que já leva a pergunta inteira (próxima pergunta, "ela" escolhida, uma das duas perguntas)
        if (opcao.pergunta && !opcao.sugestao) { perguntar(opcao.pergunta, { mostrar: opcao.rotulo, escolhas: opcao.escolhas, inteira: true }); return; }
        if (opcao.escolhas) { perguntar(item.original, { mostrar: opcao.rotulo, escolhas: opcao.escolhas, registroAnterior: item.registro, inteira: true }); return; }
        // "Você quis dizer": a ligação fica sugerida para o Admin ensinar com um toque
        if (opcao.sugestao && item.registro) item.registro.then(id => gravarPergunta({ id, pergunta: item.original, r: item.r, sugestao: opcao.pergunta })).catch(() => {});
        perguntar(opcao.pergunta, { inteira: true });
    };
    const novaConversa = () => {
        // Começa do zero: some a conversa da tela e voltam as sugestões (o caderno do Admin continua guardado)
        setMemoria(null);
        setConversa([]);
        setTexto('');
        setVerTemas(false);
        campoRef.current?.focus();
    };

    if (!aberta) return null;
    const onde = unidadeTopo || (unidadesPermitidas.length === 1 ? unidadesPermitidas[0] : rotuloTodas || tx('Todas as unidades'));
    // O login da Recepção é da unidade, não da pessoa: cumprimenta sem nome
    const primeiro = usuario?.role === 'RECEPCAO' ? '' : String(usuario?.nome || '').trim().split(/\s+/)[0];
    const nome = primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : '';
    const balao = 'rounded-2xl rounded-tl-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm';

    return (
        <Janela titulo={tx('Assistente Pratique')} icone={Bot} onFechar={editando ? undefined : onFechar} largura={ensinando ? 1100 : 720} alta classeCorpo="p-0" fecharNoFundo={!ensinando}
            subtitulo={<span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5 shrink-0" />{onde}</span>}>
            <div className="h-full flex flex-col">
                {podeEnsinar && (
                    <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex gap-1.5">
                        {[[false, MessageCircleQuestion, 'Perguntar'], [true, GraduationCap, 'Ensinar']].map(([v, Icone, rotulo]) => (
                            <button key={rotulo} type="button" aria-pressed={ensinando === v} onClick={() => { setEnsinando(v); if (v) recarregar(); }}
                                className={`h-10 md:h-8 px-3 rounded-lg text-[12px] font-bold inline-flex items-center gap-1.5 ${ensinando === v ? 'bg-blue-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                                <Icone className="w-4 h-4" />{tx(rotulo)}
                                {v && fila.length > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black inline-flex items-center justify-center">{fila.length}</span>}
                            </button>
                        ))}
                    </div>
                )}
                {!guardando && podeEnsinar && <p className="shrink-0 px-4 py-2 text-[12px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10">{tx('Respondo normalmente, mas ainda não guardo as perguntas: falta rodar o passo 1 do SQL 2026-12-14-perguntas.')}</p>}
                {ensinando ? (
                    <Ensinar ctx={ctx} pronto={pronto} guardando={guardando} ensino={ensino} caderno={caderno} fila={fila} recarregar={recarregar} nome={usuario?.nome} aoEditar={setEditando} />
                ) : (<div className="flex-1 min-h-0 flex flex-col">
                    <div className="relative flex-1 min-h-0 flex flex-col">
                    {verTemas && pronto && <Temas ctx={ctx} desligado={pensando} aoPerguntar={(q) => perguntar(q, { inteira: true })} aoFechar={() => setVerTemas(false)} />}
                    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-slate-100 dark:bg-slate-950/60 p-3 md:p-4 space-y-4" aria-live="polite">
                        {conversa.length === 0 && (
                            <div className="flex gap-2">
                                <Avatar />
                                <div className="flex-1 min-w-0 space-y-2">
                                    <div className={`${balao} w-fit max-w-full px-4 py-3 space-y-1`}>
                                        <p className="text-[15px] font-bold text-slate-800 dark:text-slate-100">{nome ? tx('Oi, {nome}! 👋 O que você quer saber?', { nome }) : tx('Oi! 👋 O que você quer saber?')}</p>
                                        <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">{tx('Escreva ou fale do seu jeito: um número (vendas, metas, pendências...) ou "como faço...".')}</p>
                                    </div>
                                    {!pronto && <p className="text-[12px] font-bold text-slate-400 animate-pulse">{tx('Carregando os dados...')}</p>}
                                    {pronto && (
                                        <div className="flex flex-col items-start gap-2">
                                            {sugestoesDeAbertura(ctx).map(([emoji, pergunta]) => (
                                                <button key={pergunta} type="button" onClick={() => perguntar(pergunta, { inteira: true })}
                                                    className="min-h-10 px-3.5 py-2 rounded-full border border-blue-300 dark:border-blue-500/50 bg-white dark:bg-slate-900 text-[13px] font-bold text-left text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/10">
                                                    <span aria-hidden="true">{emoji}</span> {pergunta}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                        {conversa.map((c, i) => (
                            <div key={c.chave} ref={i === conversa.length - 1 ? ultimaRef : null} className="space-y-3">
                                <p className="ml-auto max-w-[85%] w-fit rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-2 text-[14px] font-semibold break-words shadow-sm">{c.pergunta}</p>
                                {c.r && <Resposta item={c} ultima={i === conversa.length - 1} aoEscolher={escolher} aoAbrir={aoAbrirTela} />}
                            </div>
                        ))}
                        {pensando && (
                            <div className="flex gap-2" role="status" aria-label={tx('Procurando nos dados...')}>
                                <Avatar />
                                <div className={`${balao} px-4 py-3 flex items-center gap-1`}>
                                    {[0, 150, 300].map(ms => <span key={ms} className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${ms}ms` }} />)}
                                </div>
                            </div>
                        )}
                        <div ref={fimRef} />
                    </div>
                    </div>
                    {conversa.length > 0 && (
                        <div className="shrink-0 px-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-slate-400 truncate" title={tx('Eu lembro da pergunta de antes por {n} minutos. Para mudar de assunto, toque em "Nova conversa".', { n: MINUTOS_DE_MEMORIA })}>{memoria ? tx('Pode continuar: "e ontem?", "e a Maria?"') : ''}</p>
                            <button type="button" onClick={novaConversa} disabled={pensando} className="h-10 md:h-8 my-1 px-3 shrink-0 ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[12px] font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 disabled:opacity-50"><Eraser className="w-3.5 h-3.5" />{tx('Nova conversa')}</button>
                        </div>
                    )}
                    <form onSubmit={(e) => { e.preventDefault(); perguntar(texto); }} className={`shrink-0 ${conversa.length ? '' : 'border-t border-slate-200 dark:border-slate-800 pt-3'} px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-2`}>
                        <button type="button" onClick={() => setVerTemas(v => !v)} aria-pressed={verTemas} disabled={!pronto} title={tx('Temas')} aria-label={tx('Temas')}
                            className={`h-11 w-11 md:w-auto md:px-3 shrink-0 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold disabled:opacity-50 ${verTemas ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400'}`}>
                            <BookOpen className="w-5 h-5 md:w-4 md:h-4" /><span className="hidden md:inline">{tx('Temas')}</span>
                        </button>
                        <input ref={campoRef} type="text" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} enterKeyHint="send" autoComplete="off"
                            placeholder={ouvindo ? tx('Pode falar...') : tx('Escreva aqui...')} aria-label={tx('Escreva a sua pergunta')}
                            className={`flex-1 min-w-0 h-11 px-4 rounded-full border bg-white dark:bg-slate-800 text-[14px] font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500 ${ouvindo ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`} />
                        {temMicrofone && (
                            <button type="button" onClick={ouvindo ? parar : ouvir} title={ouvindo ? tx('Parar de ouvir') : tx('Falar a pergunta')} aria-label={ouvindo ? tx('Parar de ouvir') : tx('Falar a pergunta')}
                                className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center ${ouvindo ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400'}`}>
                                {ouvindo ? <Square className="w-4 h-4" fill="currentColor" /> : <Mic className="w-5 h-5" />}
                            </button>
                        )}
                        <button type="submit" disabled={!texto.trim() || pensando || !pronto} aria-label={tx('Perguntar')} title={tx('Perguntar')} className="h-11 w-11 shrink-0 rounded-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white flex items-center justify-center">
                            <Send className="w-4 h-4" />
                        </button>
                    </form>
                </div>)}
            </div>
        </Janela>
    );
};

export default JanelaPerguntas;
