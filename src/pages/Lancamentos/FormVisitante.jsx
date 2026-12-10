import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '../../supabaseClient.js';
import { getLocalDateISO } from './utils.js';
import { mascaraCPF, validarCPF, telefoneSem55 } from '../CadastroGeral/utilsAlunos.js';
import { buscarAlunosNaRede, buscarUnidadesDoAluno } from '../Alunos/utils.js';
import ModalAluno from '../../components/Modals/ModalAluno.jsx';
import EtiquetasUnidade from '../../components/EtiquetasUnidade.jsx';
import { UserPlus, Target, Send, Loader2, CheckCircle2, Briefcase, AlertTriangle, UserRoundPen, Search, RefreshCw, PhoneOff, User, Phone, ChevronDown, MessageCircle } from 'lucide-react';
import { montarMensagem, MENSAGENS_PADRAO } from '../CrmVisitantes/embaralhador.js';
import { carregarMensagensProntas, carregarNaoContatar, estaNaoContatar } from '../CrmVisitantes/contatosFeitos.js';
import { textoMensagemEnviada } from '../CrmVisitantes/utils.js';
import { tentarAbrirNoWhatsApp, abrirNoWhatsApp } from '../../components/whatsapp.js';
import { avisar } from '../../components/avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { telefoneUtilizavel } from '../CrmVisitantes/telefoneValido.js';
import { RodapeFixo } from './celular/camada.jsx';
import { chaveDocumento, documentoCompleto, ehDocumentoEstrangeiro, bandeiraDocumento, numeroDoDocumento } from '../../components/documento.js';

const apenasDigitos = (valor) => String(valor || '').replace(/\D/g, '');

// Só para exibir na lista de sugestões (nunca mostra o CPF inteiro)
const cpfParcial = (cpf) => {
    if (ehDocumentoEstrangeiro(cpf)) return `${bandeiraDocumento(cpf)} •••${numeroDoDocumento(cpf).slice(-3)}`; // documento de fora (10/12/2026)
    const n = apenasDigitos(cpf);
    if (n.length !== 11) return '';
    return `***.${n.slice(3, 6)}.${n.slice(6, 9)}-**`;
};

// Atalhos para o campo "Interesse principal"
const INTERESSES_RAPIDOS = ['MUSCULAÇÃO', 'EMAGRECIMENTO', 'HIPERTROFIA', 'AULAS COLETIVAS', 'QUALIDADE DE VIDA'];

