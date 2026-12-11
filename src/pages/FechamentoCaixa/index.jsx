import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient.js';
import { SeletorPeriodo, calcularPreset, isoLocal, FiltroMultiplo } from '../HistoricoVendas/FiltrosCompactos.jsx';
import { marcadosDe, todosMarcados, unicoMarcado } from '../../components/caixinhas.js';
import { usePeriodoPadrao } from '../../components/periodoPadrao.js';
import { pedirMotivoExclusao, excluirVendaComMotivo, normalizeString } from '../HistoricoVendas/utils.js';
import { useConferenciaTecace } from '../HistoricoVendas/tecace/useConferenciaTecace.js';
import { ehCompraNoSite } from '../HistoricoVendas/tecace/motivosTecace.js';
import { ProvedorAcoesTecace } from '../HistoricoVendas/tecace/ContextoAcoesTecace.jsx';
import { ehAlertaTecace, ehConfirmadaTecace } from '../HistoricoVendas/tecace/conferenciaTecace.js';
import { conferirVendasComTecace, AVISO_SEM_SQL_TECACE } from './tecace/conferirComTecace.js';
import JanelaMotivoTecace from './tecace/JanelaMotivoTecace.jsx';
import ConferenciaTab from './ConferenciaTab.jsx';
import JanelaConferenciaTecace from './tecace/JanelaConferenciaTecace.jsx';
import ComissoesTab from './ComissoesTab.jsx';
import { periodoExato } from './periodoExato.js';
import VisaoGeralTab from './VisaoGeralTab.jsx';
import AuditoriaTab from './AuditoriaTab.jsx';
import { vendaAtrasada, consumirConferenciaPedida, EVENTO_PEDIR_CONFERENCIA } from './cobrancaAuditoria.js';
import { RefreshCw, Building2, PieChart, ShieldAlert, ClipboardCheck, Users, Briefcase } from 'lucide-react';
import { criarLocalizadorDeSetor, listarSetores, TODOS_SETORES } from './setorDaVenda.js';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { podeVer, podeFazer } from '../../permissoes/catalogoPermissoes.js';
import PainelPagamento from './PainelPagamento.jsx';
import { usePagamentosComissao, mesDaFaixa, pagamentoDe, mensagemDaTrava, pagamentosDeSetor, idsPagosPorSetor, ehPagamentoDeSetor } from './pagamentosComissao.js';
import { consumirSubaba, avisarSubabaAtual, EVENTO_PEDIR_SUBABA } from '../../components/subAbas.js';
import { criarPessoaDaVenda, AMBIGUO, normalizarNome } from './pessoaDaVenda.js';

// Fechamento só usa as etiquetas do Tecace (sem a lista de pagos sem venda)
const SEM_VENDAS = [];
const NUNCA = () => false;

