// Movimentação da unidade na aba Metas (decisão do dono, 31/10/2026). Regras em movimentoDiario.js.
// MovimentacaoForm = parte de baixo do card verde "Movimentação" (acumulado do mês digitado);
// MovimentoDiarioPainel (padrão) = tabela por dia, com o valor do dia e o acumulado do mês.
import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, Check, Pencil, HelpCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, Wallet, UserPlus, UserMinus, Users, Leaf } from 'lucide-react';
import TituloOrdenavel from '../../components/TituloOrdenavel.jsx';
import { ORDEM_NORMAL, proximaOrdem, ordenarLinhas } from '../../components/ordenacao.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';
import { avisar } from '../../components/avisar.js';
import { useMovimentoDiario, salvarMovimentoDia, podeGravarMovimento, entradasAcumuladasAte, lerNumeroBR, numeroParaCampo, useHojeIso, ativosAntesDe } from './movimentoDiario.js';
import { INICIO_COBRANCA_NUTRI } from './nutriTecace.js';
import { unidadeComAvisoTecace, diaAnterior } from './movimentoTecace.js';
import { conferirLancamentoNoBanco, buscarImportadoAte, buscarPreenchimentoTecace } from './movimentoTecaceBanco.js';

const dinheiro = (v) => new Intl.NumberFormat(localeAtual(), { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
const diaCurto = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
    .toLocaleDateString(localeAtual(), { weekday: 'short', day: '2-digit', month: '2-digit' });
const sinal = (n) => (n > 0 ? `+${n}` : `${n}`);

const Dica = ({ texto }) => (
    <span className="group/dica relative inline-flex align-middle">
        <button type="button" aria-label={texto} className="text-slate-400 hover:text-blue-600 focus:text-blue-600 outline-none dark:hover:text-blue-400"><HelpCircle className="w-3.5 h-3.5" /></button>
        <span role="tooltip" className="pointer-events-none absolute top-full mt-2 left-0 z-40 w-[min(280px,70vw)] hidden group-hover/dica:block group-focus-within/dica:block bg-slate-800 text-white text-[11px] font-semibold normal-case tracking-normal text-left leading-snug px-3 py-2 rounded-lg shadow-lg dark:bg-slate-700">{texto}</span>
    </span>
);

const rotulo = 'flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5 dark:text-slate-400';

// Um quadradinho por número (mesmo modelo dos campos da Meta Mensal): ícone + nome + detalhe à esquerda, número grande à direita
// Mesmo tamanho dos campos da Meta Start / Meta Mensal (InputFieldWithSave): números text-sm font-black, caixa h-10
const caixaNumero = 'h-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-black text-slate-800 tabular-nums outline-none focus:bg-white focus:ring-4 focus:ring-emerald-500 disabled:text-slate-500 dark:bg-slate-800/60 dark:border-slate-800 dark:text-white dark:focus:bg-slate-900';
const LinhaMov = ({ icone: Icone, corIcone, rotulo, etiqueta, dica, detalhe, children }) => (
    <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-2xl shadow-sm gap-3 dark:bg-slate-900 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className={`p-2 rounded-xl bg-slate-50 border border-slate-100 shrink-0 dark:bg-slate-800/60 dark:border-slate-800 ${corIcone}`}><Icone className="w-5 h-5" /></div>
            <div className="flex flex-col min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-black text-slate-800 uppercase tracking-widest dark:text-white">
                    {rotulo}{dica && <Dica texto={dica} />}
                    {etiqueta && <span className="text-[10px] font-bold text-slate-500 normal-case tracking-normal dark:text-slate-400">· {etiqueta}</span>}
                </div>
                {detalhe && <div>{detalhe}</div>}
            </div>
        </div>
        <div className="shrink-0">{children}</div>
    </div>
);

const AvisoSemTabela = () => (
    <p className="mb-3 flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2.5 text-[12px] font-semibold dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        {tx('Falta criar a tabela no banco: rode o arquivo sql/2026-10-31-movimento-diario/1_tabela_movimento_diario.sql no SQL Editor do Supabase.')}
    </p>
);

// Ativos que mudam mais que isto (5%) de um lançamento para o outro pedem conferência antes de gravar
const LIMITE_PULO_ATIVOS = 0.05;
const ddmmDe = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// Janela (pop-up) de aviso dos cards de lançar (Movimentação, Meta Start, Meta Mensal): título, texto e botões.
// Esc ou clicar fora fecha. Letras maiores (pedido do dono, 05/11/2026).
export const JanelaMovimento = ({ titulo, children, botoes, fechar }) => {
    useEffect(() => {
        const aoTeclar = (e) => { if (e.key === 'Escape') fechar(); };
        document.addEventListener('keydown', aoTeclar);
        return () => document.removeEventListener('keydown', aoTeclar);
    }, [fechar]);
    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }}>
            <div role="alertdialog" aria-modal="true" aria-label={titulo} className="w-[min(560px,100%)] max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-2xl border-2 border-amber-300 shadow-2xl p-5 md:p-7 dark:bg-slate-900 dark:border-amber-500/40">
                <div className="flex items-center gap-3 mb-4">
                    <AlertTriangle className="w-7 h-7 text-amber-500 shrink-0" />
                    <h4 className="text-lg font-black uppercase tracking-widest text-slate-800 dark:text-white">{titulo}</h4>
                </div>
                <div className="text-base font-semibold text-slate-700 leading-relaxed dark:text-slate-200">{children}</div>
                <div className="flex flex-wrap justify-end gap-2 mt-6">
                    {botoes.map((b, i) => (
                        <button key={i} type="button" onClick={b.acao} autoFocus={b.principal}
                            className={`h-12 px-5 w-full sm:w-auto rounded-xl text-[13px] font-black uppercase tracking-widest transition-colors ${b.principal ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                            {b.texto}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};

// ---------- Formulário da movimentação (dentro do card "Movimentação") ----------
// Card de LANÇAR (não de pesquisar), decisão do dono 31/10/2026. Três opções, todas do dia 1º do mês até a data:
// "Este mês" (até hoje, padrão), "Ontem" (até ontem, para quem esqueceu) e "Escolher dia".
// O líder digita o ACUMULADO do mês até a data; o "+X" na frente do número = quanto somou desde o lançamento anterior.
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const somarDiasIso = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoDe(d); };
const centavos = (v) => Math.round(v * 100) / 100;

// "+X" na frente do número (mesmo tamanho do número, cor da linha)
const Mais = ({ valor, cor, formatar = (v) => v }) => (valor === null || valor === undefined || Number.isNaN(valor) ? null
    : <span className={`text-sm font-black tabular-nums whitespace-nowrap ${cor}`}>{valor >= 0 ? '+' : ''}{formatar(valor)}</span>);

// ativosMes = "Qtd. Ativos Atual" do mês (metas_unidades); aoGravarAtivos = continua atualizando esse número (meta de Ativos e card do Dashboard)
export const MovimentacaoForm = ({ unidade, diaPedido, entradas, usuarioLogado, aoGravar, ativosMes = null, aoGravarAtivos }) => {
    const podeGravar = podeGravarMovimento(usuarioLogado);
    // Muda sozinho à meia-noite: dia novo = campos vazios (só Entradas é automático)
    const hoje = useHojeIso();
    const ontem = somarDiasIso(hoje, -1);
    const [modo, setModo] = useState('mes'); // 'mes' | 'ontem' | 'dia'
    const [diaEscolhido, setDiaEscolhido] = useState(ontem);
    // Lápis da tabela: abre o card naquele dia
    useEffect(() => { if (diaPedido?.dia) { setModo('dia'); setDiaEscolhido(diaPedido.dia); } }, [diaPedido]);
    const ate = modo === 'mes' ? hoje : modo === 'ontem' ? ontem : diaEscolhido;
    const inicioMes = `${ate.slice(0, 8)}01`;

    // Lê o mês até a data (para o já gravado e o lançamento anterior)
    const faixaMes = useMemo(() => ({ inicio: inicioMes, fim: ate }), [inicioMes, ate]);
    const { derivados, carregando, semTabela, semAtivos, semNutri, recarregar } = useMovimentoDiario({ unidade, faixa: faixaMes });
    const doMes = derivados.filter(l => l.data >= inicioMes && l.data <= ate);
    const gravado = doMes.find(l => l.data === ate);
    const anterior = [...doMes].reverse().find(l => l.data < ate);

    const gravadoCanc = gravado && gravado.cancelamentosAcum !== null ? gravado.cancelamentosAcum : null;
    const gravadoFat = gravado && gravado.faturamentoAcum !== null ? centavos(gravado.faturamentoAcum) : null;
    // Ativos = TOTAL do dia (foto, não acumula); "+X" = diferença para o último ativos lançado (decisão do dono, 04/11/2026)
    const valorMes = ativosMes === null || ativosMes === undefined || ativosMes === '' ? null : Number(ativosMes);
    const gravadoAtivos = semAtivos ? valorMes : (gravado && gravado.ativos !== null ? gravado.ativos : null);
    const ativosAnterior = semAtivos ? null : ativosAntesDe(derivados, unidade, ate);
    // NUTRI / TECACE (17/11/2026): total do MÊS que aparece no Tecace (acumulado, não soma dos dias). O "+X" = quanto subiu desde o lançamento anterior.
    const gravadoNutri = gravado && gravado.nutriTecace !== null && gravado.nutriTecace !== undefined ? gravado.nutriTecace : null;
    const nutriAnterior = [...doMes].reverse().find(l => l.data < ate && l.nutriTecace !== null && l.nutriTecace !== undefined)?.nutriTecace ?? 0;
    const cobraNutri = !semNutri && ate >= INICIO_COBRANCA_NUTRI;
    const [nutri, setNutri] = useState('');
    const [ativos, setAtivos] = useState('');
    const [cancelamentos, setCancelamentos] = useState('');
    const [faturamento, setFaturamento] = useState('');
    const [salvando, setSalvando] = useState(false);
    const [salvo, setSalvo] = useState(false);
    useEffect(() => {
        setAtivos(gravadoAtivos ?? '');
        setNutri(gravadoNutri ?? '');
        setCancelamentos(gravadoCanc ?? '');
        setFaturamento(numeroParaCampo(gravadoFat));
    }, [ate, gravadoAtivos, gravadoCanc, gravadoFat, gravadoNutri]);

    const cancNum = lerNumeroBR(cancelamentos);
    const fatNum = lerNumeroBR(faturamento);
    const ativosNum = lerNumeroBR(ativos);
    const nutriNum = lerNumeroBR(nutri);
    const mudou = (cancNum ?? null) !== gravadoCanc || (fatNum ?? null) !== gravadoFat || (ativosNum ?? null) !== gravadoAtivos || (!semNutri && (nutriNum ?? null) !== gravadoNutri);
    const invalido = Number.isNaN(cancNum) || Number.isNaN(fatNum) || Number.isNaN(ativosNum) || Number.isNaN(nutriNum) || nutriNum < 0 || cancNum < 0 || fatNum < 0 || ativosNum < 0
        || (cancNum !== null && !Number.isInteger(cancNum)) || (ativosNum !== null && !Number.isInteger(ativosNum)) || (nutriNum !== null && !Number.isInteger(nutriNum));
    const maisAtivos = ativosNum === null || Number.isNaN(ativosNum) || ativosAnterior === null ? null : ativosNum - ativosAnterior;

    // Aviso amarelo (decisão do dono, 05/11/2026): lançamento só fica completo com Ativos, Cancelamentos e Faturamento.
    // Não trava o botão: grava assim mesmo, mas avisa que vai aparecer como incompleto. Zero digitado vale como preenchido.
    const faltando = [];
    if (!semAtivos && ativosNum === null) faltando.push(tx('Ativos'));
    if (cobraNutri && nutriNum === null) faltando.push(tx('Nutri (Tecace)'));
    if (cancNum === null) faltando.push(tx('Cancelamentos'));
    if (fatNum === null) faltando.push(tx('Faturamento'));
    const algoPreenchido = ativosNum !== null || (!semNutri && nutriNum !== null) || cancNum !== null || fatNum !== null || !!gravado;
    const textoFaltando = faltando.length > 1 ? `${faltando.slice(0, -1).join(', ')} ${tx('e')} ${faltando[faltando.length - 1]}` : faltando[0];

    const entradasMes = entradasAcumuladasAte(entradas, ate);
    const maisEntradas = entradas.get(ate) || 0;
    const maisCanc = cancNum === null || Number.isNaN(cancNum) ? null : cancNum - (anterior?.cancelamentosAcum ?? 0);
    const maisNutri = nutriNum === null || Number.isNaN(nutriNum) ? null : nutriNum - nutriAnterior;
    const maisFat = fatNum === null || Number.isNaN(fatNum) ? null : centavos(fatNum - (anterior?.faturamentoAcum ?? 0));

    // Ativos mudou mais de 5% desde o último lançamento: pede conferência antes de gravar (decisão do dono, 05/11/2026)
    const pulouAtivos = !semAtivos && ativosNum !== null && !Number.isNaN(ativosNum) && ativosAnterior !== null && ativosAnterior > 0
        && Math.abs(ativosNum - ativosAnterior) / ativosAnterior > LIMITE_PULO_ATIVOS;
    const [janela, setJanela] = useState(null); // 'falta' | 'ativos' | { tipo: 'tecace', conf, ok } | null

    // Movimentação × Tecace (regra 35, item 4): só a Santa Inês 2 por enquanto. Sem a planilha importada até ontem,
    // não compara e mostra a linha cinza (decisão 5-A do dono).
    const comTecace = unidadeComAvisoTecace(unidade);
    const [importadoAte, setImportadoAte] = useState(undefined);
    useEffect(() => {
        if (!comTecace) { setImportadoAte(undefined); return undefined; }
        let vivo = true;
        buscarImportadoAte(unidade).then(d => { if (vivo) setImportadoAte(d); });
        return () => { vivo = false; };
    }, [comTecace, unidade]);
    const tecaceAtrasado = comTecace && importadoAte !== undefined && (!importadoAte || importadoAte < diaAnterior(ate));

    // Preenchimento pelo Tecace (decisão do dono, 11/12/2026; experimento só na Santa Inês 2): Faturamento e Nutri
    // vêm preenchidos com o Tecace até ontem e o Líder confere e grava. Só preenche campo VAZIO de dia ainda não gravado.
    const [tec, setTec] = useState(null); // { dia, faturamento, nutri, entradas, ate }
    useEffect(() => {
        if (!comTecace) { setTec(null); return undefined; }
        let vivo = true;
        buscarPreenchimentoTecace(unidade, ate).then(r => { if (vivo) setTec(r ? { ...r, dia: ate } : null); });
        return () => { vivo = false; };
    }, [comTecace, unidade, ate, importadoAte]);
    const tecDoDia = tec && tec.dia === ate ? tec : null;
    useEffect(() => {
        if (!tecDoDia) return;
        if (gravadoFat === null) setFaturamento(v => (v === '' ? numeroParaCampo(tecDoDia.faturamento) : v));
        if (!semNutri && gravadoNutri === null) setNutri(v => (v === '' ? String(tecDoDia.nutri) : v));
    }, [tecDoDia, gravadoFat, gravadoNutri, semNutri]);
    const preenchidoPeloTecace = !!tecDoDia && (gravadoFat === null || (!semNutri && gravadoNutri === null));

    // ok = o que a pessoa já conferiu nas janelas ({ ativos, tecace })
    const salvar = async (e, ok = {}) => {
        e?.preventDefault?.();
        if (!podeGravar || salvando || !mudou) return;
        if (invalido) return avisar(tx('Digite um número válido.'), 'erro');
        // Os 3 campos são obrigatórios: sem eles, NÃO grava (decisão do dono, 05/11/2026)
        if (faltando.length > 0) { setJanela('falta'); return; }
        if (pulouAtivos && !ok.ativos) { setJanela('ativos'); return; }
        setJanela(null);
        setSalvando(true);
        // Não bate com o Tecace: avisa antes de gravar (não trava; o Líder corrige ou confirma)
        if (comTecace && !ok.tecace) {
            const conf = await conferirLancamentoNoBanco({ unidade, data: ate, faturamento: fatNum, nutri: semNutri ? null : nutriNum });
            if (conf.situacao === 'DIFERENTE') { setSalvando(false); setJanela({ tipo: 'tecace', conf, ok }); return; }
        }
        const erro = await salvarMovimentoDia({ unidade, data: ate, faturamento: fatNum, cancelamentos: cancNum, ativos: semAtivos ? undefined : ativosNum, nutriTecace: semNutri ? undefined : nutriNum, usuario: usuarioLogado });
        setSalvando(false);
        if (erro) {
            console.error('Movimentação: erro ao gravar', erro);
            avisar(tx('Não foi possível gravar a movimentação: {erro}', { erro: erro.message || erro.code || '' }), 'erro');
            return;
        }
        // Lançamento de hoje (ou sem o campo no banco) também atualiza o "Qtd. Ativos Atual" do mês
        if (ativosNum !== null && ativosNum !== valorMes && (ate === hoje || semAtivos)) {
            try { await aoGravarAtivos?.(ativosNum); } catch (e2) { console.error('Movimentação: erro ao atualizar os ativos do mês', e2); }
        }
        setSalvo(true); setTimeout(() => setSalvo(false), 1800);
        recarregar();
        aoGravar?.();
    };

    const botaoModo = (ativo) => `h-10 px-3 rounded-xl text-[11px] font-black uppercase tracking-widest border transition-colors ${ativo ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'}`;

    return (
        <form id="movimentacao-form" onSubmit={salvar} className="space-y-3">
            {janela && (
                <JanelaMovimento
                    titulo={janela === 'falta' ? tx('Falta preencher') : janela.tipo === 'tecace' ? tx('Confira com o Tecace') : tx('Confira os ativos')}
                    fechar={() => setJanela(null)}
                    botoes={janela === 'falta'
                        ? [{ texto: tx('Entendi, vou preencher'), principal: true, acao: () => setJanela(null) }]
                        : [
                            { texto: tx('Corrigir'), acao: () => setJanela(null) },
                            { texto: tx('Está certo, gravar'), principal: true, acao: () => salvar(null, janela.tipo === 'tecace' ? { ...janela.ok, tecace: true } : { ativos: true }) },
                        ]}>
                    {janela === 'falta' ? (
                        <>
                            {/* Uma linha por pendência, dizendo exatamente o que colocar (pedido do dono, 05/11/2026) */}
                            <ul className="space-y-2">
                                {!semAtivos && ativosNum === null && <li>👉 {tx('Você precisa colocar os ativos deste dia ({dia}).', { dia: ddmmDe(ate) })}</li>}
                                {cobraNutri && nutriNum === null && <li>👉 {tx('Você precisa colocar o total de Nutri que aparece no Tecace até este dia ({dia}). Se não tem nenhum, digite 0.', { dia: ddmmDe(ate) })}</li>}
                                {cancNum === null && <li>👉 {tx('Você precisa colocar o cancelamento até este dia ({dia}).', { dia: ddmmDe(ate) })}</li>}
                                {fatNum === null && <li>👉 {tx('Você precisa colocar o faturamento até este dia ({dia}).', { dia: ddmmDe(ate) })}</li>}
                            </ul>
                            <p className="mt-4 text-[14px] text-slate-500 dark:text-slate-400">{tx('A movimentação só é gravada com todos os campos preenchidos corretamente.')}</p>
                        </>
                    ) : janela.tipo === 'tecace' ? (
                        <>
                            <ul className="space-y-2">
                                {janela.conf.faturamento && <li>👉 {tx('Faturamento: você digitou {digitado}, o Tecace mostra {tecace} até ontem ({dia}).', { digitado: dinheiro(janela.conf.faturamento.digitado), tecace: dinheiro(janela.conf.faturamento.tecace), dia: ddmmDe(diaAnterior(ate)) })}</li>}
                                {janela.conf.nutri && <li>👉 {tx('Nutri: você digitou {digitado}, o Tecace mostra {tecace} Nutri novos (parcela 1) até ontem ({dia}).', { digitado: janela.conf.nutri.digitado, tecace: janela.conf.nutri.tecace, dia: ddmmDe(diaAnterior(ate)) })}</li>}
                            </ul>
                            <p className="mt-4 text-[14px] text-slate-500 dark:text-slate-400">{tx('Pode ter sido erro de digitação ou um dia a mais/a menos. Confira no Tecace antes de gravar.')}</p>
                        </>
                    ) : (
                        <>
                            <p>{tx('Os ativos {mudaram} de {antes} para {agora} ({dif}), mais de 5% desde o último lançamento.', {
                                mudaram: ativosNum < ativosAnterior ? tx('caíram') : tx('subiram'), antes: ativosAnterior, agora: ativosNum, dif: sinal(ativosNum - ativosAnterior),
                            })}</p>
                            <p className="mt-2">{tx('Pode ter sido erro de digitação. Confira antes de gravar.')}</p>
                        </>
                    )}
                </JanelaMovimento>
            )}
            {semTabela && <AvisoSemTabela />}
            <div>
                <p className={rotulo}>
                    {tx('Acumulado do mês até')}
                    <Dica texto={tx('Digite os números do dia 1º do mês até a data. "Este mês" = até hoje; "Ontem" = até ontem (para quem esqueceu de lançar); "Escolher dia" = até o dia escolhido. Pode gravar de novo: o número é trocado. O "+" na frente mostra quanto somou desde o lançamento anterior.')} />
                    {carregando && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setModo('mes')} className={botaoModo(modo === 'mes')}>{tx('Este mês')}</button>
                    <button type="button" onClick={() => setModo('ontem')} className={botaoModo(modo === 'ontem')}>{tx('Ontem')}</button>
                    {modo === 'dia' ? (
                        <input type="date" value={diaEscolhido} max={hoje} onChange={(e) => e.target.value && setDiaEscolhido(e.target.value)} aria-label={tx('Escolher dia')}
                            className="h-10 flex-1 min-w-[140px] px-3 rounded-xl border border-blue-600 bg-white text-[13px] font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:text-white" />
                    ) : (
                        <button type="button" onClick={() => setModo('dia')} className={botaoModo(false)}>{tx('Escolher dia')}</button>
                    )}
                </div>
            </div>

            <LinhaMov icone={Users} corIcone="text-emerald-600 dark:text-emerald-400" rotulo={tx('Ativos')}
                dica={tx('Total de alunos ativos no dia (não é acumulado). O "+" mostra quantos ganhou ou perdeu desde o último lançamento.')}>
                <div className="flex items-center gap-2">
                    <Mais valor={maisAtivos} cor={maisAtivos < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'} />
                    <input type="text" inputMode="numeric" aria-label={tx('Ativos')} value={ativos} onChange={(e) => setAtivos(e.target.value)} disabled={!podeGravar} className={`${caixaNumero} w-[72px] text-center`} />
                </div>
            </LinhaMov>
            {semAtivos && <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">{tx('Para guardar os ativos de cada dia, rode o arquivo sql/2026-10-31-movimento-diario/3_campo_ativos.sql no Supabase. Até lá, o número vale para o mês.')}</p>}
            <LinhaMov icone={Leaf} corIcone="text-emerald-600 dark:text-emerald-400" rotulo={tx('Nutri')} etiqueta={tx('total do mês no Tecace')}
                dica={tx('Digite o TOTAL de planos Nutri do mês que aparece no Tecace (acumulado do mês, não só as renovações). O sistema separa sozinho o que já foi vendido aqui e o que é renovação do Tecace, e isso não gera comissão. Se não tem nenhum, digite 0.')}>
                <div className="flex items-center gap-2">
                    <Mais valor={maisNutri} cor="text-emerald-600 dark:text-emerald-400" />
                    <input type="text" inputMode="numeric" aria-label={tx('Nutri')} value={nutri} onChange={(e) => setNutri(e.target.value)} disabled={!podeGravar || semNutri} className={`${caixaNumero} w-[72px] text-center`} />
                </div>
            </LinhaMov>
            {semNutri && <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">{tx('Para lançar o Nutri do Tecace, rode o arquivo sql/2026-11-17-nutri-tecace/1_campo_nutri_tecace.sql no Supabase.')}</p>}
            {tecDoDia ? (
                <LinhaMov icone={UserPlus} corIcone="text-emerald-600 dark:text-emerald-400" rotulo={tx('Entradas')} etiqueta={tx('automático · Tecace')}
                    dica={tx('Número grande = contratos que começaram no mês no Tecace (parcela 1), até ontem: planos, Spinning, Pilates e Single Body. Diária, Nutri sozinho e produto não entram. "Lançadas" = planos vendidos no sistema (os que geram comissão).')}>
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-black text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-300">{tx('{n} lançadas', { n: entradasMes })}</span>
                        <span className={`${caixaNumero} inline-flex items-center justify-center w-[72px] !text-emerald-700 dark:!text-emerald-400`}>{tecDoDia.entradas}</span>
                    </div>
                </LinhaMov>
            ) : (
                <LinhaMov icone={UserPlus} corIcone="text-emerald-600 dark:text-emerald-400" rotulo={tx('Entradas')} etiqueta={tx('automático')}
                    dica={tx('Planos vendidos (igual ao Dashboard; o PRATIQUE NUTRI é adicional e não entra).')}>
                    <div className="flex items-center gap-2">
                        <Mais valor={maisEntradas} cor="text-emerald-600 dark:text-emerald-400" />
                        <span className={`${caixaNumero} inline-flex items-center justify-center w-[72px] !text-emerald-700 dark:!text-emerald-400`}>{entradasMes}</span>
                    </div>
                </LinhaMov>
            )}
            <LinhaMov icone={UserMinus} corIcone="text-rose-600 dark:text-rose-400" rotulo={tx('Cancelamentos')}>
                <div className="flex items-center gap-2">
                    <Mais valor={maisCanc} cor="text-rose-600 dark:text-rose-400" />
                    <input type="text" inputMode="numeric" aria-label={tx('Cancelamentos')} value={cancelamentos} onChange={(e) => setCancelamentos(e.target.value)} disabled={!podeGravar} className={`${caixaNumero} w-[72px] text-center`} />
                </div>
            </LinhaMov>
            <LinhaMov icone={Wallet} corIcone="text-blue-600 dark:text-blue-400" rotulo={tx('Faturamento (R$)')}>
                <div className="flex items-center gap-2">
                    <Mais valor={maisFat} cor="text-blue-600 dark:text-blue-400" formatar={(v) => numeroParaCampo(v)} />
                    <input type="text" inputMode="decimal" aria-label={tx('Faturamento (R$)')} value={faturamento} onChange={(e) => setFaturamento(e.target.value)} disabled={!podeGravar} className={`${caixaNumero} w-[120px] text-right px-3`} />
                </div>
            </LinhaMov>

            {preenchidoPeloTecace && podeGravar && (
                <p role="status" className="flex items-start gap-2 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-3 py-2.5 text-[12px] font-semibold dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{tx('Faturamento e Nutri preenchidos pelo Tecace até {dia}. Confira e clique em Gravar.', { dia: ddmmDe(tecDoDia.ate) })}</span>
                </p>
            )}
            {tecaceAtrasado && (
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {importadoAte ? tx('Tecace importado até {dia}: sem conferência do faturamento e do Nutri.', { dia: ddmmDe(importadoAte) }) : tx('Tecace ainda não importado: sem conferência do faturamento e do Nutri.')}
                </p>
            )}
            {podeGravar && algoPreenchido && faltando.length > 0 && (
                <p role="status" className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2.5 text-[12px] font-semibold dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                        {tx('Falta preencher: {campos}.', { campos: textoFaltando })}
                        {' '}{tx('Sem todos os campos, não dá para gravar.')}
                    </span>
                </p>
            )}
            {podeGravar ? (
                <button type="submit" disabled={!mudou || salvando}
                    className={`w-full h-10 rounded-xl text-[11px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-colors ${salvo ? 'bg-emerald-600 text-white' : mudou ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-slate-100 text-slate-400 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500'}`}>
                    {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : salvo ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    {salvo ? tx('Gravado') : tx('Gravar movimentação')}
                </button>
            ) : <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{tx('Só Líder, Mentor e Admin lançam a movimentação.')}</p>}
            {gravado?.atualizado_por && <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{tx('Última gravação: {nome}', { nome: gravado.atualizado_por })}</p>}
        </form>
    );
};

// ---------- Tabela por dia (obedece ao período do topo) ----------
const Celula = ({ dia, acum, cor, formatar = (v) => v }) => (
    <td className="px-2 py-2 text-right tabular-nums whitespace-nowrap">
        <span className={`block text-[13px] font-bold ${cor}`}>{dia === null ? <span className="text-slate-400">—</span> : formatar(dia)}</span>
        {acum !== null && acum !== undefined && <span className="block text-[10px] font-semibold text-slate-400">{tx('acum. {valor}', { valor: formatar(acum) })}</span>}
    </td>
);

const MovimentoDiarioPainel = ({ unidade, faixa, movimento, entradas, podeEditar, aoEditarDia }) => {
    const { derivados, carregando, semTabela } = movimento;

    // Uma linha por dia do período (na visão de todas as unidades, soma as unidades)
    const porDia = useMemo(() => {
        const dentro = (d) => (!faixa?.inicio || d >= faixa.inicio) && (!faixa?.fim || d <= faixa.fim);
        const mapa = new Map();
        const linhaDe = (d) => mapa.get(d) || mapa.set(d, { dia: d, ativos: null, ativosVar: null, nutri: null, nutriVar: null, entradas: 0, cancDia: null, cancAcum: null, fatDia: null, fatAcum: null, diasCobertos: 1 }).get(d);
        entradas.forEach((qtd, d) => { if (dentro(d)) linhaDe(d).entradas += qtd; });
        derivados.forEach(l => {
            if (!dentro(l.data)) return;
            const r = linhaDe(l.data);
            const somar = (a, b) => (b === null ? a : (a || 0) + b);
            r.cancDia = somar(r.cancDia, l.cancelamentosDia); r.cancAcum = somar(r.cancAcum, l.cancelamentosAcum);
            r.fatDia = somar(r.fatDia, l.faturamentoDia); r.fatAcum = somar(r.fatAcum, l.faturamentoAcum);
            r.diasCobertos = Math.max(r.diasCobertos, l.diasCobertos || 1);
            r.ativos = somar(r.ativos, l.ativos ?? null); r.ativosVar = somar(r.ativosVar, l.ativosVar ?? null);
            r.nutri = somar(r.nutri, l.nutriTecace ?? null); r.nutriVar = somar(r.nutriVar, l.nutriVar ?? null);
        });
        return [...mapa.values()].map(r => ({ ...r, entradasAcum: entradasAcumuladasAte(entradas, r.dia) })).sort((a, b) => b.dia.localeCompare(a.dia));
    }, [entradas, derivados, faixa]);
    // Ordenar clicando no título (27/11/2026). Ordem normal = dia mais recente primeiro
    const [ordem, setOrdem] = useState(ORDEM_NORMAL);
    const diasOrdenados = ordenarLinhas(porDia, ordem, {
        dia: (r) => r.dia, ativos: (r) => r.ativos, nutri: (r) => r.nutri, entradas: (r) => r.entradas, canc: (r) => r.cancDia,
        saldo: (r) => r.entradas - (r.cancDia || 0), fat: (r) => r.fatDia,
    }, (r) => r.dia);
    const total = porDia.reduce((t, r) => ({ entradas: t.entradas + r.entradas, cancelamentos: t.cancelamentos + (r.cancDia || 0), faturamento: t.faturamento + (r.fatDia || 0) }), { entradas: 0, cancelamentos: 0, faturamento: 0 });

    return (
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 md:p-6 mb-8 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-[13px] font-black uppercase tracking-widest text-slate-800 flex items-center gap-1.5 dark:text-white">
                    {tx('Movimentação por dia')}
                    <Dica texto={tx('Valor de cada dia = acumulado do mês daquele dia menos o acumulado do lançamento anterior. Embaixo, em cinza, o acumulado do mês. Faturamento é o dinheiro que entrou — não é a comissão.')} />
                </h3>
                {carregando && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
            </div>
            {semTabela && <AvisoSemTabela />}
            {!(unidade && unidade !== 'TODOS') && <p className="mb-3 text-[12px] font-semibold text-slate-500 dark:text-slate-400">{tx('Escolha uma unidade no seletor do topo para lançar a movimentação.')}</p>}

            <div className="tc-rolar min-w-0 overflow-auto custom-scrollbar md:max-h-[460px] border border-slate-100 rounded-xl dark:border-slate-800">
                {porDia.length === 0 ? (
                    <p className="text-center text-[13px] font-semibold text-slate-500 py-10 dark:text-slate-400">{tx('Nenhum movimento no período escolhido.')}</p>
                ) : (
                    <table className="tc-tabela w-full min-w-[700px] text-left border-collapse">
                        <thead className="sticky top-0 z-10 bg-white dark:bg-slate-900">
                            <tr>
                                {[['dia', 'Dia', 'left'], ['ativos', 'Ativos', 'right'], ['nutri', 'Nutri', 'right'], ['entradas', 'Entradas', 'right'], ['canc', 'Cancelamentos', 'right'], ['saldo', 'Saldo', 'right'], ['fat', 'Faturamento', 'right']].map(([id, c, al]) => (
                                    <TituloOrdenavel key={id} coluna={id} ordem={ordem} onOrdenar={(col) => setOrdem(o => proximaOrdem(o, col))} alinhar={al}
                                        dica={id === 'saldo' ? tx('Saldo = entradas − cancelamentos do dia.') : undefined}
                                        className={`px-2 py-2.5 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:border-slate-800 dark:text-slate-400 text-${al}`}>
                                        {tx(c)}
                                    </TituloOrdenavel>
                                ))}
                                <th className="hidden md:table-cell px-2 py-2.5 border-b border-slate-100 dark:border-slate-800"><span className="sr-only">{tx('Editar')}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {diasOrdenados.map(r => {
                                const saldo = r.entradas - (r.cancDia || 0);
                                return (
                                    <tr key={r.dia} className="border-b border-slate-50 dark:border-slate-800">
                                        <td className="px-2 py-2 whitespace-nowrap">
                                            <span className="block text-[13px] font-bold text-slate-800 capitalize dark:text-white">{diaCurto(r.dia)}</span>
                                            {podeEditar && (
                                                <button type="button" onClick={() => aoEditarDia(r.dia)} aria-label={tx('Editar o dia {dia}', { dia: diaCurto(r.dia) })}
                                                    className="md:hidden my-1 w-10 h-8 rounded-lg border border-slate-200 text-slate-600 inline-flex items-center justify-center dark:border-slate-700 dark:text-slate-300">
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {r.diasCobertos > 1 && r.cancDia !== null && <span className="block text-[10px] font-semibold text-amber-600 dark:text-amber-400">{tx('soma de {qtd} dias', { qtd: r.diasCobertos })}</span>}
                                        </td>
                                        <td className="px-2 py-2 text-right tabular-nums whitespace-nowrap">
                                            <span className="block text-[13px] font-bold text-slate-800 dark:text-white">{r.ativos === null ? <span className="text-slate-400">—</span> : r.ativos}</span>
                                            {r.ativosVar !== null && <span className={`block text-[10px] font-black ${r.ativosVar < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{sinal(r.ativosVar)}</span>}
                                        </td>
                                        <td className="px-2 py-2 text-right tabular-nums whitespace-nowrap">
                                            <span className="block text-[13px] font-bold text-emerald-700 dark:text-emerald-400">{r.nutri === null ? <span className="text-slate-400">—</span> : r.nutri}</span>
                                            {r.nutriVar !== null && r.nutriVar !== 0 && <span className="block text-[10px] font-black text-emerald-600 dark:text-emerald-400">{sinal(r.nutriVar)}</span>}
                                        </td>
                                        <Celula dia={r.entradas} acum={r.entradasAcum} cor="text-emerald-700 dark:text-emerald-400" />
                                        <Celula dia={r.cancDia} acum={r.cancAcum} cor="text-rose-700 dark:text-rose-300" />
                                        <td className={`px-2 py-2 text-[13px] font-black text-right tabular-nums ${saldo > 0 ? 'text-emerald-700 dark:text-emerald-400' : saldo < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-300'}`}>{sinal(saldo)}</td>
                                        <Celula dia={r.fatDia} acum={r.fatAcum} cor="text-slate-800 dark:text-white" formatar={dinheiro} />
                                        <td className="hidden md:table-cell px-2 py-1.5 text-right">
                                            {podeEditar && (
                                                <button type="button" onClick={() => aoEditarDia(r.dia)} aria-label={tx('Editar o dia {dia}', { dia: diaCurto(r.dia) })}
                                                    className="w-9 h-9 rounded-lg border border-slate-200 text-slate-600 inline-flex items-center justify-center hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        <tfoot>
                            <tr className="sticky bottom-0 bg-slate-50 dark:bg-slate-800">
                                <td className="px-2 py-2.5 text-[11px] font-black uppercase tracking-widest text-slate-800 dark:text-white">{tx('Total do período')}</td>
                                <td />
                                <td />
                                <td className="px-2 py-2.5 text-[13px] font-black text-emerald-700 text-right tabular-nums dark:text-emerald-400"><ArrowUpRight className="w-3.5 h-3.5 inline mr-0.5" />{total.entradas}</td>
                                <td className="px-2 py-2.5 text-[13px] font-black text-rose-700 text-right tabular-nums dark:text-rose-300"><ArrowDownRight className="w-3.5 h-3.5 inline mr-0.5" />{total.cancelamentos}</td>
                                <td className="px-2 py-2.5 text-[13px] font-black text-slate-800 text-right tabular-nums dark:text-white">{sinal(total.entradas - total.cancelamentos)}</td>
                                <td className="px-2 py-2.5 text-[13px] font-black text-slate-800 text-right tabular-nums whitespace-nowrap dark:text-white"><Wallet className="w-3.5 h-3.5 inline mr-1 text-slate-500" />{dinheiro(total.faturamento)}</td>
                                <td className="hidden md:table-cell" />
                            </tr>
                        </tfoot>
                    </table>
                )}
            </div>
        </section>
    );
};

export default MovimentoDiarioPainel;