const FormVisitante = ({ usuarioLogado, unidades, colaboradores, voltarHub }) => {
    const temVisaoGlobal = usuarioLogado?.role === 'ADMIN' || usuarioLogado?.role === 'MENTOR';

    const [leadForm, setLeadForm] = useState({
        unidade: temVisaoGlobal ? '' : (usuarioLogado?.unidade || ''), 
        interesse: '', 
        vendedor: '', 
        observacao: ''
    });

    // 🔥 IDENTIDADE BLINDADA DO VISITANTE
    // "cpfBusca" é o texto do campo: nome, matrícula ou CPF. Ao escolher alguém, passa a mostrar o CPF.
    const [cpfBusca, setCpfBusca] = useState('');
    const [cpfErro, setCpfErro] = useState(false);
    const [buscandoCpf, setBuscandoCpf] = useState(false);
    const [alunoEncontrado, setAlunoEncontrado] = useState(null); 
    const [statusCpf, setStatusCpf] = useState(null); 
    const [modalAlunoAberto, setModalAlunoAberto] = useState(false);
    const debounceRef = useRef(null);
    const cpfAtualRef = useRef('');          // descarta respostas de buscas antigas
    const envioTravadoRef = useRef(false);   // impede envio em dobro

    // 🔎 Sugestões por nome / matrícula
    const [sugestoes, setSugestoes] = useState([]);
    const [buscandoLista, setBuscandoLista] = useState(false);
    const [listaAberta, setListaAberta] = useState(false);
    const [indiceLista, setIndiceLista] = useState(0);
    const [erroLista, setErroLista] = useState(false);
    const listaDebounceRef = useRef(null);
    const listaAbortRef = useRef(null);
    const inputClienteRef = useRef(null);
    const campoClienteRef = useRef(null);

    // CADASTRO RÁPIDO (decisão do dono, 04/11/2026): visitante novo = só NOME e TELEFONE. CPF opcional, escondido em "mais opções".
    // Não cria aluno: vai direto para o funil do CRM. Quem já é aluno continua sendo buscado no modo "Já é aluno".
    const [modo, setModo] = useState('rapido'); // 'rapido' | 'aluno'
    const [rapido, setRapido] = useState({ nome: '', telefone: '', cpf: '' });
    const [maisOpcoes, setMaisOpcoes] = useState(false);
    const telRapido = telefoneSem55(apenasDigitos(rapido.telefone));
    const cpfRapido = apenasDigitos(rapido.cpf);
    const cpfRapidoErro = cpfRapido.length > 0 && (cpfRapido.length !== 11 || !validarCPF(mascaraCPF(cpfRapido)));

    const [sucesso, setSucesso] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // BOAS-VINDAS NO WHATSAPP (decisão do dono, 07/11/2026): com nome e telefone, aparece a mensagem de boas-vindas
    // (10 versões, situação VISITANTE_BOAS_VINDAS; só recepciona, não oferece valores). "Salvar e enviar no WhatsApp"
    // salva no funil já em "Em Contato", grava a mensagem no histórico (conta na meta de quem atendeu) e abre o WhatsApp.
    // O 24h (amanhã) e o 48h continuam iguais. O botão antigo "Só salvar no funil" continua.
    const [mensagensProntas, setMensagensProntas] = useState(null);
    const modeloBoasVindas = (fonte) => montarMensagem('VISITANTE_BOAS_VINDAS', { nome: 'Qqq', unidade: 'Uuu' }, fonte || MENSAGENS_PADRAO);
    const [modeloBV, setModeloBV] = useState(() => modeloBoasVindas());
    const [whatsPendente, setWhatsPendente] = useState(null); // { telefone, texto } quando o navegador bloqueou a aba
    useEffect(() => {
        let ativo = true;
        carregarMensagensProntas().then(m => { if (ativo && m) { setMensagensProntas(m); setModeloBV(modeloBoasVindas(m)); } });
        return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carrega uma vez
    }, []);
    const maiusculaInicial = (s) => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, e, l) => e + l.toUpperCase());

    // Unidade(s) de origem da pessoa escolhida (só para mostrar; a visita fica na unidade de quem atende)
    const [unidadesAluno, setUnidadesAluno] = useState([]);
    const unidadeMinha = temVisaoGlobal ? leadForm.unidade : (usuarioLogado?.unidade || '');
    const textoBoasVindas = (() => {
        const primeiro = maiusculaInicial(String(rapido.nome || '').trim().split(' ')[0]);
        const uni = maiusculaInicial(String(unidadeMinha || '').trim());
        const t = modeloBV.split('Qqq').join(primeiro || 'tudo bem');
        return uni ? t.split('Uuu').join(uni) : t.replace(/ ?Uuu/g, '');
    })();

    useEffect(() => {
        const id = alunoEncontrado?.id;
        if (!id) { setUnidadesAluno([]); return undefined; }
        if (Array.isArray(alunoEncontrado.unidades)) { setUnidadesAluno(alunoEncontrado.unidades); return undefined; }
        let ativo = true;
        buscarUnidadesDoAluno(id).then(lista => { if (ativo) setUnidadesAluno(lista); });
        return () => { ativo = false; };
    }, [alunoEncontrado]);

    // Cursor no campo ao abrir; limpa temporizadores ao sair
    useEffect(() => {
        inputClienteRef.current?.focus();
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            if (listaDebounceRef.current) clearTimeout(listaDebounceRef.current);
            listaAbortRef.current?.abort();
        };
    }, []);

    useEffect(() => {
        if (!listaAberta) return undefined;
        const aoClicar = (e) => {
            if (campoClienteRef.current && !campoClienteRef.current.contains(e.target)) setListaAberta(false);
        };
        document.addEventListener('mousedown', aoClicar);
        return () => document.removeEventListener('mousedown', aoClicar);
    }, [listaAberta]);

    const vendedoresDaUnidade = colaboradores.filter(c => {
        const isAtivo = c.ativo !== false;
        const matchUnidade = temVisaoGlobal 
            ? c.unidade?.toUpperCase() === leadForm.unidade?.toUpperCase()
            : c.unidade?.toUpperCase() === usuarioLogado?.unidade?.toUpperCase();
        return isAtivo && matchUnidade;
    });

    // O visitante carregado precisa ter CPF válido e bater com o campo
    // Documento de fora (10/12/2026): o campo mostra "🇺🇸 214-69-0067"; confere pelo texto mostrado
    const docAluno = chaveDocumento(alunoEncontrado?.cpf);
    const alunoDeFora = ehDocumentoEstrangeiro(docAluno);
    const cpfConfere = Boolean(alunoEncontrado)
        && documentoCompleto(docAluno)
        && (alunoDeFora ? cpfBusca === mascaraCPF(docAluno) : docAluno === apenasDigitos(cpfBusca));

    const semTelefone = cpfConfere && apenasDigitos(alunoEncontrado.telefone).length < 10;
    const rapidoPronto = rapido.nome.trim().length >= 2 && telefoneUtilizavel(telRapido) && !cpfRapidoErro;
    const pronto = modo === 'rapido' ? rapidoPronto : cpfConfere;

    // ==========================================
    // BUSCA POR CPF (dois formatos + detecção de cadastro duplicado)
    // ==========================================
    const buscarAlunoPorCpf = async (cpfLimpo) => {
        setBuscandoCpf(true);
        setStatusCpf(null);
        try {
            const cpfFormatado = mascaraCPF(cpfLimpo);
            const { data, error } = await supabase
                .from('alunos')
                .select('*')
                .or(`cpf.eq.${cpfLimpo},cpf.eq."${cpfFormatado}"`)
                .limit(2);

            if (cpfAtualRef.current !== cpfLimpo) return;
            if (error) throw error;

            const encontrados = data || [];
            if (encontrados.length > 1) {
                setAlunoEncontrado(null);
                setStatusCpf('duplicado');
            } else if (encontrados.length === 1) {
                setAlunoEncontrado(encontrados[0]);
                setStatusCpf('encontrado');
            } else {
                setAlunoEncontrado(null);
                setStatusCpf('novo');
            }
        } catch (error) {
            if (cpfAtualRef.current !== cpfLimpo) return;
            console.error(error);
            setAlunoEncontrado(null);
            setStatusCpf('erro');
        } finally {
            if (cpfAtualRef.current === cpfLimpo) setBuscandoCpf(false);
        }
    };

    // ==========================================
    // 🔎 BUSCA POR NOME / MATRÍCULA
    // ==========================================
    const fecharLista = () => {
        if (listaDebounceRef.current) clearTimeout(listaDebounceRef.current);
        listaAbortRef.current?.abort();
        setListaAberta(false);
        setSugestoes([]);
        setBuscandoLista(false);
        setErroLista(false);
    };

    const buscarLista = (termo) => {
        if (listaDebounceRef.current) clearTimeout(listaDebounceRef.current);
        listaAbortRef.current?.abort();

        const minimo = /^\d+$/.test(termo) ? 3 : 2;
        if (!termo || termo.length < minimo) {
            setSugestoes([]);
            setBuscandoLista(false);
            setErroLista(false);
            setListaAberta(false);
            return;
        }

        setBuscandoLista(true);
        setErroLista(false);
        setListaAberta(true);

        listaDebounceRef.current = setTimeout(async () => {
            const controller = new AbortController();
            listaAbortRef.current = controller;
            try {
                const role = String(usuarioLogado?.role || '').toUpperCase().trim();
                // Rede inteira, com a unidade de quem atende primeiro (regra 8 do CLAUDE.md)
                const { alunos } = await buscarAlunosNaRede({
                    busca: termo,
                    unidadePreferida: unidadeMinha,
                    limite: 6,
                    roleUsuario: role,
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                setSugestoes(alunos || []);
                setIndiceLista(0);
            } catch (err) {
                if (controller.signal.aborted || err?.name === 'AbortError') return;
                console.error('Erro na busca de visitantes:', err);
                setSugestoes([]);
                setErroLista(true);
            } finally {
                if (!controller.signal.aborted) setBuscandoLista(false);
            }
        }, 300);
    };

    const selecionarDaLista = (aluno) => {
        fecharLista();
        if (!aluno) return;

        // A unidade da visita é sempre a de quem atende, nunca a de origem do aluno (regra 8 do CLAUDE.md)
        const cpfDig = chaveDocumento(aluno.cpf);
        const temDoc = documentoCompleto(cpfDig);
        cpfAtualRef.current = temDoc ? cpfDig : '';
        setCpfBusca(temDoc ? mascaraCPF(cpfDig) : (aluno.nome || ''));
        setAlunoEncontrado(aluno);
        setStatusCpf(temDoc ? 'encontrado' : 'semcpf');
        setCpfErro(false);
    };

    const trocarPessoa = () => {
        fecharLista();
        if (debounceRef.current) clearTimeout(debounceRef.current);
        cpfAtualRef.current = '';
        setCpfBusca('');
        setAlunoEncontrado(null);
        setStatusCpf(null);
        setBuscandoCpf(false);
        setCpfErro(false);
        requestAnimationFrame(() => inputClienteRef.current?.focus());
    };

    const handleClienteChange = (e) => {
        const bruto = e.target.value;
        const digitos = apenasDigitos(bruto);
        const temLetra = /[a-zA-ZÀ-ÿ]/.test(bruto);

        setAlunoEncontrado(null); 
        setStatusCpf(null);
        setBuscandoCpf(false);
        setCpfErro(false);
        cpfAtualRef.current = '';
        if (debounceRef.current) clearTimeout(debounceRef.current);

        if (!temLetra && digitos.length === 11) {
            const masked = mascaraCPF(digitos);
            setCpfBusca(masked);
            if (!validarCPF(masked)) {
                setCpfErro(true);
                buscarLista(digitos);
                return;
            }
            fecharLista();
            cpfAtualRef.current = digitos;
            debounceRef.current = setTimeout(() => buscarAlunoPorCpf(digitos), 500);
            return;
        }

        setCpfBusca(bruto);
        buscarLista(temLetra ? bruto.trim() : digitos);
    };

    const aoTeclarCliente = (e) => {
        if (e.key === 'Enter') e.preventDefault(); // Enter aqui nunca envia o formulário
        if (!listaAberta || sugestoes.length === 0) {
            if (e.key === 'Escape') fecharLista();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setIndiceLista(i => (i + 1) % sugestoes.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setIndiceLista(i => (i - 1 + sugestoes.length) % sugestoes.length);
        } else if (e.key === 'Enter') {
            selecionarDaLista(sugestoes[indiceLista] || sugestoes[0]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            fecharLista();
        }
    };

    const abrirCadastro = () => {
        if (temVisaoGlobal && !leadForm.unidade) return avisar(tx("Selecione a unidade da visita antes de cadastrar ou editar."));
        setModalAlunoAberto(true);
    };

    const handleSaveAlunoSuccess = (alunoAtualizado) => {
        cpfAtualRef.current = chaveDocumento(alunoAtualizado.cpf);
        setAlunoEncontrado(alunoAtualizado);
        setCpfBusca(mascaraCPF(alunoAtualizado.cpf)); 
        setStatusCpf('encontrado');
    };

    const handleLeadChange = (e) => {
        const { name, value } = e.target;
        if (name === 'unidade') {
            setLeadForm({ ...leadForm, unidade: value, vendedor: '' });
            return;
        }
        setLeadForm({ ...leadForm, [name]: value });
    };

    const escolherInteresse = (valor) => {
        setLeadForm(prev => ({ ...prev, interesse: prev.interesse === valor ? '' : valor }));
    };

    const handleSubmitVisitante = async (e) => {
        e.preventDefault();
        if (envioTravadoRef.current || isSubmitting || sucesso) return;

        if (modo === 'rapido') return enviarRapido();
        if (!alunoEncontrado) return avisar(tx("Busque o visitante pelo nome, CPF ou matrícula primeiro."));
        if (!cpfConfere) return avisar(tx("O visitante precisa ter um CPF válido no cadastro. Complete o cadastro antes de continuar."));
        if (temVisaoGlobal && !leadForm.unidade) return avisar(tx("Selecione a Unidade do visitante."));
        if (!leadForm.vendedor) return avisar(tx("Selecione o consultor que atendeu o visitante."));

        envioTravadoRef.current = true;
        setIsSubmitting(true);
        try {
            const agora = new Date().toISOString();
            const vendedorSelecionado = leadForm.vendedor.toUpperCase();

            const novoLead = {
                unidade: leadForm.unidade.toUpperCase(),
                data: getLocalDateISO(), 
                nome: String(alunoEncontrado.nome || '').toUpperCase(),
                cpf: chaveDocumento(alunoEncontrado.cpf), 
                telefone: alunoEncontrado.telefone || '',
                interesse: leadForm.interesse.trim().toUpperCase(), 
                vendedor: vendedorSelecionado, 
                observacao: leadForm.observacao,
                origem: 'RECEPCAO', 
                status: visitanteBloqueado ? 'Arquivado' : 'Novo', 
                data_criacao: agora,
                criado_por: usuarioLogado?.nome || 'SISTEMA',
                puxado_em: agora,
                puxado_por: vendedorSelecionado
            };

            const { error } = await supabase.from('leads').insert([novoLead]);
            
            if (error) {
                envioTravadoRef.current = false;
                if (error.code === '23505') {
                    avisar(tx("🚨 BLOQUEADO: este CPF já está no funil do CRM.\n\nSe for um retorno, peça ao consultor responsável para procurá-lo na aba \"Base\" ou \"Geladeira\" do CRM."));
                    return; 
                }
                throw error; 
            }
            
            if (visitanteBloqueado) avisar(tx('Visita registrada. Esta pessoa está no "Não contatar": o WhatsApp não foi aberto.'), 'atencao');
            setSucesso(true);
            setTimeout(() => {
                setSucesso(false);
                if (voltarHub) voltarHub();
                else envioTravadoRef.current = false;
            }, 1200); 

        } catch (error) {
            envioTravadoRef.current = false;
            console.error("Erro:", error); 
            avisar(tx("Não foi possível salvar o visitante. Tente novamente."));
        } finally { 
            setIsSubmitting(false); 
        }
    };

    // Envio do cadastro rápido (nome + telefone; CPF só se digitado)
    // Telefone já no funil? Confere enquanto a pessoa digita (para o clique abrir o WhatsApp na hora, sem esperar o banco)
    const [telDuplicado, setTelDuplicado] = useState(null);
    useEffect(() => {
        if (modo !== 'rapido' || telRapido.length < 10) { setTelDuplicado(null); return undefined; }
        let ativo = true;
        const t = setTimeout(async () => {
            const { data } = await supabase.from('leads').select('nome, vendedor, status')
                .or(`telefone.eq.${telRapido},telefone.eq.55${telRapido}`).not('status', 'in', '("Fechado","Arquivado")').limit(1);
            if (ativo) setTelDuplicado(data?.[0] || null);
        }, 400);
        return () => { ativo = false; clearTimeout(t); };
    }, [modo, telRapido]);

    // "Não contatar" (27/11/2026): a visita é registrada, mas sem WhatsApp e fora das listas de contato
    const [bloqueados, setBloqueados] = useState(() => new Set());
    useEffect(() => {
        let ativo = true;
        carregarNaoContatar().then(lista => { if (ativo) setBloqueados(lista); });
        return () => { ativo = false; };
    }, []);
    const visitanteBloqueado = modo === 'rapido'
        ? estaNaoContatar(bloqueados, { cpf: cpfRapido.length === 11 ? cpfRapido : '', telefone: telRapido })
        : Boolean(alunoEncontrado) && estaNaoContatar(bloqueados, { cpf: alunoEncontrado.cpf, alunoId: alunoEncontrado.id, telefone: alunoEncontrado.telefone });

    // Caminho único (decisão do dono, 07/11/2026): "Salvar e enviar no WhatsApp". O WhatsApp abre NO CLIQUE
    // (igual ao CRM, sem bloqueio do navegador) e o visitante é salvo em seguida, já em "Em Contato", com a
    // boas-vindas no histórico em nome de quem atendeu (conta na meta dela).
    const enviarRapido = async () => {
        if (rapido.nome.trim().length < 2) return avisar(tx("Digite o nome do visitante."));
        if (!telefoneUtilizavel(telRapido)) return avisar(tx("Digite o telefone com DDD."));
        if (cpfRapidoErro) return avisar(tx("CPF inválido. Corrija ou deixe em branco."));
        if (temVisaoGlobal && !leadForm.unidade) return avisar(tx("Selecione a Unidade do visitante."));
        if (!leadForm.vendedor) return avisar(tx("Selecione o consultor que atendeu o visitante."));
        if (telDuplicado && !window.confirm(tx('Este telefone já está no funil do CRM ({nome}, consultor {vendedor}). Cadastrar mesmo assim?', { nome: telDuplicado.nome || '—', vendedor: telDuplicado.vendedor || '—' }))) return;
        envioTravadoRef.current = true;
        const textoEnviado = textoBoasVindas;
        const telefone = telRapido;
        const bloqueado = visitanteBloqueado;
        const abriu = bloqueado || tentarAbrirNoWhatsApp(telefone, textoEnviado);
        setIsSubmitting(true);
        try {
            const agora = new Date().toISOString();
            const vendedorSelecionado = leadForm.vendedor.toUpperCase();
            const { data: salvos, error } = await supabase.from('leads').insert([{
                unidade: leadForm.unidade.toUpperCase(),
                data: getLocalDateISO(),
                nome: rapido.nome.trim().toUpperCase(),
                cpf: cpfRapido.length === 11 ? cpfRapido : null,
                telefone,
                interesse: leadForm.interesse.trim().toUpperCase(),
                vendedor: vendedorSelecionado,
                observacao: leadForm.observacao,
                origem: 'RECEPCAO',
                // Já mandou a boas-vindas: entra em "Em Contato" (WhatsApp em "Novo" move sozinho, regra de 06/11)
                status: bloqueado ? 'Arquivado' : 'Em Contato',
                data_criacao: agora,
                criado_por: usuarioLogado?.nome || 'SISTEMA',
                puxado_em: agora,
                puxado_por: vendedorSelecionado
            }]).select('id');
            if (error) {
                envioTravadoRef.current = false;
                if (error.code === '23505') return avisar(tx("O WhatsApp abriu, mas o visitante NÃO foi salvo: este CPF já está no funil do CRM. Procure o contato na Base ou na Geladeira do CRM."), 'erro');
                throw error;
            }
            const leadId = salvos?.[0]?.id;
            if (leadId && !bloqueado) {
                const { error: erroHist } = await supabase.from('historico_leads').insert([
                    { lead_id: String(leadId), tipo_acao: 'WhatsApp', consultor: leadForm.vendedor, observacao: textoMensagemEnviada(textoEnviado, 'Boas-vindas') },
                    { lead_id: String(leadId), tipo_acao: 'Mudança de Fase', consultor: leadForm.vendedor, observacao: 'Movido de "Novo" para "Em Contato" (automático: WhatsApp)' }
                ]);
                if (erroHist) console.warn('Boas-vindas: visitante salvo, mas o histórico não foi gravado:', erroHist.message);
            }
            setModeloBV(modeloBoasVindas(mensagensProntas));
            if (bloqueado) avisar(tx('Visita registrada. Esta pessoa está no "Não contatar": o WhatsApp não foi aberto.'), 'atencao');
            setSucesso(true);
            // Navegador bloqueou a aba: o aviso de sucesso mostra o botão "Abrir o WhatsApp"
            if (!abriu) { setWhatsPendente({ telefone, texto: textoEnviado }); return; }
            setTimeout(() => {
                setSucesso(false);
                if (voltarHub) voltarHub();
                else envioTravadoRef.current = false;
            }, 1200);
        } catch (error) {
            envioTravadoRef.current = false;
            console.error("Erro:", error);
            avisar(tx("O WhatsApp abriu, mas o visitante NÃO foi salvo. Tente de novo."), 'erro');
        } finally {
            setIsSubmitting(false);
        }
    };

    const labelClass = "block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1 dark:text-slate-400";
    const inputClassBase = "w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all shadow-sm placeholder:text-slate-400 dark:bg-slate-800/60 dark:border-slate-800 dark:text-white dark:focus:bg-slate-900";
    const sectionClass = "bg-white p-4 md:p-8 rounded-[24px] border border-slate-200 shadow-sm dark:bg-slate-900 dark:border-slate-800";

    const mostrarLista = listaAberta && !alunoEncontrado;

    return (
        <>
            <ModalAluno 
                isOpen={modalAlunoAberto} 
                onClose={() => setModalAlunoAberto(false)} 
                alunoInicial={alunoEncontrado || { cpf: cpfBusca }} 
                onSaveSuccess={handleSaveAlunoSuccess} 
                usuarioLogado={usuarioLogado}
                unidadeDestino={leadForm.unidade}
            />

            <form id="form-visitante" onSubmit={handleSubmitVisitante} className="max-w-3xl mx-auto space-y-4 md:space-y-6 animate-[fadeIn_0.3s_ease-out] pb-14 md:pb-10">
                
                {sucesso && (
                    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
                        <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center text-center animate-[zoomIn_0.2s_ease-out] max-w-sm w-full mx-4 border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
                            <div className="w-20 h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-6 shadow-inner border border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30">
                                <CheckCircle2 className="w-10 h-10" />
                            </div>
                            <h3 className="text-2xl font-black text-slate-800 tracking-tight mb-2 dark:text-white">{tx("Visitante registrado!")}</h3>
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest dark:text-slate-400">{tx("Enviado direto para o Funil CRM.")}</p>
                            {whatsPendente && (
                                <div className="mt-6 w-full space-y-2">
                                    <button type="button" onClick={() => { abrirNoWhatsApp(whatsPendente.telefone, whatsPendente.texto); setWhatsPendente(null); setSucesso(false); if (voltarHub) voltarHub(); else envioTravadoRef.current = false; }} className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                        <MessageCircle className="w-5 h-5" />{' '}{tx("Abrir o WhatsApp")}
                                    </button>
                                    <button type="button" onClick={() => { setWhatsPendente(null); setSucesso(false); if (voltarHub) voltarHub(); else envioTravadoRef.current = false; }} className="w-full h-10 rounded-xl bg-slate-100 text-slate-500 text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400">
                                        {tx("Concluir")}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {visitanteBloqueado && (
                    <div role="alert" className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 rounded-2xl px-4 py-3 text-xs font-bold flex items-start gap-2">
                        <PhoneOff className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{tx('Esta pessoa (CPF ou telefone) está no "Não contatar". A visita é registrada, mas não envie mensagem nem ligue.')}</span>
                    </div>
                )}

                {/* 1. IDENTIFICAÇÃO */}
                <div className={sectionClass}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5 md:mb-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 dark:text-white">
                            <UserPlus className="w-6 h-6 text-blue-500" />{' '}{tx("Cadastro de Visitante")}
                        </h3>
                        <span className="bg-blue-50 text-blue-600 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg border border-blue-200 shadow-sm dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30">{tx("Vai para CRM")}</span>
                    </div>

                    {modo === 'rapido' && (
                        <div className="flex flex-col gap-5">
                            <div className="flex flex-col md:flex-row md:items-start gap-6">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full md:flex-1">
                                    <div>
                                        <label className={labelClass}>{tx("Nome *")}</label>
                                        <div className="relative">
                                            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input ref={inputClienteRef} type="text" value={rapido.nome} onChange={(e) => setRapido(r => ({ ...r, nome: e.target.value }))} maxLength="80" autoComplete="off" placeholder={tx("Nome do visitante")} className={`${inputClassBase} pl-10 uppercase`} />
                                        </div>
                                    </div>
                                    <div>
                                        <label className={labelClass}>{tx("Telefone *")}</label>
                                        <div className="relative">
                                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input type="tel" inputMode="tel" value={rapido.telefone} onChange={(e) => setRapido(r => ({ ...r, telefone: e.target.value }))} maxLength="20" autoComplete="off" placeholder={tx("(31) 99999-9999")} className={`${inputClassBase} pl-10`} />
                                        </div>
                                    </div>
                                </div>
                                {temVisaoGlobal && (
                                    <div className="w-full md:w-64">
                                        <label className={labelClass}>{tx("Unidade da Visita *")}</label>
                                        <select name="unidade" value={leadForm.unidade} onChange={handleLeadChange} required className={inputClassBase}>
                                            <option value="">{tx("Selecione...")}</option>
                                            {unidades.map(u => <option key={u.id || u.nome} value={u.nome}>{u.nome}</option>)}
                                        </select>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <button type="button" onClick={() => setMaisOpcoes(v => !v)} className="min-h-10 md:min-h-0 text-[10px] font-bold text-slate-400 hover:text-slate-600 flex items-center gap-1 dark:hover:text-slate-300">
                                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${maisOpcoes ? 'rotate-180' : ''}`} />{tx("mais opções")}
                                </button>
                                <button type="button" onClick={() => { setModo('aluno'); requestAnimationFrame(() => inputClienteRef.current?.focus()); }} className="min-h-10 md:min-h-0 text-[10px] font-black uppercase tracking-widest text-blue-600 hover:text-blue-700 flex items-center gap-1 dark:text-blue-400">
                                    <Search className="w-3.5 h-3.5" />{tx("Já é aluno? Buscar no cadastro")}
                                </button>
                            </div>
                            {maisOpcoes && (
                                <div className="w-full sm:w-64">
                                    <label className={labelClass}>{tx("CPF (opcional)")}</label>
                                    <input type="text" inputMode="numeric" value={rapido.cpf} onChange={(e) => setRapido(r => ({ ...r, cpf: apenasDigitos(e.target.value).length === 11 ? mascaraCPF(apenasDigitos(e.target.value)) : e.target.value }))} maxLength="14" autoComplete="off" placeholder="000.000.000-00" className={`${inputClassBase} ${cpfRapidoErro ? 'border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : ''}`} />
                                    {cpfRapidoErro && <span className="text-rose-500 text-[10px] font-bold uppercase mt-1 ml-1">{tx("CPF Inválido")}</span>}
                                </div>
                            )}
                        </div>
                    )}

                    {modo === 'aluno' && (
                    <div className="flex flex-col gap-6">
                        <button type="button" onClick={() => { trocarPessoa(); setModo('rapido'); }} className="min-h-10 md:min-h-0 self-start -mt-2 text-[10px] font-black uppercase tracking-widest text-blue-600 hover:text-blue-700 flex items-center gap-1 dark:text-blue-400">
                            <UserPlus className="w-3.5 h-3.5" />{tx("Visitante novo (só nome e telefone)")}
                        </button>
                        <div className="flex flex-col md:flex-row md:items-start gap-6">
                            <div className="relative w-full md:flex-1" ref={campoClienteRef}>
                                <label className={labelClass}>{tx("Visitante *")}{' '}<span className="normal-case tracking-normal font-bold text-slate-400">{tx("(nome, CPF ou matrícula)")}</span></label>
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        ref={inputClienteRef}
                                        type="text"
                                        value={cpfBusca}
                                        onChange={handleClienteChange}
                                        onKeyDown={aoTeclarCliente}
                                        onFocus={() => { if (sugestoes.length > 0 && !alunoEncontrado) setListaAberta(true); }}
                                        maxLength="80"
                                        autoComplete="off"
                                        role="combobox"
                                        aria-expanded={mostrarLista}
                                        aria-controls="lista-visitantes"
                                        className={`${inputClassBase} pl-10 pr-10 ${cpfErro ? 'border-rose-300 bg-rose-50 focus:ring-rose-500 dark:border-rose-500/30 dark:bg-rose-500/10' : ''}`}
                                        placeholder={tx("Para visitante novo, digite o CPF")}
                                    />
                                    {(buscandoCpf || buscandoLista) && <Loader2 className="w-4 h-4 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
                                    {!buscandoCpf && !buscandoLista && cpfConfere && <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />}
                                    {!buscandoCpf && (statusCpf === 'erro' || statusCpf === 'duplicado') && <AlertTriangle className="w-4 h-4 text-rose-500 absolute right-3 top-1/2 -translate-y-1/2" />}
                                </div>

                                {mostrarLista && (
                                    <div id="lista-visitantes" role="listbox" className="absolute left-0 right-0 top-full mt-2 z-30 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-md:max-h-[50dvh] max-md:overflow-y-auto dark:bg-slate-900 dark:border-slate-800">
                                        {buscandoLista && sugestoes.length === 0 && (
                                            <p className="px-4 py-4 text-[11px] font-bold text-slate-400 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />{' '}{tx("Buscando...")}</p>
                                        )}
                                        {!buscandoLista && erroLista && (
                                            <p className="px-4 py-4 text-[11px] font-bold text-rose-600 dark:text-rose-400">{tx("Não foi possível buscar agora. Tente de novo ou digite o CPF completo.")}</p>
                                        )}
                                        {!buscandoLista && !erroLista && sugestoes.length === 0 && (
                                            <p className="px-4 py-4 text-[11px] font-bold text-slate-500 dark:text-slate-400">{tx("Ninguém encontrado. Para cadastrar um visitante novo, digite o CPF completo.")}</p>
                                        )}
                                        {sugestoes.map((aluno, i) => (
                                            <button
                                                key={aluno.id ?? `${aluno.nome}-${i}`}
                                                type="button"
                                                role="option"
                                                aria-selected={i === indiceLista}
                                                onMouseEnter={() => setIndiceLista(i)}
                                                onClick={() => selecionarDaLista(aluno)}
                                                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${i === indiceLista ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'} ${buscandoLista ? 'opacity-60' : ''}`}
                                            >
                                                <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center text-xs font-black shrink-0 dark:bg-slate-800 dark:border-slate-800 dark:text-slate-300">
                                                    {String(aluno.nome || '?').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[13px] font-black text-slate-800 uppercase truncate dark:text-white">{aluno.nome}</p>
                                                    <p className="text-[10px] font-bold text-slate-500 flex flex-wrap items-center gap-x-3 mt-0.5 dark:text-slate-400">
                                                        {aluno.matricula && <span>{tx("Mat:")}{' '}{aluno.matricula}</span>}
                                                        {cpfParcial(aluno.cpf) && <span>{cpfParcial(aluno.cpf)}</span>}
                                                        <EtiquetasUnidade unidades={aluno.unidades || (aluno.unidade ? [aluno.unidade] : [])} unidadeMinha={unidadeMinha} />
                                                    </p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {cpfErro && <span className="text-rose-500 text-[10px] font-bold uppercase mt-1 ml-1">{tx("CPF Inválido")}</span>}
                                {statusCpf === 'encontrado' && <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mt-1.5 ml-1 dark:text-emerald-400">{tx("Visitante / Aluno localizado")}</p>}
                                {statusCpf === 'novo' && <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest mt-1.5 ml-1 dark:text-amber-400">{tx("Pessoa nova (cadastrar)")}</p>}
                                {statusCpf === 'duplicado' && <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest mt-1.5 ml-1 dark:text-rose-400">{tx("CPF com mais de um cadastro")}</p>}
                            </div>

                            {/* Unidade fica aqui em cima: é preciso escolher antes de cadastrar alguém novo */}
                            {temVisaoGlobal && (
                                <div className="w-full md:w-64">
                                    <label className={labelClass}>{tx("Unidade da Visita *")}</label>
                                    <select name="unidade" value={leadForm.unidade} onChange={handleLeadChange} required className={inputClassBase}>
                                        <option value="">{tx("Selecione...")}</option>
                                        {unidades.map(u => <option key={u.id || u.nome} value={u.nome}>{u.nome}</option>)}
                                    </select>
                                </div>
                            )}
                        </div>

                        {statusCpf === 'semcpf' && alunoEncontrado && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-inner flex flex-col md:flex-row justify-between items-center gap-4 animate-[fadeIn_0.3s_ease-out] dark:bg-amber-500/10 dark:border-amber-500/30">
                                <div>
                                    <h4 className="text-sm font-black text-amber-800 uppercase tracking-tight mb-1 dark:text-amber-300">{alunoEncontrado.nome}</h4>
                                    <p className="text-xs font-bold text-amber-700/80">{tx("Esta pessoa não tem CPF no cadastro. Complete o cadastro para enviar ao CRM.")}</p>
                                    <EtiquetasUnidade unidades={unidadesAluno} unidadeMinha={unidadeMinha} className="mt-2" />
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto shrink-0">
                                    <button type="button" onClick={trocarPessoa} className="min-h-11 md:min-h-0 px-5 py-2.5 bg-white border border-amber-200 text-amber-700 hover:bg-amber-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-sm dark:bg-slate-900 dark:border-amber-500/30 dark:text-amber-400 dark:hover:bg-amber-500/20">
                                        <RefreshCw className="w-4 h-4" />{' '}{tx("Trocar pessoa")}
                                    </button>
                                    <button type="button" onClick={abrirCadastro} className="min-h-11 md:min-h-0 px-5 py-2.5 bg-amber-500 text-white hover:bg-amber-600 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-sm">
                                        <UserRoundPen className="w-4 h-4" />{' '}{tx("Completar cadastro")}
                                    </button>
                                </div>
                            </div>
                        )}

                        {!buscandoCpf && statusCpf === 'duplicado' && (
                            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 shadow-inner flex items-start gap-3 animate-[fadeIn_0.3s_ease-out] dark:bg-rose-500/10 dark:border-rose-500/30">
                                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 dark:text-rose-400" />
                                <div>
                                    <h4 className="text-sm font-black text-rose-800 uppercase tracking-tight mb-1 dark:text-rose-300">{tx("CPF com mais de um cadastro")}</h4>
                                    <p className="text-xs font-bold text-rose-700/80">{tx("Existe mais de um cadastro com este CPF. Para não enviar a pessoa errada ao CRM, peça ao gestor para corrigir os cadastros antes de continuar.")}</p>
                                </div>
                            </div>
                        )}

                        {!buscandoCpf && (cpfBusca.length === 14 || (alunoDeFora && cpfConfere)) && !cpfErro && (statusCpf === 'encontrado' || statusCpf === 'novo') && (
                            cpfConfere ? (
                                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-inner flex flex-col md:flex-row justify-between items-start md:items-center gap-4 animate-[fadeIn_0.3s_ease-out] dark:bg-slate-800/60 dark:border-slate-800">
                                    <div>
                                        <h4 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2 mb-2 dark:text-white">{alunoEncontrado.nome} <CheckCircle2 className="w-4 h-4 text-emerald-500" /></h4>
                                        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                                            {alunoEncontrado.telefone && <span className="flex items-center gap-1">📞 {alunoEncontrado.telefone}</span>}
                                            {alunoEncontrado.email && <span className="flex items-center gap-1">✉️ {alunoEncontrado.email}</span>}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 mt-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest dark:text-slate-400">
                                            {tx("Unidade de origem:")}{' '}<EtiquetasUnidade unidades={unidadesAluno} unidadeMinha={unidadeMinha} />
                                        </div>
                                    </div>
                                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto shrink-0">
                                        <button type="button" onClick={trocarPessoa} className="min-h-11 md:min-h-0 px-5 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-sm dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">
                                            <RefreshCw className="w-4 h-4" />{' '}{tx("Trocar pessoa")}
                                        </button>
                                        <button type="button" onClick={abrirCadastro} className="min-h-11 md:min-h-0 px-5 py-2.5 bg-white border border-slate-200 text-blue-600 hover:bg-blue-50 hover:border-blue-200 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-sm dark:bg-slate-900 dark:border-slate-800 dark:text-blue-400 dark:hover:bg-blue-500/10 dark:hover:border-blue-500/30">
                                            <UserRoundPen className="w-4 h-4" />{' '}{tx("Editar Cadastro")}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-inner flex flex-col md:flex-row justify-between items-center gap-4 animate-[fadeIn_0.3s_ease-out] dark:bg-amber-500/10 dark:border-amber-500/30">
                                    <div>
                                        <h4 className="text-sm font-black text-amber-800 uppercase tracking-tight mb-1 dark:text-amber-300">{tx("Registro Inexistente")}</h4>
                                        <p className="text-xs font-bold text-amber-700/70">{tx("Esta pessoa ainda não possui cadastro.")}</p>
                                    </div>
                                    <button type="button" onClick={abrirCadastro} className="min-h-11 md:min-h-0 w-full md:w-auto px-5 py-2.5 bg-amber-500 text-white hover:bg-amber-600 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-sm shrink-0">
                                        <UserPlus className="w-4 h-4" />{' '}{tx("Cadastrar Visitante Rápido")}
                                    </button>
                                </div>
                            )
                        )}

                        {semTelefone && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:bg-amber-500/10 dark:border-amber-500/30">
                                <p className="text-xs font-bold text-amber-800 flex items-center gap-2 dark:text-amber-300">
                                    <PhoneOff className="w-4 h-4 shrink-0" />{' '}{tx("Sem telefone no cadastro: o consultor não vai conseguir retornar o contato.")}
                                </p>
                                <button type="button" onClick={abrirCadastro} className="min-h-10 md:min-h-0 px-4 py-2 bg-white border border-amber-200 text-amber-700 hover:bg-amber-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors shrink-0 dark:bg-slate-900 dark:border-amber-500/30 dark:text-amber-400 dark:hover:bg-amber-500/20">
                                    {tx("Adicionar telefone")}
                                </button>
                            </div>
                        )}
                    </div>
                    )}
                </div>

                {/* 2. DADOS DA VISITA */}
                <div className={`transition-all duration-500 ${!pronto ? 'opacity-30 pointer-events-none grayscale-[50%]' : 'opacity-100'}`}>
                    <div className={sectionClass}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="md:col-span-2">
                                <label className={labelClass}>{tx("Interesse Principal")}</label>
                                <div className="flex flex-wrap gap-2 mb-3">
                                    {INTERESSES_RAPIDOS.map(op => {
                                        const ativo = leadForm.interesse.trim().toUpperCase() === op;
                                        return (
                                            <button
                                                key={op}
                                                type="button"
                                                onClick={() => escolherInteresse(op)}
                                                disabled={!pronto}
                                                aria-pressed={ativo}
                                                className={`min-h-10 md:min-h-0 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-colors ${ativo ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:border-blue-500/30 dark:hover:text-blue-400'}`}
                                            >
                                                {tx(op)}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <Target className="w-4 h-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                    </div>
                                    <input type="text" name="interesse" value={leadForm.interesse} onChange={handleLeadChange} placeholder={tx("Ou escreva: Ex. Musculação com foco em pernas...")} className={`${inputClassBase} pl-10 pr-4 uppercase disabled:opacity-50`} disabled={!pronto} />
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <label className={labelClass}>{tx("Consultor Responsável *")}</label>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <Briefcase className="w-4 h-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                    </div>
                                    <select name="vendedor" value={leadForm.vendedor} onChange={handleLeadChange} required disabled={!pronto || (temVisaoGlobal && !leadForm.unidade)} className={`${inputClassBase} pl-10 pr-4 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed uppercase dark:disabled:bg-slate-800`}>
                                        <option value="">{(temVisaoGlobal && !leadForm.unidade) ? tx("Escolha a unidade...") : tx("Quem atendeu?")}</option>
                                        {vendedoresDaUnidade.map(c => <option key={c.id} value={c.nome}>{c.nome}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <label className={labelClass}>{tx("Detalhes da Conversa / Observação")}</label>
                                <textarea name="observacao" value={leadForm.observacao} onChange={handleLeadChange} disabled={!pronto} rows="3" placeholder={tx("Anotações importantes sobre o que o cliente procura...")} className={`${inputClassBase} px-4 resize-none`}></textarea>
                            </div>
                        </div>

                        {modo === 'rapido' && pronto && (
                            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5"><MessageCircle className="w-4 h-4" />{' '}{tx("Mensagem de boas-vindas")}</span>
                                    <button type="button" onClick={() => setModeloBV(modeloBoasVindas(mensagensProntas))} className="min-h-10 md:min-h-0 text-[10px] font-black uppercase tracking-widest text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" />{' '}{tx("Gerar outra")}</button>
                                </div>
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{textoBoasVindas}</p>
                            </div>
                        )}

                        <div className="hidden md:flex mt-8 pt-6 border-t border-slate-100 flex-col-reverse md:flex-row justify-end gap-3 dark:border-slate-800">
                            {modo === 'rapido' ? (
                                <button type="submit" disabled={isSubmitting || sucesso || !pronto} className="w-full md:w-auto bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 font-black uppercase tracking-widest py-4 px-8 rounded-2xl shadow-sm transition-all duration-200 flex justify-center items-center gap-2 text-xs active:scale-[0.98]" title={tx("Salva o visitante no funil e já abre o WhatsApp com a mensagem de boas-vindas")}>
                                    {isSubmitting ? <><Loader2 className="w-5 h-5 animate-spin" />{' '}{tx("Salvando...")}</> : <><MessageCircle className="w-5 h-5" />{' '}{tx("Salvar e enviar no WhatsApp")}</>}
                                </button>
                            ) : (
                                <button type="submit" disabled={isSubmitting || sucesso || !pronto} className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 font-black uppercase tracking-widest py-4 px-8 rounded-2xl shadow-sm transition-all duration-200 flex justify-center items-center gap-2 text-xs active:scale-[0.98]">
                                    {isSubmitting ? <><Loader2 className="w-5 h-5 animate-spin" />{' '}{tx("Inserindo no CRM...")}</> : <><Send className="w-5 h-5" />{' '}{tx("Enviar para o Funil CRM")}</>}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
                {/* Celular: botão de enviar preso no rodapé, como no Lançar venda (26/11/2026) */}
                {!sucesso && (
                    <RodapeFixo>
                        {!pronto && <p className="text-[12px] font-semibold text-amber-700 mb-1.5 leading-snug dark:text-amber-300">{modo === 'rapido' ? tx('Preencha o nome e o telefone para enviar') : tx('Escolha a pessoa para enviar')}</p>}
                        <button type="submit" form="form-visitante" disabled={isSubmitting || !pronto}
                            className={`w-full h-12 text-white disabled:opacity-50 font-black uppercase tracking-widest rounded-xl flex justify-center items-center gap-2 text-[12px] ${modo === 'rapido' ? 'bg-emerald-600' : 'bg-blue-600'}`}>
                            {isSubmitting
                                ? <><Loader2 className="w-5 h-5 animate-spin" />{' '}{modo === 'rapido' ? tx("Salvando...") : tx("Inserindo no CRM...")}</>
                                : modo === 'rapido' ? <><MessageCircle className="w-5 h-5" />{' '}{tx("Salvar e enviar no WhatsApp")}</> : <><Send className="w-5 h-5" />{' '}{tx("Enviar para o Funil CRM")}</>}
                        </button>
                    </RodapeFixo>
                )}
            </form>
        </>
    );
};

export default FormVisitante;