import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCcw, Search, X, Ban, Loader2, AlertTriangle, ChevronDown, ArrowRightCircle, PhoneOff, Copy, PencilLine, MessagesSquare } from 'lucide-react';
import { contatoCombinaComBusca, diaISO, dataLocalISO, mesmoNome, chaveCpf, cpfCompleto, normalizarStatus, FASES_EM_ATENDIMENTO, LIMITE_CARTEIRA } from './utils';
import { indexarLeadsDeFila, situacaoNoFunil } from './filaNoFunil.js';
import { estaNaoContatar } from './contatosFeitos';
import useImpedidos, { textoDoImpedimento, avisarPulados } from './useImpedidos.js';
import { semTelefoneValido, QUANTIDADES_PUXAR, dataBR } from './resultadoContato.js';
import { TIPO_RENOVACAO, montarListaRenovacao, ordemDaRenovacao } from './renovacaoTecace.js';
import { buscarResumosDaUnidade, buscarAlunosPorCpf } from '../Alunos/pagamentosTecace.js';
import { nomePlanoResumo } from '../Alunos/faturamentoTecace.js';
import { EtiquetaPlanoTecace } from '../Alunos/PlanoTecace.jsx';
import { dataCurta } from '../Alunos/planoTecaceTela.js';
import { chaveDocumento } from '../../components/documento.js';
import { JanelaNaoContatar } from './JanelasContato';
import FichaAlunoPopup from './FichaAlunoPopup';
import CartaoAlunoFila, { BotaoCartaoFila } from './CartaoAlunoFila';
import { avisar } from '../../components/avisar.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

// ==========================================
// ABA RENOVAÇÃO (decisões do dono, 10/12/2026: 1-A aba no menu Mais igual à Migração · 2-A e B última parcela + renova
// em 30 dias · 3-A conta na meta · 4-A mensagem própria, 10 versões; regra 35 do CLAUDE.md). Regras em renovacaoTecace.js.
// A lista vem dos pagamentos do Tecace importados no Smart Paste de Alunos (alunos_pagamentos_tecace). Igual à Migração e ao
// Resgate desde 16/11: PUXAR leva o aluno direto para o funil da recepcionista (coluna Novo, etiqueta RENOVACAO); WhatsApp
// (mensagem "Renovação do plano"), ligação e "Como foi o contato?" são feitos no funil, e contam na meta de 150.
// Sem tabela de fila própria: quem manda é o contato do funil (filaNoFunil.js) e o CPF é único na tabela leads.
// RENOVOU (automático): pagou plano novo (parcela 1) no Tecace depois de entrar → o contato vai sozinho para Fechado (index.jsx).
// Quem está "Fora da fila: Já é aluno" pode ser puxado aqui (todo mundo da Renovação é aluno).
// ==========================================

