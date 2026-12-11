import { localeAtual, tx } from '../../i18n/traduzir.js';
import { MENSAGENS_PADRAO, montarMensagem, chaveDaFase, ROTULOS_MENSAGENS } from './embaralhador.js';
import { podeFazer } from '../../permissoes/catalogoPermissoes.js';
import { chaveDocumento, documentoCompleto, ehDocumentoEstrangeiro, documentoParaMostrar } from '../../components/documento.js';
// ==========================================
// UTILS: Funções de Apoio do CRM
// ==========================================

export const formatarCPF = (valor) => {
    if (ehDocumentoEstrangeiro(valor)) return documentoParaMostrar(valor); // documento de fora (10/12/2026)
    const digitos = String(valor || '').replace(/\D/g, '').slice(0, 11);
    return digitos
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
};

export const cpfValido = (cpfFormatado) => {
    return cpfFormatado.replace(/\D/g, '').length === 11;
};

export const apenasDigitos = (valor) => String(valor || '').replace(/\D/g, '');

// CPF do contato/aluno como fica no banco: só números; documento de fora com a sigla do país (US/AR/PP, 10/12/2026).
// Use estes dois para CPF (nunca apenasDigitos, que tira a sigla). Telefone continua com apenasDigitos.
export const chaveCpf = (valor) => chaveDocumento(valor);
export const cpfCompleto = (valor) => documentoCompleto(valor);

// Compara nomes sem ligar para maiúsculas, acentos ou espaços sobrando ("ANA PAULA" = "Ana Paula")
export const normalizarNome = (nome) => String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/\s+/g, ' ');
export const mesmoNome = (a, b) => !!normalizarNome(a) && normalizarNome(a) === normalizarNome(b);

// ==========================================
// CONTATOS DE HOJE: VISITANTES 24H/48H E ANIVERSARIANTES
// ==========================================
// Visitante = cadastrado pelo Novo Visitante na recepção (origem RECEPCAO).
// Cancelados e inativos entram por lista (Base/Smart Paste) e NÃO são visitantes.
export const ehVisitanteRecepcao = (lead) => String(lead?.origem || '').toUpperCase() === 'RECEPCAO';

// Dia da visita (AAAA-MM-DD, horário local)
export const dataDaVisita = (lead) => dataLocalISO(lead?.data || lead?.data_criacao || dataDoLead(lead));

// Dia de hoje somando dias (ex.: -1 = ontem), em AAAA-MM-DD
export const diaISO = (deslocamento = 0, base = new Date()) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deslocamento);
    return dataLocalISO(d);
};
export const somarDiasISO = (iso, dias) => {
    const [a, m, d] = String(iso).split('-').map(Number);
    return dataLocalISO(new Date(a, m - 1, d + dias));
};

// Textos padrão com 10 versões por situação (Admin/Líder/Mentor editam no CRM; ficam na tabela crm_mensagens_prontas)
export { MENSAGENS_PADRAO };

// ==========================================
// TIPO DO CONTATO NA BASE: VISITANTE, CANCELADO e INATIVO
// "CANCELADO/INATIVO" é o tipo antigo (antes da separação) e continua sendo aceito.
// ==========================================
export const TIPO_ANTIGO_CANCELADO_INATIVO = 'CANCELADO/INATIVO';
// RESGATE (16/11/2026): aluno puxado da aba Resgate; para mensagens e relatórios vale como cancelado/inativo
export const ehCanceladoOuInativo = (tipo) => ['CANCELADO', 'INATIVO', 'RESGATE', TIPO_ANTIGO_CANCELADO_INATIVO].includes(String(tipo || '').toUpperCase());
// Contatos que vieram das abas Migração, Resgate ou Wellhub/Gympass (decisão do dono, 16/11/2026). Ao puxar, entram no funil
// (Novo) com a etiqueta do tipo. Sem dona, ficam FORA do Banco Bruto: voltam para os Disponíveis da própria aba.
// RENOVACAO (10/12/2026, regra 35): aluno puxado da aba Renovação (renova o plano no Tecace); fora do Banco Bruto igual.
export const TIPOS_DE_FILA = ['MIGRACAO', 'RESGATE', 'WELLHUB', 'RENOVACAO'];
export const ehContatoDeFila = (lead) => TIPOS_DE_FILA.includes(String(lead?.tipo_lead || '').toUpperCase());
export const GRUPO_WELLHUB = 'WELLHUB / GYMPASS';

