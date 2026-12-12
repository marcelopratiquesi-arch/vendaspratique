import React, { useState, useMemo } from 'react';
import { FileText, X, Loader2, Save, ClipboardPaste, Info, AlertTriangle, ArrowRightLeft, Wrench, FileSpreadsheet, Receipt } from 'lucide-react';
import { parseSmartPaste, mascaraCPF, separarUnidadePlanilha } from '../CadastroGeral/utilsAlunos.js';
import JanelaCorrigirImportacao from './JanelaCorrigirImportacao.jsx';
import { SITUACAO, SITUACOES_COM_CONFIRMACAO, SITUACOES_ERRO, SITUACOES_CORRIGIVEIS, linhaComDocumento, linhaSemCampo, linhaComCampo, auditarImportacao, aplicarImportacao, linhaVaiGravar, unidadesDaPlanilha, lembrarUnidades, statusEhAtivo, chaveUnidadePlanilha, normUni, reconhecerDocumentosConferidos } from '../CadastroGeral/importacaoAlunos.js';
import { avisar } from '../../components/avisar.js';
import { documentoValido } from '../../components/documento.js';
import { xlsxParaTexto } from '../FechamentoCaixa/tecace/lerXlsx.js';
import { ehPlanilhaFaturamento, lerFaturamento, alunosDoFaturamento, linhaPagamentoParaGravar, nomePlanoResumo, mesCurto, GRUPOS_TECACE, DIAS_ATIVO_PAGAMENTO } from './faturamentoTecace.js';
import { gravarPagamentosTecace, atualizarStatusTecace } from './pagamentosTecace.js';
import { registrarImportacao } from '../Pendencias/importacaoTecace.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

// Plano do Tecace numa linha da prévia: "PLUS SLIM + NUTRI · 5/12 · R$ 158,12 · renova ago/27"
const PlanoTecacePrevia = ({ resumo }) => {
    if (!resumo) return <span className="text-slate-300 dark:text-slate-600">—</span>;
    const grupo = GRUPOS_TECACE[resumo.grupo] || GRUPOS_TECACE.OUTROS;
    const valor = Number(resumo.valorTotal || 0).toLocaleString(localeAtual(), { style: 'currency', currency: 'BRL' });
    return (
        <div className="flex flex-col items-start gap-0.5">
            <span className={`px-2 py-0.5 rounded border font-black uppercase tracking-widest text-[10px] ${grupo.cor}`}>{nomePlanoResumo(resumo)}</span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {resumo.parcelas > 1 ? tx("parcela {p} de {n}", { p: resumo.parcela, n: resumo.parcelas }) : tx("parcela única")}
                {' · '}{valor}
                {resumo.renovaEm ? ` · ${tx("renova {mes}", { mes: mesCurto(resumo.renovaEm, localeAtual()) })}` : ''}
            </span>
        </div>
    );
};

