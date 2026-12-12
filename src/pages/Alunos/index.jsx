import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import FiltrosAlunos from './FiltrosAlunos.jsx';
import ListaAlunos from './ListaAlunos.jsx';
import { ModalConfirmarExclusaoAluno } from './ModaisAlunos.jsx';
import ModalAluno from '../../components/Modals/ModalAluno.jsx';
import ImportarAlunos from './ImportarAlunos.jsx';
import { EVENTO_PEDIR_IMPORTACAO, consumirImportacaoPedida } from '../Pendencias/importacaoTecace.js';
import JanelaRenovacoesTecace from './JanelaRenovacoesTecace.jsx';
import { buscarAlunosPaginado, buscarAlunosNaRede, anexarUnidades, alunoCombinaSituacao, contarSituacoesAlunos, resumirSituacoes } from './utils.js';

// Máximo de alunos trazidos numa busca pela rede (acima disso, pedimos para refinar a busca)
const LIMITE_BUSCA_REDE = 100;

// Ordenação feita na tela durante a busca pela rede (mesmas colunas da tabela)
const CAMPO_ORDEM = { nome: 'nome', cpf: 'cpf', email: 'email', telefone: 'telefone', unidade: 'unidade', plano: 'ultimo_plano', situacao: 'situacao', cadastro: 'created_at', created_at: 'created_at' };
import { CheckCircle2 } from 'lucide-react';
import FichaAluno from './ficha/index.jsx';
import { supabase } from '../../supabaseClient.js';
import { addRecente } from '../../components/layout/recentesAlunos.js';
import { podeFazer, podeVer } from '../../permissoes/catalogoPermissoes.js';

