import React, { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { ArrowLeft, User, Bookmark, ShoppingBag, Dumbbell, MessageCircle, Clock, Loader2, UserPlus, ShoppingCart } from 'lucide-react';
import CabecalhoFicha from './CabecalhoFicha.jsx';
import ResumoCardsFicha from './ResumoCardsFicha.jsx';
import TabDados from './TabDados.jsx';
import TabPlanos from './TabPlanos.jsx';
import TabProdutos from './TabProdutos.jsx';
import TabAvaliacoes from './TabAvaliacoes.jsx';
import TabContatosCrm from './TabContatosCrm.jsx';
import TabLinhaTempo from './TabLinhaTempo.jsx';
import { limparApenasDigitos } from '../utils.js';
import { carregarContatosDoAluno, TIPOS_CONTATO, ehSemWhatsApp } from '../../CrmVisitantes/contatosFeitos.js';
import { excluirAvaliacaoComMotivo } from '../../AvaliacaoFisica/lixeira.js';
import { consultaSeguraOuDireta } from '../../../components/consultaSegura.js';
import { tx } from '../../../i18n/traduzir.js';
import { podeVer, podeFazer } from '../../../permissoes/catalogoPermissoes.js';
import { chaveDocumento } from '../../../components/documento.js';
import { usePagamentosTecaceDoAluno } from './usePagamentosTecaceDoAluno.js';
import JanelaEditarVendaFicha from './JanelaEditarVendaFicha.jsx';
import { useEtiquetasTecaceDaFicha } from './useEtiquetasTecaceDaFicha.js';
import { useMotivosTecace } from '../../HistoricoVendas/tecace/useMotivosTecace.js';
import { ProvedorAcoesTecace } from '../../HistoricoVendas/tecace/ContextoAcoesTecace.jsx';
import { ehAlertaTecace, ehConfirmadaTecace } from '../../HistoricoVendas/tecace/conferenciaTecace.js';
import { conferirVendasComTecace, AVISO_SEM_SQL_TECACE } from '../../FechamentoCaixa/tecace/conferirComTecace.js';
import JanelaMotivoTecace from '../../FechamentoCaixa/tecace/JanelaMotivoTecace.jsx';
import { podeMexerNaUnidade } from './vendaNaFicha.js';
import { pedirMotivoExclusao, excluirVendaComMotivo } from '../../HistoricoVendas/utils.js';
import { vendaTravada, mensagemDaTrava } from '../../FechamentoCaixa/regrasPagamento.js';
import { avisar } from '../../../components/avisar.js';

// Abas da ficha pelas permissões (Configurações → Permissões, 06/11/2026; padrão = como era). Dados é a principal.
const CODIGO_ABA_FICHA = { planos: '602', produtos: '603', avaliacoes: '604', crm: '605', timeline: '606' };

// semAcoesVenda: o pop-up do CRM é só consulta (regra 10), sem Editar/Apagar venda
const FichaAluno = ({ aluno, onVoltar, rotuloVoltar = tx('Voltar para Lista'), onEditar, onVender, onAvaliar, usuarioLogado, semAcoesVenda = false }) => {
    const [abaAtiva, setAbaAtiva] = useState('dados');
    const [loadingDados, setLoadingDados] = useState(true);
    const [dadosFicha, setDadosFicha] = useState({
        planos: [], produtos: [], avaliacoes: [], crm: [], timeline: []
    });
    // Textos das perguntas do questionário (tabela avaliacao_perguntas), por id
    const [perguntasAvaliacao, setPerguntasAvaliacao] = useState({});
    
    const roleReal = String(usuarioLogado?.role || '').toUpperCase().trim();
    const temVisaoGlobal = roleReal === 'ADMIN' || roleReal === 'MENTOR';
    // Excluir avaliação pela ficha: permissão 610 (padrão: gestão; a Recepção só visualiza)
    const podeGerenciarAvaliacoes = podeFazer(usuarioLogado, '610');

    // Editar/apagar venda pela ficha (10/12/2026, decisão do dono 3-A): as mesmas permissões do Histórico
    // (204 editar, 205 apagar), só nas unidades da pessoa (função seg_minhas_unidades do banco; null = todas).
    const podeEditarVenda = !semAcoesVenda && podeFazer(usuarioLogado, '204');
    const podeExcluirVenda = !semAcoesVenda && podeFazer(usuarioLogado, '205');
    // "Verificar" = conferir no Fechamento (decisões do dono 2-B e 3-A, 10/12/2026): permissão 405 (Líder, Mentor e Admin;
    // a Recepção nunca), só nas unidades da pessoa
    const podeConferirVenda = !semAcoesVenda && podeFazer(usuarioLogado, '405');
    const comAcoesVenda = podeEditarVenda || podeExcluirVenda || podeConferirVenda;
    const [motivoTecace, setMotivoTecace] = useState(null); // { venda, info }
    const [minhasUnidades, setMinhasUnidades] = useState(undefined);
    const [catalogo, setCatalogo] = useState([]);
    const [pagamentosComissao, setPagamentosComissao] = useState([]);
    const [vendaEditando, setVendaEditando] = useState(null);
    const estadoTecace = usePagamentosTecaceDoAluno(aluno?.cpf);

    useEffect(() => {
        if (!comAcoesVenda) return undefined;
        let vivo = true;
        supabase.rpc('seg_minhas_unidades').then(({ data, error }) => {
            if (!vivo) return;
            if (error) {
                // Sem a função: Admin todas; os outros só a unidade do login
                console.warn('seg_minhas_unidades indisponível na ficha:', error.message || error);
                setMinhasUnidades(roleReal === 'ADMIN' ? null : (usuarioLogado?.unidade ? [usuarioLogado.unidade] : []));
                return;
            }
            setMinhasUnidades(data ?? null);
        });
        return () => { vivo = false; };
    }, [comAcoesVenda, roleReal, usuarioLogado?.unidade]);

    // Sobe quando chega venda/avaliação nova deste aluno ou quando a aba do navegador volta ao foco:
    // a ficha busca tudo de novo, sem precisar sair e entrar
    const [versaoDados, setVersaoDados] = useState(0);
    const alunoJaCarregado = useRef(null);

    useEffect(() => {
        if (!aluno?.id) return undefined;
        const cpfLimpo = chaveDocumento(aluno.cpf);
        let timer = null;
        const atualizar = () => {
            clearTimeout(timer);
            timer = setTimeout(() => setVersaoDados(v => v + 1), 800);
        };
        let canal = supabase.channel(`ficha_aluno_${aluno.id}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'avaliacoes_realizadas', filter: `aluno_id=eq.${aluno.id}` }, atualizar);
        if (cpfLimpo) canal = canal.on('postgres_changes', { event: '*', schema: 'public', table: 'vendas', filter: `cpf=eq.${cpfLimpo}` }, atualizar);
        canal.subscribe();
        window.addEventListener('focus', atualizar);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('focus', atualizar);
            supabase.removeChannel(canal);
        };
    }, [aluno?.id, aluno?.cpf]);

    useEffect(() => {
        const buscarTudo = async () => {
            // Atualização do mesmo aluno é silenciosa (sem a tela de "Sincronizando...")
            const silencioso = alunoJaCarregado.current === aluno.id;
            if (!silencioso) setLoadingDados(true);
            try {
                const cpfLimpo = chaveDocumento(aluno.cpf); // CPF só números; documento de fora com a sigla (10/12/2026)
                const telLimpo = limparApenasDigitos(aluno.telefone);

                const queries = [];
                queries.push(supabase.from('catalogo').select('*'));
                // Compras e avaliações do aluno em TODAS as unidades, pelas consultas seguras "vendas_do_aluno" e
                // "avaliacoes_do_aluno" (as tabelas são protegidas por unidade). Sem elas, cai na busca direta.
                queries.push(cpfLimpo ? consultaSeguraOuDireta(
                    'vendas_do_aluno', { p_cpf: cpfLimpo, p_cpf_formatado: aluno.cpf || null },
                    () => supabase.from('vendas').select('*').or(`cpf.eq.${cpfLimpo},cpf.eq.${aluno.cpf}`).order('data', { ascending: false }).order('created_at', { ascending: false })
                ) : { data: [] });
                queries.push(aluno.id ? consultaSeguraOuDireta(
                    'avaliacoes_do_aluno', { p_aluno_id: String(aluno.id) },
                    () => supabase.from('avaliacoes_realizadas').select('*').eq('aluno_id', aluno.id).order('created_at', { ascending: false })
                ) : { data: [] });
                
                let queryOrCrm = [];
                const tel8 = telLimpo ? (telLimpo.length > 8 ? telLimpo.slice(-8) : telLimpo) : '';
                if (cpfLimpo) queryOrCrm.push(`cpf.eq.${cpfLimpo}`, `cpf.eq.${aluno.cpf}`);
                if (tel8) queryOrCrm.push(`telefone.ilike.%${tel8}%`);
                // Contatos do CRM do aluno em TODAS as unidades, pela consulta segura "crm_contatos_do_aluno"
                // (a tabela leads é protegida por unidade). Se ela não existir, cai na busca direta abaixo.
                queries.push(queryOrCrm.length > 0 ? supabase.rpc('crm_contatos_do_aluno', { p_cpf: cpfLimpo || null, p_tel8: tel8 || null }) : { data: null });
                // Todas as perguntas, inclusive as desativadas, para as avaliações antigas continuarem com o texto
                queries.push(supabase.from('avaliacao_perguntas').select('id, pergunta, ordem, descricao'));

                const [resCat, resVendas, resAval, resCrm, resPerguntas] = await Promise.all(queries);

                let leadsAll = [];
                let historicoBruto = null; // null = a consulta segura não respondeu: busca o histórico direto
                if (resCrm?.data && !resCrm.error) {
                    leadsAll = resCrm.data.leads || [];
                    historicoBruto = resCrm.data.historico || [];
                } else if (queryOrCrm.length > 0) {
                    if (resCrm?.error) console.warn('Consulta segura crm_contatos_do_aluno indisponível; usando a busca direta:', resCrm.error.message || resCrm.error);
                    const { data: leadsDiretos } = await supabase.from('leads').select('*').or(queryOrCrm.join(',')).order('created_at', { ascending: false });
                    leadsAll = leadsDiretos || [];
                }

                const mapaPerguntas = {};
                (resPerguntas?.data || []).forEach(p => {
                    if (p?.id) mapaPerguntas[p.id] = { pergunta: p.pergunta, ordem: p.ordem, descricao: p.descricao };
                });
                setPerguntasAvaliacao(mapaPerguntas);

                setCatalogo(resCat.data || []);
                const mapCat = new Map();
                (resCat.data || []).forEach(c => mapCat.set(c.nome.toUpperCase().trim(), c.tipo.toLowerCase()));

                const vendasAll = resVendas.data || [];
                const avaliacoesAll = resAval.data || [];

                const planos = vendasAll.filter(v => {
                    const tipo = mapCat.get((v.produto || '').toUpperCase().trim()) || 'plano';
                    return tipo === 'plano' && (v.produto || '').toUpperCase().indexOf('DIARIA') === -1;
                });
                
                const produtos = vendasAll.filter(v => {
                    const nomeStr = (v.produto || '').toUpperCase().trim();
                    const tipo = mapCat.get(nomeStr) || 'produto';
                    return tipo !== 'plano' || nomeStr.indexOf('DIARIA') !== -1 || nomeStr.indexOf('AVALIACAO') !== -1 || nomeStr.indexOf('TAXA') !== -1;
                });

                let historicoCrm = [];
                if (leadsAll.length > 0) {
                    let hist = historicoBruto;
                    if (hist === null) {
                        const leadIds = leadsAll.map(l => l.id);
                        // A data do histórico do CRM fica em "data_registro" (ordenar por created_at dava erro 400).
                        // O lead_id é texto nessa tabela.
                        const { data, error: erroHist } = await supabase.from('historico_leads').select('*')
                            .in('lead_id', leadIds.map(String)).order('data_registro', { ascending: false });
                        if (erroHist) console.error('Erro ao buscar contatos do CRM do aluno:', erroHist);
                        hist = data;
                    }
                    // A aba Contatos e o cartão "Último Contato CRM" usam created_at / descricao / autor
                    historicoCrm = (hist || []).map(h => ({
                        ...h,
                        created_at: h.created_at || h.data_registro,
                        descricao: h.descricao || h.observacao,
                        autor: h.autor || h.consultor,
                        // Contato do funil feito SEM WhatsApp: em vermelho, para o Líder conferir
                        alerta: /SEM WhatsApp/.test(String(h.observacao || ''))
                    }));
                }

                if (historicoCrm.length === 0 && leadsAll.length > 0) {
                    historicoCrm = leadsAll.map(l => ({
                        id: `lead_${l.id}`,
                        created_at: l.created_at || l.data,
                        tipo_acao: l.status || l.fase || 'CONTATO',
                        descricao: l.observacao || 'Lead inserido no funil.',
                        autor: l.vendedor || l.consultor || 'Sistema'
                    }));
                }

                const timeline = [];
                timeline.push({ id: `cad_${aluno.id}`, data_real: new Date(aluno.created_at), tipo: 'CADASTRO', titulo: tx("Cadastro Realizado"), descricao: `Aluno cadastrado no sistema (${aluno.unidade || 'Sem Vínculo'}).`, icone: UserPlus, corBg: 'bg-blue-500' });
                vendasAll.forEach(v => timeline.push({ id: `venda_${v.id}`, data_real: new Date(v.data || v.created_at), tipo: 'VENDA', titulo: `Compra: ${v.produto}`, descricao: `Por ${v.vendedor || 'Sistema'} na unidade ${v.unidade}.`, icone: ShoppingCart, corBg: 'bg-blue-500' }));
                avaliacoesAll.forEach(av => timeline.push({ id: `aval_${av.id}`, data_real: new Date(av.data || av.created_at), tipo: 'AVALIACAO', titulo: tx("Avaliação Física"), descricao: `Avaliador: ${av.professor || 'N/I'}. Peso: ${av.peso}kg | Gordura: ${av.pgc}%`, icone: Dumbbell, corBg: 'bg-emerald-500' }));
                leadsAll.forEach(l => timeline.push({ id: `crm_lead_${l.id}`, data_real: new Date(l.created_at || l.data), tipo: 'CRM', titulo: `Funil CRM: ${l.status || l.fase || 'CONTATO'}`, descricao: `Consultor: ${l.vendedor || l.consultor || 'N/I'}.${l.status === 'Perdido' && l.motivo_perda ? ` Motivo da perda: ${l.motivo_perda}.` : ''}`, icone: MessageCircle, corBg: 'bg-amber-500' }));
                // Contatos do CRM marcados no pop-up "Contatos de hoje" e na Migração (aniversário, 24h, 48h, migração).
                // Feito SEM WhatsApp aparece em vermelho, com a justificativa (para o Líder conferir).
                const contatosFeitos = await carregarContatosDoAluno(aluno.id, leadsAll.map(l => String(l.id)));

                // Os mesmos contatos entram na aba "Contatos" e no cartão "Último Contato CRM".
                // Os de visitante 24h/48h feitos por WhatsApp já estão no histórico do funil: não repete.
                const contatosNaAba = contatosFeitos
                    .filter(c => !(c.lead_id && c.canal === 'WHATSAPP'))
                    .map(c => ({
                        id: `contato_${c.id}`,
                        created_at: c.criado_em,
                        tipo_acao: `${TIPOS_CONTATO[c.tipo] || c.tipo} · ${c.canal === 'WHATSAPP' ? 'WhatsApp' : c.canal === 'LIGACAO' ? 'ligação' : 'sem WhatsApp'}`,
                        descricao: (c.canal === 'WHATSAPP'
                            ? `Mensagem de ${String(TIPOS_CONTATO[c.tipo] || c.tipo).toLowerCase()} enviada pelo WhatsApp.`
                            : c.canal === 'LIGACAO'
                                ? `Ligação de ${String(TIPOS_CONTATO[c.tipo] || c.tipo).toLowerCase()} (MicroSIP).`
                                : `Marcado como feito SEM WhatsApp. Justificativa: ${c.justificativa || 'não informada'}.`)
                            + (c.observacao ? ` (${c.observacao})` : ''),
                        autor: c.consultor,
                        alerta: ehSemWhatsApp(c.canal)
                    }));
                historicoCrm = [...historicoCrm, ...contatosNaAba]
                    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

                contatosFeitos.forEach(c => {
                    const viaWhatsApp = c.canal === 'WHATSAPP';
                    const viaLigacao = c.canal === 'LIGACAO';
                    timeline.push({
                        id: `contato_${c.id}`,
                        data_real: new Date(c.criado_em),
                        tipo: 'CRM',
                        titulo: `Contato ${TIPOS_CONTATO[c.tipo] || c.tipo}${viaWhatsApp ? ' via WhatsApp' : viaLigacao ? ' por ligação' : ' SEM WhatsApp'}`,
                        descricao: `Por ${c.consultor || 'N/I'} (${c.unidade || '—'}).${viaWhatsApp || viaLigacao ? '' : ` Justificativa: ${c.justificativa || 'não informada'}.`}${c.observacao ? ` ${c.observacao}.` : ''}`,
                        icone: MessageCircle,
                        corBg: viaWhatsApp ? 'bg-emerald-500' : viaLigacao ? 'bg-blue-500' : 'bg-rose-500'
                    });
                });

                timeline.sort((a, b) => b.data_real - a.data_real);

                setDadosFicha({ planos, produtos, avaliacoes: avaliacoesAll, crm: historicoCrm, timeline });
                alunoJaCarregado.current = aluno.id;

            } catch (err) {
                console.error("Erro ao carregar Ficha 360:", err);
            } finally {
                setLoadingDados(false);
            }
        };

        if (aluno?.id) buscarTudo();
    }, [aluno.id, aluno.cpf, aluno.telefone, aluno.created_at, aluno.unidade, versaoDados]);

    // Meses com comissão já aprovada (cadeado "Pago"): só os meses das vendas deste aluno
    useEffect(() => {
        if (!comAcoesVenda) return undefined;
        const meses = [...new Set([...dadosFicha.planos, ...dadosFicha.produtos].map(v => String(v.data || '').slice(0, 7)).filter(Boolean))];
        if (meses.length === 0) { setPagamentosComissao([]); return undefined; }
        let vivo = true;
        supabase.from('comissoes_pagamentos').select('*').eq('ativo', true).in('mes', meses)
            .then(({ data, error }) => {
                if (!vivo) return;
                if (error) console.warn('Pagamentos de comissão (ficha):', error.message || error);
                setPagamentosComissao(data || []);
            });
        return () => { vivo = false; };
    }, [dadosFicha.planos, dadosFicha.produtos, comAcoesVenda]);

    const apagarVenda = async (venda) => {
        if (venda.conferiu && !window.confirm(tx("ATENÇÃO: esta venda já foi CONFERIDA no Fechamento{v1}.\n\nExcluir mesmo assim? Ela sai das comissões e do Fechamento.", { v1: venda.conferido_por ? ` por ${venda.conferido_por}` : '' }))) return;
        const motivo = pedirMotivoExclusao();
        if (!motivo) return;
        const error = await excluirVendaComMotivo(supabase, venda.id, motivo);
        if (error) {
            console.error('Erro ao excluir venda pela ficha:', error);
            avisar(tx("Não foi possível excluir a venda.\n\n{v1}", { v1: error.message || '' }), 'erro');
            return;
        }
        avisar(tx("Venda enviada para a Lixeira."), 'sucesso');
        setVersaoDados(v => v + 1);
    };

    // Etiquetas do Tecace pela regra única (a ficha diz o mesmo que o Histórico e o Fechamento)
    const vendasDaFicha = useMemo(() => {
        const vistas = new Set();
        return [...dadosFicha.planos, ...dadosFicha.produtos].filter(v => (vistas.has(v.id) ? false : vistas.add(v.id)));
    }, [dadosFicha.planos, dadosFicha.produtos]);
    const etiquetasBaseTecace = useEtiquetasTecaceDaFicha(vendasDaFicha, estadoTecace.pagamentos, catalogo);
    // Motivo de cada ⚠️ e aviso do vendedor (11/12/2026): o mesmo do Histórico e do Fechamento
    const etiquetasTecace = useMotivosTecace(vendasDaFicha, etiquetasBaseTecace);
    const tecaceDaFicha = useMemo(() => ({ ...estadoTecace, etiquetas: etiquetasTecace }), [estadoTecace, etiquetasTecace]);

    const gravarConferencia = async (venda, situacao, motivo) => {
        const r = await conferirVendasComTecace(supabase, [venda], { situacao, motivo, nome: usuarioLogado?.nome });
        if (!r.ok) {
            console.error('Erro ao conferir pela ficha:', r.erro);
            avisar(mensagemDaTrava(r.erro) || tx('Não foi possível conferir. Nada foi marcado.'), 'erro');
            return false;
        }
        avisar(r.faltaSql ? AVISO_SEM_SQL_TECACE() : tx('Venda conferida.'), r.faltaSql ? 'atencao' : 'sucesso');
        setVersaoDados(v => v + 1);
        return true;
    };
    // ⚠️ pede o motivo; ✓ e sem etiqueta confirmam e marcam (a mesma marca do Fechamento)
    const conferirVenda = async (venda) => {
        const info = etiquetasTecace[venda.id];
        if (ehAlertaTecace(info)) { setMotivoTecace({ venda, info }); return; }
        if (!window.confirm(tx('Marcar esta venda como CONFERIDA?\n\n{produto} · {aluno}\n\nÉ a mesma marca da Conferência do Fechamento.', { produto: venda.produto || '', aluno: venda.nome_aluno || venda.nome || '' }))) return;
        await gravarConferencia(venda, ehConfirmadaTecace(info) ? 'CONFIRMADA' : null);
    };

    const naMinhaUnidade = (v) => minhasUnidades !== undefined && podeMexerNaUnidade(v.unidade, minhasUnidades);
    const acoesVenda = comAcoesVenda ? {
        podeEditar: (v) => podeEditarVenda && naMinhaUnidade(v),
        podeApagar: (v) => podeExcluirVenda && naMinhaUnidade(v),
        podeConferir: (v) => podeConferirVenda && naMinhaUnidade(v),
        onConferir: podeConferirVenda ? conferirVenda : undefined,
        travada: (v) => naMinhaUnidade(v) && vendaTravada(v, pagamentosComissao),
        onEditar: podeEditarVenda ? (v) => setVendaEditando(v) : undefined,
        onApagar: podeExcluirVenda ? apagarVenda : undefined,
    } : null;

    // Botões do motivo do Tecace: quem pode editar a venda (204, unidade da pessoa, mês não pago)
    const podeCorrigirTecace = (v) => Boolean(acoesVenda?.onEditar && acoesVenda.podeEditar(v) && !acoesVenda.travada(v));

    const excluirAvaliacao = async (id) => {
        // Pede o motivo e manda para a lixeira (Avaliação Física → Lixeira; Admin/Mentor restauram)
        if (!(await excluirAvaliacaoComMotivo(id))) return;
        // Remove da aba Avaliações e também do Histórico, sem precisar recarregar
        setDadosFicha(prev => ({
            ...prev,
            avaliacoes: prev.avaliacoes.filter(a => a.id !== id),
            timeline: prev.timeline.filter(ev => ev.id !== `aval_${id}`)
        }));
    };

    const abasMenu = [
        { id: 'dados', label: tx("Dados"), icon: User },
        { id: 'planos', label: tx("Planos"), icon: Bookmark },
        { id: 'produtos', label: tx("Produtos"), icon: ShoppingBag },
        { id: 'avaliacoes', label: tx("Avaliações"), icon: Dumbbell },
        { id: 'crm', label: tx("Contatos"), icon: MessageCircle },
        { id: 'timeline', label: tx("Histórico"), icon: Clock }
    ].filter(aba => !CODIGO_ABA_FICHA[aba.id] || podeVer(usuarioLogado, CODIGO_ABA_FICHA[aba.id]));
    // Aba desligada pelo Admin: volta para Dados (a principal, sempre)
    const abaMostrada = abasMenu.some(a => a.id === abaAtiva) ? abaAtiva : 'dados';

    return (
        <div className="bg-[#F8FAFC] dark:bg-slate-900 rounded-[20px] p-2.5 md:p-6 flex flex-col min-h-[70vh] animate-[slideDown_0.2s_ease-out]">
            
            <div className="mb-3 md:mb-5 flex items-center">
                <button 
                    onClick={onVoltar} 
                    className="inline-flex items-center gap-1.5 h-10 md:h-auto px-4 md:py-2 bg-white border border-slate-200 rounded-lg text-[10px] font-bold uppercase tracking-wider text-slate-600 hover:bg-slate-50 transition-colors shadow-sm focus:outline-none dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> {rotuloVoltar}
                </button>
            </div>

            {/* Sem onVender/onAvaliar (ex.: pop-up do CRM) os botões Vender e Avaliação não aparecem */}
            <CabecalhoFicha aluno={aluno} onEditar={onEditar} onVender={onVender ? () => onVender(aluno) : undefined} onAvaliar={onAvaliar ? () => onAvaliar(aluno) : undefined} />

            <ResumoCardsFicha aluno={aluno} dadosFicha={dadosFicha} loading={loadingDados} />

            <div className="abas-rolaveis flex bg-white p-1.5 rounded-xl border border-slate-200/80 overflow-x-auto custom-scrollbar mb-3 md:mb-6 shadow-sm dark:bg-slate-900 dark:border-slate-800">
                {abasMenu.map(aba => {
                    const Icone = aba.icon;
                    const ativo = abaMostrada === aba.id;
                    return (
                        <button 
                            key={aba.id} 
                            onClick={() => setAbaAtiva(aba.id)} 
                            className={`flex-1 min-w-[100px] h-10 md:h-auto px-3 md:py-2.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 whitespace-nowrap outline-none ${
                                ativo 
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' 
                                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
                            }`}
                        >
                            <Icone className="w-3.5 h-3.5" strokeWidth={ativo ? 2.5 : 2} /> {tx(aba.label)}
                        </button>
                    )
                })}
            </div>

            <div className="flex-1">
                {loadingDados ? (
                    <div className="py-16 flex flex-col items-center justify-center">
                        <Loader2 className="w-8 h-8 text-blue-500 animate-spin mb-3" />
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{tx("Sincronizando...")}</p>
                    </div>
                ) : (
                    <>
                        {abaMostrada === 'dados' && <TabDados aluno={aluno} onEditar={onEditar} temVisaoGlobal={temVisaoGlobal} />}
                        <ProvedorAcoesTecace catalogo={catalogo} podeEditar={podeCorrigirTecace} onMudou={() => setVersaoDados(v => v + 1)}>
                        {abaMostrada === 'planos' && <TabPlanos planos={dadosFicha.planos} temVisaoGlobal={temVisaoGlobal} tecace={tecaceDaFicha} acoes={acoesVenda} />}
                        {abaMostrada === 'produtos' && <TabProdutos produtos={dadosFicha.produtos} temVisaoGlobal={temVisaoGlobal} tecace={tecaceDaFicha} acoes={acoesVenda} />}
                        </ProvedorAcoesTecace>
                        {abaMostrada === 'avaliacoes' && (
                            <TabAvaliacoes 
                                avaliacoes={dadosFicha.avaliacoes}
                                alunoNome={aluno.nome}
                                perguntasPorId={perguntasAvaliacao}
                                podeExcluir={podeGerenciarAvaliacoes}
                                onExcluir={excluirAvaliacao}
                            />
                        )}
                        {abaMostrada === 'crm' && <TabContatosCrm historico={dadosFicha.crm} />}
                        {abaMostrada === 'timeline' && <TabLinhaTempo eventos={dadosFicha.timeline} alunoNome={aluno.nome} />}
                    </>
                )}
            </div>

            {vendaEditando && (
                <JanelaEditarVendaFicha
                    venda={vendaEditando}
                    catalogo={catalogo}
                    onFechar={() => setVendaEditando(null)}
                    onSalvou={() => setVersaoDados(v => v + 1)}
                />
            )}
            {motivoTecace && (
                <JanelaMotivoTecace
                    venda={motivoTecace.venda}
                    info={motivoTecace.info}
                    onFechar={() => setMotivoTecace(null)}
                    onConfirmar={async (motivo) => {
                        if (await gravarConferencia(motivoTecace.venda, motivoTecace.info.estado, motivo)) setMotivoTecace(null);
                    }}
                />
            )}
        </div>
    );
};

export default FichaAluno;