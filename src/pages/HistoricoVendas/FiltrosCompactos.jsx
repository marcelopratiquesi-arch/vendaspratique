import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronRight, Check, Search, X } from 'lucide-react';
import { tx } from '../../i18n/traduzir.js';
import { useEhCelular } from '../../components/celular/ehCelular.js';
import { ordenarAlfabetico } from '../../components/caixinhas.js';
// Ajudantes das caixinhas (marcadosDe, todosMarcados, unicoMarcado): importar de components/caixinhas.js

// ==========================================
// Datas locais (sem bug de fuso)
// ==========================================
export const isoLocal = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dia}`;
};

const diasAtras = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d); };

// Converte um atalho em filtro de data no formato que o Histórico já usa (dia / periodo / mes)
export const calcularPreset = (preset) => {
    const hoje = new Date();
    switch (preset) {
        case 'hoje': return { preset, tipo: 'dia', dia: isoLocal(hoje) };
        case 'ontem': return { preset, tipo: 'dia', dia: diasAtras(1) };
        case '3d': return { preset, tipo: 'periodo', inicio: diasAtras(2), fim: isoLocal(hoje) };
        case '7d': return { preset, tipo: 'periodo', inicio: diasAtras(6), fim: isoLocal(hoje) };
        case '15d': return { preset, tipo: 'periodo', inicio: diasAtras(14), fim: isoLocal(hoje) };
        case '30d': return { preset, tipo: 'periodo', inicio: diasAtras(29), fim: isoLocal(hoje) };
        case 'este_mes': return { preset, tipo: 'periodo', inicio: isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), fim: isoLocal(hoje) };
        case 'mes_passado': return {
            preset, tipo: 'periodo',
            inicio: isoLocal(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)),
            fim: isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 0)),
        };
        case 'todo': return { preset, tipo: 'periodo', inicio: '', fim: '' };
        default: return null;
    }
};

const ATALHOS = [
    ['todo', 'Todo o período'],
    ['hoje', 'Hoje'],
    ['ontem', 'Ontem'],
    ['3d', 'Últimos 3 dias'],
    ['7d', 'Últimos 7 dias'],
    ['15d', 'Últimos 15 dias'],
    ['30d', 'Últimos 30 dias'],
    ['este_mes', 'Este mês'],
    ['mes_passado', 'Mês passado'],
];
export const ROTULO_ATALHO = Object.fromEntries(ATALHOS);

// Fecha ao clicar fora ou apertar Esc
const useFecharFora = (ref, aberto, fechar, refMenu) => {
    useEffect(() => {
        if (!aberto) return undefined;
        const aoClicar = (e) => {
            if (refMenu?.current && refMenu.current.contains(e.target)) return;
            if (ref.current && !ref.current.contains(e.target)) fechar();
        };
        const aoTeclar = (e) => { if (e.key === 'Escape') fechar(); };
        document.addEventListener('mousedown', aoClicar);
        document.addEventListener('keydown', aoTeclar);
        return () => {
            document.removeEventListener('mousedown', aoClicar);
            document.removeEventListener('keydown', aoTeclar);
        };
    }, [ref, aberto, fechar, refMenu]);
};

// Celular (26/11/2026): o menu vira uma FOLHA QUE SOBE DE BAIXO, desenhada direto na tela (portal), porque
// dentro de caixas com fundo desfocado uma caixa "fixa" fica presa. No computador nada muda.
const FolhaCelular = ({ titulo, fechar, refMenu, children }) => createPortal(
    <div className="fixed inset-0 z-[300] flex items-end bg-slate-900/50" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }}>
        <div ref={refMenu} className="w-full max-h-[85dvh] overflow-y-auto bg-white rounded-t-2xl shadow-2xl pb-[env(safe-area-inset-bottom)] dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 h-12 bg-white border-b border-slate-100 dark:bg-slate-900 dark:border-slate-800">
                <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 truncate">{tx(titulo)}</span>
                <button type="button" onClick={fechar} aria-label={tx('Fechar')} className="-mr-2 w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            {children}
        </div>
    </div>,
    document.body
);

const itemMenu = 'w-full h-11 md:h-9 px-3 rounded-lg text-left text-[13px] font-semibold transition-colors flex items-center justify-between gap-2 outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
const campo = 'w-full h-11 md:h-9 bg-white border border-slate-200 rounded-lg px-2.5 text-[13px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-800 dark:text-white';
const rotuloCampo = 'flex flex-col gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400';
const botaoAplicar = 'w-full h-11 md:h-9 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12px] font-black transition-colors';

// ==========================================
// MENU DE PERÍODO
// ==========================================
// ocultar: atalhos que não fazem sentido na tela (ex.: ['todo']); larguraTotal: botão na largura toda (menu abre para a direita)
export const SeletorPeriodo = ({ rotulo, preset, tipo, dia, inicio, fim, mes, ano, meses = [], anos = [], onAplicar, ocultar = [], larguraTotal = false }) => {
    const [aberto, setAberto] = useState(false);
    const [painel, setPainel] = useState(null); // 'mes' | 'dia' | 'personalizado'
    const [rascunho, setRascunho] = useState({ dia, inicio, fim, mes, ano });
    const ref = useRef(null);
    const refMenu = useRef(null);
    const celular = useEhCelular();

    const fechar = () => { setAberto(false); setPainel(null); };
    useFecharFora(ref, aberto, fechar, refMenu);

    const abrir = () => {
        setRascunho({ dia, inicio, fim, mes, ano });
        setPainel(preset === 'mes' ? 'mes' : preset === 'dia' ? 'dia' : preset === 'personalizado' ? 'personalizado' : null);
        setAberto((a) => !a);
    };

    const escolherAtalho = (id) => { onAplicar(calcularPreset(id)); fechar(); };
    const aplicarPainel = () => {
        if (painel === 'mes') onAplicar({ preset: 'mes', tipo: 'mes', mes: rascunho.mes, ano: rascunho.ano });
        if (painel === 'dia') onAplicar({ preset: 'dia', tipo: 'dia', dia: rascunho.dia });
        if (painel === 'personalizado') onAplicar({ preset: 'personalizado', tipo: 'periodo', inicio: rascunho.inicio, fim: rascunho.fim });
        fechar();
    };

    const classeItem = (ativo) => `${itemMenu} ${ativo ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'}`;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={abrir}
                aria-haspopup="menu"
                aria-expanded={aberto}
                className={`h-10 ${larguraTotal ? 'w-full' : 'sm:min-w-[200px]'} px-3.5 bg-blue-50 border border-blue-200 hover:border-blue-300 rounded-xl text-[13px] font-bold text-blue-700 flex items-center justify-between gap-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-500/10 dark:border-blue-500/30 dark:hover:border-blue-500/30 dark:text-blue-400`}
            >
                <span className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tx(rotulo)}</span>
                </span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} />
            </button>

            {aberto && (() => { const conteudoMenu = (
                <div role="menu" className={celular ? '' : `absolute ${larguraTotal ? 'left-0' : 'right-0'} top-full mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-[fadeIn_0.12s_ease-out] dark:bg-slate-900 dark:border-slate-800`}>
                    <div className="p-1.5">
                        {ATALHOS.filter(([id]) => !ocultar.includes(id)).map(([id, texto]) => (
                            <button key={id} type="button" role="menuitem" onClick={() => escolherAtalho(id)} className={classeItem(preset === id)}>
                                {tx(texto)}
                                {preset === id && <Check className="w-4 h-4" strokeWidth={2.5} />}
                            </button>
                        ))}
                    </div>
                    <div className="h-px bg-slate-100 dark:bg-slate-800" />
                    <div className="p-1.5">
                        {[['mes', 'Escolher um mês…'], ['dia', 'Escolher um dia…'], ['personalizado', 'Personalizado']].filter(([id]) => !ocultar.includes(id)).map(([id, texto]) => {
                            const ativo = painel === id || (!painel && preset === id);
                            return (
                                <button key={id} type="button" role="menuitem" aria-expanded={painel === id} onClick={() => setPainel(painel === id ? null : id)} className={classeItem(ativo)}>
                                    {tx(texto)}
                                    {preset === id ? <Check className="w-4 h-4" strokeWidth={2.5} /> : <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${painel === id ? 'rotate-90' : ''}`} />}
                                </button>
                            );
                        })}
                    </div>

                    {painel && (
                        <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col gap-2.5 dark:bg-slate-800/60 dark:border-slate-800">
                            {painel === 'mes' && (
                                <div className="grid grid-cols-2 gap-2">
                                    <label className={rotuloCampo}>{tx("Mês")}
                                        <select value={rascunho.mes} onChange={(e) => setRascunho((r) => ({ ...r, mes: e.target.value }))} className={campo}>
                                            {meses.map((m) => <option key={m.val} value={m.val}>{tx(m.label)}</option>)}
                                        </select>
                                    </label>
                                    <label className={rotuloCampo}>{tx("Ano")}
                                        <select value={rascunho.ano} onChange={(e) => setRascunho((r) => ({ ...r, ano: e.target.value }))} className={campo}>
                                            <option value="TODOS">{tx("Todos os anos")}</option>
                                            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
                                        </select>
                                    </label>
                                </div>
                            )}
                            {painel === 'dia' && (
                                <label className={rotuloCampo}>{tx("Dia")}
                                    <input type="date" value={rascunho.dia || ''} onChange={(e) => setRascunho((r) => ({ ...r, dia: e.target.value }))} className={campo} />
                                </label>
                            )}
                            {painel === 'personalizado' && (
                                <div className="grid grid-cols-2 gap-2">
                                    <label className={rotuloCampo}>{tx("De")}
                                        <input type="date" value={rascunho.inicio || ''} onChange={(e) => setRascunho((r) => ({ ...r, inicio: e.target.value }))} className={campo} />
                                    </label>
                                    <label className={rotuloCampo}>{tx("Até")}
                                        <input type="date" value={rascunho.fim || ''} onChange={(e) => setRascunho((r) => ({ ...r, fim: e.target.value }))} className={campo} />
                                    </label>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={aplicarPainel}
                                disabled={(painel === 'dia' && !rascunho.dia) || (painel === 'personalizado' && (!rascunho.inicio || !rascunho.fim))}
                                className={botaoAplicar}
                            >
                                {tx("Aplicar")}
                            </button>
                        </div>
                    )}
                </div>
            ); return celular ? <FolhaCelular titulo="Período" fechar={fechar} refMenu={refMenu}>{conteudoMenu}</FolhaCelular> : conteudoMenu; })()}
        </div>
    );
};

// ==========================================
// FILTRO DE MÚLTIPLA ESCOLHA (mesma lógica de "ocultos" de antes)
// ==========================================
// PADRÃO DO SISTEMA (decisão do dono, 10/12/2026): toda lista de unidades, setores, pessoas, planos, produtos,
// serviços e categorias usa este filtro de caixinhas (busca, Marcar todos, Desmarcar todos), sempre em ordem alfabética.
// O estado é a lista dos ESCONDIDOS (vazia = todos marcados). rotuloDe: texto mostrado de cada opção (opção = valor gravado).
// sempreBusca: mostra a busca mesmo com poucas opções (usado nas unidades). classeCaixa: troca a largura do botão.
export const FiltroMultiplo = ({ rotulo, icone: Icone, options: optionsRecebidas = [], ocultos = [], setOcultos, alinhar = 'left', rotuloDe = (o) => o, sempreBusca = false, classeCaixa = 'min-w-[150px] flex-1', dica, ordenar = true }) => {
    const [aberto, setAberto] = useState(false);
    const [busca, setBusca] = useState('');
    const ref = useRef(null);
    const refMenu = useRef(null);
    const celular = useEhCelular();

    const fechar = () => { setAberto(false); setBusca(''); };
    useFecharFora(ref, aberto, fechar, refMenu);

    // ordenar={false}: lista com ordem própria (ex.: fases do funil Novo → Em Contato → ...)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const options = useMemo(() => (ordenar ? ordenarAlfabetico(optionsRecebidas, rotuloDe) : optionsRecebidas), [optionsRecebidas, ordenar]);
    const ocultosValidos = ocultos.filter((o) => options.includes(o));
    const visiveis = options.length - ocultosValidos.length;
    const filtrando = ocultosValidos.length > 0;
    const vazio = options.length === 0;
    // Só uma marcada: o botão mostra o nome dela (ex.: "SANTA INES 2")
    const soUma = visiveis === 1 && options.length > 1 ? options.find((o) => !ocultos.includes(o)) : undefined;

    const lista = useMemo(() => {
        const t = busca.trim().toUpperCase();
        return t ? options.filter((o) => String(rotuloDe(o)).toUpperCase().includes(t)) : options;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busca, options]);

    const alternar = (item) => {
        setOcultos((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
    };

    return (
        <div className={`relative ${classeCaixa}`} ref={ref}>
            <button
                type="button"
                onClick={() => !vazio && setAberto((a) => !a)}
                aria-haspopup="listbox"
                aria-expanded={aberto}
                disabled={vazio}
                title={vazio ? tx("Nenhum item de {v1} no período", { v1: rotulo.toLowerCase() }) : (dica || rotulo)}
                className={`w-full h-[42px] px-3 rounded-xl border text-[13px] flex items-center justify-between gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    filtrando
                        ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-400'
                        : vazio
                            ? 'bg-slate-50 border-slate-200 text-slate-400 font-semibold cursor-not-allowed dark:bg-slate-800/60 dark:border-slate-800'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 font-semibold dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700 dark:text-slate-200'
                }`}
            >
                <span className="flex items-center gap-2 min-w-0">
                    {Icone && <Icone className={`w-4 h-4 shrink-0 ${filtrando ? '' : 'text-slate-400'}`} />}
                    <span className="truncate">{soUma !== undefined ? rotuloDe(soUma) : tx(rotulo)}</span>
                </span>
                {filtrando ? (
                    <span className="shrink-0 h-5 px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center">{visiveis}/{options.length}</span>
                ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                )}
            </button>

            {aberto && (() => { const conteudoMenu = (
                <div role="listbox" aria-multiselectable="true" className={celular ? '' : `absolute top-full mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-[fadeIn_0.12s_ease-out] dark:bg-slate-900 dark:border-slate-800 ${alinhar === 'right' ? 'right-0' : 'left-0'}`}>
                    {(sempreBusca || options.length > 8) && (
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={tx("Buscar em {v1}...", { v1: rotulo.toLowerCase() })} className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[13px] text-slate-800 placeholder-slate-400 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800/60 dark:border-slate-800 dark:text-white" />
                            </div>
                        </div>
                    )}
                    <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                        <button type="button" onClick={() => setOcultos([])} className="min-h-10 md:min-h-0 px-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-400">{tx("Marcar todos")}</button>
                        <button type="button" onClick={() => setOcultos([...options])} className="min-h-10 md:min-h-0 px-1 text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">{tx("Desmarcar todos")}</button>
                    </div>
                    <div className={`${celular ? '' : 'max-h-64 overflow-y-auto custom-scrollbar'} p-1.5`}>
                        {lista.map((item) => {
                            const marcado = !ocultos.includes(item);
                            return (
                                <button key={String(item)} type="button" role="option" aria-selected={marcado} onClick={() => alternar(item)} className="w-full flex items-center gap-2.5 px-2.5 py-3 md:py-2 rounded-lg text-left text-[12px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors dark:text-slate-200 dark:hover:bg-slate-800/60">
                                    <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${marcado ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-transparent dark:bg-slate-900 dark:border-slate-700'}`}>
                                        <Check className="w-3 h-3" strokeWidth={3} />
                                    </span>
                                    <span className="truncate uppercase">{rotuloDe(item)}</span>
                                </button>
                            );
                        })}
                        {lista.length === 0 && <p className="px-3 py-4 text-center text-[12px] font-medium text-slate-400">{tx("Nada encontrado")}</p>}
                    </div>
                </div>
            ); return celular ? <FolhaCelular titulo={rotulo} fechar={fechar} refMenu={refMenu}>{conteudoMenu}</FolhaCelular> : conteudoMenu; })()}
        </div>
    );
};
// ==========================================
// FILTRO DE UMA ESCOLHA (mesmo visual do FiltroMultiplo: busca e ordem alfabética, sem caixinhas)
// ==========================================
// Usado onde o banco só aceita UM valor (ex.: Alunos: unidade, plano e situação vão para listar_alunos_360).
// fixos: opções que ficam no topo, fora da ordem (ex.: "Todas", "Sem plano"); options: [{ valor, rotulo }] ou textos.
// valorTodos: o valor que significa "sem filtro" (o botão fica branco nele e azul nos outros).
export const FiltroUnico = ({ rotulo, icone: Icone, fixos = [], options: optionsRecebidas = [], valor, onEscolher, valorTodos, sempreBusca = false, alinhar = 'left', classeCaixa = 'min-w-[150px] flex-1', dica }) => {
    const [aberto, setAberto] = useState(false);
    const [busca, setBusca] = useState('');
    const ref = useRef(null);
    const refMenu = useRef(null);
    const celular = useEhCelular();

    const fechar = () => { setAberto(false); setBusca(''); };
    useFecharFora(ref, aberto, fechar, refMenu);

    const normalizar = (o) => (typeof o === 'object' && o !== null ? o : { valor: o, rotulo: String(o) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const fixosN = useMemo(() => fixos.map(normalizar), [fixos]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const ordenadas = useMemo(() => ordenarAlfabetico(optionsRecebidas.map(normalizar), (o) => o.rotulo), [optionsRecebidas]);
    const todas = [...fixosN, ...ordenadas];
    const escolhida = todas.find((o) => o.valor === valor);
    const filtrando = valor !== valorTodos;

    const t = busca.trim().toUpperCase();
    const lista = t ? todas.filter((o) => o.rotulo.toUpperCase().includes(t)) : todas;
    const escolher = (v) => { onEscolher(v); fechar(); };

    return (
        <div className={`relative ${classeCaixa}`} ref={ref}>
            <button
                type="button"
                onClick={() => setAberto((a) => !a)}
                aria-haspopup="listbox"
                aria-expanded={aberto}
                title={dica || rotulo}
                className={`w-full h-[42px] px-3 rounded-xl border text-[13px] flex items-center justify-between gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    filtrando
                        ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-400'
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 font-semibold dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700 dark:text-slate-200'
                }`}
            >
                <span className="flex items-center gap-2 min-w-0">
                    {Icone && <Icone className={`w-4 h-4 shrink-0 ${filtrando ? '' : 'text-slate-400'}`} />}
                    <span className="truncate uppercase">{escolhida ? escolhida.rotulo : tx(rotulo)}</span>
                </span>
                <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${aberto ? 'rotate-180' : ''}`} />
            </button>

            {aberto && (() => { const conteudoMenu = (
                <div role="listbox" className={celular ? '' : `absolute top-full mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-[fadeIn_0.12s_ease-out] dark:bg-slate-900 dark:border-slate-800 ${alinhar === 'right' ? 'right-0' : 'left-0'}`}>
                    {(sempreBusca || todas.length > 8) && (
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={tx("Buscar em {v1}...", { v1: rotulo.toLowerCase() })} className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[13px] text-slate-800 placeholder-slate-400 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800/60 dark:border-slate-800 dark:text-white" />
                            </div>
                        </div>
                    )}
                    <div className={`${celular ? '' : 'max-h-64 overflow-y-auto custom-scrollbar'} p-1.5`}>
                        {lista.map((o) => {
                            const ativo = o.valor === valor;
                            return (
                                <button key={String(o.valor)} type="button" role="option" aria-selected={ativo} onClick={() => escolher(o.valor)}
                                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-3 md:py-2 rounded-lg text-left text-[12px] font-semibold transition-colors ${ativo ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'}`}>
                                    <span className="truncate uppercase">{o.rotulo}</span>
                                    {ativo && <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />}
                                </button>
                            );
                        })}
                        {lista.length === 0 && <p className="px-3 py-4 text-center text-[12px] font-medium text-slate-400">{tx("Nada encontrado")}</p>}
                    </div>
                </div>
            ); return celular ? <FolhaCelular titulo={rotulo} fechar={fechar} refMenu={refMenu}>{conteudoMenu}</FolhaCelular> : conteudoMenu; })()}
        </div>
    );
};