// Status do TECACE → tipo no CRM (decisão do dono, 2026-10-28). ATIVO/CLIENTE ainda são alunos: não entram na Base.
export const CLASSIFICACAO_STATUS_TECACE = {
    INATIVO: 'INATIVO',
    SUSPENSO: 'INATIVO',
    TRANCADO: 'INATIVO',
    FINALIZADO: 'CANCELADO',
    BLOQUEADO: 'CANCELADO',
    VISITANTE: 'VISITANTE',
    ATIVO: 'ATIVO',
    CLIENTE: 'ATIVO'
};
export const tipoPeloStatusTecace = (status) => CLASSIFICACAO_STATUS_TECACE[normalizarNome(status)] || '';

// Cor da etiqueta do tipo (Base, Kanban, Lista, ficha do contato)
export const classeTipoLead = (tipo) => {
    const t = String(tipo || '').toUpperCase();
    if (t === 'VISITANTE') return 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30';
    if (t === 'CANCELADO') return 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/30';
    if (t === 'INATIVO' || t === TIPO_ANTIGO_CANCELADO_INATIVO) return 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-500/30';
    if (t === 'MIGRACAO') return 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30';
    if (t === 'RESGATE') return 'bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-200 dark:border-teal-500/30';
    if (t === 'RENOVACAO') return 'bg-lime-50 dark:bg-lime-500/10 text-lime-700 dark:text-lime-400 border-lime-200 dark:border-lime-500/30';
    if (t === 'WELLHUB') return 'bg-fuchsia-50 dark:bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-200 dark:border-fuchsia-500/30';
    return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800';
};

// Justificativas para "Marcar como feito" SEM ter mandado o WhatsApp (fica em vermelho para o Líder conferir)
export const JUSTIFICATIVAS_SEM_WHATSAPP = ['Liguei', 'Falei pessoalmente'];

// Motivos para colocar alguém em "Não contatar"
export const MOTIVOS_NAO_CONTATAR = ['Pediu para não receber mensagens', 'Pediu para não receber ligações', 'Reclamou dos contatos', 'Número errado / não é a pessoa'];

// ==========================================
// BLOCO 4: MOTIVO DA PERDA, "PARADO HÁ X DIAS" E PRÓXIMO CONTATO (decisões do dono, 29/10/2026)
// Campos novos na tabela leads: motivo_perda (texto) e proximo_contato (data AAAA-MM-DD).
// ==========================================
// Motivos ao mover para Perdido. "Outro" (escrito pela recepcionista) é gravado como "Outro: texto".
export const MOTIVOS_PERDA = ['Preço', 'Horário', 'Distância / localização', 'Fechou em outra academia', 'Sem interesse / mudou de ideia', 'Não respondeu'];
export const PREFIXO_MOTIVO_OUTRO = 'Outro: ';
// Agrupa o motivo para o relatório (todos os "Outro: ..." contam juntos)
export const grupoMotivoPerda = (motivo) => {
    const texto = String(motivo || '').trim();
    if (!texto) return 'Sem motivo informado';
    return texto.startsWith(PREFIXO_MOTIVO_OUTRO) || texto === 'Outro' ? 'Outro' : texto;
};

// Parado: dias sem nenhuma ação no contato (WhatsApp, ligação, anotação, mudança de fase ou puxar para a fila).
// Amarelo a partir de 5 dias, vermelho a partir de 10. Só vale para quem está em Novo ou Em Contato.
export const DIAS_PARADO_AMARELO = 5;
export const DIAS_PARADO_VERMELHO = 10;
// Mudança de fase feita sozinha porque o contato comprou plano (compraDePlano.js): não conta como contato,
// meta nem venda de ninguém (decisão do dono, 07/11/2026). Vale também para as antigas gravadas no nome da recepcionista.
export const ehMudancaPorCompra = (observacao) => String(observacao || '').includes('(automático: comprou ');

export const ACOES_QUE_TIRAM_DO_PARADO = ['WhatsApp', 'Ligação', 'Observação', 'Mudança de Fase', 'Fila de Trabalho'];

