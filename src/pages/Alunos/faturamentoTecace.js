// ==========================================
// PLANO DO TECACE pela planilha "Faturamento" (decisões do dono, 10/12/2026: 1-A, 2-B, 3-A, 4-B, 5-A, 6-A, 7)
// - A planilha de faturamento do Tecace entra pelo mesmo Smart Paste de Alunos.
// - Cada aluno vira UMA linha da importação (mesmas regras de hoje: unidade, transferência, dados únicos).
// - Os pagamentos ficam guardados à parte (tabela alunos_pagamentos_tecace), mês a mês. NUNCA viram venda,
//   comissão, meta nem ranking (regra 5): o valor pago é dinheiro do aluno, só para consulta.
// - Pagou nos últimos 35 dias = ATIVO. Quem não aparece na planilha NÃO muda de situação.
// - O plano do Tecace aparece numa coluna própria, "Plano (Tecace)" (a coluna Plano continua vindo das vendas).
// - "Parcela 5 de 12" = 5º mês do contrato; "12 de 12" = último mês, renova no mês seguinte.
// Só regras (sem tela e sem banco): teste em scripts/teste-faturamento-tecace.mjs
// ==========================================
import { normalizar, cpfLimpo, lerValor, lerData, diasEntre } from '../FechamentoCaixa/tecace/cruzarTecace.js';
import { reconhecerDocumentoTecace } from '../../components/documento.js';

export const DIAS_ATIVO_PAGAMENTO = 35;   // pagou há até 35 dias = aluno ativo (decisão 3-A)
export const DIAS_MESMO_CICLO = 40;       // pagamentos até 40 dias antes do último = mesmo mês do contrato
export const DIAS_NUTRI_JUNTO = 10;       // Nutri só junta com o plano se foi pago até 10 dias antes/depois DELE (360 de 10/12: senão o Nutri do mês passado aparecia)
export const DIAS_RENOVA_EM_BREVE = 30;   // "renova nos próximos 30 dias"

// ---------- reconhecer a planilha ----------
// É o faturamento quando o cabeçalho tem "Parcela" e "Plano/Produto" (a exportação de alunos não tem)
export const ehPlanilhaFaturamento = (texto) => {
    const linhas = String(texto || '').split(/\r?\n/).filter(l => l.trim()).slice(0, 5);
    return linhas.some(l => {
        const n = l.split('\t').map(normalizar);
        return n.includes('PARCELA') && n.some(x => x === 'PLANO PRODUTO' || x === 'PLANO');
    });
};

const COLUNAS = {
    data: ['DATA PAGAMENTO', 'DATA'],
    status: ['STATUS'],
    matricula: ['MATRICULA'],
    aluno: ['ALUNO', 'NOME'],
    cpf: ['CPF', 'DOCUMENTO'],
    email: ['EMAIL', 'E MAIL'],
    celular: ['CELULAR', 'TELEFONE'],
    tipo: ['TIPO'],
    parcela: ['PARCELA'],
    parcelas: ['PARCELAS'],
    valor: ['VALOR PAGO', 'VALOR'],
    unidade: ['UNIDADE'],
    plano: ['PLANO PRODUTO', 'PLANO', 'PRODUTO'],
};

const acharColunas = (cab) => {
    const nomes = cab.map(normalizar);
    const achou = {};
    Object.entries(COLUNAS).forEach(([campo, opcoes]) => {
        for (const op of opcoes) {
            const i = nomes.findIndex((n, idx) => n === op && !Object.values(achou).includes(idx));
            if (i >= 0) { achou[campo] = i; break; }
        }
    });
    return achou;
};

// "10/12/2026 13:08" → "13:08". Data do Excel como número ("46366.55"): a hora é a parte depois do ponto
// (360 de 10/12: sem isso, colar e escolher o arquivo davam horas diferentes para o mesmo pagamento).
const lerHora = (s) => {
    const t = String(s ?? '').trim();
    const m = t.match(/\b(\d{1,2}):(\d{2})/);
    if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
    if (/^\d{5}\.\d+$/.test(t)) {
        const minutos = Math.round((Number(t) % 1) * 1440) % 1440;
        return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
    }
    return '';
};