// ==========================================
// SMART PASTE: importação de alunos (menu Alunos; veio de Cadastros → Alunos em 04/12/2026, decisão do dono).
// Janela: colar → (ligar unidades) → prévia → (resultado). Regras em CadastroGeral/importacaoAlunos.js.
// ==========================================
const ImportarAlunos = ({ usuarioLogado, unidades = [], onFechar, onImportou, podeCorrigir = false }) => {
    const unidadeAtiva = String(usuarioLogado?.unidade || '').toUpperCase().trim();
    const roleBaseApp = String(usuarioLogado?.role || '').toUpperCase().trim();
    const isVisaoGlobal = (roleBaseApp === 'ADMIN' || roleBaseApp === 'MENTOR') && (!unidadeAtiva || unidadeAtiva === 'TODAS' || unidadeAtiva.includes('GLOBAL'));

    const [rawText, setRawText] = useState('');
    const [previewData, setPreviewData] = useState([]);
    const [analisando, setAnalisando] = useState(false);
    const [importando, setImportando] = useState(false);
    
    // 🔥 NOVO: Controle de progresso real da importação
    const [progresso, setProgresso] = useState(0);
    const [filtroDashboard, setFiltroDashboard] = useState('TODOS');
    // Etapas da janela: colar → unidades (só se alguma unidade da planilha não foi reconhecida) → previa → resultado
    const [etapa, setEtapa] = useState('colar');
    const [parsedBase, setParsedBase] = useState([]);
    const [mapaUnidades, setMapaUnidades] = useState([]);
    const [camposNovos, setCamposNovos] = useState(true);
    const [resultado, setResultado] = useState(null);
    // Corrigir uma linha na própria tela (permissão 611; decisões do dono 10/12/2026)
    const [corrigindo, setCorrigindo] = useState(null); // { indice, modo }
    // Planilha "Faturamento" do Tecace (10/12/2026): além do cadastro, guarda o plano, a parcela e o valor pago
    const [faturamento, setFaturamento] = useState(null); // { pagamentos, alunos } quando a planilha é o faturamento
    const [nomeArquivo, setNomeArquivo] = useState('');
    const [lendoArquivo, setLendoArquivo] = useState(false);
    const escolherArquivo = async (e) => {
        const arq = e.target.files?.[0];
        e.target.value = '';
        if (!arq) return;
        setLendoArquivo(true);
        try {
            const buf = await arq.arrayBuffer();
            const ehXlsx = /\.xlsx$/i.test(arq.name) || new Uint8Array(buf.slice(0, 2)).join() === '80,75';
            const conteudo = ehXlsx ? await xlsxParaTexto(buf) : new TextDecoder('utf-8').decode(buf);
            setNomeArquivo(arq.name);
            setRawText(conteudo);
        } catch (err) {
            console.warn('Smart Paste: não consegui ler o arquivo', err);
            avisar(tx('Não consegui abrir esse arquivo. Use a planilha .xlsx baixada do Tecace (ou copie e cole).'), 'erro');
        } finally {
            setLendoArquivo(false);
        }
    };

    // ==========================================
    // 4. SMART PASTE (decisões do dono, 06/11/2026 — regras em importacaoAlunos.js)
    // Cada linha vai para a unidade da coluna "Unidade" da planilha (sem ela, a unidade do topo).
    // ==========================================
    const nomesUnidadesSistema = useMemo(() => (unidades || []).map(u => u?.nome).filter(Boolean), [unidades]);
    // Onde a pessoa pode importar: Admin/Mentor = as unidades dela (Mentor: só as dele); Líder = a dele
    const unidadesPermitidas = useMemo(() => {
        const papel = String(usuarioLogado?.roleReal || roleBaseApp).toUpperCase();
        if (papel === 'ADMIN' || papel === 'MENTOR') return nomesUnidadesSistema;
        return [usuarioLogado?.unidade].filter(u => u && String(u).toUpperCase() !== 'TODAS');
    }, [usuarioLogado?.roleReal, usuarioLogado?.unidade, roleBaseApp, nomesUnidadesSistema]);

    const rodarAuditoria = async (base, lista, { manterTela = false } = {}) => {
        setAnalisando(true);
        try {
            const destinoPorChave = Object.fromEntries(lista.filter(u => u.destino).map(u => [u.chave, u.destino]));
            lembrarUnidades(lista.filter(u => !u.automatico));
            const { linhas, camposNovos: temCampos } = await auditarImportacao({
                parsed: base.map(p => ({ ...p })),
                destinoPorChave,
                unidadeTopo: isVisaoGlobal ? '' : unidadeAtiva,
                unidadesPermitidas,
            });
            setCamposNovos(temCampos);
            if (manterTela) {
                // Confirmações já feitas continuam valendo (mesmo aluno, mesma situação)
                const aprovadas = new Set(previewData.filter(p => p.forcarTroca).map(p => `${p.cpf}|${p.status}`));
                linhas.forEach(p => { if (aprovadas.has(`${p.cpf}|${p.status}`)) p.forcarTroca = true; });
            }
            setPreviewData(linhas);
            if (!manterTela) setFiltroDashboard('TODOS');
            setEtapa('previa');
        } catch (err) {
            console.error(err);
            avisar(tx("Erro ao analisar os dados cruzados com a nuvem.{v1}", { v1: err?.message ? `\n\n${err.message}` : '' }));
        } finally {
            setAnalisando(false);
        }
    };

    const analisarDados = async () => {
        if (!rawText.trim()) return;
        let parsed;
        if (ehPlanilhaFaturamento(rawText)) {
            // Faturamento do Tecace: uma linha por aluno (plano + Nutri juntos); os pagamentos vão junto na linha
            const { pagamentos, erro } = lerFaturamento(rawText);
            if (erro) return avisar(tx('Não reconheci a planilha. Precisa ter as colunas Data Pagamento, CPF e Plano/Produto (a exportação "Faturamento" do Tecace).'), 'atencao');
            const agora = new Date();
            const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
            const { texto, alunos } = alunosDoFaturamento(pagamentos, hoje);
            parsed = parseSmartPaste(texto);
            const porCpf = new Map(alunos.map(a => [a.pagamentos[0]?.cpf, a]));
            parsed.forEach((p, i) => { p.tecace = parsed.length === alunos.length ? alunos[i] : (porCpf.get(p.cpf) || null); });
            setFaturamento({ pagamentos: pagamentos.length, alunos: alunos.length });
        } else {
            parsed = parseSmartPaste(rawText);
            setFaturamento(null);
        }
        if (parsed.length === 0) return avisar(tx("Nenhuma linha reconhecida na planilha colada."), 'atencao');
        // Documento que já foi conferido numa importação anterior (ex.: SSN): não pergunta de novo
        parsed = await reconhecerDocumentosConferidos(parsed, documentoValido);
        const lista = unidadesDaPlanilha(parsed, nomesUnidadesSistema);
        setParsedBase(parsed);
        setMapaUnidades(lista);
        // Unidade da planilha que o sistema não reconheceu: pergunta antes de auditar
        if (lista.some(u => !u.destino)) { setEtapa('unidades'); return; }
        await rodarAuditoria(parsed, lista);
    };

    const escolherDestino = (chave, destino) => {
        setMapaUnidades(lista => lista.map(u => u.chave === chave ? { ...u, destino, automatico: false } : u));
    };

    // Aplica a correção na linha colada e confere SÓ essa linha no banco (nada é gravado até "Aplicar atualizações").
    // 10/12/2026: antes conferia a lista inteira de novo (1.200 linhas = minutos a cada correção).
    // As outras linhas entram só como referência (matrícula, telefone ou e-mail repetido na lista).
    const trocarLinha = async (indice, nova) => {
        setCorrigindo(null);
        const novaBase = parsedBase.map((p, i) => (i === indice ? nova : p));
        setParsedBase(novaBase);
        setAnalisando(true);
        try {
            const destinoPorChave = Object.fromEntries(mapaUnidades.filter(u => u.destino).map(u => [u.chave, u.destino]));
            const { linhas, camposNovos: temCampos } = await auditarImportacao({
                parsed: [{ ...nova }],
                destinoPorChave,
                unidadeTopo: isVisaoGlobal ? '' : unidadeAtiva,
                unidadesPermitidas,
                outrasLinhas: previewData.filter((_, i) => i !== indice),
            });
            setCamposNovos(temCampos);
            const conferida = linhas[0];
            setPreviewData(lista => lista.map((p, i) => {
                if (i !== indice) return p;
                // Confirmação já feita continua valendo (mesmo aluno, mesma situação)
                if (p.forcarTroca && p.cpf === conferida.cpf && p.status === conferida.status) conferida.forcarTroca = true;
                return conferida;
            }));
        } catch (err) {
            console.error(err);
            avisar(tx("Erro ao analisar os dados cruzados com a nuvem.{v1}", { v1: err?.message ? `\n\n${err.message}` : '' }));
        } finally {
            setAnalisando(false);
        }
    };
    const aoConferirDocumento = (chave) => {
        const { indice } = corrigindo;
        trocarLinha(indice, linhaComDocumento(parsedBase[indice], chave, parsedBase));
    };
    const aoSemCampo = () => {
        const { indice } = corrigindo;
        trocarLinha(indice, linhaSemCampo(parsedBase[indice], previewData[indice]?.campoConflito || 'email'));
    };
    const aoCampoDigitado = (valor) => {
        const { indice } = corrigindo;
        trocarLinha(indice, linhaComCampo(parsedBase[indice], previewData[indice]?.campoConflito || 'email', valor));
    };
    // O banco já trocou o CPF do cadastro: a lista colada não muda, só a auditoria
    const aoCpfCorrigido = () => trocarLinha(corrigindo.indice, parsedBase[corrigindo.indice]);

    const handleForcarTroca = (indexOriginal) => {
        const newData = [...previewData];
        newData[indexOriginal] = { ...newData[indexOriginal], forcarTroca: !newData[indexOriginal].forcarTroca };
        setPreviewData(newData);
    };

    const confirmarTodasTransferencias = () => {
        setPreviewData(lista => lista.map(p => p.status === SITUACAO.CONFIRMAR_TRANSFERENCIA ? { ...p, forcarTroca: true } : p));
    };

    const importarAlunosValidos = async () => {
        if (!previewData.some(p => linhaVaiGravar(p, camposNovos))) return;
        setImportando(true);
        setProgresso(0);
        try {
            const { total, falhas } = await aplicarImportacao({ linhas: previewData, camposNovos, onProgresso: setProgresso });
            // Faturamento: guarda os pagamentos de quem foi gravado (nunca vira venda nem comissão)
            if (faturamento) {
                const naoGravados = new Set(falhas.map(f => f.cpf));
                const entram = (p) => linhaVaiGravar(p, camposNovos) && p.tecace && !naoGravados.has(p.cpf);
                // Cada pagamento fica na unidade onde foi pago (ligada à unidade do sistema); sem ligação ou
                // sem acesso àquela unidade, fica na unidade do aluno (revisão 360 de 10/12/2026)
                const destinoPorChave = Object.fromEntries(mapaUnidades.filter(u => u.destino).map(u => [u.chave, u.destino]));
                const unidadeDoPagamento = (pg, padrao) => {
                    const sep = separarUnidadePlanilha(pg.unidade_tecace);
                    const destino = sep.nome ? destinoPorChave[chaveUnidadePlanilha({ unidade_codigo: sep.codigo, unidade_planilha: sep.nome })] : '';
                    const permitida = destino && unidadesPermitidas.find(u => normUni(u) === normUni(destino));
                    return permitida ? String(permitida).toUpperCase().trim() : padrao;
                };
                const doImportados = previewData.filter(entram)
                    .flatMap(p => p.tecace.pagamentos.map(pg => linhaPagamentoParaGravar(pg, p.cpf, unidadeDoPagamento(pg, p.destino))));
                // Aluno NÃO importado (de outra unidade, transferência não confirmada, erro): o cadastro dele não muda,
                // mas o pagamento é guardado na unidade onde foi pago (decisão do dono, letra A, 10/12/2026). Assim a
                // venda lançada nessa unidade bate com o Tecace. Só com documento válido e numa unidade da pessoa.
                const doNaoImportados = [];
                let deFora = 0;
                previewData.filter(p => p.tecace && !entram(p)).forEach(p => {
                    p.tecace.pagamentos.forEach(pg => {
                        const unidade = documentoValido(p.cpf) ? unidadeDoPagamento(pg, null) : null;
                        if (unidade) doNaoImportados.push(linhaPagamentoParaGravar(pg, p.cpf, unidade));
                        else deFora += 1;
                    });
                });
                const linhasPagamento = [...doImportados, ...doNaoImportados];
                const r = await gravarPagamentosTecace(linhasPagamento);
                if (r.faltaSql) avisar(tx('O cadastro foi atualizado, mas o plano do Tecace NÃO foi guardado: falta rodar o SQL 2026-12-10-plano-tecace no banco.'), 'atencao');
                else if (r.erro) avisar(tx('O cadastro foi atualizado, mas os pagamentos do Tecace não foram guardados: {erro}', { erro: r.erro }), 'erro');
                else {
                // Anota no registro (quem, quando, até que dia): é o que a aba Pendências mostra dia a dia (12/12/2026)
                await registrarImportacao(linhasPagamento);
                // Estorno: troca a situação do que já estava guardado (passo 2 do SQL)
                const est = await atualizarStatusTecace(linhasPagamento);
                avisar([
                    tx('Plano do Tecace: {novos} pagamentos novos guardados, {repetidos} já estavam no sistema.', { novos: r.gravados, repetidos: linhasPagamento.length - r.gravados }),
                    est?.trocados ? tx('{qtd} pagamentos mudaram de situação (estorno/cancelamento) e deixaram de contar.', { qtd: est.trocados }) : '',
                    est?.faltaSql && est.comMudanca ? tx('A planilha tem {qtd} pagamentos estornados/cancelados: para eles deixarem de contar, falta rodar o passo 2 do SQL 2026-12-10-plano-tecace.', { qtd: est.comMudanca }) : '',
                    est?.erro ? tx('Não deu para atualizar os estornos: {erro}', { erro: est.erro }) : '',
                    doNaoImportados.length ? tx('{qtd} pagamentos são de alunos que não foram importados: foram guardados mesmo assim, sem mudar o cadastro deles.', { qtd: doNaoImportados.length }) : '',
                    deFora ? tx('{qtd} pagamentos ficaram de fora (aluno não importado com documento inválido ou pago numa unidade que não é sua).', { qtd: deFora }) : '',
                    // Regra "nunca só não achado" (11/12/2026): diz onde resolver o que não bateu
                    tx('Agora confira no Histórico, botão "Tecace": cada venda que não bateu mostra o motivo e o botão para resolver.'),
                ].filter(Boolean).join(' '), (deFora || est.faltaSql || est.erro) ? 'atencao' : 'sucesso');
                }
            }
            onImportou?.();
            if (falhas.length > 0) {
                console.warn('Importação: linhas não gravadas', falhas);
                setResultado({ total, falhas });
                setEtapa('resultado');
                avisar(tx("{ok} de {total} linhas gravadas. {qtd} não foram gravadas: veja a lista.", { ok: total - falhas.length, total, qtd: falhas.length }), 'atencao');
            } else {
                avisar(tx("Importação concluída: {total} linhas gravadas.", { total }), 'sucesso');
                handleCloseModal();
            }
        } catch (error) {
            console.error("Erro na importação:", error);
            avisar(tx("Erro crítico ao gravar os dados. Verifique a conexão com a internet.{v1}", { v1: error?.message ? `\n\n${error.message}` : '' }));
        } finally {
            setImportando(false);
            setProgresso(0);
        }
    };

    const contar = (...situacoes) => previewData.filter(p => situacoes.includes(p.status)).length;
    const origensTransferidos = Object.entries(previewData.filter(p => p.origem && (p.status === SITUACAO.TRANSFERIR || p.status === SITUACAO.CONFIRMAR_TRANSFERENCIA))
        .reduce((acc, p) => { acc[p.origem] = (acc[p.origem] || 0) + 1; return acc; }, {}))
        .sort((a, b) => b[1] - a[1]);
    const totalParaImportar = previewData.filter(p => linhaVaiGravar(p, camposNovos)).length;
    const qtdConfirmarTransferencia = previewData.filter(p => p.status === SITUACAO.CONFIRMAR_TRANSFERENCIA && !p.forcarTroca).length;
    const destinosDaPrevia = useMemo(() => {
        const mapa = {};
        previewData.forEach(p => { if (p.destino) mapa[p.destino] = (mapa[p.destino] || 0) + 1; });
        return Object.entries(mapa).sort((a, b) => b[1] - a[1]);
    }, [previewData]);

    // Filtros da prévia (cada um é um botão da faixa de resumo)
    const FILTROS_PREVIA = [
        { id: 'NOVOS', rotulo: tx("Novos alunos"), situacoes: [SITUACAO.NOVO_ALUNO], cor: 'emerald' },
        { id: 'VINCULOS', rotulo: tx("Novos vínculos"), situacoes: [SITUACAO.NOVO_VINCULO], cor: 'blue', dica: tx("Já cadastrados, sem unidade") },
        { id: 'TRANSFERIR', rotulo: tx("Transferidos"), situacoes: [SITUACAO.TRANSFERIR], cor: 'blue', dica: tx("Ativos na planilha e não ativos na unidade antiga") },
        { id: 'ATUALIZACOES', rotulo: tx("Matrículas novas"), situacoes: [SITUACAO.ATUALIZAR_MATRICULA], cor: 'amber' },
        { id: 'JA', rotulo: tx("Só atualizar dados"), situacoes: [SITUACAO.JA_NESTA_UNIDADE], cor: 'slate', dica: faturamento ? tx("Já estão na unidade: atualiza a situação (pagou = ativo) e guarda o plano do Tecace") : tx("Já estão na unidade: atualiza só status, sexo e data de cadastro") },
        { id: 'CONFLITOS', rotulo: tx("Ação necessária"), situacoes: [...SITUACOES_COM_CONFIRMACAO, ...SITUACOES_CORRIGIVEIS], cor: 'rose', dica: tx("Só entram depois de confirmar ou corrigir na linha") },
        { id: 'OUTRA', rotulo: tx("Aluno de outra unidade"), situacoes: [SITUACAO.OUTRA_UNIDADE], cor: 'rose', dica: tx("Não ativo na planilha e já ligado a outra unidade: não importa. Verificar.") },
        { id: 'ERROS', rotulo: tx("Erros e dados repetidos"), situacoes: SITUACOES_ERRO, cor: 'slate', dica: tx("Não dá para resolver nesta tela") },
    ];

    const dadosExibicao = useMemo(() => {
        const filtro = FILTROS_PREVIA.find(f => f.id === filtroDashboard);
        return filtro ? previewData.filter(p => filtro.situacoes.includes(p.status)) : previewData;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [previewData, filtroDashboard]);

    const handleCloseModal = () => {
        onFechar();
        setPreviewData([]);
        setParsedBase([]);
        setMapaUnidades([]);
        setResultado(null);
        setEtapa('colar');
        setRawText('');
        setFiltroDashboard('TODOS');
        setProgresso(0);
        setCorrigindo(null);
        setFaturamento(null);
        setNomeArquivo('');
    };

    const corDoStatus = (s) => {
        if (!s) return 'text-slate-400';
        if (statusEhAtivo(s)) return 'text-emerald-600 dark:text-emerald-400';
        return 'text-amber-600 dark:text-amber-400';
    };
    const dataBR = (iso) => iso ? iso.split('-').reverse().join('/') : '—';


    return (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-0 md:p-8 animate-[fadeIn_0.2s_ease-out]">
                    <div className="bg-slate-50 rounded-none md:rounded-[32px] shadow-2xl w-full max-w-7xl flex flex-col h-[100dvh] md:h-full md:max-h-[90vh] overflow-hidden border border-slate-200 dark:bg-slate-900 dark:border-slate-800">

                        <div className="p-3 md:p-5 gap-2 border-b border-slate-200 bg-white flex justify-between items-center shrink-0 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-4 min-w-0">
                                <div className="max-md:hidden p-3 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-xl shadow-inner dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-400"><ClipboardPaste className="w-6 h-6" /></div>
                                <div>
                                    <h3 className="text-base md:text-xl font-black text-slate-800 tracking-tight dark:text-white">{tx("Smart Paste: Importação de alunos")}</h3>
                                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mt-1 flex flex-wrap items-center gap-1.5 dark:text-slate-400">
                                        {tx("Destino:")}{' '}
                                        {destinosDaPrevia.length > 0 ? destinosDaPrevia.map(([d, q]) => (
                                            <span key={d} className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded dark:text-emerald-400 dark:bg-emerald-500/10">{d} · {q}</span>
                                        )) : (
                                            <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded dark:text-emerald-400 dark:bg-emerald-500/10">{tx("unidade da coluna \"Unidade\" de cada linha")}</span>
                                        )}
                                    </p>
                                </div>
                            </div>
                            <button onClick={handleCloseModal} aria-label={tx("Fechar")} className="shrink-0 max-md:p-2.5 p-2 bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-500 hover:border-rose-200 rounded-full transition-colors shadow-sm dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-rose-500/10 dark:hover:border-rose-500/30"><X className="w-5 h-5" /></button>
                        </div>

                        <div className="flex-1 overflow-y-auto flex flex-col">
                            {etapa === 'colar' && (
                                <div className="p-3 md:p-8 flex flex-col h-full max-w-4xl mx-auto w-full">
                                    <div className="bg-blue-50 border border-blue-200 p-5 rounded-2xl text-blue-800 text-sm font-semibold mb-6 flex gap-4 items-start dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300">
                                        <Info className="w-6 h-6 text-blue-500 shrink-0" />
                                        <div className="space-y-1">
                                            <span className="font-black tracking-tight block mb-1 text-base">{tx("Como copiar e colar?")}</span>
                                            <p>{tx("Exporte a lista de alunos, copie as linhas do Excel (com o cabeçalho) e cole na caixa abaixo.")}</p>
                                            <p>{tx("Colunas lidas: Matrícula, Nome, Email, Telefone, Status, Documento (CPF), Data de Cadastro, Unidade e Sexo.")}</p>
                                            <p>{tx("Cada aluno vai para a unidade da coluna \"Unidade\" (pode colar várias unidades de uma vez). Sem essa coluna, vai para a unidade do topo.")}</p>
                                            <p>{tx("Aluno finalizado, inativo, cancelado ou visitante que já é de outra unidade NÃO é importado: aparece para verificar.")}</p>
                                            <p className="pt-1"><b>{tx("Planilha de Faturamento do Tecace também serve:")}</b>{' '}{tx("o sistema reconhece sozinho e guarda o plano, a parcela (ex.: 5 de 12) e o valor pago de cada aluno, na coluna \"Plano (Tecace)\". Não vira venda nem comissão. Quem pagou nos últimos {dias} dias fica ATIVO; quem não está na planilha não muda.", { dias: DIAS_ATIVO_PAGAMENTO })}</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 mb-3">
                                        <label className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-widest cursor-pointer ${lendoArquivo ? 'opacity-60 pointer-events-none' : ''}`}>
                                            {lendoArquivo ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                                            {lendoArquivo ? tx('Lendo o arquivo...') : tx('Escolher o arquivo')}
                                            <input type="file" accept=".xlsx,.csv,.txt,.tsv" className="hidden" onChange={escolherArquivo} />
                                        </label>
                                        {nomeArquivo && rawText && <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{nomeArquivo}{' · '}{tx("{qtd} linhas", { qtd: rawText.split(/\r?\n/).filter(l => l.trim()).length })}{ehPlanilhaFaturamento(rawText) ? ` · ${tx('Faturamento do Tecace')}` : ''}</span>}
                                    </div>
                                    <textarea
                                        value={rawText}
                                        onChange={(e) => setRawText(e.target.value)}
                                        className="flex-1 min-h-[200px] w-full bg-white border border-slate-200 rounded-2xl p-6 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500 resize-none shadow-sm transition-all dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200"
                                        placeholder={tx("Cole as colunas copiadas do Excel aqui (Ctrl+V)...")}
                                    ></textarea>
                                    <div className="flex justify-end mt-6">
                                        <button onClick={analisarDados} disabled={!rawText.trim() || analisando} className="bg-slate-800 hover:bg-slate-900 text-white px-8 py-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-md flex items-center gap-2 disabled:opacity-50 border border-slate-700">
                                            {analisando ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileText className="w-5 h-5" />}{' '}{tx("Auditar Dados")}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {etapa === 'unidades' && (
                                <div className="p-3 md:p-8 flex flex-col max-w-3xl mx-auto w-full">
                                    <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-amber-800 text-xs font-bold mb-5 flex gap-3 items-start dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                                        <AlertTriangle className="w-5 h-5 shrink-0" />
                                        <span>{tx("Ligue cada unidade da planilha a uma unidade do sistema. A escolha fica guardada neste computador para as próximas importações. Sem unidade escolhida, as linhas não são importadas.")}</span>
                                    </div>
                                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:divide-slate-800">
                                        {mapaUnidades.map(u => (
                                            <div key={u.chave} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3">
                                                <div>
                                                    <p className="text-sm font-black text-slate-800 uppercase dark:text-white">{u.nome}</p>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                                        {u.codigo ? `${tx("código")} ${u.codigo} · ` : ''}{tx("{qtd} linhas", { qtd: u.qtd })}
                                                    </p>
                                                </div>
                                                <select
                                                    value={u.destino}
                                                    onChange={(e) => escolherDestino(u.chave, e.target.value)}
                                                    className={`h-10 px-3 rounded-xl border text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 ${u.destino ? 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-200' : 'border-rose-300 text-rose-600 dark:border-rose-500/40 dark:text-rose-400'}`}
                                                >
                                                    <option value="">{tx("Escolha a unidade do sistema…")}</option>
                                                    {nomesUnidadesSistema.map(n => <option key={n} value={n}>{n}</option>)}
                                                </select>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex justify-between mt-6 gap-3">
                                        <button onClick={() => setEtapa(previewData.length ? 'previa' : 'colar')} className="px-6 py-3.5 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">{tx("Voltar")}</button>
                                        <button onClick={() => rodarAuditoria(parsedBase, mapaUnidades)} disabled={analisando} className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md flex items-center gap-2 disabled:opacity-50">
                                            {analisando ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}{' '}{tx("Continuar auditoria")}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {etapa === 'previa' && (
                                <div className="p-3 md:p-5 flex flex-col md:h-full">
                                    {!camposNovos && (
                                        <div className="mb-3 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-bold dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                                            {tx("Status, sexo e data de cadastro não serão gravados: falta rodar o SQL 2026-11-06-alunos-importacao no banco.")}
                                        </div>
                                    )}

                                    {mapaUnidades.length > 0 && (
                                        <div className="mb-3 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                                            <span>{tx("Unidades da planilha:")}</span>
                                            {mapaUnidades.map(u => (
                                                <span key={u.chave} className={`px-2 py-1 rounded-md border ${u.destino ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900' : 'border-rose-300 text-rose-600 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400'}`}>
                                                    {u.nome}{u.codigo ? ` (${u.codigo})` : ''} → {u.destino || tx("não ligada")}
                                                </span>
                                            ))}
                                            <button onClick={() => setEtapa('unidades')} className="text-blue-600 hover:underline normal-case tracking-normal font-black dark:text-blue-400">{tx("Trocar unidades")}</button>
                                        </div>
                                    )}

                                    {faturamento && (
                                        <div className="mb-3 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold flex flex-wrap items-center gap-2 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300">
                                            <Receipt className="w-4 h-4 shrink-0" />
                                            <span>{tx("Faturamento do Tecace: {pag} pagamentos de {alunos} alunos. Plano + Nutri do mesmo mês viram uma linha só.", { pag: faturamento.pagamentos, alunos: faturamento.alunos })}</span>
                                            <span className="text-blue-600/80 dark:text-blue-300/80">{tx("O valor pago não é comissão: fica só no \"Plano (Tecace)\" do aluno.")}</span>
                                        </div>
                                    )}

                                    {/* FAIXA DE RESUMO (clicar filtra a tabela) */}
                                    <div className="grid grid-cols-2 md:flex md:flex-wrap gap-2 mb-4 shrink-0">
                                        {FILTROS_PREVIA.map(f => {
                                            const qtd = contar(...f.situacoes);
                                            const ativo = filtroDashboard === f.id;
                                            const destaque = f.cor === 'rose' && qtd > 0;
                                            return (
                                                <button
                                                    key={f.id}
                                                    title={f.dica || ''}
                                                    onClick={() => setFiltroDashboard(ativo ? 'TODOS' : f.id)}
                                                    className={`text-left px-3 py-2 rounded-xl border transition-all ${ativo ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-200 dark:bg-blue-500/10 dark:ring-blue-500/30' : destaque ? 'bg-rose-50 border-rose-300 dark:bg-rose-500/10 dark:border-rose-500/30' : 'bg-white border-slate-200 hover:border-blue-300 dark:bg-slate-900 dark:border-slate-800'}`}
                                                >
                                                    <p className={`text-[10px] font-black uppercase tracking-widest ${destaque ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{f.rotulo}</p>
                                                    <p className={`text-lg font-black leading-tight ${destaque ? 'text-rose-700 dark:text-rose-400' : 'text-slate-800 dark:text-white'}`}>{qtd}</p>
                                                    {f.id === 'TRANSFERIR' && origensTransferidos.length > 0 && (
                                                        <p className="text-[10px] font-bold text-blue-500 uppercase truncate max-w-[180px]" title={origensTransferidos.map(([o, q]) => `${q} ${tx("de")} ${o}`).join(' · ')}>
                                                            {origensTransferidos.slice(0, 2).map(([o, q]) => `${q} ${tx("de")} ${o}`).join(' · ')}
                                                        </p>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* TABELA DE AUDITORIA */}
                                    <div className="max-md:shrink-0 max-md:max-h-[65dvh] md:flex-1 overflow-auto custom-scrollbar border border-slate-200 rounded-2xl bg-white shadow-sm mb-4 dark:border-slate-800 dark:bg-slate-900">
                                        <table className="w-full text-left text-[10px] whitespace-nowrap">
                                            <thead className="bg-slate-100 font-black text-slate-500 uppercase tracking-widest sticky top-0 z-10 shadow-sm border-b border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-800">
                                                <tr>
                                                    <th className="p-3 pl-5">{tx("Situação")}</th>
                                                    <th className="p-3 max-md:sticky max-md:left-0 max-md:bg-slate-100 max-md:dark:bg-slate-800">{tx("Nome do Aluno")}</th>
                                                    <th className="p-3">{tx("CPF")}</th>
                                                    <th className="p-3">{tx("Matrícula")}</th>
                                                    <th className="p-3">{tx("Status")}</th>
                                                    {faturamento ? (
                                                        <th className="p-3">{tx("Plano (Tecace)")}</th>
                                                    ) : (<>
                                                        <th className="p-3">{tx("Sexo")}</th>
                                                        <th className="p-3">{tx("Data de cadastro")}</th>
                                                    </>)}
                                                    <th className="p-3">{tx("Unidade")}</th>
                                                    <th className="p-3">{tx("Observação / ação")}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {dadosExibicao.length === 0 ? (
                                                    <tr>
                                                        <td colSpan="9" className="p-10 text-center text-slate-400 font-bold uppercase tracking-widest">
                                                            {tx("Nenhum registro encontrado para este filtro.")}
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    dadosExibicao.map((linha) => {
                                                        const i = previewData.indexOf(linha);
                                                        const s = linha.status;
                                                        const confirmavel = SITUACOES_COM_CONFIRMACAO.includes(s);
                                                        const aprovado = confirmavel && linha.forcarTroca;
                                                        const corrigivel = SITUACOES_CORRIGIVEIS.includes(s);
                                                        const modoCorrigir = s === SITUACAO.CPF_INVALIDO ? 'documento' : s === SITUACAO.CPF_DIFERENTE ? 'cpf' : 'dado';
                                                        const ehErro = SITUACOES_ERRO.includes(s) || corrigivel || s === SITUACAO.OUTRA_UNIDADE;

                                                        let badge = 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
                                                        let fundo = '';
                                                        if (s === SITUACAO.NOVO_ALUNO || s === SITUACAO.NOVO_VINCULO) { badge = 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30'; fundo = 'bg-emerald-50/20 dark:bg-emerald-500/5'; }
                                                        else if (s === SITUACAO.TRANSFERIR) { badge = 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30'; fundo = 'bg-blue-50/30 dark:bg-blue-500/5'; }
                                                        else if (s === SITUACAO.ATUALIZAR_MATRICULA) { badge = 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30'; fundo = 'bg-amber-50/30 dark:bg-amber-500/5'; }
                                                        else if (aprovado) { badge = 'bg-emerald-500 text-white border-emerald-600'; fundo = 'bg-emerald-50 dark:bg-emerald-500/10'; }
                                                        else if (confirmavel || ehErro) { badge = 'bg-rose-600 text-white border-rose-700'; fundo = 'bg-rose-50 dark:bg-rose-500/10'; }

                                                        const rotulo = aprovado ? tx("CONFIRMADO") : tx(s);
                                                        return (
                                                            <tr key={i} className={`transition-colors ${fundo}`}>
                                                                <td className="p-3 pl-5">
                                                                    <span className={`px-2 py-1 rounded-md border font-black uppercase tracking-widest text-[10px] ${badge}`}>{rotulo}</span>
                                                                </td>
                                                                <td className="p-3 font-bold text-slate-800 uppercase dark:text-white max-md:sticky max-md:left-0 max-md:z-[5] max-md:bg-white max-md:dark:bg-slate-900 max-md:w-[130px] max-md:min-w-[130px] max-md:max-w-[130px] max-md:whitespace-normal max-md:break-words">{linha.nome || (linha._antigo?.nome ? (
                                                                    <span title={tx("A planilha veio sem o nome: este é o nome que já está no cadastro (não muda).")}>
                                                                        {linha._antigo.nome}<span className="block text-[10px] font-bold normal-case text-slate-400">{tx("nome do cadastro")}</span>
                                                                    </span>
                                                                ) : <span className="text-slate-300 dark:text-slate-600">—</span>)}</td>
                                                                <td className="p-3 font-mono font-bold text-slate-700 dark:text-slate-200">{linha.cpf_mascarado || '—'}</td>
                                                                <td className="p-3">
                                                                    <div className="flex flex-col">
                                                                        <span className={`font-black ${s === SITUACAO.ATUALIZAR_MATRICULA ? 'text-amber-600 dark:text-amber-400' : s === SITUACAO.CONFLITO_MATRICULA ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>{linha.matricula || '—'}</span>
                                                                        {linha.matriculaAntiga && <span className="text-[10px] font-bold text-slate-400 line-through">{tx("Antiga:")}{' '}{linha.matriculaAntiga}</span>}
                                                                    </div>
                                                                </td>
                                                                <td className={`p-3 font-black uppercase ${corDoStatus(linha.status_tecace)}`} title={faturamento && !linha.status_tecace ? tx("Pagou há mais de {dias} dias: a situação do aluno não muda", { dias: DIAS_ATIVO_PAGAMENTO }) : ''}>{linha.status_tecace || '—'}</td>
                                                                {faturamento ? (
                                                                    <td className="p-3"><PlanoTecacePrevia resumo={linha.tecace?.resumo} /></td>
                                                                ) : (<>
                                                                    <td className="p-3 font-bold text-slate-600 uppercase dark:text-slate-300">{linha.sexo || '—'}</td>
                                                                    <td className="p-3 font-bold text-slate-600 dark:text-slate-300">{dataBR(linha.data_cadastro)}</td>
                                                                </>)}
                                                                <td className="p-3 font-black text-blue-600 uppercase dark:text-blue-400">{linha.destino || '—'}</td>
                                                                <td className="p-3">
                                                                    <div className="flex flex-col gap-1.5 items-start">
                                                                        {linha.conflitoMsg && (
                                                                            <span className={`font-bold text-[10px] max-w-sm whitespace-normal leading-tight ${aprovado ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{linha.conflitoMsg}</span>
                                                                        )}
                                                                        {linha.tecace?.pagamentos?.length > 0 && !linhaVaiGravar(linha, camposNovos) && documentoValido(linha.cpf) && (
                                                                            <span className="font-bold text-[10px] max-w-sm whitespace-normal leading-tight text-emerald-700 dark:text-emerald-400">
                                                                                {tx("Os {qtd} pagamentos do Tecace serão guardados mesmo assim (a venda vai bater). O cadastro continua como está.", { qtd: linha.tecace.pagamentos.length })}
                                                                            </span>
                                                                        )}
                                                                        {s === SITUACAO.TRANSFERIR && linha.origem && (
                                                                            <span className="inline-flex items-center gap-1 text-blue-600 font-black text-[10px] uppercase tracking-widest dark:text-blue-400">
                                                                                <ArrowRightLeft className="w-3 h-3" />{' '}{tx("Sai de")}{' '}{linha.origem}
                                                                            </span>
                                                                        )}
                                                                        {confirmavel && (
                                                                            <button
                                                                                onClick={() => handleForcarTroca(i)}
                                                                                className={`max-md:h-10 px-3 py-1.5 rounded font-black text-[10px] uppercase tracking-widest transition-all ${aprovado ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400' : 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm'}`}
                                                                            >
                                                                                {aprovado ? tx("Desfazer") : s === SITUACAO.CONFLITO_MATRICULA ? tx("Confirmar e Roubar Matrícula") : tx("Confirmar transferência")}
                                                                            </button>
                                                                        )}
                                                                        {corrigivel && podeCorrigir && (
                                                                            <button
                                                                                onClick={() => setCorrigindo({ indice: i, modo: modoCorrigir })}
                                                                                disabled={analisando}
                                                                                className="max-md:h-10 inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700 shadow-sm font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
                                                                            >
                                                                                <Wrench className="w-3 h-3" />{' '}
                                                                                {s === SITUACAO.CPF_INVALIDO ? tx("Conferir documento") : s === SITUACAO.CPF_DIFERENTE ? tx("Corrigir o CPF do cadastro") : tx("Corrigir")}
                                                                            </button>
                                                                        )}
                                                                        {corrigivel && !podeCorrigir && <span className="text-[10px] font-bold text-slate-400">{tx("Peça ao Líder para corrigir.")}</span>}
                                                                        {linha.corrigida && !corrigivel && <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest dark:text-emerald-400">{linha.docJaConferido ? tx("Documento já conferido antes") : tx("Corrigido aqui")}</span>}
                                                                        {!linha.conflitoMsg && !(s === SITUACAO.TRANSFERIR && linha.origem) && !confirmavel && !corrigivel && !linha.corrigida && <span className="text-slate-300 dark:text-slate-600">—</span>}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* RODAPÉ */}
                                    <div className="flex flex-col sm:flex-row justify-between items-center bg-white p-4 rounded-2xl border border-slate-200 shadow-sm shrink-0 gap-3 dark:bg-slate-900 dark:border-slate-800">
                                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                            {analisando
                                                ? <><Loader2 className="w-4 h-4 animate-spin text-blue-500" />{' '}{tx("Conferindo a lista de novo...")}</>
                                                : tx("{linhas} linhas · {prontas} prontas para gravar", { linhas: previewData.length, prontas: totalParaImportar })}
                                        </div>
                                        <div className="flex flex-wrap gap-3 w-full sm:w-auto">
                                            {qtdConfirmarTransferencia > 0 && (
                                                <button onClick={confirmarTodasTransferencias} className="flex-1 sm:flex-none px-5 py-3.5 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30">
                                                    {tx("Confirmar todas as transferências ({qtd})", { qtd: qtdConfirmarTransferencia })}
                                                </button>
                                            )}
                                            <button onClick={handleCloseModal} className="flex-1 sm:flex-none px-6 py-3.5 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">{tx("Voltar")}</button>
                                            <button onClick={importarAlunosValidos} disabled={importando || analisando || totalParaImportar === 0} className="flex-1 sm:flex-none px-8 py-3.5 bg-emerald-500 text-white hover:bg-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                                                {importando ? (
                                                    <><Loader2 className="w-4 h-4 animate-spin" />{' '}{tx("SALVANDO:")}{' '}{progresso}%</>
                                                ) : (
                                                    <><Save className="w-4 h-4" />{' '}{tx("APLICAR ATUALIZAÇÕES")}</>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {corrigindo && (
                                <JanelaCorrigirImportacao
                                    modo={corrigindo.modo}
                                    linha={previewData[corrigindo.indice]}
                                    onDocumento={aoConferirDocumento}
                                    onCpfCorrigido={aoCpfCorrigido}
                                    onSemCampo={aoSemCampo}
                                    onCampo={aoCampoDigitado}
                                    onFechar={() => setCorrigindo(null)}
                                />
                            )}

                            {etapa === 'resultado' && resultado && (
                                <div className="p-3 md:p-8 flex flex-col max-w-4xl mx-auto w-full">
                                    <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-amber-800 text-sm font-bold mb-5 flex gap-3 items-start dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                                        <AlertTriangle className="w-5 h-5 shrink-0" />
                                        <span>{tx("{ok} de {total} linhas gravadas. As linhas abaixo NÃO foram gravadas (o banco recusou). Corrija e importe de novo só elas.", { ok: resultado.total - resultado.falhas.length, total: resultado.total })}</span>
                                    </div>
                                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:divide-slate-800">
                                        {resultado.falhas.map((f, idx) => (
                                            <div key={idx} className="px-5 py-3">
                                                <p className="text-xs font-black text-slate-800 uppercase dark:text-white">{f.nome} · <span className="font-mono">{mascaraCPF(f.cpf)}</span></p>
                                                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 whitespace-normal">{f.erro}</p>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex justify-end mt-6">
                                        <button onClick={handleCloseModal} className="px-8 py-3.5 bg-slate-800 text-white hover:bg-slate-900 rounded-xl text-[10px] font-black uppercase tracking-widest">{tx("Fechar")}</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
    );
};

export default ImportarAlunos;
