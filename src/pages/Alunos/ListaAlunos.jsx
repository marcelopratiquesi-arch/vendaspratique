import React, { useState, useRef, useEffect } from 'react';
import { telefoneFalso, emailFalso } from '../CadastroGeral/utilsAlunos.js';
import {
    ArrowUpDown, ArrowUp, ArrowDown, Users, AlertCircle, RefreshCw, 
    ChevronLeft, ChevronRight, ShoppingCart, Dumbbell, UserRoundPen, Trash2,
    Copy, Check
} from 'lucide-react';
import { formatarCPF, formatarTelefone, formatarDataBR, extrairIniciais, copiarTextoSeguro } from './utils.js';
import EtiquetasUnidade from '../../components/EtiquetasUnidade.jsx';
import { chaveDocumento } from '../../components/documento.js';
import { EtiquetaPlanoTecace } from './PlanoTecace.jsx';
import { usePlanosTecace, textoAvisoSemSql } from './planoTecaceTela.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

// Função para gerar uma cor de Avatar consistente para cada Aluno
const getAvatarColor = (nome) => {
    const colors = [
        'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800',
        'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800',
        'bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-900/30 dark:text-violet-400 dark:border-violet-800',
        'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800',
        'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800',
        'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-900/30 dark:text-cyan-400 dark:border-cyan-800'
    ];
    if (!nome) return colors[0];
    let hash = 0;
    for (let i = 0; i < nome.length; i++) {
        hash = nome.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
};

export const BotaoCopiarPadrao = ({ valor, apenasDigitos = false, label = 'Copiar', onCopiado }) => {
    const [copiado, setCopiado] = useState(false);
    if (!valor || valor === '—') return null;

    const handleClick = async (e) => {
        e.stopPropagation();
        const ok = await copiarTextoSeguro(valor, apenasDigitos);
        if (ok) {
            setCopiado(true);
            if (onCopiado) onCopiado(label);
            setTimeout(() => setCopiado(false), 1500);
        }
    };

    return (
        <button
            type="button"
            onClick={handleClick}
            aria-label={label}
            title={copiado ? tx("Copiado!") : label}
            className="p-2.5 -my-1.5 md:my-0 md:p-1 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-all opacity-100 md:opacity-0 md:group-hover/cell:opacity-100 focus:opacity-100 shrink-0 ml-1 flex items-center justify-center"
        >
            {copiado ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
    );
};

// Mapa central de cores para os planos
const mapCoresPlanos = {
    'FIT + NUTRI': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-500/30',
    'FIT': 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/20 dark:text-teal-400 dark:border-teal-500/30',
    'PLUS + NUTRI': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-500/30',
    'PLUS': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-500/30',
    'SSP': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-500/30',
    'PROMO': 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/20 dark:text-rose-400 dark:border-rose-500/30',
    'DEFAULT': 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-800'
};

const getCorPlano = (nomePlano) => {
    if (!nomePlano) return mapCoresPlanos.DEFAULT;
    const n = nomePlano.toUpperCase();
    if (n.includes('PLUS + NUTRI')) return mapCoresPlanos['PLUS + NUTRI'];
    if (n.includes('FIT + NUTRI')) return mapCoresPlanos['FIT + NUTRI'];
    if (n.includes('FIT')) return mapCoresPlanos['FIT'];
    if (n.includes('PLUS')) return mapCoresPlanos['PLUS'];
    if (n.includes('SSP')) return mapCoresPlanos['SSP'];
    if (n.includes('PROMO')) return mapCoresPlanos['PROMO'];
    return mapCoresPlanos.DEFAULT;
};

// Telefone/e-mail de preenchimento ganha ⚠️ (era da lista de Cadastros → Alunos, unida a esta em 04/12/2026)
const AvisoFalso = ({ quando, texto }) => (quando ? <span className="ml-1 text-[11px]" title={texto} role="img" aria-label={texto}>⚠️</span> : null);

// Situação do aluno (07/11/2026): cor da etiqueta pelo status vindo da importação do Cadastro
const corSituacao = (s) => {
    if (['ATIVO', 'CLIENTE'].includes(s)) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30';
    if (['FINALIZADO', 'CANCELADO', 'BLOQUEADO'].includes(s)) return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30';
    if (s === 'VISITANTE') return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/30';
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30';
};

const CabecalhoOrdenavel = ({ coluna, label, ordemColuna, ordemDirecao, onOrdenar, className = '' }) => {
    const ativo = ordemColuna === coluna;
    return (
        <th
            onClick={() => onOrdenar(coluna)}
            className={`px-5 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 border-b border-slate-200 dark:border-slate-800 select-none cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors ${className}`}
        >
            <div className="inline-flex items-center gap-1.5">
                <span>{tx(label)}</span>
                {ativo ? (
                    ordemDirecao === 'ASC' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-500" />
                    ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-500" />
                    )
                ) : (
                    <ArrowUpDown className="w-3 h-3 opacity-30" />
                )}
            </div>
        </th>
    );
};

// Ordenações oferecidas no "Ordenar por" (as colunas que saíram da tabela continuam ordenáveis por aqui)
const OPCOES_ORDEM = [
    ['nome|ASC', 'Nome (A → Z)'], ['nome|DESC', 'Nome (Z → A)'],
    ['cadastro|DESC', 'Cadastro mais recente'], ['cadastro|ASC', 'Cadastro mais antigo'],
    ['cpf|ASC', 'CPF'], ['telefone|ASC', 'Telefone'], ['email|ASC', 'E-mail'],
    ['unidade|ASC', 'Unidade'], ['situacao|ASC', 'Situação'], ['plano|ASC', 'Plano'],
];

// Altura da tabela: acompanha a tela. O sistema tem zoom (tamanho Pequeno/Médio/Grande, App.jsx), então a altura
// da janela = 100vh ÷ zoom (no Pequeno, 0,8, dá os 125vh de antes)
const ALTURA_TABELA = 'calc(100vh / var(--escala-interface, 1) - 400px)';

// Cartão do aluno no celular (26/11/2026): tocar no nome ou no cartão abre a ficha
const CartaoAluno = ({ aluno, planoTecace, unidadeMinha, ehAdmin, onSelecionarAluno, onEditarAluno, onExcluirAluno, onIniciarVendaAluno, onIniciarAvaliacaoAluno, onToastCopiado }) => {
    const matriculaValida = aluno.matricula && String(aluno.matricula).toUpperCase() !== 'VISITANTE' ? aluno.matricula : '';
    const acao = (fn) => (e) => { e.stopPropagation(); fn(aluno); };
    const botao = 'flex-1 basis-[40%] h-10 flex items-center justify-center gap-1.5 rounded-xl border text-[11px] font-black uppercase tracking-widest disabled:opacity-40';
    return (
        <div onClick={() => onSelecionarAluno(aluno)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm cursor-pointer active:bg-slate-50 dark:active:bg-slate-800/60">
            <div className="flex items-start gap-2.5">
                {aluno.foto_url ? (
                    <img src={aluno.foto_url} alt={aluno.nome} className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                ) : (
                    <div className={`w-9 h-9 rounded-full border flex items-center justify-center text-[11px] font-black shrink-0 ${getAvatarColor(aluno.nome)}`}>{extrairIniciais(aluno.nome)}</div>
                )}
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                        <button type="button" className="min-w-0 text-left text-[13px] font-black uppercase break-words text-slate-800 dark:text-white">{aluno.nome}</button>
                        <BotaoCopiarPadrao valor={aluno.nome} label={tx("Copiar nome")} onCopiado={onToastCopiado} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 mt-0.5 text-[11px] font-bold text-slate-400 dark:text-slate-500">
                        {matriculaValida && <span className="uppercase">{tx("Mat.")}{' '}{matriculaValida} ·</span>}
                        <span className="inline-flex items-center">
                            {aluno.cpf ? <span className="font-mono">{formatarCPF(aluno.cpf)}</span> : <span>{tx("sem CPF")}</span>}
                            <BotaoCopiarPadrao valor={aluno.cpf} apenasDigitos label={tx("Copiar CPF")} onCopiado={onToastCopiado} />
                        </span>
                    </div>
                </div>
            </div>

            <div className="mt-2 space-y-1">
                <div className="flex items-center">
                    <span className="font-mono text-[13px] font-semibold text-slate-700 dark:text-slate-200">{aluno.telefone ? formatarTelefone(aluno.telefone) : '—'}</span>
                    <AvisoFalso quando={aluno.telefone && telefoneFalso(aluno.telefone)} texto={tx('Telefone de preenchimento: corrigir no cadastro')} />
                    <BotaoCopiarPadrao valor={aluno.telefone} apenasDigitos label={tx("Copiar telefone")} onCopiado={onToastCopiado} />
                </div>
                <div className="flex items-center min-w-0">
                    <span className="min-w-0 break-all text-[11px] font-medium text-slate-500 dark:text-slate-400 lowercase">{aluno.email || tx("sem e-mail")}</span>
                    <AvisoFalso quando={aluno.email && emailFalso(aluno.email)} texto={tx('E-mail de preenchimento: corrigir no cadastro')} />
                    <BotaoCopiarPadrao valor={aluno.email} label={tx("Copiar e-mail")} onCopiado={onToastCopiado} />
                </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <EtiquetasUnidade unidades={aluno.unidades || (aluno.unidade ? [aluno.unidade] : [])} unidadeMinha={unidadeMinha} />
                {aluno.situacao && <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border ${corSituacao(aluno.situacao)}`}>{aluno.situacao}</span>}
                {aluno.situacao && aluno.situacao_desde && <span className="text-[10px] font-medium text-slate-400">{tx("Situação desde {data}", { data: new Date(aluno.situacao_desde).toLocaleDateString(localeAtual()) })}</span>}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Plano")}</span>
                {aluno.ultimo_plano ? (
                    <>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border break-words ${getCorPlano(aluno.ultimo_plano)}`}>{aluno.ultimo_plano}</span>
                        {aluno.ultimo_plano_data && <span className="text-[10px] font-medium text-slate-400">{tx("em")}{' '}{formatarDataBR(aluno.ultimo_plano_data)}</span>}
                    </>
                ) : <span className="text-[13px] text-slate-300 dark:text-slate-600">—</span>}
            </div>
            {planoTecace && (
                <div className="mt-2 flex flex-wrap items-start gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{tx("Plano (Tecace)")}</span>
                    <EtiquetaPlanoTecace resumo={planoTecace} compacta />
                </div>
            )}
            {aluno.created_at && <p className="mt-1.5 text-[10px] font-medium text-slate-400">{tx("Cadastrado no sistema em {data}", { data: formatarDataBR(aluno.created_at) })}</p>}

            {(onIniciarVendaAluno || onIniciarAvaliacaoAluno || onEditarAluno || ehAdmin) && (
                <div className="mt-2.5 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                    {onIniciarVendaAluno && (
                        <button type="button" disabled={!aluno.cpf} onClick={acao(onIniciarVendaAluno)} className={`${botao} bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300`}>
                            <ShoppingCart className="w-4 h-4" />{tx("Vender")}
                        </button>
                    )}
                    {onIniciarAvaliacaoAluno && (
                        <button type="button" disabled={!aluno.cpf} onClick={acao(onIniciarAvaliacaoAluno)} className={`${botao} bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300`}>
                            <Dumbbell className="w-4 h-4" />{tx("Avaliar")}
                        </button>
                    )}
                    {onEditarAluno && (
                        <button type="button" onClick={acao(onEditarAluno)} className={`${botao} bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300`}>
                            <UserRoundPen className="w-4 h-4" />{tx("Editar")}
                        </button>
                    )}
                    {ehAdmin && (
                        <button type="button" onClick={acao(onExcluirAluno)} className={`${botao} bg-white border-rose-200 text-rose-600 dark:bg-slate-900 dark:border-rose-500/30 dark:text-rose-400`}>
                            <Trash2 className="w-4 h-4" />{tx("Excluir")}
                        </button>
                    )}
                </div>
            )}
            {!aluno.cpf && (onIniciarVendaAluno || onIniciarAvaliacaoAluno) && <p className="mt-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">{tx("Aluno sem CPF cadastrado")}</p>}
        </div>
    );
};