// Forma de pagamento sem acento ("CARTÃO DE CRÉDITO" → "CARTAO DE CREDITO"); o número do cartão NUNCA é lido
const lerForma = (s) => normalizar(s) || '';

/**
 * Lê a planilha de faturamento. Devolve { pagamentos, erro }.
 * Cada pagamento: { cpf, nome, matricula, email, celular, data, hora, status, plano, parcela, parcelas, valor, forma, unidade_tecace }
 */
export const lerFaturamento = (texto) => {
    const linhas = String(texto || '').split(/\r?\n/).filter(l => l.trim());
    if (linhas.length === 0) return { pagamentos: [], erro: 'vazio' };
    const celulas = linhas.map(l => l.split('\t'));
    const idxCab = celulas.findIndex(c => { const n = c.map(normalizar); return n.includes('PARCELA') && n.some(x => x === 'PLANO PRODUTO' || x === 'PLANO'); });
    if (idxCab < 0) return { pagamentos: [], erro: 'formato' };
    const col = acharColunas(celulas[idxCab]);
    if (col.cpf == null || col.plano == null || col.data == null) return { pagamentos: [], erro: 'formato' };
    const pega = (c, campo) => (col[campo] == null ? '' : (c[col[campo]] ?? '')).toString().trim();
    const pagamentos = [];
    for (let i = idxCab + 1; i < celulas.length; i++) {
        const c = celulas[i];
        const data = lerData(pega(c, 'data'));
        const plano = pega(c, 'plano').replace(/\s+/g, ' ').toUpperCase();
        // Documento americano 000-00-0000 (SSN) antes do conserto do zero do CPF (mesma regra do Smart Paste)
        const cpf = reconhecerDocumentoTecace(pega(c, 'cpf')) || cpfLimpo(pega(c, 'cpf'));
        const nome = pega(c, 'aluno');
        if (!data || !plano || (!cpf && !nome)) continue;
        pagamentos.push({
            cpf,
            nome,
            matricula: pega(c, 'matricula'),
            email: pega(c, 'email'),
            celular: pega(c, 'celular'),
            data,
            hora: lerHora(pega(c, 'data')),
            status: normalizar(pega(c, 'status')) || 'PAGO',
            plano,
            parcela: parseInt(pega(c, 'parcela'), 10) || 1,
            parcelas: parseInt(pega(c, 'parcelas'), 10) || 1,
            valor: Math.round(lerValor(pega(c, 'valor')) * 100) / 100,
            forma: lerForma(pega(c, 'tipo')),
            unidade_tecace: pega(c, 'unidade').toUpperCase(),
        });
    }
    if (pagamentos.length === 0) return { pagamentos: [], erro: 'formato' };
    return { pagamentos, erro: null };
};

