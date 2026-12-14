import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, GraduationCap, MessageCircleQuestion, Mic, Send, Square } from 'lucide-react';
import Janela from '../../components/celular/Janela.jsx';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { responder, EXEMPLOS } from './motor/responder.js';
import { montarContexto } from './dados.js';
import { gravarPergunta, lerCaderno, lerEnsino } from './bancoPerguntas.js';
import { paraEnsinar } from './fila.js';
import { useMicrofone } from './useMicrofone.js';
import Resposta from './Resposta.jsx';
import Ensinar from './Ensinar.jsx';

// ==========================================
// ABA PERGUNTAS (decisão do dono, 14/12/2026; docs/modelo-perguntas.md): conversa em balões por cima da tela atual.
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

const JanelaPerguntas = ({ aberta, onFechar, usuario, unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo, rotuloTodas, equipe, planos, produtos, servicos, vendas, vendasProntas }) => {
    const podeEnsinar = !!usuario?.pode?.('015');
    const [texto, setTexto] = useState('');
    const [conversa, setConversa] = useState([]); // { chave, pergunta?, r?, registro?, escolhida? }
    const [pensando, setPensando] = useState(false);
    const [ensinando, setEnsinando] = useState(false);
    const [editando, setEditando] = useState(false);
    const [ensino, setEnsino] = useState(SEM_ENSINO);
    const [caderno, setCaderno] = useState(null);
    const [fila, setFila] = useState([]);
    const [guardando, setGuardando] = useState(true); // false = falta rodar o SQL
    const proximaChave = useRef(1);
    const fimRef = useRef(null);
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

    useEffect(() => { if (conversa.length) fimRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [conversa, pensando]);
    // No celular não abre o teclado sozinho
    useEffect(() => { if (aberta && !ensinando && window.matchMedia('(min-width: 768px)').matches) campoRef.current?.focus(); }, [aberta, ensinando]);

    const guardar = (dados) => {
        if (!guardando) return null;
        const promessa = gravarPergunta({ ...dados, unidade: unidadeTopo || 'TODAS' });
        promessa.catch(e => console.warn('Perguntas: não gravou no caderno', e?.message || e));
        return promessa;
    };

    // mostrar = o balão azul (o texto da pergunta ou o botão tocado); registroAnterior = linha do caderno que a escolha completa
    const perguntar = async (bruta, { mostrar, escolhas = {}, registroAnterior = null } = {}) => {
        const pergunta = String(bruta).trim().slice(0, 300);
        if (!pergunta || pensando || !pronto) return;
        largar();
        setPensando(true); setTexto('');
        const chave = proximaChave.current++;
        setConversa(c => [...c, { chave, pergunta: mostrar || pergunta }]);
        const r = await responder(pergunta, ctx, ensino, escolhas);
        let registro = null;
        if (!r.falhou && registroAnterior) {
            registro = registroAnterior.then(id => gravarPergunta({ id, pergunta, r }));
            registro.catch(e => console.warn('Perguntas: não gravou a escolha', e?.message || e));
        } else if (!r.falhou) registro = guardar({ pergunta, r });
        setConversa(c => c.map(x => (x.chave === chave ? { ...x, original: pergunta, r, registro } : x)));
        setPensando(false);
    };

    const escolher = (item, opcao) => {
        if (pensando || !pronto) return;
        setConversa(c => c.map(x => (x.chave === item.chave ? { ...x, escolhida: true } : x)));
        if (opcao.escolhas) { perguntar(item.original, { mostrar: opcao.rotulo, escolhas: opcao.escolhas, registroAnterior: item.registro }); return; }
        // "Você quis dizer": a ligação fica sugerida para o Admin ensinar com um toque
        if (opcao.sugestao && item.registro) item.registro.then(id => gravarPergunta({ id, pergunta: item.original, r: item.r, sugestao: opcao.pergunta })).catch(() => {});
        perguntar(opcao.pergunta);
    };

    if (!aberta) return null;
    const onde = unidadeTopo || (unidadesPermitidas.length === 1 ? unidadesPermitidas[0] : rotuloTodas || tx('Todas as unidades'));

    return (
        <Janela titulo={tx('Perguntas')} icone={MessageCircleQuestion} onFechar={editando ? undefined : onFechar} largura={820} classeCorpo="p-0" fecharNoFundo={!ensinando}
            subtitulo={<span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5 shrink-0" />{onde}</span>}>
            <div className="h-full md:h-[min(70dvh,720px)] flex flex-col">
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
                ) : (<>
                    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4" aria-live="polite">
                        {conversa.length === 0 && (
                            <div className="space-y-3">
                                <p className="text-[14px] font-bold text-slate-700 dark:text-slate-200">{tx('Pergunte do seu jeito, escrevendo ou falando. Por enquanto respondo sobre vendas, metas e movimentação.')}</p>
                                {!pronto && <p className="text-[12px] font-bold text-slate-400 animate-pulse">{tx('Carregando os dados...')}</p>}
                                <div className="flex flex-wrap gap-2">
                                    {pronto && EXEMPLOS(ctx).map(e => (
                                        <button key={e} type="button" onClick={() => perguntar(e)} className="min-h-10 md:min-h-8 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[12px] font-bold text-left text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400">{e}</button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {conversa.map(c => (
                            <div key={c.chave} className="space-y-2">
                                <p className="ml-auto max-w-[85%] w-fit rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-2 text-[14px] font-semibold break-words">{c.pergunta}</p>
                                {c.r && <Resposta item={c} aoEscolher={escolher} />}
                            </div>
                        ))}
                        {pensando && <p className="text-[12px] font-bold text-slate-400 animate-pulse">{tx('Procurando nos dados...')}</p>}
                        <div ref={fimRef} />
                    </div>
                    <form onSubmit={(e) => { e.preventDefault(); perguntar(texto); }} className="shrink-0 border-t border-slate-200 dark:border-slate-800 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-2">
                        <input ref={campoRef} type="text" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} enterKeyHint="send" autoComplete="off"
                            placeholder={ouvindo ? tx('Pode falar...') : tx('Escreva a sua pergunta')} aria-label={tx('Escreva a sua pergunta')}
                            className={`flex-1 min-w-0 h-11 px-4 rounded-xl border bg-white dark:bg-slate-800 text-[14px] font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500 ${ouvindo ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`} />
                        {temMicrofone && (
                            <button type="button" onClick={ouvindo ? parar : ouvir} title={ouvindo ? tx('Parar de ouvir') : tx('Falar a pergunta')} aria-label={ouvindo ? tx('Parar de ouvir') : tx('Falar a pergunta')}
                                className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${ouvindo ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400'}`}>
                                {ouvindo ? <Square className="w-4 h-4" fill="currentColor" /> : <Mic className="w-5 h-5" />}
                            </button>
                        )}
                        <button type="submit" disabled={!texto.trim() || pensando || !pronto} aria-label={tx('Perguntar')} className="h-11 px-4 shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-[13px] font-bold flex items-center gap-2">
                            <Send className="w-4 h-4" /><span className="hidden sm:inline">{tx('Perguntar')}</span>
                        </button>
                    </form>
                </>)}
            </div>
        </Janela>
    );
};

export default JanelaPerguntas;
