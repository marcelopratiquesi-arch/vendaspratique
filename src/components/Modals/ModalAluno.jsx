import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient.js';
import { UserRoundPen, X, Loader2, Save, UserPlus, AlertTriangle, Link, ArrowRightLeft } from 'lucide-react';
import { normalizarNome, formatarTelefone, validarEmail, validarTelefone, calcularIdade, mascaraCPF, validarCPF } from '../../pages/CadastroGeral/utilsAlunos.js';
import { cpfMudou, previaCorrecaoCpf, corrigirCpfAluno, resumoDoQueVaiJunto } from '../../pages/Alunos/corrigirCpf.js';
import { chaveDocumento, documentoCompleto, paisDoDocumento, numeroDoDocumento, mascararNumeroDocumento, dadosDoPais, documentoParaMostrar, ehTelefoneInternacional, problemaTelefoneInternacional, telefoneInternacionalParaGravar } from '../documento.js';
import BotoesPaisDocumento from '../BotoesPaisDocumento.jsx';
import { buscarUnidadesDoAluno, moverVinculoAlunos, mesmaUnidade } from '../../pages/Alunos/utils.js';
import { useI18n } from '../../i18n/I18nContext.jsx'; 
import { avisar } from '../avisar.js';
import { tx } from '../../i18n/traduzir.js';
import { podeFazer } from '../../permissoes/catalogoPermissoes.js';
import { CamadaDoApp } from '../../pages/Lancamentos/celular/camada.jsx';