// ---------- grupo do plano (decisão 7 do dono) ----------
// SSP SLIM e 3ª IDADE = Outros planos · PLUS PATRÃO e PROMO/CAMPANHA = Plus · NUTRI sozinho = adicional
export const GRUPOS_TECACE = {
    PLUS: { rotulo: 'Plus', cor: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30' },
    FIT: { rotulo: 'Fit', cor: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/30' },
    PERSONAL: { rotulo: 'Personal Class', cor: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-500/10 dark:text-pink-300 dark:border-pink-500/30' },
    NUTRI: { rotulo: 'Nutri', cor: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30' },
    OUTROS: { rotulo: 'Outros planos', cor: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700' },
};

export const ehSoNutriTecace = (nome) => {
    const n = normalizar(nome);
    return /\bNUTRI\b/.test(n) && !/\b(PLUS|FIT|PERSONAL|SLIM|SLIN|SSP|IDADE|PROMO|CAMPANHA|MENSALIDADE)\b/.test(n);
};

export const grupoPlanoTecace = (nome) => {
    const n = normalizar(nome);
    if (!n) return null;
    if (/\bPERSONAL\b/.test(n)) return 'PERSONAL';
    if (ehSoNutriTecace(nome)) return 'NUTRI';
    if (/\b(PLUS|PROMO|CAMPANHA)\b/.test(n)) return 'PLUS';
    if (/\bFIT\b/.test(n)) return 'FIT';
    return 'OUTROS';
};

// ---------- é plano? (decisão 1-A do dono, 10/12/2026) ----------
// A coluna é "Plano/Produto". Só PLANO conta como "pagou = ativo" e como plano do aluno. Produto (Whey, Energy),
// diária, taxa, avaliação e convênio (Wellhub, Gympass...) ficam guardados no histórico, mas não contam:
// quem só compra um Whey pode ser do Wellhub, de convênio ou de outra unidade.
// NUTRI conta (é contrato mensal do aluno, de 12 parcelas). Nome desconhecido: conta só se for parcelado (2+).
const NAO_E_PLANO = /\b(WHEY|ENERGY|DIARIA|DIARIAS|DAY USE|TAXA|TAXAS|AVALIACAO|REAVALIACAO|BIOIMPEDANCIA|PRODUTO|PRODUTOS|SUPLEMENTO|GARRAFA|SQUEEZE|CAMISA|CAMISETA|TOALHA|ARMARIO|CADEADO|WELLHUB|GYMPASS|TOTALPASS|TOTAL PASS|CONVENIO|MULTA|SEGUNDA VIA|CARTEIRINHA)\b/;
const PALAVRAS_PLANO = /\b(PLUS|FIT|PERSONAL|SLIM|SLIN|SSP|IDADE|MENSALIDADE|PROMO|CAMPANHA|PLANO|NUTRI|ANUAL|SEMESTRAL|TRIMESTRAL|BIMESTRAL|RECORRENTE|AFILIADOS?)\b/;
export const ehPlanoTecace = (nome, parcelas = 1) => {
    const n = normalizar(nome);
    if (!n || NAO_E_PLANO.test(n)) return false;
    if (PALAVRAS_PLANO.test(n)) return true;
    return Number(parcelas) > 1;
};

// ---------- Nutri de convênio (decisão do dono 2-B, 10/12/2026) ----------
// "NUTRI GYMPASS" (Wellhub, TotalPass...) É o nosso Nutri: conta como Nutri, mas NÃO deixa o aluno ativo,
// porque a academia é paga pelo convênio e não pelo Tecace. Também não tem renovação nem "sem pagamento".
const CONVENIO = /\b(WELLHUB|GYMPASS|TOTALPASS|TOTAL PASS|CONVENIO)\b/;
export const ehNutriConvenioTecace = (nome) => {
    const n = normalizar(nome);
    return /\bNUTRI\b/.test(n) && CONVENIO.test(n);
};

// Em qual aba da ficha o pagamento aparece: PLANO (aba Planos), NUTRI_CONVENIO (aba Planos, sem deixar ativo)
// ou PRODUTO (aba Produtos: produto, diária, taxa, convênio sem Nutri).
export const tipoItemTecace = (nome, parcelas = 1) => {
    if (ehNutriConvenioTecace(nome)) return 'NUTRI_CONVENIO';
    return ehPlanoTecace(nome, parcelas) ? 'PLANO' : 'PRODUTO';
};

// ---------- situação do pagamento (decisão 2-A: estorno deixa de contar) ----------
// Só "PAGO" conta. Estorno/cancelamento que chega numa planilha nova troca a situação guardada (SQL passo 2).
export const ehPago = (status) => normalizar(status || 'PAGO') === 'PAGO';

// ---------- renovação ----------
const somarMeses = (iso, meses) => {
    const [a, m, d] = iso.split('-').map(Number);
    const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
    const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
    alvo.setUTCDate(Math.min(d, ultimoDia));
    return alvo.toISOString().slice(0, 10);
};

// Dia aproximado da renovação: a parcela "p de n" paga na data D → a última (n) cai em D + (n - p) meses
// e a renovação no mês seguinte. Contrato de 1 parcela (à vista ou avulso): não dá para saber (null).
export const dataRenovacao = (data, parcela, parcelas) => {
    if (!data || !parcelas || parcelas <= 1 || !parcela || parcela > parcelas) return null;
    return somarMeses(data, parcelas - parcela + 1);
};

// ---------- resumo do aluno ----------
/**
 * Junta os pagamentos de um aluno no "plano de agora": o último pagamento de plano e o Nutri do mesmo mês.
 * Devolve null sem pagamento pago. hoje = "AAAA-MM-DD".
 */
export const resumoPlanoTecace = (pagamentos = [], hoje = new Date().toISOString().slice(0, 10)) => {
    const porData = (a, b) => `${b.data} ${b.hora || ''}`.localeCompare(`${a.data} ${a.hora || ''}`);
    const pagos = pagamentos.filter(p => ehPago(p.status) && p.data && ehPlanoTecace(p.plano, p.parcelas)).sort(porData);
    if (pagos.length === 0) {
        // Só Nutri de convênio (ex.: NUTRI GYMPASS): mostra como Nutri, sem deixar ativo e sem renovação
        const conv = pagamentos.filter(p => ehPago(p.status) && p.data && ehNutriConvenioTecace(p.plano)).sort(porData)[0];
        if (!conv) return null;
        return {
            plano: conv.plano, grupo: 'NUTRI', nutri: true, convenio: true,
            dataNutri: conv.data, parcelaNutri: conv.parcela,
            parcela: conv.parcela, parcelas: conv.parcelas,
            valorPlano: conv.valor, valorNutri: 0, valorTotal: conv.valor || 0,
            forma: conv.forma || '', unidade: conv.unidade || '',
            ultimoPagamento: conv.data, diasSemPagar: diasEntre(hoje, conv.data),
            ativoPeloPagamento: false, parcelaUnica: !(conv.parcelas > 1), semPagamento: false,
            ultimaParcela: false, renovaEm: null, diasParaRenovar: null,
        };
    }
    const ultimaData = pagos[0].data;
    const doCiclo = pagos.filter(p => diasEntre(ultimaData, p.data) <= DIAS_MESMO_CICLO);
    const principal = doCiclo.find(p => !ehSoNutriTecace(p.plano)) || doCiclo[0];
    const nutri = doCiclo.find(p => p !== principal && ehSoNutriTecace(p.plano) && Math.abs(diasEntre(principal.data, p.data)) <= DIAS_NUTRI_JUNTO) || null;
    const diasSemPagar = diasEntre(hoje, ultimaData);
    // Pago de uma vez (parcela única, ex.: anual à vista): não dá para dizer que "parou de pagar" (360 de 10/12)
    const parcelaUnica = !(principal.parcelas > 1);
    const renova = dataRenovacao(principal.data, principal.parcela, principal.parcelas);
    return {
        plano: principal.plano,
        grupo: grupoPlanoTecace(principal.plano),
        nutri: Boolean(nutri) || ehSoNutriTecace(principal.plano),
        // Data e parcela do Nutri (aba Migração: "Migrou" = Nutri começou, parcela 1, depois de entrar no andamento)
        dataNutri: nutri ? nutri.data : (ehSoNutriTecace(principal.plano) ? principal.data : null),
        parcelaNutri: nutri ? nutri.parcela : (ehSoNutriTecace(principal.plano) ? principal.parcela : null),
        parcela: principal.parcela,
        parcelas: principal.parcelas,
        valorPlano: principal.valor,
        valorNutri: nutri ? nutri.valor : 0,
        valorTotal: Math.round(((principal.valor || 0) + (nutri ? nutri.valor || 0 : 0)) * 100) / 100,
        forma: principal.forma || '',
        unidade: principal.unidade || '',
        ultimoPagamento: ultimaData,
        diasSemPagar,
        ativoPeloPagamento: diasSemPagar <= DIAS_ATIVO_PAGAMENTO,
        parcelaUnica,
        semPagamento: !parcelaUnica && diasSemPagar > DIAS_ATIVO_PAGAMENTO,
        ultimaParcela: principal.parcelas > 1 && principal.parcela >= principal.parcelas,
        renovaEm: renova,
        diasParaRenovar: renova ? diasEntre(renova, hoje) : null,
    };
};

// "PLUS SLIM + NUTRI"
export const nomePlanoResumo = (r) => (!r ? '' : (r.nutri && !ehSoNutriTecace(r.plano) ? `${r.plano} + NUTRI` : r.plano));

// Quando o Nutri COMEÇOU (aba Migração do CRM): o pagamento PAGO de Nutri com parcela 1 mais recente.
// Sem parcela 1 entre os pagamentos lidos = o Nutri já vinha de antes (null).
export const inicioNutriTecace = (pagamentos = []) => {
    const inicios = pagamentos
        .filter(p => ehPago(p.status) && p.data && normalizar(p.plano).includes('NUTRI') && Number(p.parcela || 1) === 1)
        .map(p => p.data).sort();
    return inicios.length ? inicios[inicios.length - 1] : null;
};

// "ago/27"
export const mesCurto = (iso, locale = 'pt-BR') => {
    if (!iso) return '';
    const [a, m] = iso.split('-').map(Number);
    const nome = new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' }).replace('.', '');
    return `${nome}/${String(a).slice(2)}`;
};

// ---------- planilha → linhas da importação de alunos ----------
// Cabeçalho no formato que o Smart Paste de alunos já entende (parseSmartPaste): a leitura do CPF,
// telefone, e-mail e unidade fica exatamente a mesma da exportação de alunos.
const CABECALHO_ALUNOS = ['MATRÍCULA', 'NOME', 'EMAIL', 'TELEFONE', 'STATUS', 'DOCUMENTO', 'UNIDADE'];
const limpa = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();

/**
 * Agrupa os pagamentos por aluno. Devolve { texto, alunos } onde:
 * - texto = lista de alunos (uma linha por aluno) para o parseSmartPaste;
 * - alunos[i] = { pagamentos, resumo } da linha i do texto (mesma ordem).
 * Status da linha: ATIVO quando pagou nos últimos 35 dias; vazio (= não muda a situação) nos demais casos.
 */
export const alunosDoFaturamento = (pagamentos = [], hoje = new Date().toISOString().slice(0, 10)) => {
    const porAluno = new Map();
    pagamentos.forEach(p => {
        const chave = p.cpf || `NOME:${normalizar(p.nome)}`;
        if (!porAluno.has(chave)) porAluno.set(chave, []);
        porAluno.get(chave).push(p);
    });
    const linhas = [CABECALHO_ALUNOS.join('\t')];
    const alunos = [];
    porAluno.forEach(lista => {
        const ordenados = [...lista].sort((a, b) => `${b.data} ${b.hora}`.localeCompare(`${a.data} ${a.hora}`));
        const recente = ordenados[0];
        // Dados de contato: os do pagamento mais recente que tiver o campo preenchido
        const primeiro = (campo) => (ordenados.find(p => limpa(p[campo])) || {})[campo] || '';
        const resumo = resumoPlanoTecace(ordenados, hoje);
        const status = resumo?.ativoPeloPagamento ? 'ATIVO' : '';
        linhas.push([
            limpa(primeiro('matricula')), limpa(primeiro('nome')), limpa(primeiro('email')), limpa(primeiro('celular')),
            status, limpa(recente.cpf), limpa(recente.unidade_tecace),
        ].join('\t'));
        alunos.push({ pagamentos: ordenados, resumo });
    });
    return { texto: linhas.join('\n'), alunos };
};

// Pagamento → linha da tabela alunos_pagamentos_tecace (cpf e unidade = os finais da importação)
export const linhaPagamentoParaGravar = (p, cpf, unidade) => ({
    cpf,
    matricula: p.matricula || null,
    nome: p.nome || null,
    unidade,
    unidade_tecace: p.unidade_tecace || null,
    data: p.data,
    hora: p.hora || '',
    status: p.status || 'PAGO',
    plano: p.plano,
    parcela: p.parcela,
    parcelas: p.parcelas,
    valor_pago: p.valor,
    forma: p.forma || null,
});