const ListaAlunos = ({
    alunos = [], totalCount = 0, loading = false, erro = null,
    onTentarNovamente, onLimparFiltros, ehAdmin = false,
    unidadeMinha = '', avisoLimite = '',
    ordemColuna = 'nome', ordemDirecao = 'ASC', onOrdenar, onDefinirOrdem,
    pagina = 1, setPagina, itensPorPagina = 25, setItensPorPagina,
    onSelecionarAluno, onEditarAluno, onExcluirAluno,
    onIniciarVendaAluno, onIniciarAvaliacaoAluno, onToastCopiado,
    resumo = null, filtroSituacao = 'TODAS', onFiltrarSituacao
}) => {
    const totalPaginas = Math.max(1, Math.ceil(totalCount / itensPorPagina));
    const inicioItem = totalCount === 0 ? 0 : (pagina - 1) * itensPorPagina + 1;
    const fimItem = Math.min(pagina * itensPorPagina, totalCount);
    // Plano do Tecace dos alunos da página (10/12/2026): coluna própria, não mexe no Plano das vendas
    const planosTecace = usePlanosTecace(alunos);
    const planoTecaceDe = (aluno) => planosTecace.porCpf.get(chaveDocumento(aluno.cpf)) || null;

    // Barra de rolagem lateral também EM CIMA da tabela (sincronizada com a de baixo)
    const corpoRef = useRef(null);
    const topoRef = useRef(null);
    const tabelaRef = useRef(null);
    const [larguraTabela, setLarguraTabela] = useState(0);
    const [rolagemLateral, setRolagemLateral] = useState(false);
    useEffect(() => {
        const corpo = corpoRef.current;
        const tabela = tabelaRef.current;
        if (!corpo || !tabela) return undefined;
        const medir = () => {
            setLarguraTabela(tabela.scrollWidth);
            setRolagemLateral(tabela.scrollWidth > corpo.clientWidth + 1);
        };
        medir();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observador = new ResizeObserver(medir);
        observador.observe(corpo);
        observador.observe(tabela);
        return () => observador.disconnect();
    }, [alunos, loading, erro]);
    const igualar = (de, para) => { if (de && para && Math.abs(de.scrollLeft - para.scrollLeft) > 1) para.scrollLeft = de.scrollLeft; };

    if (erro) {
        return (
            <div className="bg-white dark:bg-slate-900 rounded-[24px] border border-rose-200 dark:border-rose-900/50 p-12 text-center shadow-sm">
                <div className="w-14 h-14 bg-rose-50 dark:bg-rose-900/30 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-7 h-7" />
                </div>
                <h3 className="text-base font-black text-slate-800 dark:text-white uppercase tracking-tight">{tx("Erro ao carregar")}</h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">{erro}</p>
                <button onClick={onTentarNovamente} className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-widest transition-all">
                    <RefreshCw className="w-4 h-4" />{' '}{tx("Tentar Novamente")}
                </button>
            </div>
        );
    }

    // Faixa de resumo (C): clicar filtra pela situação
    const numero = (n) => (n == null ? '…' : Number(n).toLocaleString(localeAtual()));
    const itensResumo = [
        { filtro: 'TODAS', valor: resumo?.total, rotulo: tx("alunos"), cor: 'text-slate-800 dark:text-white' },
        { filtro: 'ATIVOS', valor: resumo?.ativos, rotulo: tx("ativos"), cor: 'text-emerald-600 dark:text-emerald-400' },
        { filtro: 'NAO_ATIVOS', valor: resumo?.naoAtivos, rotulo: tx("não ativos"), cor: 'text-rose-600 dark:text-rose-400' },
        { filtro: 'SEM', valor: resumo?.sem, rotulo: tx("sem situação"), cor: 'text-slate-500 dark:text-slate-400' },
    ];
    const valorOrdem = `${ordemColuna}|${ordemDirecao}`;
    const opcoesOrdem = OPCOES_ORDEM.some(([v]) => v === valorOrdem)
        ? OPCOES_ORDEM
        : [...OPCOES_ORDEM, [valorOrdem, `${tx(ordemColuna)} ${ordemDirecao === 'DESC' ? '↓' : '↑'}`]];

    const thFixo = 'px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 border-b border-slate-200 dark:border-slate-800';

    return (
        <div className="bg-white dark:bg-slate-900 rounded-[24px] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            {/* RESUMO + ORDENAR POR */}
            <div className="px-3 md:px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1">
                    {itensResumo.map((it, i) => {
                        const ativo = filtroSituacao === it.filtro;
                        return (
                            <React.Fragment key={it.filtro}>
                                {i > 0 && <span className="hidden md:inline text-slate-300 dark:text-slate-700 px-0.5">·</span>}
                                <button
                                    type="button"
                                    onClick={() => onFiltrarSituacao?.(ativo && it.filtro !== 'TODAS' ? 'TODAS' : it.filtro)}
                                    title={it.filtro === 'TODAS' ? tx("Mostrar todas as situações") : tx("Filtrar por esta situação")}
                                    className={`min-h-10 md:min-h-0 max-md:items-center px-2 py-1 rounded-lg flex items-baseline gap-1.5 transition-colors ${ativo ? 'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-500/10 dark:ring-blue-500/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
                                >
                                    <span className={`text-base font-black leading-none ${it.cor}`}>{numero(it.valor)}</span>
                                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{it.rotulo}</span>
                                </button>
                            </React.Fragment>
                        );
                    })}
                </div>
                <label className="w-full md:w-auto flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span className="shrink-0">{tx("Ordenar por")}</span>
                    <select
                        value={valorOrdem}
                        onChange={(e) => { const [col, dir] = e.target.value.split('|'); onDefinirOrdem?.(col, dir); }}
                        className="flex-1 min-w-0 h-10 md:h-auto md:flex-none bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] font-bold normal-case tracking-normal text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                        {opcoesOrdem.map(([v, r]) => <option key={v} value={v}>{tx(r)}</option>)}
                    </select>
                </label>
            </div>

            {/* BARRA DE ROLAGEM DE CIMA (só quando a tabela não cabe na largura) */}
            {rolagemLateral && (
                <div ref={topoRef} onScroll={() => igualar(topoRef.current, corpoRef.current)} className="hidden md:block overflow-x-auto overflow-y-hidden rolagem-grossa border-b border-slate-100 dark:border-slate-800">
                    <div style={{ width: larguraTabela, height: 1 }} />
                </div>
            )}

            <div
                ref={corpoRef}
                onScroll={() => igualar(corpoRef.current, topoRef.current)}
                className="hidden md:block overflow-auto rolagem-grossa"
                style={{ maxHeight: ALTURA_TABELA, minHeight: 280 }}
            >
                <table ref={tabelaRef} className="w-full text-left border-collapse min-w-[1040px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 z-30 backdrop-blur">
                        <tr>
                            <CabecalhoOrdenavel coluna="nome" label={tx("Aluno")} ordemColuna={ordemColuna} ordemDirecao={ordemDirecao} onOrdenar={onOrdenar} className="sticky left-0 bg-slate-50 dark:bg-slate-800/90 z-30 w-[300px]" />
                            <th className={thFixo}>{tx("Contato")}</th>
                            {/* Unidade sempre visível: a busca é na rede inteira (regra 8 do CLAUDE.md) */}
                            <CabecalhoOrdenavel coluna="unidade" label={tx("Unidade")} ordemColuna={ordemColuna} ordemDirecao={ordemDirecao} onOrdenar={onOrdenar} />
                            <CabecalhoOrdenavel coluna="situacao" label={tx("Situação")} ordemColuna={ordemColuna} ordemDirecao={ordemDirecao} onOrdenar={onOrdenar} />
                            <CabecalhoOrdenavel coluna="plano" label={tx("Plano")} ordemColuna={ordemColuna} ordemDirecao={ordemDirecao} onOrdenar={onOrdenar} />
                            <th className={thFixo} title={planosTecace.faltaSql ? textoAvisoSemSql() : tx("Plano que o aluno paga no Tecace (planilha de Faturamento importada no Smart Paste). Não é venda nem comissão.")}>{tx("Plano (Tecace)")}{planosTecace.faltaSql ? ' ⚠️' : ''}</th>
                            {/* COLUNA DE AÇÕES FIXA À DIREITA */}
                            <th className={`${thFixo} text-right sticky right-0 bg-slate-50 dark:bg-slate-800/90 z-30 shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.02)]`}>{tx("Ações")}</th>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {loading ? (
                            Array.from({ length: 8 }).map((_, idx) => (
                                <tr key={idx} className="animate-pulse">
                                    <td className="px-5 py-3.5"><div className="flex items-center gap-3"><div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" /><div className="space-y-2 flex-1"><div className="h-3.5 w-40 bg-slate-200 dark:bg-slate-800 rounded" /><div className="h-2 w-28 bg-slate-100 dark:bg-slate-800/60 rounded" /></div></div></td>
                                    <td className="px-5 py-3.5"><div className="space-y-2"><div className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded" /><div className="h-2 w-36 bg-slate-100 dark:bg-slate-800/60 rounded" /></div></td>
                                    <td className="px-5 py-3.5"><div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                    <td className="px-5 py-3.5"><div className="h-5 w-16 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                    <td className="px-5 py-3.5"><div className="space-y-2"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded" /><div className="h-2 w-16 bg-slate-100 dark:bg-slate-800/60 rounded" /></div></td>
                                    <td className="px-5 py-3.5"><div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                    <td className="px-5 py-3.5 text-right sticky right-0 bg-white dark:bg-slate-900 z-10 border-l border-slate-100 dark:border-slate-800/60"><div className="h-8 w-24 bg-slate-200 dark:bg-slate-800 rounded ml-auto" /></td>
                                </tr>
                            ))
                        ) : alunos.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="py-24 text-center">
                                    <div className="flex flex-col items-center">
                                        <div className="w-12 h-12 rounded-full bg-slate-50 dark:bg-slate-800 text-slate-300 dark:text-slate-500 flex items-center justify-center mb-3 border border-slate-100 dark:border-slate-700"><Users className="w-5 h-5" /></div>
                                        <p className="text-sm font-black text-slate-600 dark:text-slate-300 uppercase">{tx("Nenhum aluno encontrado")}</p>
                                        <button onClick={onLimparFiltros} className="mt-4 px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-black uppercase tracking-widest transition-colors">{tx("Limpar Filtros")}</button>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            alunos.map((aluno) => {
                                const matriculaValida = aluno.matricula && String(aluno.matricula).toUpperCase() !== 'VISITANTE' ? aluno.matricula : '';
                                const planoClass = getCorPlano(aluno.ultimo_plano);
                                const avatarColor = getAvatarColor(aluno.nome);
                                const cadastro = aluno.created_at ? tx("Cadastrado no sistema em {data}", { data: formatarDataBR(aluno.created_at) }) : '';

                                return (
                                    <tr
                                        key={aluno.id}
                                        onClick={() => onSelecionarAluno(aluno)}
                                        className="group/row hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                                    >
                                        {/* ALUNO: nome, matrícula e CPF (o CPF saiu da coluna própria) */}
                                        <td className="px-5 py-3.5 sticky left-0 bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/90 transition-colors z-10 border-r border-slate-100 dark:border-slate-800/60">
                                            <div className="flex items-center gap-3.5">
                                                {aluno.foto_url ? (
                                                    <img src={aluno.foto_url} alt={aluno.nome} className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                                                ) : (
                                                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10px] font-black shrink-0 ${avatarColor}`}>
                                                        {extrairIniciais(aluno.nome)}
                                                    </div>
                                                )}
                                                <div className="flex flex-col min-w-0 justify-center">
                                                    <div className="flex items-center gap-1 group/cell">
                                                        <span className="text-sm font-black text-slate-800 dark:text-slate-100 truncate max-w-[230px] group-hover/row:text-blue-600 dark:group-hover/row:text-blue-400 transition-colors uppercase" title={[aluno.nome, cadastro].filter(Boolean).join('\n')}>
                                                            {aluno.nome}
                                                        </span>
                                                        <BotaoCopiarPadrao valor={aluno.nome} apenasDigitos={false} label={tx("Copiar nome")} onCopiado={onToastCopiado} />
                                                    </div>
                                                    <div className="flex items-center gap-1 mt-0.5 group/cell text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider">
                                                        {matriculaValida && <span className="uppercase">{tx("Mat.")}{' '}{matriculaValida}</span>}
                                                        {matriculaValida && aluno.cpf && <span className="text-slate-300 dark:text-slate-700">·</span>}
                                                        {aluno.cpf ? <span className="font-mono">{formatarCPF(aluno.cpf)}</span> : <span>{tx("sem CPF")}</span>}
                                                        <BotaoCopiarPadrao valor={aluno.cpf} apenasDigitos={true} label={tx("Copiar CPF")} onCopiado={onToastCopiado} />
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* CONTATO: telefone em cima, e-mail embaixo (cada um com copiar) */}
                                        <td className="px-5 py-3.5 max-w-[240px]">
                                            <div className="flex items-center gap-1 group/cell">
                                                <span className="font-mono text-[13px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">{aluno.telefone ? formatarTelefone(aluno.telefone) : '—'}</span>
                                                <AvisoFalso quando={aluno.telefone && telefoneFalso(aluno.telefone)} texto={tx('Telefone de preenchimento: corrigir no cadastro')} />
                                                <BotaoCopiarPadrao valor={aluno.telefone} apenasDigitos={true} label={tx("Copiar telefone")} onCopiado={onToastCopiado} />
                                            </div>
                                            <div className="flex items-center gap-1 group/cell mt-0.5 min-w-0">
                                                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate lowercase" title={aluno.email || ''}>{aluno.email || tx("sem e-mail")}</span>
                                                <AvisoFalso quando={aluno.email && emailFalso(aluno.email)} texto={tx('E-mail de preenchimento: corrigir no cadastro')} />
                                                <BotaoCopiarPadrao valor={aluno.email} apenasDigitos={false} label={tx("Copiar e-mail")} onCopiado={onToastCopiado} />
                                            </div>
                                        </td>

                                        <td className="px-5 py-3.5 max-w-[200px]">
                                            <EtiquetasUnidade unidades={aluno.unidades || (aluno.unidade ? [aluno.unidade] : [])} unidadeMinha={unidadeMinha} />
                                        </td>

                                        {/* SITUAÇÃO (07/11/2026): vem da importação do Alunos → Smart Paste */}
                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                            {aluno.situacao ? (
                                                <span
                                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border ${corSituacao(aluno.situacao)}`}
                                                    title={aluno.situacao_desde ? tx("Situação desde {data}", { data: new Date(aluno.situacao_desde).toLocaleDateString(localeAtual()) }) : ''}
                                                >
                                                    {aluno.situacao}
                                                </span>
                                            ) : (
                                                <span className="text-[13px] font-medium text-slate-300 dark:text-slate-600 cursor-help" title={tx("Ainda sem situação: importe a lista em Alunos → Smart Paste")}>—</span>
                                            )}
                                        </td>

                                        {/* PLANO */}
                                        <td className="px-5 py-3.5">
                                            {aluno.ultimo_plano ? (
                                                <div className="flex flex-col items-start">
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest border ${planoClass} max-w-[170px] truncate`} title={aluno.ultimo_plano}>
                                                        {aluno.ultimo_plano}
                                                    </span>
                                                    {aluno.ultimo_plano_data && (
                                                        <span className="text-[10px] font-medium text-slate-400 mt-1 ml-0.5">{tx("em")}{' '}{formatarDataBR(aluno.ultimo_plano_data)}</span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-[13px] font-medium text-slate-300 dark:text-slate-600">—</span>
                                            )}
                                        </td>

                                        {/* PLANO (TECACE): planilha de Faturamento (10/12/2026) */}
                                        <td className="px-5 py-3.5">
                                            <EtiquetaPlanoTecace resumo={planoTecaceDe(aluno)} />
                                        </td>

                                        {/* AÇÕES FIXAS À DIREITA */}
                                        <td className="px-5 py-3.5 text-right sticky right-0 bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/90 transition-colors z-10 border-l border-slate-100 dark:border-slate-800/60 shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.02)]">
                                            <div className="inline-flex items-center justify-end gap-1">
                                                {onIniciarVendaAluno && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); if(aluno.cpf) onIniciarVendaAluno(aluno); }}
                                                        disabled={!aluno.cpf}
                                                        title={aluno.cpf ? tx("Vender para este aluno") : tx("Aluno sem CPF cadastrado")}
                                                        className="p-2 rounded-lg bg-transparent text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/30 dark:hover:text-emerald-400 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800 transition-all disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:border-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed"
                                                    >
                                                        <ShoppingCart className="w-4 h-4" />
                                                    </button>
                                                )}
                                                {onIniciarAvaliacaoAluno && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); if(aluno.cpf) onIniciarAvaliacaoAluno(aluno); }}
                                                        disabled={!aluno.cpf}
                                                        title={aluno.cpf ? tx("Avaliar este aluno") : tx("Aluno sem CPF cadastrado")}
                                                        className="p-2 rounded-lg bg-transparent text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-900/30 dark:hover:text-amber-400 border border-transparent hover:border-amber-200 dark:hover:border-amber-800 transition-all disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:border-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed"
                                                    >
                                                        <Dumbbell className="w-4 h-4" />
                                                    </button>
                                                )}
                                                {onEditarAluno && <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onEditarAluno(aluno); }}
                                                    title={tx("Editar dados")}
                                                    className="p-2 rounded-lg bg-transparent text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-900/30 dark:hover:text-blue-400 border border-transparent hover:border-blue-200 dark:hover:border-blue-800 transition-all"
                                                >
                                                    <UserRoundPen className="w-4 h-4" />
                                                </button>}
                                                {ehAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); onExcluirAluno(aluno); }}
                                                        title={tx("Excluir cadastro")}
                                                        className="p-2 rounded-lg bg-transparent text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/30 dark:hover:text-rose-400 border border-transparent hover:border-rose-200 dark:hover:border-rose-800 transition-all"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* CELULAR (26/11/2026): um cartão por aluno, com tudo que a linha da tabela faz */}
            <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50 dark:bg-slate-950/40">
                {loading ? (
                    Array.from({ length: 4 }).map((_, idx) => <div key={idx} className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />)
                ) : alunos.length === 0 ? (
                    <div className="py-16 flex flex-col items-center text-center">
                        <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 text-slate-300 dark:text-slate-500 flex items-center justify-center mb-3 border border-slate-100 dark:border-slate-700"><Users className="w-5 h-5" /></div>
                        <p className="text-sm font-black text-slate-600 dark:text-slate-300 uppercase">{tx("Nenhum aluno encontrado")}</p>
                        <button onClick={onLimparFiltros} className="mt-4 h-10 px-4 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-black uppercase tracking-widest">{tx("Limpar Filtros")}</button>
                    </div>
                ) : (
                    alunos.map((aluno) => (
                        <CartaoAluno key={aluno.id} aluno={aluno} planoTecace={planoTecaceDe(aluno)} unidadeMinha={unidadeMinha} ehAdmin={ehAdmin}
                            onSelecionarAluno={onSelecionarAluno} onEditarAluno={onEditarAluno} onExcluirAluno={onExcluirAluno}
                            onIniciarVendaAluno={onIniciarVendaAluno} onIniciarAvaliacaoAluno={onIniciarAvaliacaoAluno} onToastCopiado={onToastCopiado} />
                    ))
                )}
            </div>

            {avisoLimite && (
                <p className="px-6 py-2.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border-t border-amber-100 dark:border-amber-900/40">{avisoLimite}</p>
            )}

            <div className="px-3 md:px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                    <span>{tx("Exibindo")}{' '}<strong className="text-slate-800 dark:text-white">{inicioItem}–{fimItem}</strong>{' '}{tx("de")}{' '}<strong className="text-blue-600 dark:text-blue-400">{totalCount.toLocaleString(localeAtual())}</strong>{' '}{tx("alunos")}</span>
                    <span className="hidden md:inline text-slate-300 dark:text-slate-700">|</span>
                    <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black uppercase tracking-widest">{tx("Por página:")}</span>
                        {[25, 50, 100].map((qtd) => (
                            <button key={qtd} onClick={() => { setItensPorPagina(qtd); setPagina(1); }} className={`h-9 min-w-10 md:h-auto md:min-w-0 px-2.5 md:py-1 rounded-lg text-[10px] font-black transition-all ${itensPorPagina === qtd ? 'bg-blue-600 text-white shadow-sm' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                                {qtd}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="w-full md:w-auto flex items-center justify-between md:justify-start gap-2">
                    <button onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={pagina <= 1 || loading} className="inline-flex items-center gap-1 h-10 md:h-auto px-3 md:px-3.5 md:py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"><ChevronLeft className="w-4 h-4" />{' '}{tx("Anterior")}</button>
                    <span className="px-1 md:px-3 py-1.5 text-center text-[11px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">{tx("Página")}{' '}{pagina}{' '}{tx("de")}{' '}{totalPaginas}</span>
                    <button onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} disabled={pagina >= totalPaginas || loading} className="inline-flex items-center gap-1 h-10 md:h-auto px-3 md:px-3.5 md:py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">{tx("Próxima")}{' '}<ChevronRight className="w-4 h-4" /></button>
                </div>
            </div>
        </div>
    );
};
export default ListaAlunos;