const ETAPAS = {
    DISPONIVEL: { rotulo: 'Disponível', classe: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' },
    NO_FUNIL: { rotulo: 'No funil', classe: 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30' },
    COM_OUTRA: { rotulo: 'Com outra recepcionista', classe: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700' },
    GELADEIRA: { rotulo: 'Geladeira', classe: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700' },
    RENOVOU: { rotulo: 'Renovou', classe: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
    IMPEDIDO: { rotulo: 'Não dá para puxar', classe: 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30' },
};
const VISOES = [
    { val: 'FILA', label: 'Meus no funil' },
    { val: 'DISPONIVEIS', label: 'Disponíveis' },
    { val: 'TODOS', label: 'Todos' },
    { val: 'SEM_TELEFONE', label: 'Sem telefone' },
];
const FILTROS = [
    { val: 'TODOS', label: 'Todas as situações' },
    { val: 'ULTIMA', label: 'Última parcela' },
    { val: 'VENCIDO', label: 'Data já passou' },
    { val: 'DISPONIVEL', label: 'Disponíveis' },
    { val: 'NO_FUNIL', label: 'No funil' },
    { val: 'GELADEIRA', label: 'Geladeira' },
    { val: 'RENOVOU', label: 'Renovaram' },
    { val: 'IMPEDIDO', label: 'Não dá para puxar' },
];
const POR_PAGINA = 50;

const AbaRenovacao = ({ unidade, operador, usuarioLogado, naoContatar = new Set(), leads = [], onNaoContatar, vagaCarteira = LIMITE_CARTEIRA, onPuxados, onAbrirNoCrm }) => {
    const [carregando, setCarregando] = useState(true);
    const [lidos, setLidos] = useState(0);
    const [aviso, setAviso] = useState(''); // SEM_SQL | ERRO
    const [visao, setVisao] = useState('DISPONIVEIS');
    const [filtro, setFiltro] = useState('TODOS');
    const [busca, setBusca] = useState('');
    const [limite, setLimite] = useState(POR_PAGINA);
    const [qtdPuxar, setQtdPuxar] = useState(10);
    const [puxando, setPuxando] = useState(false);
    const [contatoFicha, setContatoFicha] = useState(null);
    const [bloqueando, setBloqueando] = useState(null);

    const unidadeChave = String(unidade || '').toUpperCase().trim();
    const hoje = diaISO(0);
    const inicioMes = `${hoje.slice(0, 8)}01`;

    // Contatos RENOVACAO do funil por CPF (mandam na situação) e o dia em que cada aluno entrou na Renovação
    const leadsDeFila = useMemo(() => indexarLeadsDeFila(leads, [TIPO_RENOVACAO]), [leads]);
    const entradas = useMemo(() => {
        const mapa = new Map();
        leadsDeFila.forEach((l, cpf) => {
            const d = dataLocalISO(l.puxado_em || l.criado_em || l.created_at);
            if (d) mapa.set(chaveDocumento(cpf), d);
        });
        return mapa;
    }, [leadsDeFila]);
    const leadsComOutraDona = useMemo(() => {
        const mapa = new Map();
        (leads || []).forEach(l => {
            const cpf = chaveCpf(l.cpf);
            if (cpfCompleto(cpf) && l.puxado_por && FASES_EM_ATENDIMENTO.includes(normalizarStatus(l.status)) && !mesmoNome(l.puxado_por, operador)) mapa.set(cpf, l);
        });
        return mapa;
    }, [leads, operador]);

    const { impedimentoDe, conferirAoAbrir, separar } = useImpedidos({ unidade: unidadeChave, operador, leads, aceitarJaAluno: true });

    const [tecace, setTecace] = useState({ alunos: [], cadastro: new Map() });
    const carregar = useCallback(async () => {
        if (!unidadeChave) return;
        setCarregando(true);
        setAviso('');
        try {
            const r = await buscarResumosDaUnidade(unidadeChave, setLidos);
            if (r.faltaSql) { setAviso('SEM_SQL'); setTecace({ alunos: [], cadastro: new Map() }); return; }
            // Cadastro (aluno_id e telefone) só de quem pode entrar na lista: na janela ou com contato de renovação
            const previa = montarListaRenovacao(r.alunos, new Map(), entradas);
            const cadastro = await buscarAlunosPorCpf(previa.map(l => l.chave));
            setTecace({ alunos: r.alunos, cadastro });
            await conferirAoAbrir([]); // lê os "Fora da fila" da unidade
        } catch (err) {
            console.error('Renovação: erro ao carregar', err);
            setAviso('ERRO');
        } finally {
            setCarregando(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lê de novo só ao trocar de unidade (o "entradas" muda a cada contato)
    }, [unidadeChave]);
    useEffect(() => { carregar(); }, [carregar]);
    const base = useMemo(() => montarListaRenovacao(tecace.alunos, tecace.cadastro, entradas), [tecace, entradas]);
    useEffect(() => { setLimite(POR_PAGINA); }, [visao, filtro, busca]);

    const linhas = useMemo(() => (base || []).map(a => {
        const cpf = chaveCpf(a.cpf);
        const alunoId = a.semCadastro ? null : a.aluno_id;
        if (estaNaoContatar(naoContatar, { cpf, alunoId, telefone: a.telefone })) return null;
        const semTel = a.semCadastro || semTelefoneValido(a.telefone);
        let etapa = 'DISPONIVEL';
        let dono = '';
        let noFunil = null;
        let leadParaPuxar = null;
        let voltaEm = null;
        let impedido = null;
        if (a.renovou) etapa = 'RENOVOU';
        else {
            const nf = situacaoNoFunil(leadsDeFila.get(cpf), hoje);
            if (nf?.tipo === 'NO_FUNIL' || nf?.tipo === 'FECHADO') { etapa = 'NO_FUNIL'; noFunil = nf; dono = nf.dono; voltaEm = nf.voltaEm; }
            else if (nf?.tipo === 'GELADEIRA') { etapa = 'GELADEIRA'; voltaEm = nf.voltaEm; }
            else if (nf?.tipo === 'DEVOLVIDO' || nf?.tipo === 'LIBERADO') leadParaPuxar = nf.lead;
            if (etapa === 'DISPONIVEL' && !leadParaPuxar) {
                const outra = leadsComOutraDona.get(cpf);
                if (outra) { etapa = 'COM_OUTRA'; dono = outra.puxado_por; }
            }
            if (etapa === 'DISPONIVEL') {
                impedido = impedimentoDe(a.aluno_id, cpf);
                if (impedido) { etapa = 'IMPEDIDO'; leadParaPuxar = null; }
            }
        }
        const disponivel = etapa === 'DISPONIVEL' && !semTel;
        return {
            ...a, etapa, dono, noFunil, leadParaPuxar, voltaEm, impedido, semTel, disponivel,
            ultimo_plano: nomePlanoResumo(a.resumo),
            meu: etapa === 'NO_FUNIL' && mesmoNome(dono, operador),
        };
    }).filter(Boolean), [base, naoContatar, leadsDeFila, leadsComOutraDona, impedimentoDe, hoje, operador]);

    const daVisao = useMemo(() => linhas.filter(l => (
        visao === 'SEM_TELEFONE' ? l.semTel && l.etapa !== 'RENOVOU'
            : visao === 'FILA' ? l.meu : visao === 'DISPONIVEIS' ? l.disponivel : true
    )), [linhas, visao]);

    const filtradas = useMemo(() => daVisao.filter(l => {
        if (filtro === 'ULTIMA' && !l.resumo?.ultimaParcela) return false;
        if (filtro === 'VENCIDO' && !(l.resumo?.diasParaRenovar != null && l.resumo.diasParaRenovar <= 0)) return false;
        if (!['TODOS', 'ULTIMA', 'VENCIDO'].includes(filtro) && l.etapa !== filtro) return false;
        return contatoCombinaComBusca(l, busca);
    }).sort(ordemDaRenovacao), [daVisao, filtro, busca]);

    const contagem = useMemo(() => {
        const c = { DISPONIVEL: 0, NO_FUNIL: 0, GELADEIRA: 0, RENOVOU_MES: 0, SEM_TELEFONE: 0 };
        linhas.forEach(l => {
            if (l.disponivel) c.DISPONIVEL++;
            if (l.etapa === 'NO_FUNIL') c.NO_FUNIL++;
            if (l.etapa === 'GELADEIRA') c.GELADEIRA++;
            if (l.etapa === 'RENOVOU' && String(l.resumo?.ultimoPagamento || '') >= inicioMes) c.RENOVOU_MES++;
            if (l.semTel && l.etapa !== 'RENOVOU') c.SEM_TELEFONE++;
        });
        return c;
    }, [linhas, inicioMes]);
    const CONTADORES = [
        { chave: 'DISPONIVEL', rotulo: 'Disponíveis', acao: () => { setVisao('DISPONIVEIS'); setFiltro('TODOS'); } },
        { chave: 'NO_FUNIL', rotulo: 'No funil', acao: () => { setVisao('TODOS'); setFiltro('NO_FUNIL'); } },
        { chave: 'GELADEIRA', rotulo: 'Geladeira', acao: () => { setVisao('TODOS'); setFiltro('GELADEIRA'); } },
        { chave: 'RENOVOU_MES', rotulo: 'Renovaram no mês', acao: () => { setVisao('TODOS'); setFiltro('RENOVOU'); } },
    ];

    const mensagemSemVaga = () => tx("Sua carteira já está com {limite} contatos em trabalho (o limite). Responda \"Como foi o contato?\" ou coloque em Em Espera quem já foi contatado para liberar vagas.", { limite: LIMITE_CARTEIRA });

    // PUXAR (igual à Migração/Resgate): vai direto para o funil (Novo, etiqueta RENOVACAO), respeitando o limite de 300
    const puxar = async (umAluno) => {
        const ordenados = umAluno ? [umAluno] : linhas.filter(l => l.disponivel).sort(ordemDaRenovacao);
        if (!ordenados.length) return avisar(tx("Não há alunos disponíveis para puxar."));
        if (!onPuxados) return avisar(tx("Não foi possível puxar."), 'erro');
        if (vagaCarteira <= 0) return avisar(mensagemSemVaga(), 'erro');
        const pedidos = umAluno ? 1 : qtdPuxar;
        const quantidade = Math.min(pedidos, vagaCarteira);
        if (quantidade < Math.min(pedidos, ordenados.length)) avisar(tx("Só tinha vaga para {qtd} (limite de {limite} contatos em trabalho).", { qtd: vagaCarteira, limite: LIMITE_CARTEIRA }));
        setPuxando(true);
        try {
            const { aceitos, impedidos } = await separar(ordenados, quantidade);
            avisarPulados(impedidos);
            if (!aceitos.length) return;
            const r = await onPuxados(aceitos.map(c => ({ ...c, aluno_id: c.semCadastro ? null : c.aluno_id, lead_id: c.leadParaPuxar?.id })));
            const partes = [];
            if (r.feitos) partes.push(umAluno
                ? tx("{nome} foi para o seu funil (Novo, com a etiqueta).", { nome: umAluno.nome })
                : tx("{qtd} aluno(s) foram para o seu funil (coluna Novo, com a etiqueta). Já aparecem na Conversa, no Kanban e na Lista.", { qtd: r.feitos }));
            if (r.jaNoFunil) partes.push(tx("{qtd} já estava(m) no seu funil.", { qtd: r.jaNoFunil }));
            if (r.jaComOutra) partes.push(tx("{qtd} já é(são) contato de outra recepcionista e não foi(foram) puxado(s).", { qtd: r.jaComOutra }));
            if (r.falhas.length) partes.push(tx("{qtd} não entrou(entraram) no funil: {nomes}.", { qtd: r.falhas.length, nomes: r.falhas.slice(0, 5).join(', ') }));
            if (partes.length) avisar(partes.join(' '), r.feitos && !r.falhas.length && !r.jaComOutra ? 'sucesso' : 'aviso');
            setVisao('FILA');
            setFiltro('TODOS');
        } catch (err) {
            console.error('Erro ao puxar alunos da renovação:', err);
            avisar(tx("Não foi possível puxar.\n\n{v1}", { v1: err?.message || '' }), 'erro');
        } finally {
            setPuxando(false);
        }
    };

    const copiarLista = async () => {
        const texto = filtradas.map(l => [l.nome, l.cpf || '', l.matricula || '', l.ultimo_plano, dataCurta(l.resumo?.renovaEm)].join('\t')).join('\n');
        try {
            await navigator.clipboard.writeText(`${tx("Nome")}\t${tx("CPF")}\t${tx("Matrícula")}\t${tx("Plano (Tecace)")}\t${tx("Renova por volta de")}\n${texto}`);
            avisar(tx("Lista copiada ({qtd} alunos).", { qtd: filtradas.length }), 'sucesso');
        } catch {
            avisar(tx("Não foi possível copiar a lista."), 'erro');
        }
    };

    // Parcela e quando renova: "parcela 12 de 12 · em 5 dias" / "já passou" / "renovou em dd/mm/aaaa"
    const parcelaDe = (l) => (l.resumo?.parcelas > 1 ? tx("parcela {p} de {n}", { p: l.resumo.parcela, n: l.resumo.parcelas }) : '');
    const prazoDe = (l) => {
        const r = l.resumo || {};
        if (l.etapa === 'RENOVOU') return tx("renovou em {dia}", { dia: dataCurta(r.ultimoPagamento) });
        if (r.diasParaRenovar == null) return '';
        return r.diasParaRenovar <= 0 ? tx("já passou") : tx("em {dias} dias", { dias: r.diasParaRenovar });
    };
    const textoRenova = (l) => [parcelaDe(l), l.etapa === 'RENOVOU' ? '' : (l.resumo?.renovaEm ? tx("renova {dia}", { dia: dataCurta(l.resumo.renovaEm) }) : ''), prazoDe(l)].filter(Boolean).join(' · ');
    const textoEtapa = (l) => {
        if (l.impedido) return textoDoImpedimento(l.impedido);
        if (l.noFunil) return `${tx(l.noFunil.fase)}${l.voltaEm ? ` · ${tx('volta {dia}', { dia: dataBR(l.voltaEm) })}` : ''}`;
        if (l.etapa === 'GELADEIRA' && l.voltaEm) return tx('volta {dia}', { dia: dataBR(l.voltaEm) });
        if (l.etapa === 'COM_OUTRA') return tx("No funil de {nome}", { nome: String(l.dono || '').split(' ')[0] });
        if (l.semCadastro) return tx("Sem cadastro de aluno no sistema");
        return '';
    };
    const abrirFicha = (l) => { if (!l.semCadastro) setContatoFicha(l); };

    const th = 'px-4 py-3 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest whitespace-nowrap';
    const seletor = 'bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-[10px] font-black uppercase tracking-widest max-md:tracking-normal text-slate-600 dark:text-slate-300 outline-none cursor-pointer';
    const vazio = carregando ? tx("Lendo os pagamentos do Tecace... {qtd}", { qtd: lidos.toLocaleString(localeAtual()) })
        : (base || []).length === 0 ? tx("Ninguém para renovar. A lista vem da planilha de Faturamento do Tecace importada em Alunos → Smart Paste.")
            : visao === 'FILA' ? tx("Nenhum aluno da Renovação no seu funil. Use \"Puxar\".") : tx("Nenhum aluno neste filtro.");

    return (
        <div className="bg-white dark:bg-slate-900 rounded-[24px] border border-slate-200 dark:border-slate-800 shadow-sm p-3 md:p-6 animate-[fadeIn_0.3s_ease-out]">
            <div className="flex flex-wrap justify-between items-start gap-4 mb-5 border-b border-slate-100 dark:border-slate-800 pb-5">
                <div>
                    <h3 className="text-lg md:text-xl font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-2">
                        <RefreshCcw className="w-6 h-6 shrink-0 text-blue-500" />{' '}{tx("Renovação de planos")}
                        {carregando && <Loader2 className="w-4 h-4 shrink-0 animate-spin text-slate-400" />}
                    </h3>
                    <p className="text-xs font-bold text-slate-400 mt-1">{tx("Alunos de {unidade} na última parcela ou que renovam nos próximos 30 dias (pagamentos do Tecace). Puxe alguns: eles vão direto para o seu funil (Novo, com a etiqueta Renovação).", { unidade: unidadeChave })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {CONTADORES.map(c => (
                        <button key={c.chave} type="button" onClick={c.acao} className={`max-md:min-h-10 max-md:px-3 text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg border hover:brightness-95 ${c.chave === 'RENOVOU_MES' ? ETAPAS.RENOVOU.classe : ETAPAS[c.chave].classe}`}>{contagem[c.chave]} {tx(c.rotulo)}</button>
                    ))}
                </div>
            </div>

            {aviso && (
                <div className="mb-4 px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />{' '}
                    {aviso === 'SEM_SQL' ? tx("Plano (Tecace): falta rodar o SQL 2026-12-10-plano-tecace no banco.") : tx("Não foi possível ler os pagamentos do Tecace.")}
                </div>
            )}

            <div className="mb-5 bg-blue-50/60 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 rounded-2xl p-3 md:p-4 flex flex-wrap items-center gap-2 md:gap-3">
                <span className="max-md:w-full text-[10px] font-black uppercase tracking-widest text-blue-700 dark:text-blue-300">{tx("Puxar para o meu funil:")}</span>
                <select value={qtdPuxar} onChange={(e) => setQtdPuxar(Number(e.target.value))} className={`${seletor} max-md:h-11 max-md:flex-1 max-md:min-w-0`}>
                    {QUANTIDADES_PUXAR.map(q => <option key={q} value={q}>{q}{' '}{tx("alunos")}</option>)}
                </select>
                <button type="button" onClick={() => puxar()} disabled={puxando || contagem.DISPONIVEL === 0} className="max-md:w-full max-md:h-11 max-md:justify-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                    {puxando ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightCircle className="w-4 h-4" />}{' '}{tx("Puxar")}
                </button>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{contagem.DISPONIVEL}{' '}{tx("disponível(is)")}{' '}{tx("· quem renova primeiro vem primeiro")}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 md:gap-3 mb-4">
                <div className="flex max-md:grid max-md:grid-cols-2 max-md:w-full bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                    {VISOES.map(v => (
                        <button key={v.val} type="button" onClick={() => setVisao(v.val)} className={`max-md:h-10 max-md:justify-center max-md:px-1 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${visao === v.val ? 'bg-white dark:bg-slate-900 shadow-sm text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'}`}>
                            {v.val === 'SEM_TELEFONE' && <PhoneOff className="w-3.5 h-3.5" />}
                            {tx(v.label)}
                            {v.val === 'SEM_TELEFONE' && contagem.SEM_TELEFONE > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">{contagem.SEM_TELEFONE}</span>}
                        </button>
                    ))}
                </div>
                <div className="relative max-md:w-full">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={tx("Buscar por nome, CPF ou telefone")} className="w-full sm:w-64 max-md:h-11 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500/30" />
                    {busca && <button type="button" onClick={() => setBusca('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 max-md:right-0 max-md:p-3.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="w-3.5 h-3.5" /></button>}
                </div>
                <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className={`${seletor} max-md:h-11 max-md:basis-full max-md:min-w-0`}>
                    {FILTROS.map(f => <option key={f.val} value={f.val}>{tx(f.label)}</option>)}
                </select>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{filtradas.length}{' '}{tx("aluno(s)")}</span>
                {filtradas.length > 0 && (
                    <button type="button" onClick={copiarLista} className="max-md:h-11 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5" title={tx("Copia nome, CPF, matrícula, plano e data da renovação")}>
                        <Copy className="w-3.5 h-3.5" />{' '}{tx("Copiar lista")}
                    </button>
                )}
            </div>
            {visao === 'SEM_TELEFONE' && (
                <p className="mb-4 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-4 py-2.5">
                    {tx("Alunos sem telefone válido (ou sem cadastro de aluno no sistema): não entram no \"Puxar\". Atualize o telefone no cadastro e o aluno volta sozinho para os Disponíveis.")}
                </p>
            )}

            {/* CELULAR: um cartão por aluno */}
            <div className="md:hidden space-y-2">
                {filtradas.length === 0 ? (
                    <p className="text-center py-12 text-[10px] font-black uppercase tracking-widest text-slate-400">{vazio}</p>
                ) : filtradas.slice(0, limite).map(l => {
                    const e = ETAPAS[l.etapa] || ETAPAS.DISPONIVEL;
                    const botoes = (
                        <>
                            {l.semTel && !l.semCadastro && <BotaoCartaoFila icone={PencilLine} cor="azulCheio" rotulo={tx("Atualizar telefone")} onClick={() => abrirFicha(l)} />}
                            {l.meu && <BotaoCartaoFila icone={MessagesSquare} cor="azulCheio" rotulo={tx("Abrir no CRM")} onClick={() => onAbrirNoCrm?.(l.noFunil.lead)} />}
                            {l.disponivel && <BotaoCartaoFila icone={ArrowRightCircle} cor="azulCheio" rotulo={tx("Pegar para mim")} desabilitado={puxando} onClick={() => puxar(l)} />}
                        </>
                    );
                    const menu = [l.etapa !== 'RENOVOU' && { chave: 'nao', icone: Ban, rotulo: tx("Não contatar"), perigo: true, onClick: () => setBloqueando(l) }];
                    return (
                        <CartaoAlunoFila key={l.chave} nome={l.nome} onNome={() => abrirFicha(l)}
                            info={[l.ultimo_plano, textoRenova(l), l.cpf && `CPF ${l.cpf}`].filter(Boolean).join(' · ')}
                            telefone={l.semTel ? (l.telefone ? `${l.telefone} ✗` : tx("sem telefone")) : l.telefone} semTelefone={l.semTel}
                            andamento={<span className={`text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg border ${e.classe}`}>{tx(e.rotulo)}</span>}
                            detalhe={textoEtapa(l)}
                            naFila={visao === 'TODOS' && l.dono ? `${tx("Na fila de")}: ${String(l.dono).split(' ')[0]}` : null}
                            botoes={botoes} menu={menu} />
                    );
                })}
            </div>

            <div className="hidden md:block overflow-x-auto custom-scrollbar border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse min-w-max">
                    <thead className="bg-slate-50 dark:bg-slate-800/60">
                        <tr>
                            <th className={th}>{tx("Aluno")}</th>
                            <th className={th}>{tx("Plano (Tecace)")}</th>
                            <th className={th}>{tx("Renovação")}</th>
                            <th className={th}>{tx("Telefone")}</th>
                            <th className={th}>{tx("Andamento")}</th>
                            <th className={`${th} text-right`}>{tx("Ações")}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filtradas.length === 0 ? (
                            <tr><td colSpan={6} className="text-center py-12 text-[10px] font-black uppercase tracking-widest text-slate-400">{vazio}</td></tr>
                        ) : filtradas.slice(0, limite).map(l => {
                            const e = ETAPAS[l.etapa] || ETAPAS.DISPONIVEL;
                            const r = l.resumo || {};
                            const atrasado = l.etapa !== 'RENOVOU' && r.diasParaRenovar != null && r.diasParaRenovar <= 0;
                            const detalhe = textoEtapa(l);
                            return (
                                <tr key={l.chave} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                                    <td className="px-4 py-3">
                                        <button type="button" onClick={() => abrirFicha(l)} disabled={l.semCadastro} className="text-xs font-black text-slate-800 dark:text-white uppercase text-left hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-2 disabled:no-underline disabled:hover:text-slate-800" title={l.semCadastro ? tx("Sem cadastro de aluno no sistema") : tx("Abrir a ficha do aluno")}>{l.nome}</button>
                                        <p className="text-[10px] font-bold text-slate-400 mt-0.5">{[l.cpf && `CPF ${l.cpf}`, l.matricula && `${tx("Matrícula")} ${l.matricula}`].filter(Boolean).join(' · ')}</p>
                                    </td>
                                    <td className="px-4 py-3"><EtiquetaPlanoTecace resumo={l.resumo} compacta /></td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <p className={`text-xs font-black ${l.etapa === 'RENOVOU' ? 'text-emerald-600 dark:text-emerald-400' : atrasado ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
                                            {l.etapa === 'RENOVOU' ? dataCurta(r.ultimoPagamento) : (dataCurta(r.renovaEm) || '—')}
                                        </p>
                                        <p className="text-[10px] font-bold text-slate-400">{[l.etapa === 'RENOVOU' ? '' : parcelaDe(l), l.etapa === 'RENOVOU' ? tx("renovou") : prazoDe(l)].filter(Boolean).join(' · ')}</p>
                                    </td>
                                    <td className={`px-4 py-3 text-xs font-bold whitespace-nowrap ${l.semTel ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>
                                        {l.semCadastro ? tx("sem cadastro") : l.semTel ? (l.telefone ? <span title={tx("Número de preenchimento ou incompleto")}>{l.telefone} ✗</span> : tx("sem telefone")) : l.telefone}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg border ${e.classe}`}>{tx(e.rotulo)}</span>
                                        {detalhe && <p className="text-[10px] font-bold mt-1 text-slate-400">{detalhe}</p>}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center justify-end gap-1.5">
                                            {l.semTel && !l.semCadastro && (
                                                <button type="button" onClick={() => abrirFicha(l)} className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1" title={tx("Abre a ficha do aluno: clique em Editar e coloque o telefone")}>
                                                    <PencilLine className="w-3.5 h-3.5" />{' '}{tx("Atualizar telefone")}
                                                </button>
                                            )}
                                            {l.meu && (
                                                <button type="button" onClick={() => onAbrirNoCrm?.(l.noFunil.lead)} className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1" title={tx("Abre este contato no CRM (Conversa): WhatsApp, ligação e resultado são feitos lá")}>
                                                    <MessagesSquare className="w-3.5 h-3.5" />{' '}{tx("Abrir no CRM")}
                                                </button>
                                            )}
                                            {l.disponivel && (
                                                <button type="button" onClick={() => puxar(l)} disabled={puxando} className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1" title={tx("Leva este aluno para o seu funil (Novo, com a etiqueta Renovação)")}>
                                                    <ArrowRightCircle className="w-3.5 h-3.5" />{' '}{tx("Pegar para mim")}
                                                </button>
                                            )}
                                            {l.etapa !== 'RENOVOU' && (
                                                <button type="button" onClick={() => setBloqueando(l)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 dark:hover:text-rose-400" title={tx("Não contatar")}>
                                                    <Ban className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {filtradas.length > limite && (
                <button type="button" onClick={() => setLimite(n => n + POR_PAGINA)} className="w-full mt-3 py-3 max-md:min-h-12 text-[10px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-xl flex items-center justify-center gap-1.5">
                    <ChevronDown className="w-4 h-4" />{' '}{tx("Ver mais (")}{filtradas.length - limite}{' '}{tx("restantes)")}
                </button>
            )}

            {contatoFicha && <FichaAlunoPopup contato={contatoFicha} usuarioLogado={usuarioLogado} onFechar={() => { const eraSemTel = contatoFicha.semTel; setContatoFicha(null); if (eraSemTel) carregar(); }} />}
            {bloqueando && (
                <JanelaNaoContatar
                    pessoa={{ ...bloqueando, aluno_id: bloqueando.semCadastro ? null : bloqueando.aluno_id }}
                    unidade={unidadeChave}
                    quem={operador}
                    onFechar={() => setBloqueando(null)}
                    onFeito={(p) => { if (onNaoContatar) onNaoContatar(p); }}
                />
            )}
        </div>
    );
};

export default AbaRenovacao;