const diasEntre = (isoInicio, isoFim) => {
    const [a1, m1, d1] = String(isoInicio).split('-').map(Number);
    const [a2, m2, d2] = String(isoFim).split('-').map(Number);
    return Math.round((new Date(a2, m2 - 1, d2) - new Date(a1, m1 - 1, d1)) / 86400000);
};

// Dias parado (null quando não se aplica). "ultimaAcao" vem do histórico; sem histórico, conta desde que foi puxado/entrou.
export const diasParado = (lead, ultimaAcao) => {
    if (!lead || !['Novo', 'Em Contato'].includes(lead.status)) return null;
    // Em Espera (data de volta marcada no futuro) não está parado: está aguardando a data
    if (estaEmEspera(lead)) return null;
    const desde = dataLocalISO(ultimaAcao || lead.puxado_em || dataDoLead(lead));
    if (!desde) return null;
    return Math.max(0, diasEntre(desde, dataLocalISO(new Date())));
};
export const nivelParado = (dias) => {
    if (dias === null || dias === undefined) return null;
    if (dias >= DIAS_PARADO_VERMELHO) return 'vermelho';
    if (dias >= DIAS_PARADO_AMARELO) return 'amarelo';
    return null;
};

// Próximo contato: 'atrasado' (a data já passou), 'hoje' ou 'futuro' (null = sem data)
export const situacaoProximoContato = (lead) => {
    const data = String(lead?.proximo_contato || '').slice(0, 10);
    if (!data) return null;
    const hoje = dataLocalISO(new Date());
    if (data < hoje) return 'atrasado';
    return data === hoje ? 'hoje' : 'futuro';
};
export const formatarDiaCurto = (iso) => {
    const [a, m, d] = String(iso || '').slice(0, 10).split('-');
    return a && m && d ? `${d}/${m}` : '';
};