const FechamentoCaixa = ({ vendas = [], setVendas, usuarioLogado, visitantes = [], avaliacoes = [], colaboradores = [] }) => {
    const [subAba, setSubAba] = useState(() => consumirSubaba('fechamento') || 'conferencia');
    // Menu lateral (subabas, 10/11/2026)
    useEffect(() => {
        const aoPedir = (e) => { if (e.detail?.tela !== 'fechamento') return; const aba = consumirSubaba('fechamento'); if (aba) setSubAba(aba); };
        window.addEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
        return () => window.removeEventListener(EVENTO_PEDIR_SUBABA, aoPedir);
    }, []);
    
    // 🔥 BUSCA O CATÁLOGO DIRETAMENTE NA FONTE (Evita o erro de drop-down vazio)
    const [catalogoGeral, setCatalogoGeral] = useState([]);
    useEffect(() => {
        const fetchCatalogo = async () => {
            const { data, error } = await supabase.from('catalogo').select('id, nome, tipo, valor, ativo');
            if (data && !error) setCatalogoGeral(data);
        };
        fetchCatalogo();
    }, []);

    // Filtro de período padrão do sistema (começa em "Este mês"). Faixa: início entra, fim não entra.
    const periodo = usePeriodoPadrao('este_mes');
    // Setores (16/11/2026): valem para Conferência, Comissões e Visão Geral (regras mais abaixo).
    // Desde 10/12/2026 (decisão do dono) dá para marcar VÁRIOS: o estado é a lista dos setores escondidos (vazia = todos).
    const [setoresOcultos, setSetoresOcultos] = useState([]);

    // Janela de cobrança do Líder ("Fazer a conferência agora"): abre a aba Conferência no período das vendas pendentes
    const aplicarPeriodo = periodo.propsSeletor.onAplicar;
    useEffect(() => {
        const atender = () => {
            const pedido = consumirConferenciaPedida();
            if (!pedido) return;
            setSubAba('conferencia');
            setSetoresOcultos([]); // a cobrança é de todas as vendas pendentes, de qualquer setor
            aplicarPeriodo({ preset: 'personalizado', tipo: 'periodo', inicio: pedido.inicio, fim: pedido.fim });
        };
        atender();
        window.addEventListener(EVENTO_PEDIR_CONFERENCIA, atender);
        return () => window.removeEventListener(EVENTO_PEDIR_CONFERENCIA, atender);
    }, [aplicarPeriodo]);
    const inicioIso = periodo.faixa.inicio ? isoLocal(periodo.faixa.inicio) : '';
    const fimIso = periodo.faixa.fim ? isoLocal(periodo.faixa.fim) : '';
    // Unidades (10/12/2026, decisão do dono): Admin/Mentor marcam VÁRIAS unidades (caixinhas, em ordem alfabética).
    // Estado = unidades escondidas (vazia = todas). Pagamento, setores da unidade e Tecace só valem com UMA marcada.
    const [unidadesOcultas, setUnidadesOcultas] = useState([]);
    const unidadesOpcoes = useMemo(() => [...new Set(vendas.map(v => v.unidade || 'MATRIZ'))].filter(Boolean), [vendas]);
    const temVisaoGlobalFiltro = usuarioLogado?.role === 'ADMIN' || usuarioLogado?.role === 'MENTOR';
    const unidadesMarcadas = marcadosDe(unidadesOpcoes, unidadesOcultas);
    const unidadeUnica = temVisaoGlobalFiltro && unidadesMarcadas.length === 1 ? unidadesMarcadas[0] : null;
    const filtrandoUnidade = temVisaoGlobalFiltro && !todosMarcados(unidadesOpcoes, unidadesOcultas);
    const passaUnidadeFiltro = (unid) => !temVisaoGlobalFiltro || !unidadesOcultas.includes(unid);
    // Pagamento das comissões (11/11/2026): unidade (uma só) e mês (um mês inteiro) escolhidos nos filtros
    const papelReal = String(usuarioLogado?.roleReal || usuarioLogado?.role || '').toUpperCase();
    const unidadePagamento = (usuarioLogado?.role === 'ADMIN' || usuarioLogado?.role === 'MENTOR')
        ? unidadeUnica
        : (usuarioLogado?.unidade || null);
    const mesPagamento = mesDaFaixa(inicioIso, fimIso);
    const pagamentos = usePagamentosComissao({ mesInicio: inicioIso ? inicioIso.slice(0, 7) : null, mesFim: fimIso ? fimIso.slice(0, 7) : null });
    const podeAprovarPagamento = (papelReal === 'ADMIN' || papelReal === 'MENTOR') && podeFazer(usuarioLogado, '407');
    // Venda travada (paga): mês com pagamento da unidade inteira, ou venda dentro de um pagamento de setor (16/11/2026).
    // Índices montados uma vez (a Conferência pergunta por cada linha da tabela).
    const travas = useMemo(() => {
        const meses = new Set();
        const ids = new Set();
        pagamentos.lista.filter(p => p.ativo !== false).forEach(p => {
            if (ehPagamentoDeSetor(p)) (p.venda_ids || []).forEach(id => ids.add(String(id)));
            else meses.add(`${String(p.unidade || '').trim().toUpperCase()}|${p.mes}`);
        });
        return { meses, ids };
    }, [pagamentos.lista]);
    const vendaEstaTravada = (v) => !!v && (travas.ids.has(String(v.id)) || travas.meses.has(`${String(v.unidade || '').trim().toUpperCase()}|${String(v.data || '').slice(0, 7)}`));

    const temVisaoGlobal = usuarioLogado?.role === 'ADMIN' || usuarioLogado?.role === 'MENTOR';
    // Aba Auditoria: Admin e Mentor de verdade (roleReal), mesmo quando escolhem uma unidade no topo
    // (aí o App os trata como LIDER daquela unidade e a aba mostra só ela)
    // Abas pelas permissões (Configurações → Permissões, 06/11/2026; padrão = como era): Conferência é a principal (sempre)
    const podeVerAuditoria = podeVer(usuarioLogado, '404');
    const abaLiberada = { conferencia: true, comissoes: podeVer(usuarioLogado, '402'), geral: podeVer(usuarioLogado, '403'), auditoria: podeVerAuditoria };
    const abaMostrada = abaLiberada[subAba] ? subAba : 'conferencia';
    useEffect(() => { avisarSubabaAtual('fechamento', abaMostrada); }, [abaMostrada]);
    let colunasVisiveis = 10;
    if (temVisaoGlobal) colunasVisiveis++;

    // Filtro de SETOR (16/11/2026, decisão do dono): uma escolha só para Conferência, Comissões e Visão Geral.
    // O setor da venda é o setor de quem vendeu no cadastro da Equipe (regra única em setorDaVenda.js). Só filtra a tela.
    const setorDaVenda = useMemo(() => criarLocalizadorDeSetor(colaboradores), [colaboradores]);
    const unidadeDoFiltro = temVisaoGlobal ? unidadeUnica : (usuarioLogado?.unidade || null);
    const chaveUnidadesOcultas = unidadesOcultas.join('|');
    const opcoesSetor = useMemo(() => listarSetores({
        colaboradores,
        vendas: unidadeDoFiltro
            ? vendas.filter(v => (v.unidade || 'MATRIZ') === unidadeDoFiltro)
            : (filtrandoUnidade ? vendas.filter(v => !unidadesOcultas.includes(v.unidade || 'MATRIZ')) : vendas),
        unidade: unidadeDoFiltro,
        setorDaVenda,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [colaboradores, vendas, unidadeDoFiltro, setorDaVenda, filtrandoUnidade, chaveUnidadesOcultas]);
    const chavesSetor = useMemo(() => opcoesSetor.map(s => s.chave), [opcoesSetor]);
    const rotuloSetor = useMemo(() => {
        const mapa = new Map(opcoesSetor.map(s => [s.chave, tx(s.rotulo)]));
        return (chave) => mapa.get(chave) || chave;
    }, [opcoesSetor]);
    // Setor: todos marcados = TODOS; um só = ele; alguns = VARIOS (a tabela filtra, mas não dá para aprovar pagamento)
    const todosOsSetores = todosMarcados(chavesSetor, setoresOcultos);
    const setorUnico = unicoMarcado(chavesSetor, setoresOcultos);
    const setorAtivo = todosOsSetores ? TODOS_SETORES : (setorUnico || 'VARIOS');
    const variosSetores = setorAtivo === 'VARIOS';
    const chaveSetoresOcultos = setoresOcultos.join('|');
    const passaSetor = useMemo(() => {
        if (todosOsSetores) return null;
        const marcados = new Set(marcadosDe(chavesSetor, setoresOcultos));
        return (v) => marcados.has(setorDaVenda(v).chave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [todosOsSetores, chavesSetor, chaveSetoresOcultos, setorDaVenda]);
    // Escolher UM setor (linha "Por setor" do quadro de pagamento) ou todos
    const escolherSetor = (chave) => setSetoresOcultos(chave === TODOS_SETORES ? [] : chavesSetor.filter(c => c !== chave));

    // Limpar volta ao jeito que a tela abre: "Este mês", todas as unidades e todos os setores
    const limparFiltros = () => {
        periodo.propsSeletor.onAplicar(calcularPreset('este_mes'));
        if (temVisaoGlobal) setUnidadesOcultas([]);
        setSetoresOcultos([]);
    };
    const temFiltroAtivo = periodo.filtro.preset !== 'este_mes' || filtrandoUnidade || setorAtivo !== TODOS_SETORES;
    const vendasDataAvancada = vendas.filter(v => {
        if (!v.data) return false;
        if (inicioIso && v.data < inicioIso) return false;
        if (fimIso && v.data >= fimIso) return false;
        return true;
    });

    const vendasParaConferencia = vendasDataAvancada.filter(v => {
        const unid = v.unidade || 'MATRIZ';
        const passUnidade = passaUnidadeFiltro(unid);
        const passSeguranca = temVisaoGlobal || unid === usuarioLogado?.unidade;
        return passUnidade && passSeguranca && (!passaSetor || passaSetor(v));
    });

    // Etiquetas do Tecace na Conferência (10/12/2026, decisões do dono 1-A e 1-C): a MESMA regra do Histórico e da ficha
    // do aluno. ✓ confere em lote; ⚠️ só uma por uma, com motivo; "Conferir Tela" não vale enquanto houver ⚠️.
    const mapCatalogoTecace = useMemo(() => {
        const m = new Map();
        catalogoGeral.forEach(c => m.set(normalizeString(c.nome || ''), c));
        return m;
    }, [catalogoGeral]);
    const tecace = useConferenciaTecace({
        vendasPeriodo: vendasParaConferencia, todasVendas: SEM_VENDAS, mapCatalogo: mapCatalogoTecace,
        noPeriodo: NUNCA, chavePeriodo: '', ativo: subAba === 'conferencia', comSemVenda: false,
    });
    const etiquetasTecace = tecace.etiquetas;
    // Botões do motivo (corrigir data, trocar item/aluno): permissão 204 e venda sem pagamento aprovado
    const podeCorrigirTecace = (v) => podeFazer(usuarioLogado, '204') && !vendaEstaTravada(v);
    const [motivoTecace, setMotivoTecace] = useState(null); // { venda, info }: janela do motivo de uma venda com ⚠️

    const conferirComEtiqueta = async (lista, situacao, motivo) => {
        const r = await conferirVendasComTecace(supabase, lista, { situacao, motivo, nome: usuarioLogado?.nome });
        if (!r.ok) {
            console.error('Erro ao conferir com o Tecace:', r.erro);
            avisar(mensagemDaTrava(r.erro) || tx('Não foi possível conferir. Nada foi marcado.'), 'erro');
            return false;
        }
        const ids = lista.map(v => v.id);
        setVendas(atual => atual.map(v => ids.includes(v.id) ? { ...v, conferiu: true, conferido_por: r.conferido_por, conferido_em: r.conferido_em } : v));
        if (r.faltaSql) avisar(AVISO_SEM_SQL_TECACE(), 'atencao');
        return true;
    };

    // "Conferir as ✓": só as vendas que o Tecace confirmou, ainda não conferidas e fora de mês pago
    const conferirAsConfirmadas = async (ids = []) => {
        const alvo = vendas.filter(v => ids.includes(v.id) && !v.conferiu && !vendaEstaTravada(v) && ehConfirmadaTecace(etiquetasTecace[v.id]));
        if (alvo.length === 0) return;
        if (!window.confirm(tx('Conferir as {qtd} vendas que o Tecace confirmou (✓)?', { qtd: alvo.length }))) return;
        if (await conferirComEtiqueta(alvo, 'CONFIRMADA')) avisar(tx('{qtd} vendas conferidas pelo Tecace.', { qtd: alvo.length }), 'sucesso');
    };

    const toggleConferido = async (id, statusAtual) => {
        const venda = vendas.find(v => v.id === id);
        if (vendaEstaTravada(venda)) { avisar(tx('O pagamento desta venda já foi aprovado: a conferência não pode mais ser mexida.'), 'atencao'); return; }
        if (!statusAtual) {
            const info = etiquetasTecace[id];
            if (ehAlertaTecace(info)) { setMotivoTecace({ venda, info }); return; }
            if (ehConfirmadaTecace(info)) { await conferirComEtiqueta([venda], 'CONFIRMADA'); return; }
        }
        const novoStatus = !statusAtual;
        const validadorNome = novoStatus ? usuarioLogado.nome : null;
        const validadorData = novoStatus ? new Date().toISOString() : null;

        setVendas(vendas.map(v => v.id === id ? { ...v, conferiu: novoStatus, conferido_por: validadorNome, conferido_em: validadorData } : v));
        const { error } = await supabase.from('vendas').update({ conferiu: novoStatus, conferido_por: validadorNome, conferido_em: validadorData }).eq('id', id);

        if (error) {
            console.error("Erro ao atualizar:", error);
            avisar(mensagemDaTrava(error) || tx("Erro de conexão. Revertendo alteração."));
            setVendas(vendas.map(v => v.id === id ? { ...v, conferiu: statusAtual } : v));
        }
    };

    const handleObsLocalChange = (id, novaObs) => setVendas(vendas.map(v => v.id === id ? { ...v, observacao: novaObs } : v));
    const handleObsSaveDb = async (id, textoFinal) => {
        const { error } = await supabase.from('vendas').update({ observacao: textoFinal }).eq('id', id);
        if (error && mensagemDaTrava(error)) avisar(mensagemDaTrava(error), 'atencao');
    };

    const handleSalvarEdicaoVenda = async (vendaEditada) => {
        const { error } = await supabase.from('vendas').update({
            data: vendaEditada.data,
            vendedor: vendaEditada.vendedor,
            nome_aluno: vendaEditada.nome_aluno,
            nome: vendaEditada.nome,
            cpf: vendaEditada.cpf,
            matricula: vendaEditada.matricula,
            produto: vendaEditada.produto,
            quantidade: vendaEditada.quantidade,
            // O valor vem do catálogo (o campo é só leitura) e a comissão grava o mesmo número (decisão do dono, 29/10/2026)
            valor: vendaEditada.valor,
            comissao: vendaEditada.valor
        }).eq('id', vendaEditada.id);

        if (error) {
            console.error("Erro ao editar venda:", error);
            avisar(mensagemDaTrava(error) || tx("Erro ao salvar a edição. Tente novamente."));
            throw error; 
        } else {
            setVendas(vendas.map(v => v.id === vendaEditada.id ? { ...v, ...vendaEditada, comissao: vendaEditada.valor } : v));
        }
    };

    // Manda para a lixeira com motivo (função segura do banco: só Admin, ou Líder da própria unidade)
    const handleExcluirVenda = async (id) => {
        const motivo = pedirMotivoExclusao();
        if (!motivo) return false;
        const error = await excluirVendaComMotivo(supabase, id, motivo);
        if (error) {
            console.error("Erro ao excluir venda:", error);
            avisar(tx("Não foi possível excluir a venda.\n\n{v1}", { v1: error.message || '' }));
            return false;
        }
        setVendas(vendas.filter(v => v.id !== id));
        return true;
    };

    const marcarTodosConferidos = async (idsParaMarcar = []) => {
        const idsAlvo = Array.isArray(idsParaMarcar) && idsParaMarcar.length > 0 ? idsParaMarcar : vendasParaConferencia.map(v => v.id);
        if (idsAlvo.length === 0) return;
        // Com ⚠️ do Tecace na lista, "Conferir Tela" não vale (decisão do dono 10-C): essas são conferidas uma por uma
        const comAlerta = vendas.filter(v => idsAlvo.includes(v.id) && !v.conferiu && ehAlertaTecace(etiquetasTecace[v.id])).length;
        if (comAlerta > 0) {
            avisar(tx('Tem {qtd} vendas com ⚠️ do Tecace na lista: confira essas uma por uma, com o motivo. Depois use "Conferir as ✓" ou "Conferir Tela".', { qtd: comAlerta }), 'atencao');
            return;
        }
        if (!window.confirm(tx("Marcar os {length} itens da lista atual como CONFERIDOS?", { length: idsAlvo.length }))) return;
        
        const validadorNome = usuarioLogado.nome;
        const validadorData = new Date().toISOString();

        setVendas(vendas.map(v => idsAlvo.includes(v.id) ? { ...v, conferiu: true, conferido_por: validadorNome, conferido_em: validadorData } : v));
        await supabase.from('vendas').update({ conferiu: true, conferido_por: validadorNome, conferido_em: validadorData }).in('id', idsAlvo);
    };

    // Conferir com o Tecace (04/12/2026, decisão do dono; teste só Admin, permissão 409). Marca como conferidas só as
    // vendas que o Tecace confirmou e a pessoa deixou marcadas. Grava "NOME (Tecace)" em conferido_por (mesmo campo).
    const [janelaTecace, setJanelaTecace] = useState(false);
    const vendasVisiveis = vendas.filter(v => temVisaoGlobal || (v.unidade || 'MATRIZ') === usuarioLogado?.unidade);
    const conferirPeloTecace = async (ids = []) => {
        const alvo = vendas.filter(v => ids.includes(v.id) && !v.conferiu && !vendaEstaTravada(v)).map(v => v.id);
        if (alvo.length === 0) return 0;
        const validadorNome = `${usuarioLogado?.nome || ''} (Tecace)`.trim();
        const validadorData = new Date().toISOString();
        const { error } = await supabase.from('vendas').update({ conferiu: true, conferido_por: validadorNome, conferido_em: validadorData }).in('id', alvo);
        if (error) {
            console.error('Erro ao conferir pelo Tecace:', error);
            avisar(mensagemDaTrava(error) || tx('Não foi possível conferir. Nada foi marcado.'), 'erro');
            return 0;
        }
        setVendas(atual => atual.map(v => alvo.includes(v.id) ? { ...v, conferiu: true, conferido_por: validadorNome, conferido_em: validadorData } : v));
        return alvo.length;
    };

    const vendasComissionadas = vendasDataAvancada.filter(v => {
        if (!v.conferiu) return false; 
        const unid = v.unidade || 'MATRIZ';
        if (temVisaoGlobal && !passaUnidadeFiltro(unid)) return false;
        if (!temVisaoGlobal && unid !== usuarioLogado?.unidade) return false;
        return true;
    });

    // Vendas ainda sem conferir da unidade+mês do pagamento (o banco confere de novo ao aprovar)
    const pendentesPagamento = unidadePagamento && mesPagamento
        ? vendas.filter(v => !v.conferiu && String(v.data || '').slice(0, 7) === mesPagamento && String(v.unidade || '').toUpperCase() === String(unidadePagamento).toUpperCase() && (!passaSetor || passaSetor(v))).length
        : 0;

    // Monta a tabela de comissões de uma lista de vendas conferidas. É chamada para a unidade inteira (quadro do
    // pagamento, que NUNCA obedece ao filtro de setor) e, com um setor escolhido, de novo só com as vendas dele (tabela).
    const pessoaDaVenda = criarPessoaDaVenda(colaboradores);
    const montarComissoes = (listaVendas) => {
    let comissaoTotalGeral = 0;
    const relatorioVendedores = {};

    listaVendas.forEach(venda => {
        const valorComissao = Number(venda.valor) || 0;
        if (valorComissao <= 0) return; 

        comissaoTotalGeral += valorComissao;

        // Agrupa pela PESSOA da Equipe (pessoaDaVenda.js, 10/12/2026): pelo CPF da venda e, se o CPF não é de
        // ninguém (ex.: CPF corrigido na Equipe depois), pelo nome exato. A mesma pessoa vira UMA linha mesmo com
        // vendas com CPF antigo, sem CPF ou com o nome escrito de dois jeitos. O total geral não muda.
        const pessoa = pessoaDaVenda(venda);
        const cpfVenda = String(venda.vendedor_cpf || '').replace(/\D/g, '');
        const chave = pessoa && pessoa !== AMBIGUO ? `pessoa:${pessoa.id}`
            : pessoa === AMBIGUO ? `ambiguo:${normalizarNome(venda.vendedor)}`
            : cpfVenda.length === 11 ? `cpf:${cpfVenda}` : venda.vendedor;
        if (!relatorioVendedores[chave]) {
            relatorioVendedores[chave] = { chave, vendedor: venda.vendedor, cpfVenda: cpfVenda.length === 11 ? cpfVenda : '', pessoa, totalComissao: 0, itens: {}, detalhe: {} };
        }

        relatorioVendedores[chave].totalComissao += valorComissao;
        (relatorioVendedores[chave].unidades ||= new Set()).add(String(venda.unidade || '').toUpperCase());
        const qty = parseInt(venda.quantidade) || 1;
        relatorioVendedores[chave].itens[venda.produto] = (relatorioVendedores[chave].itens[venda.produto] || 0) + qty;
        // Para o recibo: comissão somada de cada item (valor unitário = total ÷ quantidade)
        const det = (relatorioVendedores[chave].detalhe[venda.produto] ||= { qtd: 0, total: 0 });
        det.qtd += qty; det.total += valorComissao;
    });

    // Conta bancária de quem vendeu (11/11/2026, decisão do dono): SÓ a pessoa certa da Equipe (CPF ou nome EXATO,
    // nunca nome parecido). Empate de homônimos com CPFs diferentes = "conferir cadastro" (não chuta a conta).
    // Só muda os dados bancários mostrados: os totais de comissão continuam iguais.
    const dadosTabelaComissoes = Object.values(relatorioVendedores).map(r => {
        const { unidades, pessoa: p, ...resto } = r;
        const pessoa = p && p !== AMBIGUO ? p : null;
        return {
            ...resto,
            vendedor: pessoa?.nome || r.vendedor,
            unidadeRecibo: unidades ? [...unidades][0] : '',
            totalItens: Object.values(r.itens).reduce((acc, q) => acc + q, 0),
            cpf: pessoa?.cpf || (p === AMBIGUO ? '' : r.cpfVenda),
            tipo_conta: pessoa?.tipo_conta || '',
            conta_inter: pessoa?.conta_inter || '',
            // Para a Central do Colaborador e o aviso "conferir cadastro"
            colaborador: pessoa || { nome: r.vendedor, unidade: unidades ? [...unidades][0] : '' },
            situacaoCadastro: ehCompraNoSite(r.vendedor) ? 'site' : p === AMBIGUO ? 'ambiguo' : pessoa ? 'ok' : 'sem_cadastro',
        };
    }).sort((a, b) => b.totalComissao - a.totalComissao);

    return { total: comissaoTotalGeral, linhas: dadosTabelaComissoes };
    };

    // Unidade inteira: é o que o quadro "Pagamento das comissões" mostra e aprova (não muda com o setor)
    const comissoesDaUnidade = montarComissoes(vendasComissionadas);
    // Tabela de comissões: com um setor escolhido, só as vendas das pessoas dele
    const vendasDoSetor = passaSetor ? vendasComissionadas.filter(passaSetor) : vendasComissionadas;
    const comissoesDoSetor = passaSetor ? montarComissoes(vendasDoSetor) : comissoesDaUnidade;

    // PAGAMENTO POR SETOR (16/11/2026, decisão do dono): o quadro do pagamento segue o filtro de setor.
    // "Todos" = unidade inteira (ou o que falta, se algum setor já foi aprovado); um setor = só ele, os outros ficam em aberto.
    const setorEscolhido = setorAtivo === TODOS_SETORES ? null : (opcoesSetor.find(s => s.chave === setorAtivo) || null);
    const temLugarDoPagamento = !!(unidadePagamento && mesPagamento);
    const pagamentoDaUnidade = temLugarDoPagamento ? pagamentoDe(unidadePagamento, mesPagamento, pagamentos.ativos) : null;
    const pagamentosPorSetor = temLugarDoPagamento ? pagamentosDeSetor(unidadePagamento, mesPagamento, pagamentos.ativos) : [];
    const idsJaPagos = temLugarDoPagamento ? idsPagosPorSetor(unidadePagamento, mesPagamento, pagamentos.ativos) : new Set();
    const pagamentoDoPainel = pagamentoDaUnidade || (setorEscolhido ? (pagamentosPorSetor.find(p => p.setor === setorEscolhido.chave) || null) : null);
    // O que entra na aprovação agora: as vendas mostradas que ainda não foram pagas num setor
    const vendasParaAprovar = idsJaPagos.size ? vendasDoSetor.filter(v => !idsJaPagos.has(String(v.id))) : vendasDoSetor;
    const comissoesParaAprovar = idsJaPagos.size ? montarComissoes(vendasParaAprovar) : comissoesDoSetor;
    // Linha "Por setor" do quadro: total conferido de cada setor e se já foi pago
    const resumoSetores = temLugarDoPagamento ? (() => {
        const totais = new Map();
        vendasComissionadas.forEach(v => {
            const valor = Number(v.valor) || 0;
            if (valor <= 0) return;
            const chave = setorDaVenda(v).chave;
            totais.set(chave, (totais.get(chave) || 0) + valor);
        });
        return opcoesSetor
            .map(s => ({ ...s, total: totais.get(s.chave) || 0, pagamento: pagamentoDaUnidade || pagamentosPorSetor.find(p => p.setor === s.chave) || null }))
            .filter(s => s.total > 0 || (s.pagamento && ehPagamentoDeSetor(s.pagamento)));
    })() : [];

    const relatorioAuditoria = {};
    let totalAuditoriaRegistrados = 0;
    let totalAuditoriaConferidos = 0;
    let totalAuditoriaPendentes = 0;
    let totalAuditoriaValorPendente = 0;
    let totalAuditoriaAtrasadas = 0;
    let totalAuditoriaValorAtrasado = 0;

    vendasDataAvancada.forEach(v => {
        const unid = v.unidade || 'MATRIZ';
        if (!passaUnidadeFiltro(unid)) return;

        if (!temVisaoGlobal && unid !== usuarioLogado?.unidade) return;
        if (!relatorioAuditoria[unid]) relatorioAuditoria[unid] = { unidade: unid, registrados: 0, conferidos: 0, pendentes: 0, valorPendente: 0, atrasadas: 0, valorAtrasado: 0, maisAntiga: null, ultimaEm: null, ultimaPor: null, conferidasNoPeriodo: 0 };
        const linha = relatorioAuditoria[unid];

        linha.registrados++;
        totalAuditoriaRegistrados++;

        if (v.conferiu) {
            linha.conferidos++;
            totalAuditoriaConferidos++;
        } else {
            linha.pendentes++;
            linha.valorPendente += Number(v.valor) || 0;
            totalAuditoriaPendentes++;
            totalAuditoriaValorPendente += Number(v.valor) || 0;
            // Mais antiga sem conferir e atrasadas (passou do prazo de conferência)
            if (!linha.maisAntiga || v.data < linha.maisAntiga) linha.maisAntiga = v.data;
            if (vendaAtrasada(v)) {
                linha.atrasadas++;
                linha.valorAtrasado += Number(v.valor) || 0;
                totalAuditoriaAtrasadas++;
                totalAuditoriaValorAtrasado += Number(v.valor) || 0;
            }
        }
    });

    // Última conferência de cada unidade (qualquer data carregada, últimos 90 dias), para ver se alguém está deixando acumular,
    // e quantas conferências foram FEITAS dentro do período (pela data em que a pessoa conferiu)
    const inicioMs = periodo.faixa.inicio ? periodo.faixa.inicio.getTime() : null;
    const fimMs = periodo.faixa.fim ? periodo.faixa.fim.getTime() : null;
    vendas.forEach(v => {
        const linha = relatorioAuditoria[v.unidade || 'MATRIZ'];
        if (!linha || !v.conferiu || !v.conferido_em) return;
        if (!linha.ultimaEm || v.conferido_em > linha.ultimaEm) { linha.ultimaEm = v.conferido_em; linha.ultimaPor = v.conferido_por; }
        const ms = new Date(v.conferido_em).getTime();
        if ((inicioMs === null || ms >= inicioMs) && (fimMs === null || ms < fimMs)) linha.conferidasNoPeriodo++;
    });
    // Mais atrasadas primeiro (é quem precisa ser cobrado), depois mais pendências
    const dadosTabelaAuditoria = Object.values(relatorioAuditoria).sort((a, b) => b.atrasadas - a.atrasadas || b.pendentes - a.pendentes || b.valorPendente - a.valorPendente);
    const totaisAuditoria = { registrados: totalAuditoriaRegistrados, conferidos: totalAuditoriaConferidos, pendentes: totalAuditoriaPendentes, valorPendente: totalAuditoriaValorPendente, atrasadas: totalAuditoriaAtrasadas, valorAtrasado: totalAuditoriaValorAtrasado };

    const abrirConferenciaDaUnidade = (unidade) => {
        if (temVisaoGlobal) setUnidadesOcultas(unidadesOpcoes.filter(u => u !== unidade));
        setSetoresOcultos([]); // vindo da Auditoria: mostrar todas as pendentes da unidade
        setSubAba('conferencia');
    };

    // Visão Geral: mês de referência = último mês do período escolhido (sem fim, ou no futuro = mês de hoje)
    const chaveMesReferencia = (() => {
        const hoje = new Date();
        const ultimoDia = periodo.faixa.fim ? new Date(periodo.faixa.fim.getFullYear(), periodo.faixa.fim.getMonth(), periodo.faixa.fim.getDate() - 1) : hoje;
        const d = ultimoDia > hoje ? hoje : ultimoDia;
        return `${d.getFullYear()}-${d.getMonth()}`;
    })();
    const mesReferencia = useMemo(() => {
        const [a, m] = chaveMesReferencia.split('-').map(Number);
        return new Date(a, m, 1);
    }, [chaveMesReferencia]);
    const unidadesPermitidas = useMemo(() => [...new Set(vendas.map(v => v.unidade || 'MATRIZ'))], [vendas]);

    return (
        <div className="space-y-6 animate-[fadeIn_0.4s_ease-out] max-w-[1400px] mx-auto pb-10">

            {/* ABAS + FILTROS (versão compacta, mesmo padrão do Dashboard e do Histórico) */}
            <div className="bg-white rounded-[20px] border border-slate-200 shadow-sm p-4 md:p-5 relative z-20 flex flex-wrap items-center justify-between gap-3 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex bg-slate-100 p-1 rounded-xl overflow-x-auto custom-scrollbar gap-1 max-w-full dark:bg-slate-800" role="tablist" aria-label={tx("Seções")}>
                    {[
                        ['conferencia', 'Conferência', ClipboardCheck],
                        ['comissoes', 'Comissões', Users],
                        ['geral', 'Visão Geral', PieChart],
                        ['auditoria', 'Auditoria', ShieldAlert],
                    ].filter(([id]) => abaLiberada[id]).map(([id, rotulo, Icone]) => {
                        const ativa = abaMostrada === id;
                        return (
                            <button key={id} type="button" role="tab" aria-selected={ativa} onClick={() => setSubAba(id)}
                                className={`h-9 max-md:h-10 shrink-0 px-3.5 rounded-lg text-[12px] whitespace-nowrap flex items-center gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${ativa ? 'bg-white shadow-sm text-blue-700 font-extrabold dark:bg-slate-900 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 font-bold dark:text-slate-400 dark:hover:text-white'}`}>
                                <Icone className="w-4 h-4" /> {tx(rotulo)}
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>div.relative]:flex-1 max-md:[&>div.relative]:min-w-[140px] max-md:[&_select]:w-full">
                    {/* O texto "período · unidade · setor" saiu (decisão do dono, 16/11/2026): os próprios filtros já mostram
                        a escolha e, sem ele, abas e filtros cabem numa linha só. Quem não troca de unidade vê só o nome dela. */}
                    {!temVisaoGlobal && usuarioLogado?.unidade && (
                        <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">{usuarioLogado.unidade}</span>
                    )}
                    {/* Filtro de setor no topo: Comissões e Visão Geral (na Conferência ele fica antes do Vendedor) */}
                    {(abaMostrada === 'comissoes' || abaMostrada === 'geral') && (
                        <FiltroMultiplo rotulo={tx("Setores")} icone={Briefcase} options={chavesSetor} rotuloDe={rotuloSetor} ocultos={setoresOcultos} setOcultos={setSetoresOcultos} classeCaixa="min-w-[170px]"
                            dica={tx("O setor é o do cadastro da Equipe de quem vendeu. Marcando alguns, aparecem só as vendas das pessoas deles.")} />
                    )}
                    {temVisaoGlobal && (
                        <FiltroMultiplo rotulo={tx("Unidades")} icone={Building2} options={unidadesOpcoes} ocultos={unidadesOcultas} setOcultos={setUnidadesOcultas} sempreBusca alinhar="right" classeCaixa="min-w-[190px]" />
                    )}
                    {temFiltroAtivo && (
                        <button type="button" onClick={limparFiltros} className="h-10 px-3 rounded-xl text-[12px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 transition-colors dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800">
                            <RefreshCw className="w-3.5 h-3.5" />{' '}{tx("Limpar filtros")}
                        </button>
                    )}
                    <SeletorPeriodo {...periodo.propsSeletor} />
                </div>
            </div>

            {/* Pagamento das comissões (11/11/2026): substituiu a etiqueta "Pagamento Aprovado" que aparecia SEMPRE */}
            {abaMostrada === 'comissoes' && (
                <PainelPagamento
                    unidade={unidadePagamento}
                    mes={mesPagamento}
                    pagamento={pagamentoDoPainel}
                    semTabela={pagamentos.semTabela}
                    pendentes={pendentesPagamento}
                    setor={setorEscolhido}
                    totalComissao={comissoesDoSetor.total}
                    totalAprovar={comissoesParaAprovar.total}
                    qtdVendasAprovar={vendasParaAprovar.length}
                    pessoas={comissoesParaAprovar.linhas}
                    resumoSetores={resumoSetores}
                    onEscolherSetor={escolherSetor}
                    variosSetores={variosSetores}
                    podeAprovar={podeAprovarPagamento}
                    podeReabrir={papelReal === 'ADMIN'}
                    onAprovar={pagamentos.aprovar}
                    onReabrir={pagamentos.reabrir}
                />
            )}

            {abaMostrada === 'conferencia' && (
                <ProvedorAcoesTecace catalogo={catalogoGeral} podeEditar={podeCorrigirTecace}>
                <ConferenciaTab 
                    vendasParaConferencia={vendasParaConferencia} 
                    catalogoCompleto={catalogoGeral} // <- Aqui o Catálogo carrega no pop-up!
                    temVisaoGlobal={temVisaoGlobal} 
                    colunasVisiveis={colunasVisiveis}
                    usuarioLogado={usuarioLogado}
                    marcarTodosConferidos={marcarTodosConferidos} 
                    toggleConferido={toggleConferido} 
                    handleObsLocalChange={handleObsLocalChange} 
                    handleObsSaveDb={handleObsSaveDb}
                    onSalvarEdicao={handleSalvarEdicaoVenda}
                    onExcluirVenda={handleExcluirVenda}
                    estaTravada={vendaEstaTravada}
                    setoresOcultos={setoresOcultos}
                    setSetoresOcultos={setSetoresOcultos}
                    opcoesSetor={opcoesSetor}
                    onAbrirTecace={() => setJanelaTecace(true)}
                    etiquetasTecace={etiquetasTecace}
                    onConferirConfirmadas={conferirAsConfirmadas}
                />
                </ProvedorAcoesTecace>
            )}
            {motivoTecace && (
                <JanelaMotivoTecace
                    venda={motivoTecace.venda}
                    info={motivoTecace.info}
                    onFechar={() => setMotivoTecace(null)}
                    onConfirmar={async (motivo) => {
                        const ok = await conferirComEtiqueta([motivoTecace.venda], motivoTecace.info.estado, motivo);
                        if (ok) setMotivoTecace(null);
                    }}
                />
            )}
            {janelaTecace && (
                <JanelaConferenciaTecace
                    onFechar={() => setJanelaTecace(false)}
                    vendas={vendasVisiveis}
                    catalogo={catalogoGeral}
                    unidadeInicial={temVisaoGlobal ? (unidadeUnica || '') : usuarioLogado?.unidade}
                    onConferir={conferirPeloTecace}
                    onSalvarEdicao={handleSalvarEdicaoVenda}
                    onExcluirVenda={handleExcluirVenda}
                    estaTravada={vendaEstaTravada}
                />
            )}
            {abaMostrada === 'comissoes' && <ComissoesTab dadosTabelaComissoes={comissoesDoSetor.linhas} colaboradores={colaboradores} rotuloPeriodo={periodoExato(inicioIso, fimIso)} />}
            {abaMostrada === 'auditoria' && <AuditoriaTab dadosTabelaAuditoria={dadosTabelaAuditoria} totais={totaisAuditoria} rotuloPeriodo={periodo.rotulo} inicioIso={inicioIso} fimIso={fimIso} colaboradores={colaboradores} onAbrirUnidade={abrirConferenciaDaUnidade} />}
            {abaMostrada === 'geral' && <VisaoGeralTab vendas={vendas} unidadesPermitidas={unidadesPermitidas} passaUnidade={temVisaoGlobal && filtrandoUnidade ? passaUnidadeFiltro : null} mesReferencia={mesReferencia} temVisaoGlobal={temVisaoGlobal} unidadeUsuario={usuarioLogado?.unidade} passaSetor={passaSetor} />}
        </div>
    );
};

export default FechamentoCaixa;