const ModalAluno = ({ isOpen, onClose, alunoInicial, onSaveSuccess, usuarioLogado, unidadeDestino }) => {
    const { t } = useI18n(); 
    
    // 🔥 CORREÇÃO 2: DETERMINAÇÃO BLINDADA DA UNIDADE (Fim dos alunos "sem dono")
    const resolveUnidade = () => {
        let u = unidadeDestino || alunoInicial?.unidade_vinculo || usuarioLogado?.unidade || '';
        // Se a unidade vazou como 'TODAS', forçamos a pegar a do aluno ou retornar vazio
        if (u === 'TODAS' || u === 'GLOBAL') {
            u = alunoInicial?.unidade_vinculo || '';
        }
        return u.toUpperCase().trim();
    };
    const unidadeAtiva = resolveUnidade();

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({ id: null, nome: '', cpf: '', matricula: '', telefone: '', email: '', data_nascimento: '' });
    const [idade, setIdade] = useState(null);
    // País do documento (decisão do dono, 10/12/2026): Brasil = CPF; EUA = SSN; Argentina = DNI; Outro = passaporte
    const [paisDoc, setPaisDoc] = useState('BR');
    const dadosPaisDoc = dadosDoPais(paisDoc);
    const rotuloDoc = tx(dadosPaisDoc.rotulo);
    const chaveDigitada = chaveDocumento(formData.cpf, paisDoc);
    // Correção de CPF de aluno já cadastrado: { previa, dados } enquanto a confirmação está aberta
    const [confirmacaoCpf, setConfirmacaoCpf] = useState(null);
    const [motivoCpf, setMotivoCpf] = useState('');

    // REGRA: um vínculo por aluno, na unidade onde ele consome. Editar aluno de outra unidade NÃO cria vínculo:
    // só atualiza os dados pessoais. Para mudar a unidade existe o botão "Transferir para minha unidade".
    const [vinculosAluno, setVinculosAluno] = useState([]); // nomes das unidades ligadas ao aluno
    const [carregandoVinculo, setCarregandoVinculo] = useState(false);
    const [modoTransferir, setModoTransferir] = useState(false);

    // ESTADOS PARA VALIDAÇÃO EM TEMPO REAL
    const [erroMatricula, setErroMatricula] = useState('');
    const [verificandoMatricula, setVerificandoMatricula] = useState(false);

    const [erroTelefone, setErroTelefone] = useState('');
    const [verificandoTelefone, setVerificandoTelefone] = useState(false);

    const [erroEmail, setErroEmail] = useState('');
    const [verificandoEmail, setVerificandoEmail] = useState(false);

    // 🔥 CORREÇÃO 1: FIM DO BUG "DIGITA E APAGA" (Dependency Array Ajustado)
    useEffect(() => {
        if (isOpen) {
            setFormData({
                id: alunoInicial?.id || null,
                nome: alunoInicial?.nome || '',
                cpf: alunoInicial?.cpf ? mascararNumeroDocumento(paisDoDocumento(alunoInicial.cpf), numeroDoDocumento(alunoInicial.cpf)) : '',
                matricula: alunoInicial?.matricula || '',
                telefone: alunoInicial?.telefone ? formatarTelefone(alunoInicial.telefone) : '',
                email: (alunoInicial?.email || '').toLowerCase(),
                data_nascimento: alunoInicial?.data_nascimento || ''
            });
            setPaisDoc(paisDoDocumento(alunoInicial?.cpf));
            setErroMatricula('');
            setErroTelefone('');
            setErroEmail('');
            setModoTransferir(false);
            setVinculosAluno([]);
            setConfirmacaoCpf(null);
            setMotivoCpf('');
        }
    }, [isOpen, alunoInicial?.id]); // 👈 A mágica está aqui: não dependemos mais da referência do objeto, apenas do ID.

    // Onde está o vínculo do aluno (consulta segura: enxerga também as outras unidades)
    useEffect(() => {
        if (!isOpen || !alunoInicial?.id) return undefined;
        let ativo = true;
        setCarregandoVinculo(true);
        buscarUnidadesDoAluno(alunoInicial.id)
            .then(lista => { if (ativo) setVinculosAluno(lista); })
            .finally(() => { if (ativo) setCarregandoVinculo(false); });
        return () => { ativo = false; };
    }, [isOpen, alunoInicial?.id]);

    // NOVO: aluno novo · SEM_VINCULO: existe mas não tem unidade · MINHA: vínculo nesta unidade
    // OUTRA: vínculo em outra unidade (só edita dados pessoais) · a etiqueta "multiplo" avisa casos antigos com 2+ vínculos
    const temVinculoAqui = vinculosAluno.some(u => mesmaUnidade(u, unidadeAtiva));
    const situacao = !formData.id ? 'NOVO'
        : carregandoVinculo ? 'CARREGANDO'
        : vinculosAluno.length === 0 ? 'SEM_VINCULO'
        : temVinculoAqui ? 'MINHA'
        : 'OUTRA';
    const vinculoMultiplo = vinculosAluno.length > 1;
    const unidadesDeFora = vinculosAluno.filter(u => !mesmaUnidade(u, unidadeAtiva));
    // Só edita dados pessoais (não mexe em vínculo nem em matrícula)
    const somenteDadosPessoais = situacao === 'OUTRA' && !modoTransferir;
    // Transferir: permissão 608 (Configurações → Permissões)
    const podeTransferir = Boolean(unidadeAtiva) && (situacao === 'OUTRA' || (situacao === 'MINHA' && vinculoMultiplo)) && podeFazer(usuarioLogado, '608');

    const iniciarTransferencia = () => {
        setModoTransferir(true);
        // A matrícula é da unidade nova: começa em branco quando o aluno vem de outra unidade
        if (situacao === 'OUTRA') setFormData(prev => ({ ...prev, matricula: '' }));
        setErroMatricula('');
    };

    const cancelarTransferencia = () => {
        setModoTransferir(false);
        setFormData(prev => ({ ...prev, matricula: alunoInicial?.matricula || '' }));
        setErroMatricula('');
    };

    useEffect(() => {
        setIdade(calcularIdade(formData.data_nascimento));
    }, [formData.data_nascimento]);

    // ==========================================
    // HELPERS CIRÚRGICOS PARA TELEFONE
    // ==========================================
    // Telefone de fora (começa com +): só para aluno com documento de fora (decisão do dono, 10/12/2026).
    const telDeFora = (rawPhone) => paisDoc !== 'BR' && ehTelefoneInternacional(rawPhone);
    const validatePhoneStrict = (rawPhone) => {
        if (!rawPhone) return ''; 
        if (ehTelefoneInternacional(rawPhone) && paisDoc === 'BR') return tx('🚨 TELEFONE COM + SÓ PARA ALUNO DE FORA DO BRASIL. DIGITE DDD E NÚMERO.');
        if (telDeFora(rawPhone)) {
            const prob = problemaTelefoneInternacional(rawPhone);
            if (prob === 'brasil') return tx('🚨 NÚMERO DO BRASIL: DIGITE SÓ DDD E NÚMERO, SEM O +55.');
            if (prob) return tx('🚨 TELEFONE DE FORA: + CÓDIGO DO PAÍS E NÚMERO (EX.: +1 305 555 1234).');
            return '';
        }
        if (/^\s|\s$/.test(rawPhone) || /[\t\n\r]/.test(rawPhone)) return t('validation.phoneWhitespace', {defaultValue: '🚨 REMOVA OS ESPAÇOS INDEVIDOS DO TELEFONE.'});
        if (/[a-zA-Z]/.test(rawPhone) || /[^\d\s()+-]/.test(rawPhone)) return t('validation.phoneInvalidCharacters', {defaultValue: '🚨 INFORME APENAS UM NÚMERO DE TELEFONE VÁLIDO.'});
        const digitsOnly = rawPhone.replace(/\D/g, '');
        if (digitsOnly.length > 0 && digitsOnly.length < 10) return t('validation.phoneIncomplete', {defaultValue: '🚨 TELEFONE INCOMPLETO.'});
        if (digitsOnly.length > 11) return t('validation.phoneTooLong', {defaultValue: '🚨 TELEFONE POSSUI NÚMEROS DEMAIS.'});
        if (digitsOnly.length >= 10) {
            const ddd = parseInt(digitsOnly.substring(0, 2), 10);
            if (ddd < 11) return t('validation.phoneInvalidDDD', {defaultValue: '🚨 DDD INVÁLIDO.'});
        }
        return ''; 
    };

    const formatPhoneSmart = (val) => {
        if (!val) return '';
        if (ehTelefoneInternacional(val)) return val;
        if (
            /[a-zA-Z]/.test(val) || 
            /^\s|\s$/.test(val) || 
            /[\t\n\r]/.test(val) || 
            val.replace(/\D/g, '').length > 11 ||
            /[^\d\s()+-]/.test(val)
        ) {
            return val;
        }
        return formatarTelefone(val);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        
        if (name === 'telefone') {
            const smartVal = formatPhoneSmart(value);
            setFormData(prev => ({ ...prev, [name]: smartVal }));
            if (/[a-zA-Z]/.test(value) || /[^\d\s()+-]/.test(value)) {
                setErroTelefone(t('validation.phoneInvalidCharacters', {defaultValue: '🚨 INFORME APENAS NÚMEROS.'}));
            } else {
                setErroTelefone('');
            }
        } else if (name === 'cpf') {
            setFormData(prev => ({ ...prev, [name]: mascararNumeroDocumento(paisDoc, value) }));
        } else if (name === 'email') {
            const rawEmail = value.toLowerCase(); 
            setFormData(prev => ({ ...prev, [name]: rawEmail }));
            if (/\s/.test(rawEmail)) setErroEmail(t('validation.emailWhitespace', {defaultValue: '🚨 REMOVA OS ESPAÇOS EM BRANCO DO E-MAIL.'}));
            else setErroEmail('');
        } else if (name === 'matricula') {
            setFormData(prev => ({ ...prev, [name]: value }));
            if (value.includes(' ')) setErroMatricula('🚨 A MATRÍCULA NÃO PODE TER ESPAÇOS.');
            else setErroMatricula('');
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    // ==========================================
    // BUSCAS BLINDADAS EM TEMPO REAL (ON BLUR)
    // ==========================================
    const handleBlurMatricula = async () => {
        if (somenteDadosPessoais) return; // a matrícula é da outra unidade e não é alterada aqui
        const matStr = formData.matricula;
        if (matStr.includes(' ')) return;
        if (!matStr || matStr.toUpperCase() === 'VISITANTE') {
            setErroMatricula(''); return;
        }

        const matNoZeros = matStr.replace(/^0+/, '');
        const matWithZero = '0' + matNoZeros;

        if (!unidadeAtiva) return; // Proteção extra

        setVerificandoMatricula(true);
        try {
            let query = supabase.from('alunos_unidades').select('id, aluno_id, alunos(nome)')
                .eq('unidade', unidadeAtiva)
                .or(`matricula.eq.${matStr},matricula.eq.${matNoZeros},matricula.eq.${matWithZero}`);
            
            if (formData.id) query = query.neq('aluno_id', formData.id);
            
            const { data, error } = await query;
            if (error) throw error;

            if (data && data.length > 0) {
                const nomeDono = data[0].alunos?.nome || tx('Outro Aluno');
                setErroMatricula(tx('JÁ EM USO POR: {nome} (NESTA UNIDADE)', { nome: nomeDono.toUpperCase() }));
            } else setErroMatricula('');
        } catch (error) {
            console.error("Erro matricula:", error);
        } finally {
            setVerificandoMatricula(false);
        }
    };

    const handleBlurTelefone = async () => {
        const rawPhone = formData.telefone || '';
        const phoneError = validatePhoneStrict(rawPhone);
        if (phoneError) {
            setErroTelefone(phoneError); return;
        }
        if (!rawPhone) {
            setErroTelefone(''); return;
        }

        const telStr = telDeFora(rawPhone) ? telefoneInternacionalParaGravar(rawPhone) : rawPhone.replace(/\D/g, '');
        const telSemNove = telStr.length === 11 ? telStr.slice(0,2) + telStr.slice(3) : telStr;
        const telComNove = telStr.length === 10 ? telStr.slice(0,2) + '9' + telStr.slice(2) : telStr;

        setVerificandoTelefone(true);
        try {
            let query = supabase.from('alunos').select('id, nome')
                .or(`telefone.eq.${telStr},telefone.eq.${telSemNove},telefone.eq.${telComNove}`);
            if (formData.id) query = query.neq('id', formData.id);
            const { data, error } = await query;
            if (error) throw error;

            if (data && data.length > 0) setErroTelefone(tx('JÁ EM USO POR: {nome}', { nome: data[0].nome.toUpperCase() }));
            else setErroTelefone('');
        } catch (error) {
            console.error("Erro telefone:", error);
        } finally {
            setVerificandoTelefone(false);
        }
    };

    const handleBlurEmail = async () => {
        const rawEmail = formData.email || '';
        if (/\s/.test(rawEmail)) {
            setErroEmail(t('validation.emailWhitespace', {defaultValue: '🚨 REMOVA OS ESPAÇOS EM BRANCO DO E-MAIL.'})); return; 
        }
        if (!rawEmail) { setErroEmail(''); return; }
        if (!validarEmail(rawEmail)) { 
            setErroEmail(t('validation.emailInvalid', {defaultValue: '🚨 FORMATO DE E-MAIL INVÁLIDO.'})); return; 
        }

        setVerificandoEmail(true);
        try {
            let query = supabase.from('alunos').select('id, nome').ilike('email', rawEmail);
            if (formData.id) query = query.neq('id', formData.id);
            const { data, error } = await query;
            if (error) throw error;

            if (data && data.length > 0) setErroEmail(tx('JÁ EM USO POR: {nome}', { nome: data[0].nome.toUpperCase() }));
            else setErroEmail('');
        } catch (error) {
            console.error("Erro email:", error);
        } finally {
            setVerificandoEmail(false);
        }
    };

    // ==========================================
    // SUBMIT MULTIUNIDADE — ÚLTIMA BARREIRA
    // ==========================================
    const handleSave = async (e) => {
        e.preventDefault();
        
        if (erroMatricula || erroTelefone || erroEmail) {
            return avisar(tx("Corrija os erros apontados em vermelho antes de salvar."));
        }
        if (situacao === 'CARREGANDO') {
            return avisar(tx("Aguarde um instante: conferindo a unidade do aluno."));
        }
        
        // 🔥 BARREIRA CONTRA ALUNO "FANTASMA" SEM UNIDADE
        // (completar só os dados pessoais de um aluno de outra unidade não precisa de unidade escolhida)
        if (!unidadeAtiva && !somenteDadosPessoais) {
            return avisar(tx("🚨 ERRO CRÍTICO: Selecione uma unidade específica no topo da tela antes de cadastrar. Não é possível salvar um aluno na visão 'TODAS'."));
        }
        
        const rawEmail = formData.email || '';
        const rawMatricula = formData.matricula || '';
        const rawPhone = formData.telefone || '';

        if (/\s/.test(rawEmail)) return avisar(t('validation.emailWhitespace', {defaultValue: "🚨 BLOQUEADO: Remova os espaços em branco do E-MAIL."}));
        if (!somenteDadosPessoais && /\s/.test(rawMatricula)) return avisar(tx("🚨 BLOQUEADO: Remova os espaços em branco da MATRÍCULA."));
        
        const phoneError = validatePhoneStrict(rawPhone);
        if (phoneError) return avisar(tx("🚨 BLOQUEADO: {phoneError}", { phoneError: phoneError }));

        const nomeLimpo = normalizarNome(formData.nome);
        const cpfLimpo = chaveDocumento(formData.cpf, paisDoc);
        const telefoneLimpo = telDeFora(rawPhone) ? telefoneInternacionalParaGravar(rawPhone) : rawPhone.replace(/\D/g, ''); 
        const dataNasc = formData.data_nascimento;

        if (!cpfLimpo) return avisar(paisDoc === 'BR' ? tx("O CPF é obrigatório para o cadastro.") : tx("O documento ({doc}) é obrigatório para o cadastro.", { doc: rotuloDoc }));
        if (!documentoCompleto(cpfLimpo)) return avisar(paisDoc === 'BR' ? tx("O CPF informado está incompleto.") : tx("O {doc} informado não está no formato certo. Exemplo: {exemplo}", { doc: rotuloDoc, exemplo: dadosPaisDoc.exemplo }));
        if (!nomeLimpo) return avisar(tx("O nome completo é obrigatório."));
        if (!dataNasc) return avisar(tx("A data de nascimento é obrigatória."));
        if (!telefoneLimpo) return avisar(tx("O telefone de contato é obrigatório."));
        if (!somenteDadosPessoais && !rawMatricula) return avisar(modoTransferir ? tx("Informe a matrícula do aluno em {unidadeAtiva} para transferir.", { unidadeAtiva: unidadeAtiva }) : tx("A matrícula é obrigatória. (Se for um visitante, digite 'VISITANTE')."));
        if (!rawEmail) return avisar(tx("O e-mail é obrigatório."));
        if (!validarEmail(rawEmail)) return avisar(t('validation.emailInvalid', {defaultValue: "O formato do e-mail é inválido."}));

        const dados = { cpfLimpo, nomeLimpo, telefoneLimpo, rawEmail, rawMatricula, dataNasc };

        // CPF corrigido num aluno já cadastrado (decisão do dono, 09/12/2026): confere no banco o que vai junto
        // e abre a confirmação com o motivo. A troca é feita pelo banco antes de gravar o resto.
        if (formData.id && cpfMudou(alunoInicial?.cpf, cpfLimpo)) {
            if (!validarCPF(cpfLimpo)) return avisar(paisDoc === 'BR' ? tx("O CPF digitado não é válido. Confira os números.") : tx("O {doc} digitado não é válido. Confira os números.", { doc: rotuloDoc }), 'erro');
            setIsSubmitting(true);
            const r = await previaCorrecaoCpf(formData.id, cpfLimpo);
            setIsSubmitting(false);
            if (!r.ok) return avisar(r.erro, 'erro');
            if (r.jaCorrigido) { await gravar(dados); return; }
            setMotivoCpf('');
            setConfirmacaoCpf({ previa: r.previa, dados });
            return;
        }

        await gravar(dados);
    };

    // Confirmação da correção do CPF: o banco troca o CPF (e leva junto vendas, avaliações e CRM), depois grava o resto
    const confirmarCorrecaoCpf = async () => {
        if (!confirmacaoCpf) return;
        if (motivoCpf.trim().length < 3) return avisar(tx("Escreva o motivo da correção do CPF."), 'erro');
        setIsSubmitting(true);
        const r = await corrigirCpfAluno(formData.id, confirmacaoCpf.dados.cpfLimpo, motivoCpf);
        if (!r.ok) { setIsSubmitting(false); return avisar(r.erro, 'erro'); }
        const { dados } = confirmacaoCpf;
        setConfirmacaoCpf(null);
        let aviso = tx("✅ CPF corrigido. Foram junto: {resumo}.", { resumo: resumoDoQueVaiJunto(r.resultado) });
        if (r.resultado?.contato_crm_pulado) aviso += ' ' + tx("O contato do CRM com o CPF antigo ficou como estava, porque já existe um contato com o CPF novo.");
        avisar(aviso, 'sucesso');
        await gravar(dados);
    };

    const gravar = async ({ cpfLimpo, nomeLimpo, telefoneLimpo, rawEmail, rawMatricula, dataNasc }) => {
        setIsSubmitting(true);
        try {
            // 🔥 PRE-FLIGHT 0: CPF ÚNICO — aluno novo com CPF que já existe ganha um aviso claro (não o erro genérico)
            if (!formData.id) {
                const { data: dupCpf, error: errCpf } = await supabase.from('alunos').select('id, nome')
                    .or(`cpf.eq.${cpfLimpo},cpf.eq."${mascaraCPF(cpfLimpo)}"`).limit(1);
                if (errCpf) throw errCpf;
                if (dupCpf && dupCpf.length > 0) {
                    setIsSubmitting(false);
                    return avisar(tx("🚨 BLOQUEADO: O CPF {cpf} já está cadastrado para {v2}. Busque o aluno pelo CPF em vez de cadastrar de novo.", { cpf: documentoParaMostrar(cpfLimpo), v2: String(dupCpf[0].nome || '').toUpperCase() }));
                }
            }

            // 🔥 PRE-FLIGHT 1: VERIFICA PESSOA GLOBAL
            const telSemNove = telefoneLimpo.length === 11 ? telefoneLimpo.slice(0,2) + telefoneLimpo.slice(3) : telefoneLimpo;
            const telComNove = telefoneLimpo.length === 10 ? telefoneLimpo.slice(0,2) + '9' + telefoneLimpo.slice(2) : telefoneLimpo;
            
            let queryGlobal = `telefone.eq.${telefoneLimpo},telefone.eq.${telSemNove},telefone.eq.${telComNove},email.ilike.${rawEmail}`;
            const { data: dupGlobal, error: errGlobal } = await supabase.from('alunos').select('id, telefone, email').or(queryGlobal);
            if (errGlobal) throw errGlobal;

            if (dupGlobal && dupGlobal.length > 0) {
                const conflitosGlobais = dupGlobal.filter(aluno => aluno.id !== formData.id);
                if (conflitosGlobais.length > 0) {
                    const conflitoTelefone = conflitosGlobais.find(a => [telefoneLimpo, telSemNove, telComNove].includes(a.telefone));
                    const conflitoEmail = conflitosGlobais.find(a => (a.email || '').toLowerCase() === rawEmail.toLowerCase());
                    
                    if (conflitoTelefone) { setIsSubmitting(false); return avisar(tx("🚨 BLOQUEADO: O telefone {telefone} já existe no banco de dados!", { telefone: formData.telefone })); }
                    if (conflitoEmail) { setIsSubmitting(false); return avisar(tx("🚨 BLOQUEADO: O e-mail {rawEmail} já existe no banco de dados!", { rawEmail: rawEmail })); }
                }
            }

            // 🔥 PRE-FLIGHT 2: VERIFICA MATRÍCULA LOCAL (não se aplica quando só os dados pessoais mudam)
            if (!somenteDadosPessoais && rawMatricula.toUpperCase() !== 'VISITANTE') {
                const matNoZeros = rawMatricula.replace(/^0+/, '');
                const matWithZero = '0' + matNoZeros;
                let queryLocal = `matricula.eq.${rawMatricula},matricula.eq.${matNoZeros},matricula.eq.${matWithZero}`;
                
                const { data: dupLocal, error: errLocal } = await supabase.from('alunos_unidades')
                    .select('id, aluno_id, matricula')
                    .eq('unidade', unidadeAtiva)
                    .or(queryLocal);
                
                if (errLocal) throw errLocal;

                if (dupLocal && dupLocal.length > 0) {
                    const conflitoMatricula = dupLocal.filter(link => link.aluno_id !== formData.id);
                    if (conflitoMatricula.length > 0) {
                        setIsSubmitting(false); return avisar(tx("🚨 BLOQUEADO: A matrícula {rawMatricula} já está em uso nesta unidade!", { rawMatricula: rawMatricula }));
                    }
                }
            }

            // ==============================================
            // SUCESSO! HORA DE SALVAR NO BANCO DE DADOS
            // ==============================================
            const auditNome = usuarioLogado?.nome || 'SISTEMA';
            const auditEmail = usuarioLogado?.email || '';

            // PAYLOAD DA IDENTIDADE
            const payloadPessoa = {
                nome: nomeLimpo,
                cpf: cpfLimpo,
                telefone: telefoneLimpo, 
                email: rawEmail,
                data_nascimento: dataNasc
            };
            // Aluno de outra unidade: a matrícula é da unidade dele e não é alterada daqui
            if (!somenteDadosPessoais) payloadPessoa.matricula = rawMatricula;

            let alunoIdDestino = formData.id;
            let dataResultPessoa;

            // 1. SALVAR PESSOA
            if (alunoIdDestino) {
                payloadPessoa.updated_at = new Date().toISOString();
                payloadPessoa.atualizado_por_nome = auditNome;
                payloadPessoa.atualizado_por_email = auditEmail;
                const { data, error } = await supabase.from('alunos').update(payloadPessoa).eq('id', alunoIdDestino).select().single();
                if (error) throw error;
                dataResultPessoa = data;
            } else {
                const { data, error } = await supabase.from('alunos').insert([payloadPessoa]).select().single();
                if (error) throw error;
                alunoIdDestino = data.id;
                dataResultPessoa = data;
            }

            // 2. VÍNCULO (Tabela 'alunos_unidades') — um vínculo por aluno
            if (somenteDadosPessoais) {
                // Aluno de outra unidade: nenhum vínculo é criado ou alterado
            } else if (modoTransferir) {
                // Move o vínculo para esta unidade (apaga os das outras unidades) com a matrícula nova
                const resultado = await moverVinculoAlunos(unidadeAtiva, [alunoIdDestino], [rawMatricula]);
                if (!resultado.ok) {
                    avisar(tx("Os dados pessoais foram salvos, mas a transferência para {unidadeAtiva} NÃO foi feita.\n\nMotivo: {erro}", { unidadeAtiva: unidadeAtiva, erro: resultado.erro }));
                }
            } else {
                // Aluno novo, sem vínculo, ou já desta unidade: grava/atualiza o vínculo DESTA unidade
                const payloadVinculo = {
                    aluno_id: alunoIdDestino,
                    unidade: unidadeAtiva, // Garantidamente limpa e filtrada
                    matricula: rawMatricula,
                    status: 'ATIVO',
                    updated_at: new Date().toISOString()
                };

                const { error: errVinculo } = await supabase.from('alunos_unidades').upsert(payloadVinculo, { onConflict: 'aluno_id, unidade' });
                if (errVinculo) {
                    console.error("Erro de vínculo:", errVinculo);
                }
            }

            onSaveSuccess(dataResultPessoa);
            onClose();
        } catch (error) {
            console.error(error);
            avisar(tx("Erro interno ao salvar os dados do aluno. Verifique sua conexão."));
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    const labelClass = "block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5";
    const inputClassBase = "w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800/60 dark:disabled:text-slate-400 disabled:cursor-not-allowed font-medium";

    // Celular (26/11/2026): janela em tela cheia, com o meio rolando e os botões sempre à vista (antes não dava para chegar no Salvar)
    return (
        <CamadaDoApp>
        <div className="fixed inset-0 z-[300] flex items-stretch sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm sm:p-4 animate-[fadeIn_0.2s_ease-out]">
            <div className="bg-white dark:bg-slate-900 rounded-none sm:rounded-[24px] shadow-2xl w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-full flex flex-col overflow-hidden animate-[zoomIn_0.2s_ease-out]">
                
                <div className="shrink-0 p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex justify-between items-center gap-3 relative overflow-hidden">
                    <div className="flex items-center gap-3 min-w-0 relative z-10">
                        <div className={`p-2.5 rounded-lg border ${formData.id ? 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400' : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400'}`}>
                            {formData.id ? <UserRoundPen className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">{formData.id ? tx("Editar Dados do Cliente") : tx("Cadastrar Novo Cliente")}</h3>
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                {tx("Vínculo:")}{' '}<span className="text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-500/20 px-2 py-0.5 rounded-md uppercase tracking-wider text-[10px]">
                                    {situacao === 'CARREGANDO' ? '...'
                                        : (situacao === 'NOVO' || situacao === 'SEM_VINCULO' || modoTransferir) ? (unidadeAtiva || tx("NENHUMA"))
                                        : vinculosAluno.join(' + ')}
                                </span>
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} type="button" aria-label={tx('Fechar')} className="shrink-0 w-10 h-10 sm:w-auto sm:h-auto flex items-center justify-center p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 rounded-full transition-colors relative z-10"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                {/* ALUNO DE OUTRA UNIDADE (ou ligado a mais de uma): editar não cria vínculo; transferir move */}
                {(situacao === 'OUTRA' || (situacao === 'MINHA' && vinculoMultiplo)) && (
                    <div className={`border-b p-4 flex items-start gap-3 ${modoTransferir ? 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30' : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'}`}>
                        {modoTransferir ? <ArrowRightLeft className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" /> : <Link className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />}
                        <div className="flex-1">
                            {modoTransferir ? (
                                <>
                                    <p className="text-sm font-bold text-blue-800 dark:text-blue-300 tracking-tight">{tx("TRANSFERIR PARA")}{' '}{unidadeAtiva}</p>
                                    <p className="text-xs font-medium text-blue-700 dark:text-blue-300 leading-snug mt-1">
                                        {tx("Ao salvar, o vínculo sai de")}{' '}<strong>{unidadesDeFora.join(' + ')}</strong>{' '}{tx("e passa a ser só de")}{' '}<strong>{unidadeAtiva}</strong>{tx(". Informe a matrícula do aluno nesta unidade.")}
                                    </p>
                                    <button type="button" onClick={cancelarTransferencia} className="mt-2 min-h-10 sm:min-h-0 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors">
                                        {tx("Cancelar transferência")}
                                    </button>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm font-bold text-amber-800 dark:text-amber-300 tracking-tight">
                                        {vinculoMultiplo ? tx("LIGADO A MAIS DE UMA UNIDADE, CONFERIR") : tx("ALUNO DE OUTRA UNIDADE · {v1}", { v1: vinculosAluno[0] })}
                                    </p>
                                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300 leading-snug mt-1">
                                        {situacao === 'OUTRA'
                                            ? tx("Este aluno é de {v1}. Salvar aqui só atualiza os dados pessoais e não muda a unidade dele.", { v1: vinculosAluno.join(' + ') })
                                            : tx("Este aluno também está ligado a {v1}. Cada aluno deve ter um vínculo só.", { v1: unidadesDeFora.join(' + ') })}
                                    </p>
                                    {podeTransferir && (
                                        <button type="button" onClick={iniciarTransferencia} className="mt-3 min-h-11 sm:min-h-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-2">
                                            <ArrowRightLeft className="w-4 h-4" /> {situacao === 'OUTRA' ? tx("Transferir para minha unidade") : tx("Deixar só em {unidadeAtiva}", { unidadeAtiva: unidadeAtiva })}
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                )}

                {situacao === 'SEM_VINCULO' && (
                    <div className="bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/30 p-4 flex items-start gap-3">
                        <Link className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-300 leading-snug">
                            {tx("Este aluno não está ligado a nenhuma unidade. Ao salvar, ele fica ligado a")}{' '}<strong>{unidadeAtiva || tx("NENHUMA")}</strong>.
                        </p>
                    </div>
                )}

                <form onSubmit={handleSave} className="p-4 pb-0 sm:p-6 space-y-5" noValidate>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                        <div className="sm:col-span-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">{rotuloDoc} *</label>
                                <BotoesPaisDocumento pais={paisDoc} onChange={(p) => { if (p === paisDoc) return; setPaisDoc(p); setFormData(prev => ({ ...prev, cpf: mascararNumeroDocumento(p, prev.cpf) })); }} />
                            </div>
                            <input type="text" name="cpf" inputMode={paisDoc === 'PP' ? 'text' : 'numeric'} value={formData.cpf} onChange={handleChange} className={`${inputClassBase} uppercase ${formData.id && cpfMudou(alunoInicial?.cpf, chaveDigitada) ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10' : ''}`} placeholder={dadosPaisDoc.exemplo} />
                            {paisDoc !== 'BR' && (
                                <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 mt-1.5 ml-1 leading-snug">
                                    {tx("Aluno de fora do Brasil: {pais}. Para vender, busque pelo mesmo documento na Nova Venda.", { pais: `${dadosPaisDoc.bandeira} ${tx(dadosPaisDoc.nome)} · ${rotuloDoc}` })}
                                </p>
                            )}
                            {formData.id && cpfMudou(alunoInicial?.cpf, chaveDigitada) && (
                                <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-1.5 ml-1 leading-snug">
                                    {tx("Correção de CPF: era {antigo}. Ao salvar, as vendas, avaliações e contatos do CRM do CPF antigo vão junto. Vamos pedir o motivo.", { antigo: documentoParaMostrar(alunoInicial?.cpf || '') })}
                                </p>
                            )}
                        </div>
                        
                        <div className="sm:col-span-2">
                            <label className={labelClass}>{tx("Nome Completo *")}</label>
                            <input type="text" name="nome" value={formData.nome} onChange={handleChange} className={`${inputClassBase} uppercase`} placeholder={tx("Ex: João da Silva")} />
                        </div>
                        
                        <div>
                            <label className={labelClass}>{tx("Data de Nascimento *")}</label>
                            <input type="date" name="data_nascimento" value={formData.data_nascimento} onChange={handleChange} className={inputClassBase} />
                        </div>
                        
                        <div>
                            <label className={labelClass}>{tx("Idade")}</label>
                            <div className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-500 dark:text-slate-400 flex items-center shadow-sm">
                                {idade !== null ? tx("{idade} anos", { idade: idade }) : '—'}
                            </div>
                        </div>

                        <div className="relative">
                            <label className={labelClass}>{tx("Telefone / WhatsApp *")}</label>
                            <div className="relative">
                                <input 
                                    type="text" 
                                    name="telefone" 
                                    value={formData.telefone} 
                                    onChange={handleChange} 
                                    onBlur={handleBlurTelefone} 
                                    className={`${inputClassBase} uppercase ${erroTelefone ? 'border-rose-500 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 focus:ring-rose-500/20 focus:border-rose-500' : ''}`} 
                                    placeholder={paisDoc === 'BR' ? "(00) 00000-0000" : "+1 305 555 1234"} 
                                />
                                {verificandoTelefone && <Loader2 className="w-4 h-4 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
                                {erroTelefone && <AlertTriangle className="w-4 h-4 text-rose-500 absolute right-3 top-1/2 -translate-y-1/2" />}
                            </div>
                            {paisDoc !== 'BR' && !erroTelefone && <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-1.5 ml-1">{tx("Número de fora: comece com + e o código do país. Número do Brasil: só DDD e número.")}</p>}
                            {erroTelefone && <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-tight mt-1.5 ml-1 animate-[fadeIn_0.2s_ease-out]">{erroTelefone}</p>}
                        </div>

                        <div className="relative">
                            <label className={labelClass}>
                                {somenteDadosPessoais ? tx("Matrícula (de {v1})", { v1: vinculosAluno[0] || 'outra unidade' }) : modoTransferir ? tx("Matrícula em {unidadeAtiva} *", { unidadeAtiva: unidadeAtiva }) : tx("Matrícula (Nesta Unidade) *")}
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    name="matricula"
                                    value={formData.matricula}
                                    onChange={handleChange}
                                    onBlur={handleBlurMatricula}
                                    disabled={somenteDadosPessoais || situacao === 'CARREGANDO'}
                                    title={somenteDadosPessoais ? tx("A matrícula é da unidade do aluno. Para mudar, use \"Transferir para minha unidade\".") : undefined}
                                    className={`${inputClassBase} uppercase ${erroMatricula ? 'border-rose-500 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 focus:ring-rose-500/20 focus:border-rose-500' : ''}`} 
                                    placeholder={tx("Ex: 012345")} 
                                />
                                {verificandoMatricula && <Loader2 className="w-4 h-4 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
                                {erroMatricula && <AlertTriangle className="w-4 h-4 text-rose-500 absolute right-3 top-1/2 -translate-y-1/2" />}
                            </div>
                            {erroMatricula && <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-tight mt-1.5 ml-1 animate-[fadeIn_0.2s_ease-out]">{erroMatricula}</p>}
                        </div>

                        <div className="sm:col-span-2 relative">
                            <label className={labelClass}>{tx("E-mail corporativo ou pessoal *")}</label>
                            <div className="relative">
                                <input 
                                    type="email" 
                                    name="email" 
                                    value={formData.email} 
                                    onChange={handleChange} 
                                    onBlur={handleBlurEmail}
                                    className={`${inputClassBase} lowercase ${erroEmail ? 'border-rose-500 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 focus:ring-rose-500/20 focus:border-rose-500' : ''}`} 
                                    placeholder={tx("aluno@email.com")} 
                                />
                                {verificandoEmail && <Loader2 className="w-4 h-4 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
                                {erroEmail && <AlertTriangle className="w-4 h-4 text-rose-500 absolute right-3 top-1/2 -translate-y-1/2" />}
                            </div>
                            {erroEmail && <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-tight mt-1.5 ml-1 animate-[fadeIn_0.2s_ease-out]">{erroEmail}</p>}
                        </div>
                    </div>

                    <div className="max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-4 max-sm:px-4 max-sm:pt-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:bg-white max-sm:dark:bg-slate-900 sm:pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 mt-4">
                        <button type="button" onClick={onClose} className="h-11 sm:h-auto px-6 py-2.5 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:text-slate-800 dark:hover:text-white rounded-lg text-sm font-semibold transition-colors">{tx("Cancelar")}</button>
                        
                        <button type="submit" disabled={isSubmitting || situacao === 'CARREGANDO' || !!erroMatricula || !!erroTelefone || !!erroEmail} className={`h-11 sm:h-auto px-6 py-2.5 text-white rounded-lg text-sm font-semibold shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed ${formData.id ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                            {isSubmitting || situacao === 'CARREGANDO' ? <Loader2 className="w-4 h-4 animate-spin" /> : modoTransferir ? <ArrowRightLeft className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                            {isSubmitting ? tx("Processando...") : modoTransferir ? tx("Salvar e Transferir") : somenteDadosPessoais ? tx("Salvar Dados Pessoais") : tx("Salvar Cliente")}
                        </button>
                    </div>
                </form>
                </div>
            </div>

            {/* Confirmação da correção do CPF (motivo obrigatório) */}
            {confirmacaoCpf && (
                <div className="fixed inset-0 z-[310] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-[min(460px,100%)] border border-slate-200 dark:border-slate-800 overflow-hidden">
                        <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-amber-50 dark:bg-amber-500/10 flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-black uppercase tracking-widest text-amber-800 dark:text-amber-300">{tx("Corrigir o CPF")}</p>
                                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-1">{confirmacaoCpf.previa.nome}</p>
                            </div>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="flex items-center justify-center gap-3 text-base font-black">
                                <span className="text-rose-600 dark:text-rose-400 line-through">{mascaraCPF(confirmacaoCpf.previa.cpf_antigo)}</span>
                                <ArrowRightLeft className="w-4 h-4 text-slate-400" />
                                <span className="text-emerald-600 dark:text-emerald-400">{mascaraCPF(confirmacaoCpf.previa.cpf_novo)}</span>
                            </div>
                            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3">
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx("Vai junto para o CPF novo")}</p>
                                <p className="text-sm font-bold text-slate-800 dark:text-white mt-1">{resumoDoQueVaiJunto(confirmacaoCpf.previa)}</p>
                                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">{tx("Só o CPF muda. Valor e comissão das vendas continuam iguais.")}</p>
                                {confirmacaoCpf.previa.contato_crm_ja_existe && confirmacaoCpf.previa.contatos_crm > 0 && (
                                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-1">{tx("Já existe um contato do CRM com o CPF novo: o contato antigo fica como está.")}</p>
                                )}
                            </div>
                            <div>
                                <label className={labelClass}>{tx("Motivo da correção *")}</label>
                                <input
                                    type="text"
                                    autoFocus
                                    value={motivoCpf}
                                    onChange={e => setMotivoCpf(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); confirmarCorrecaoCpf(); } if (e.key === 'Escape') setConfirmacaoCpf(null); }}
                                    className={inputClassBase}
                                    placeholder={tx("Ex.: digitaram o CPF errado no cadastro")}
                                    maxLength={200}
                                />
                                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">{tx("Fica registrado com o seu nome, a data e o motivo.")}</p>
                            </div>
                        </div>
                        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                            <button type="button" onClick={() => setConfirmacaoCpf(null)} disabled={isSubmitting} className="h-11 sm:h-auto px-5 py-2.5 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-xl text-sm font-semibold transition-colors">{tx("Voltar")}</button>
                            <button type="button" onClick={confirmarCorrecaoCpf} disabled={isSubmitting || motivoCpf.trim().length < 3} className="h-11 sm:h-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                {tx("Corrigir CPF e salvar")}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
        </CamadaDoApp>
    );
};

export default ModalAluno;