const capitalizar = (texto) => String(texto || '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// Troca {nome} pelo primeiro nome e {unidade} pelo nome da unidade
export const preencherMensagem = (texto, { nome, unidade }) => String(texto || '')
    .split('{nome}').join(capitalizar(String(nome || '').trim().split(' ')[0]))
    .split('{unidade}').join(capitalizar(unidade));

// Busca do CRM: parte do nome (sem acento) ou parte dos números do CPF/telefone
export const contatoCombinaComBusca = (contato, termo) => {
    const texto = String(termo || '').trim();
    if (!texto) return true;
    if (normalizarNome(contato?.nome).includes(normalizarNome(texto))) return true;
    const numeros = apenasDigitos(texto);
    if (numeros.length >= 3) {
        return apenasDigitos(contato?.cpf).includes(numeros) || apenasDigitos(contato?.telefone).includes(numeros);
    }
    return false;
};

// Data de entrada do lead. O CRM grava "criado_em", o Novo Visitante grava "data_criacao" e o banco tem "created_at".
export const dataDoLead = (lead) => lead?.criado_em || lead?.data_criacao || lead?.created_at || lead?.data || null;

// Dia (AAAA-MM-DD) no horário do Brasil/do computador, e não no horário internacional
// (um contato criado às 22h não pode cair no dia seguinte)
export const dataLocalISO = (valor) => {
    if (!valor) return '';
    if (valor instanceof Date) return isNaN(valor.getTime()) ? '' : `${valor.getFullYear()}-${String(valor.getMonth() + 1).padStart(2, '0')}-${String(valor.getDate()).padStart(2, '0')}`;
    const texto = String(valor);
    if (/^\d{2}\/\d{2}\/\d{4}/.test(texto)) {
        const [d, m, a] = texto.split(' ')[0].split('/');
        return `${a}-${m}-${d}`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
    return dataLocalISO(new Date(texto));
};

// Meta do dia: conta PESSOAS diferentes contatadas (decisão do dono), não cliques.
// Cada ação traz "pessoa" (lead:ID ou aluno:ID); ação sem pessoa conta sozinha.
export const contarPessoasDaMeta = (progresso = []) =>
    new Set(progresso.filter(p => p && p.data_contato).map((p, i) => p.pessoa || `acao:${i}`)).size;

// Papel verdadeiro de quem está logado (Admin/Mentor que escolhe uma unidade no topo vira "LIDER" no role)
export const papelReal = (usuario) => String(usuario?.roleReal || usuario?.role || '').toUpperCase();

// Apagar contato = permissão 514 (padrão: Admin, Líder e Mentor nas unidades dele; a Recepção não apaga — decisão
// do dono). O banco confere (gatilho crm_conferir_quem_apaga, com seg_pode('514') desde a Etapa 2 das permissões).
export const podeApagarLeads = (usuario) => podeFazer(usuario, '514');
// Tirar do "Não contatar" (515) e editar as mensagens prontas (516): mesmas regras, pela aba Permissões
export const podeTirarNaoContatar = (usuario) => podeFazer(usuario, '515');
export const podeEditarMensagensProntas = (usuario) => podeFazer(usuario, '516');

// Quando Líder/Admin/Mentor (ou uma colega) age no CRM de outra recepcionista, a ação conta para ela,
// mas fica a marca de quem fez de verdade: "feito por NOME (Papel)". Vazio quando a própria pessoa fez.
// O login da Recepção é da unidade (ex.: "VENEZA"), não da pessoa: quem opera é a do cartão escolhido, sem marca.
export const marcaFeitoPor = (usuarioLogado, operador) => {
    const quem = usuarioLogado?.nome;
    if (!operador || !quem || mesmoNome(quem, operador) || papelReal(usuarioLogado) === 'RECEPCAO') return '';
    const papel = { ADMIN: 'Admin', MENTOR: 'Mentor', LIDER: 'Líder', RECEPCAO: 'Recepção' }[papelReal(usuarioLogado)] || papelReal(usuarioLogado);
    return `feito por ${quem}${papel ? ` (${papel})` : ''}`;
};

// Pessoal da recepção (só eles operam o CRM e ganham cartão na tela de entrada)
export const ehRecepcao = (colaborador) => {
    const cargo = String(colaborador?.role || colaborador?.setor || colaborador?.cargo || '').toUpperCase();
    const status = String(colaborador?.status || colaborador?.situacao || 'ATIVO').toUpperCase();
    // O Cadastro Geral → Equipe marca quem foi desativado com ativo = false
    const inativo = colaborador?.ativo === false || status.includes('INATIVO') || status.includes('DESLIGADO') || status === 'FALSE';
    return !inativo && cargo.includes('RECEP');
};

// Fases em que o lead ainda está sendo trabalhado (Kanban)
export const FASES_EM_ATENDIMENTO = ['Novo', 'Em Contato'];
// Limite de carteira (decisão do dono, 07/11/2026): cada recepcionista fica com no máximo 300 contatos em atendimento
// (Novo + Em Contato). O resto fica no Banco Bruto; o Distribuir/Mover não passa do limite e o excedente (só "Novo"
// vindo de lista, os enviados há mais tempo) volta para o Banco Bruto. Visitante do Cadastro de Visitante nunca volta.
export const LIMITE_CARTEIRA = 300;

// O "Day Use (3 Dias)" não existe mais (decisão do dono). Contatos antigos que ainda estejam nessa fase
// aparecem como "Em Contato" para não sumirem do Kanban. Fase vazia ou desconhecida aparece como "Novo".
const FASES_VALIDAS = ['Novo', 'Em Contato', 'Fechado', 'Perdido', 'Arquivado'];
export const normalizarStatus = (status) => {
    if (status === 'Day Use (3 Dias)') return 'Em Contato';
    return FASES_VALIDAS.includes(status) ? status : 'Novo';
};

// Abrir o WhatsApp sem estragar os emojis (WhatsApp Web direto ou aplicativo): components/whatsapp.js
export { linkWhatsApp, abrirNoWhatsApp, destinoWhatsApp, definirDestinoWhatsApp, podeEscolherDestinoWhatsApp } from '../../components/whatsapp.js';

export const formatarDataHora = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const data = d.toLocaleDateString(localeAtual());
    const hora = d.toLocaleTimeString(localeAtual(), { hour: '2-digit', minute: '2-digit' });
    return `${data} ${tx('às')} ${hora}`;
};

// Nova função inteligente para saudação automática baseada na hora do dia
export const getSaudacao = () => {
    const hora = new Date().getHours();
    if (hora >= 5 && hora < 12) return 'Bom dia';
    if (hora >= 12 && hora < 18) return 'Boa tarde';
    return 'Boa noite';
};

// ==========================================
// GERADOR DE MENSAGENS INTELIGENTE
// ==========================================
// Cada clique monta uma mensagem NOVA (10 versões por situação, embaralhador.js), pela fase e pelo tipo do contato.
// Os textos vêm de "Mensagens" (Admin/Líder/Mentor editam); sem nada no banco, valem as versões padrão.
// Aluno que veio da Migração (Interessado), ainda em aberto: usa as mensagens de migração
export const chaveMensagemDoLead = (lead) => (['MIGRACAO', 'WELLHUB', 'RENOVACAO'].includes(String(lead?.tipo_lead || '').toUpperCase()) && ['Novo', 'Em Contato'].includes(normalizarStatus(lead?.status))
    ? String(lead.tipo_lead).toUpperCase()
    : chaveDaFase(normalizarStatus(lead?.status), ehCanceladoOuInativo(lead?.tipo_lead)));
// Histórico do WhatsApp com a situação da mensagem (06/11/2026): Mensagem enviada (Visitante 24h): "texto".
// Assim a Conversa mostra no balão em que etapa o contato estava. Mensagens antigas não têm o rótulo.
export const rotuloMensagemDoLead = (lead) => ROTULOS_MENSAGENS[chaveMensagemDoLead(lead)] || '';
// Boas-vindas do Cadastro de Visitante (07/11/2026): gravada como "Mensagem enviada (Boas-vindas): ..."
export const ehBoasVindas = (h) => h?.tipo_acao === 'WhatsApp' && String(h?.observacao || '').startsWith('Mensagem enviada (Boas-vindas)');
export const textoMensagemEnviada = (texto, rotulo) => `Mensagem enviada${rotulo ? ` (${rotulo})` : ''}: "${texto}"`;
export const gerarTextoWhatsApp = (lead) => montarMensagem(chaveMensagemDoLead(lead), { nome: lead?.nome, unidade: lead?.unidade });

// Configurações Globais do Funil
export const COLUNAS = ['Novo', 'Em Contato', 'Fechado', 'Perdido'];

// ==========================================
// EM ESPERA (decisão do dono, 09/11/2026)
// Contato já trabalhado que tem data de volta marcada para DEPOIS de hoje (pela janela "Como foi o contato?" ou pelo
// calendário). NÃO é uma fase gravada no banco: no banco continua "Novo"/"Em Contato" com proximo_contato no futuro.
// Só a tela separa (coluna própria no Kanban, filtro na Lista e na Conversa). Não ocupa vaga na carteira (300).
// No dia marcado volta sozinho para "Em Contato" (topo da fila e aba Hoje). Relatórios, meta e Painel não mudam.
// ==========================================
export const FASE_ESPERA = 'Em Espera';
export const estaEmEspera = (lead) => ['Novo', 'Em Contato'].includes(normalizarStatus(lead?.status)) && situacaoProximoContato(lead) === 'futuro';
export const faseNaTela = (lead) => (estaEmEspera(lead) ? FASE_ESPERA : normalizarStatus(lead?.status));
export const COLUNAS_TELA = ['Novo', 'Em Contato', FASE_ESPERA, 'Fechado', 'Perdido'];
// Ocupa uma das vagas da carteira: Novo ou Em Contato que NÃO está em espera
export const ocupaVaga = (lead) => FASES_EM_ATENDIMENTO.includes(normalizarStatus(lead?.status)) && !estaEmEspera(lead);
// Sem caminho (sem data de volta e sem WhatsApp/ligação) há este número de dias → volta para o Banco Bruto (decisão do dono, 09/11/2026)
export const DIAS_SEM_CAMINHO = 3;

export const STATUS_TOKENS = {
    'Novo': { border: 'border-blue-200 dark:border-blue-500/30', text: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50/50 dark:bg-blue-500/10', accent: 'bg-blue-500', hex: '#3b82f6', icone: 'star' },
    'Em Contato': { border: 'border-amber-200 dark:border-amber-500/30', text: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50/50 dark:bg-amber-500/10', accent: 'bg-amber-500', hex: '#f59e0b', icone: 'phone-forwarded' },
    'Em Espera': { border: 'border-sky-200 dark:border-sky-500/30', text: 'text-sky-700 dark:text-sky-300', bg: 'bg-sky-50/50 dark:bg-sky-500/10', accent: 'bg-sky-500', hex: '#0ea5e9', icone: 'pause' },
    'Fechado': { border: 'border-emerald-200 dark:border-emerald-500/30', text: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50/50 dark:bg-emerald-500/10', accent: 'bg-emerald-500', hex: '#10b981', icone: 'check-circle' },
    'Perdido': { border: 'border-rose-200 dark:border-rose-500/30', text: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50/50 dark:bg-rose-500/10', accent: 'bg-rose-500', hex: '#f43f5e', icone: 'x-circle' }
};

// ==========================================
// FILA INTELIGENTE (decisão do dono, 07/11/2026): ordem de quem vale mais a pena contatar AGORA,
// usada no Kanban e na Conversa (e a escolha "Mais antigos / Mais novos").
//   0 Agendado atrasado · 1 Agendado para hoje · 2 Visitante 24h/48h · 3 Em Contato sem contato há 2+ dias ·
//   4 Novo · 7 Contatado nos últimos 2 dias · 8 Agendado para outro dia · 9 Fechado/Perdido
// Dentro do mesmo grupo, quem está parado há mais tempo vem primeiro. Quem acabou de ser contatado vai para o fim.
// ==========================================
export const ORDENS_CONTATOS = [
    { val: 'PRIORIDADE', label: 'Prioridade (fila inteligente)' },
    { val: 'ANTIGOS', label: 'Mais antigos primeiro' },
    { val: 'NOVOS', label: 'Mais novos primeiro' }
];
const CHAVE_ORDEM_CONTATOS = 'crm_ordem_contatos';
export const lerOrdemContatos = () => { try { return localStorage.getItem(CHAVE_ORDEM_CONTATOS) || 'PRIORIDADE'; } catch { return 'PRIORIDADE'; } };
export const salvarOrdemContatos = (v) => { try { localStorage.setItem(CHAVE_ORDEM_CONTATOS, v); } catch { /* sem armazenamento */ } };
const momentoContato = (v) => v?.ultima_acao_em || v?.puxado_em || dataDoLead(v) || '';
export const prioridadeContato = (v) => {
    const status = normalizarStatus(v?.status);
    if (status === 'Fechado' || status === 'Perdido') return { nivel: 9, rotulo: '' };
    const agenda = situacaoProximoContato(v);
    if (agenda === 'atrasado') return { nivel: 0, rotulo: 'Agendado atrasado' };
    if (agenda === 'hoje') return { nivel: 1, rotulo: 'Agendado hoje' };
    if (ehVisitanteRecepcao(v)) {
        const visita = dataDaVisita(v);
        if (visita === diaISO(-1)) return { nivel: 2, rotulo: 'Visitante 24h' };
        if (visita === diaISO(-2)) return { nivel: 2, rotulo: 'Visitante 48h' };
    }
    if (agenda === 'futuro') return { nivel: 8, rotulo: '' };
    const ultima = v?.ultima_acao_em ? dataLocalISO(v.ultima_acao_em) : '';
    if (status === 'Em Contato') {
        if (ultima && ultima > diaISO(-2)) return { nivel: 7, rotulo: '' };
        return { nivel: 3, rotulo: 'Sem contato há 2+ dias' };
    }
    return { nivel: 4, rotulo: '' };
};
export const ordenarContatos = (lista, ordem = 'PRIORIDADE') => {
    const copia = [...lista];
    if (ordem === 'ANTIGOS') return copia.sort((a, b) => String(momentoContato(a)).localeCompare(String(momentoContato(b))));
    if (ordem === 'NOVOS') return copia.sort((a, b) => String(momentoContato(b)).localeCompare(String(momentoContato(a))));
    const nivel = new Map(copia.map(v => [v.id, prioridadeContato(v).nivel]));
    return copia.sort((a, b) => (nivel.get(a.id) - nivel.get(b.id)) || String(momentoContato(a)).localeCompare(String(momentoContato(b))));
};