const getBRDateString = () => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const ModuloAlunos360 = ({
    usuarioLogado,
    usuarioReal,
    unidadeGlobal = 'TODAS',
    setUnidadeGlobal,
    unidades = [],
    planos = [],
    vendas = [],
    avaliacoes = [],
    visitantes = [],
    onIniciarVendaAluno,
    onIniciarAvaliacaoAluno,
    alunoParaAbrir,
    origemAlunoParaAbrir,
    limparAlunoParaAbrir,
    onVoltarParaOrigem
}) => {
    const roleReal = String(usuarioReal?.role || usuarioLogado?.role || '').toUpperCase().trim();
    const temVisaoGlobal = roleReal === 'ADMIN' || roleReal === 'MENTOR';
    const ehAdmin = roleReal === 'ADMIN';
    // Cadastrar e editar aluno nesta tela: permissão 607 (Configurações → Permissões)
    const podeCadastrarAluno = podeFazer(usuarioReal || usuarioLogado, '607');
    // Smart Paste (importar alunos): permissão 801; veio de Cadastros → Alunos (04/12/2026, decisão do dono)
    const podeImportar = podeVer(usuarioReal || usuarioLogado, '801');
    // Corrigir documento, CPF do cadastro e e-mail/telefone na própria importação: permissão 611 (dono, 10/12/2026)
    const podeCorrigirImportacao = podeFazer(usuarioReal || usuarioLogado, '611');
    const [importando, setImportando] = useState(false);
    const [vendoRenovacoes, setVendoRenovacoes] = useState(false);
    // Botão "Importar" da cobrança nas Pendências (12/12/2026): abre a tela já com o Smart Paste
    useEffect(() => {
        const abrir = () => { if (podeImportar && consumirImportacaoPedida()) setImportando(true); };
        abrir();
        window.addEventListener(EVENTO_PEDIR_IMPORTACAO, abrir);
        return () => window.removeEventListener(EVENTO_PEDIR_IMPORTACAO, abrir);
    }, [podeImportar]);

    const unidadeTravada = temVisaoGlobal
        ? (unidadeGlobal || 'TODAS')
        : String(usuarioLogado?.unidade || '').toUpperCase().trim();

    const hojeStr = getBRDateString();

    const [buscaInput, setBuscaInput] = useState('');
    const [buscaDebounced, setBuscaDebounced] = useState('');
    const [filtroPlano, setFiltroPlano] = useState('TODOS');
    // Situação do aluno (decisão do dono, 07/11/2026): TODAS, ATIVOS, NAO_ATIVOS, SEM ou um status exato
    const [filtroSituacao, setFiltroSituacao] = useState('TODAS');
    const [faltaSqlSituacao, setFaltaSqlSituacao] = useState(false);
    const [filtroUnidade, setFiltroUnidade] = useState(unidadeTravada);
    
    const [filtroPeriodo, setFiltroPeriodo] = useState('hoje');
    const [dataInicio, setDataInicio] = useState(hojeStr);
    const [dataFim, setDataFim] = useState(hojeStr);

    const [ultimaAtualizacao, setUltimaAtualizacao] = useState(new Date());

    const [ordemColuna, setOrdemColuna] = useState('nome');
    const [ordemDirecao, setOrdemDirecao] = useState('ASC');
    const [pagina, setPagina] = useState(1);
    const [itensPorPagina, setItensPorPagina] = useState(25);

    const [alunos, setAlunos] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(null);

    // Busca pela rede inteira (regra 8 do CLAUDE.md): resultado completo, paginado aqui na tela
    const [resultadoRede, setResultadoRede] = useState([]);
    const [redeTemMais, setRedeTemMais] = useState(false);

    const [alunoFichaAberta, setAlunoFichaAberta] = useState(null);
    // Tela de onde a ficha foi aberta (ex.: 'assinaturas' = Histórico de Vendas). O "Voltar" leva de volta para ela.
    const [origemFicha, setOrigemFicha] = useState(null);

    const [modalAlunoOpen, setModalAlunoOpen] = useState(false);
    const [alunoEditando, setAlunoEditando] = useState(null);
    const [alunoExcluindo, setAlunoExcluindo] = useState(null);
    const [toastMsg, setToastMsg] = useState('');

    const abortControllerRef = useRef(null);

    const dispararToast = (msg) => {
        setToastMsg(msg);
        setTimeout(() => setToastMsg(''), 2000);
    };
    
    const emailGlobalUsuario = usuarioReal?.email || usuarioLogado?.email || usuarioLogado?.id || 'local_user';

    useEffect(() => {
        if (alunoParaAbrir) {
            setAlunoFichaAberta(alunoParaAbrir);
            setOrigemFicha(origemAlunoParaAbrir || null);
            if (limparAlunoParaAbrir) limparAlunoParaAbrir();
        }
    }, [alunoParaAbrir, origemAlunoParaAbrir, limparAlunoParaAbrir]);

    const handleSelecionarAluno = (aluno) => {
        setOrigemFicha(null);
        setAlunoFichaAberta(aluno);
        addRecente(emailGlobalUsuario, aluno, 'Visitado recentemente');
    };
    
    // Interceptadores para gravar Recentes com acao especifica
    const handleIniciarVenda = (aluno) => {
        addRecente(emailGlobalUsuario, aluno, 'Venda recente');
        if (onIniciarVendaAluno) onIniciarVendaAluno(aluno);
    };

    const handleIniciarAvaliacao = (aluno) => {
        addRecente(emailGlobalUsuario, aluno, 'Avaliação recente');
        if (onIniciarAvaliacaoAluno) onIniciarAvaliacaoAluno(aluno);
    };

    useEffect(() => {
        if (temVisaoGlobal) {
            setFiltroUnidade(unidadeGlobal || 'TODAS');
        } else {
            setFiltroUnidade(String(usuarioLogado?.unidade || '').toUpperCase().trim());
        }
    }, [unidadeGlobal, temVisaoGlobal, usuarioLogado?.unidade]);

    const handleChangeUnidade = (novaUni) => {
        setFiltroUnidade(novaUni);
        if (temVisaoGlobal && typeof setUnidadeGlobal === 'function') {
            setUnidadeGlobal(novaUni);
        }
        setPagina(1);
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            setBuscaDebounced(buscaInput);
            setPagina(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [buscaInput]);

    const isSearching = buscaDebounced.trim().length > 0;

    // "Sua unidade" para ordenar e destacar: a escolhida no topo (Admin/Mentor) ou a do usuário
    const unidadeMinha = temVisaoGlobal
        ? (filtroUnidade && filtroUnidade !== 'TODAS' ? filtroUnidade : '')
        : (usuarioLogado?.unidade || '');

    // Sem busca: lista só da unidade, como sempre foi
    const carregarListaServidor = useCallback(async (silencioso = false) => {
        if (abortControllerRef.current) abortControllerRef.current.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;

        if (!silencioso) setLoading(true);
        setErro(null);

        try {
            const { alunos: rows, totalCount: count, faltaSqlSituacao: semSql } = await buscarAlunosPaginado({
                busca: '',
                unidade: temVisaoGlobal ? filtroUnidade : unidadeTravada,
                plano: filtroPlano,
                situacao: filtroSituacao,
                dataInicio,
                dataFim,
                ordemColuna,
                ordemDirecao,
                pagina,
                limite: itensPorPagina,
                roleUsuario: roleReal,
                unidadeUsuario: usuarioLogado?.unidade || '',
                signal: controller.signal
            });

            // Acrescenta as unidades ligadas a cada aluno (para a etiqueta e o aviso de mais de uma unidade)
            const rowsComUnidades = await anexarUnidades(rows, unidadeMinha, controller.signal);

            if (!controller.signal.aborted) {
                setFaltaSqlSituacao(Boolean(semSql));
                setAlunos(rowsComUnidades);
                setTotalCount(count);
                setUltimaAtualizacao(new Date());
            }
        } catch (err) {
            if (err?.name === 'AbortError' || controller.signal.aborted) return;
            setErro(err?.message || 'Erro ao consultar alunos no servidor.');
        } finally {
            if (!controller.signal.aborted && !silencioso) {
                setLoading(false);
            }
        }
    }, [
        filtroUnidade, unidadeTravada, filtroPlano, filtroSituacao, dataInicio,
        dataFim, ordemColuna, ordemDirecao, pagina, itensPorPagina,
        temVisaoGlobal, roleReal, usuarioLogado?.unidade, unidadeMinha
    ]);

    // Com busca: rede inteira, com a unidade de quem busca primeiro (regra 8 do CLAUDE.md)
    const carregarBuscaRede = useCallback(async (silencioso = false) => {
        if (abortControllerRef.current) abortControllerRef.current.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;

        if (!silencioso) setLoading(true);
        setErro(null);

        try {
            const { alunos: rows, temMais } = await buscarAlunosNaRede({
                busca: buscaDebounced,
                unidadePreferida: unidadeMinha,
                limite: LIMITE_BUSCA_REDE,
                roleUsuario: roleReal,
                signal: controller.signal
            });

            if (!controller.signal.aborted) {
                setResultadoRede(rows);
                setRedeTemMais(temMais);
                setUltimaAtualizacao(new Date());
            }
        } catch (err) {
            if (err?.name === 'AbortError' || controller.signal.aborted) return;
            setErro(err?.message || 'Erro ao consultar alunos no servidor.');
        } finally {
            if (!controller.signal.aborted && !silencioso) {
                setLoading(false);
            }
        }
    }, [buscaDebounced, unidadeMinha, roleReal]);

    // Faixa de resumo (07/11/2026): ativos / não ativos / sem situação com os mesmos filtros (menos a situação).
    // Sem busca: o banco conta. Com busca: conta na tela (resultado da rede).
    const [resumoServidor, setResumoServidor] = useState(null);
    useEffect(() => {
        if (isSearching) return undefined;
        const controller = new AbortController();
        setResumoServidor(null);
        contarSituacoesAlunos({
            unidade: temVisaoGlobal ? filtroUnidade : unidadeTravada,
            plano: filtroPlano,
            dataInicio,
            dataFim,
            roleUsuario: roleReal,
            unidadeUsuario: usuarioLogado?.unidade || '',
            signal: controller.signal
        }).then(r => { if (!controller.signal.aborted) setResumoServidor(r); });
        return () => controller.abort();
    }, [isSearching, temVisaoGlobal, filtroUnidade, unidadeTravada, filtroPlano, dataInicio, dataFim, roleReal, usuarioLogado?.unidade]);
    const resumo = useMemo(() => (isSearching ? resumirSituacoes(resultadoRede) : resumoServidor), [isSearching, resultadoRede, resumoServidor]);

    const recarregar = useCallback((silencioso = false) => {
        if (isSearching) carregarBuscaRede(silencioso);
        else carregarListaServidor(silencioso);
    }, [isSearching, carregarBuscaRede, carregarListaServidor]);

    useEffect(() => {
        if (!isSearching) carregarListaServidor();
    }, [carregarListaServidor, isSearching]);

    useEffect(() => {
        if (isSearching) carregarBuscaRede();
    }, [carregarBuscaRede, isSearching]);

    // ECONOMIA DE BANCO (09/11/2026): a lista usa a consulta mais pesada do sistema (listar_alunos_360).
    // Antes ela rodava de novo a CADA aluno alterado na rede (importação de 1.000 alunos = até 1.000 vezes por tela)
    // e a cada volta para a janela (cada Alt+Tab do WhatsApp). Agora: avisos seguidos viram UMA releitura
    // (espera 5 s sem aviso novo, no máximo 15 s) e voltar para a janela só relê se a última leitura tem mais de 2 min.
    useEffect(() => {
        let ultimaLeitura = Date.now(); // a lista acabou de ser carregada pelos efeitos acima
        let timer = null;
        let primeiroAviso = null;
        const reler = () => { clearTimeout(timer); timer = null; primeiroAviso = null; ultimaLeitura = Date.now(); recarregar(true); };
        const handleFocus = () => { if (Date.now() - ultimaLeitura > 2 * 60 * 1000) reler(); };
        window.addEventListener('focus', handleFocus);

        const channel = supabase.channel('alunos_sincronizacao')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'alunos' }, () => {
                if (!primeiroAviso) primeiroAviso = Date.now();
                clearTimeout(timer);
                timer = setTimeout(reler, Math.max(0, Math.min(5000, primeiroAviso + 15000 - Date.now())));
            })
            .subscribe();

        return () => {
            clearTimeout(timer);
            window.removeEventListener('focus', handleFocus);
            supabase.removeChannel(channel);
        };
    }, [recarregar]);

    // Busca pela rede: sua unidade primeiro, depois as outras; dentro de cada grupo, a ordem escolhida na tabela
    const resultadoRedeOrdenado = useMemo(() => {
        const campo = CAMPO_ORDEM[ordemColuna] || 'nome';
        const sentido = ordemDirecao === 'DESC' ? -1 : 1;
        const comparar = (a, b) => String(a[campo] || '').localeCompare(String(b[campo] || ''), 'pt-BR', { numeric: true }) * sentido;
        // Na busca pela rede, o filtro de situação é feito aqui na tela
        const filtrados = resultadoRede.filter(a => alunoCombinaSituacao(a, filtroSituacao));
        return [
            ...filtrados.filter(a => a.da_minha_unidade).sort(comparar),
            ...filtrados.filter(a => !a.da_minha_unidade).sort(comparar)
        ];
    }, [resultadoRede, ordemColuna, ordemDirecao, filtroSituacao]);

    const alunosExibidos = isSearching
        ? resultadoRedeOrdenado.slice((pagina - 1) * itensPorPagina, pagina * itensPorPagina)
        : alunos;
    const totalExibido = isSearching ? resultadoRedeOrdenado.length : totalCount;

    const handleOrdenar = (coluna) => {
        if (ordemColuna === coluna) {
            setOrdemDirecao((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
        } else {
            setOrdemColuna(coluna);
            setOrdemDirecao('ASC');
        }
        setPagina(1);
    };

    const limparFiltros = () => {
        setBuscaInput('');
        setBuscaDebounced('');
        setFiltroPlano('TODOS');
        setFiltroSituacao('TODAS');
        const hojeStrReset = getBRDateString();
        setFiltroPeriodo('hoje');
        setDataInicio(hojeStrReset);
        setDataFim(hojeStrReset);
        if (temVisaoGlobal) handleChangeUnidade('TODAS');
        setOrdemColuna('nome');
        setOrdemDirecao('ASC');
        setPagina(1);
    };

    return (
        <div className="space-y-3 md:space-y-6 max-w-[1400px] mx-auto animate-[fadeIn_0.25s_ease-out] pb-20 md:pb-10">
            {toastMsg && (
                <div className="fixed inset-x-4 justify-center md:justify-start md:inset-x-auto bottom-[calc(1rem+var(--faixa-instalar))] md:bottom-6 md:right-6 z-[500] bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700 flex items-center gap-2.5 animate-[fadeIn_0.15s_ease-out]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-black uppercase tracking-widest">{toastMsg}</span>
                </div>
            )}

            <ModalAluno
                isOpen={modalAlunoOpen}
                onClose={() => setModalAlunoOpen(false)}
                alunoInicial={alunoEditando}
                onSaveSuccess={(alunoSalvo) => {
                    dispararToast('Registo atualizado!');
                    recarregar();
                    if (alunoFichaAberta && alunoSalvo?.id === alunoFichaAberta.id) {
                        setAlunoFichaAberta((prev) => ({ ...prev, ...alunoSalvo }));
                    }
                }}
                usuarioLogado={usuarioLogado}
                unidadeDestino={temVisaoGlobal && filtroUnidade !== 'TODAS' ? filtroUnidade : usuarioLogado?.unidade}
            />

            {importando && (
                <ImportarAlunos usuarioLogado={usuarioLogado} unidades={unidades} podeCorrigir={podeCorrigirImportacao} onFechar={() => setImportando(false)} onImportou={() => recarregar()} />
            )}

            {vendoRenovacoes && (
                <JanelaRenovacoesTecace
                    unidade={temVisaoGlobal ? (filtroUnidade && filtroUnidade !== 'TODAS' ? filtroUnidade : '') : String(usuarioLogado?.unidade || '').toUpperCase().trim()}
                    unidadesPermitidas={(unidades || []).map(u => u?.nome).filter(Boolean)}
                    onFechar={() => setVendoRenovacoes(false)}
                />
            )}

            <ModalConfirmarExclusaoAluno
                isOpen={Boolean(alunoExcluindo)}
                aluno={alunoExcluindo}
                onClose={() => setAlunoExcluindo(null)}
                usuarioLogado={usuarioReal || usuarioLogado}
                onExcluidoSucesso={() => {
                    dispararToast('Aluno excluído com sucesso!');
                    setAlunoFichaAberta(null);
                    recarregar();
                }}
            />

            {!alunoFichaAberta ? (
                <>
                    <FiltrosAlunos
                        buscaInput={buscaInput}
                        setBuscaInput={setBuscaInput}
                        filtroPlano={filtroPlano}
                        setFiltroPlano={(val) => { setFiltroPlano(val); setPagina(1); }}
                        filtroSituacao={filtroSituacao}
                        setFiltroSituacao={(val) => { setFiltroSituacao(val); setPagina(1); }}
                        faltaSqlSituacao={faltaSqlSituacao && filtroSituacao !== 'TODAS' && !isSearching}
                        filtroUnidade={filtroUnidade}
                        setFiltroUnidade={handleChangeUnidade}
                        filtroPeriodo={filtroPeriodo}
                        setFiltroPeriodo={setFiltroPeriodo}
                        dataInicio={dataInicio}
                        setDataInicio={(val) => { setDataInicio(val); setPagina(1); }}
                        dataFim={dataFim}
                        setDataFim={(val) => { setDataFim(val); setPagina(1); }}
                        limparFiltros={limparFiltros}
                        temVisaoGlobal={temVisaoGlobal}
                        unidades={unidades}
                        planos={planos}
                        totalFiltrados={totalExibido}
                        loading={loading}
                        onNovoAluno={podeCadastrarAluno ? () => {
                            setAlunoEditando(null);
                            setModalAlunoOpen(true);
                        } : undefined}
                        ultimaAtualizacao={ultimaAtualizacao}
                        onImportar={podeImportar ? () => setImportando(true) : undefined}
                        onRenovacoes={() => setVendoRenovacoes(true)}
                    />

                    <ListaAlunos
                        alunos={alunosExibidos}
                        totalCount={totalExibido}
                        loading={loading}
                        erro={erro}
                        onTentarNovamente={() => recarregar(false)}
                        onLimparFiltros={limparFiltros}
                        temVisaoGlobal={temVisaoGlobal}
                        ehAdmin={ehAdmin}
                        unidadeMinha={unidadeMinha}
                        avisoLimite={isSearching && redeTemMais ? `Mostrando os primeiros ${LIMITE_BUSCA_REDE} resultados da rede. Digite mais do nome, ou o CPF, para refinar a busca.` : ""}
                        ordemColuna={ordemColuna}
                        ordemDirecao={ordemDirecao}
                        onOrdenar={handleOrdenar}
                        onDefinirOrdem={(col, dir) => { setOrdemColuna(col); setOrdemDirecao(dir); setPagina(1); }}
                        resumo={resumo}
                        filtroSituacao={filtroSituacao}
                        onFiltrarSituacao={(val) => { setFiltroSituacao(val); setPagina(1); }}
                        pagina={pagina}
                        setPagina={setPagina}
                        itensPorPagina={itensPorPagina}
                        setItensPorPagina={setItensPorPagina}
                        onSelecionarAluno={handleSelecionarAluno}
                        onEditarAluno={podeCadastrarAluno ? (aluno) => {
                            setAlunoEditando({ ...aluno, unidade_vinculo: aluno.unidade });
                            setModalAlunoOpen(true);
                        } : undefined}
                        onExcluirAluno={(aluno) => setAlunoExcluindo(aluno)}
                        onToastCopiado={() => dispararToast('Copiado!')}
                        onIniciarVendaAluno={handleIniciarVenda}
                        onIniciarAvaliacaoAluno={handleIniciarAvaliacao}
                    />
                </>
            ) : (
                <FichaAluno 
                    aluno={alunoFichaAberta}
                    onVoltar={() => {
                        if (origemFicha && onVoltarParaOrigem) onVoltarParaOrigem(origemFicha);
                        else setAlunoFichaAberta(null);
                    }}
                    rotuloVoltar={origemFicha === 'assinaturas' ? 'Voltar para Histórico de Vendas' : undefined}
                    onEditar={podeCadastrarAluno ? () => {
                        setAlunoEditando({ ...alunoFichaAberta, unidade_vinculo: alunoFichaAberta.unidade });
                        setModalAlunoOpen(true);
                    } : undefined}
                    onVender={handleIniciarVenda}
                    onAvaliar={handleIniciarAvaliacao}
                    usuarioLogado={usuarioReal || usuarioLogado}
                />
            )}
        </div>
    );
};

export default ModuloAlunos360;