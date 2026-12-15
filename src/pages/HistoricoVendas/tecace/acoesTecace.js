// ==========================================
// AÇÕES DA CONFERÊNCIA COM O TECACE (decisões do dono 2-A, 3-A e 4-A, 11/12/2026)
// - Corrigir a data: só a data muda (valor e comissão não); a auditoria das vendas registra; mês pago continua travado.
//   Data nova em outro mês pede uma confirmação a mais (muda a meta e a comissão daquele mês).
// - Lançar a venda do pagamento: só escolhe o vendedor; item pela ligação Tecace × Catálogo, data do pagamento,
//   unidade onde foi pago, comissão do catálogo. O vínculo do aluno NÃO muda (o aluno frequenta qualquer unidade).
// - Não é venda: tira o pagamento das listas para sempre, com motivo (tabela tecace_pagamentos_ignorados).
// ==========================================
import { supabase } from '../../../supabaseClient.js';
import { chaveDocumento } from '../../../components/documento.js';
import { tx } from '../../../i18n/traduzir.js';
import { mensagemDaTrava } from '../../FechamentoCaixa/regrasPagamento.js';
import { pendenciasCadastroAluno } from '../../Alunos/utils.js';
import { fecharContatosPelaVenda } from '../../CrmVisitantes/compraDePlano.js';
import { formasDoCpf } from '../../Alunos/pagamentosTecace.js';
import { diaDaVenda } from './conferenciaTecace.js';
import { mudaDeMes, ehCompraNoSite, VENDEDOR_SITE } from './motivosTecace.js';
import { colaboradoresDasUnidades } from '../../CadastroGeral/vinculosEquipe.js';

const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const norm = (s) => String(s || '').trim().toUpperCase();

/** correcoes = [{ venda, novaData }]. Pergunta antes; devolve quantas mudaram. */
export const corrigirDatas = async (correcoes = []) => {
    const lista = correcoes.filter(c => c?.venda && c.novaData && c.novaData !== diaDaVenda(c.venda));
    if (!lista.length) return 0;
    const linhas = lista.slice(0, 12).map(c => `• ${c.venda.nome_aluno || c.venda.nome || ''} · ${c.venda.produto}: ${dataBR(diaDaVenda(c.venda))} → ${dataBR(c.novaData)}`);
    const resto = lista.length > 12 ? `\n${tx('... e mais {qtd}', { qtd: lista.length - 12 })}` : '';
    if (!window.confirm(`${tx('Corrigir a data de {qtd} venda(s) para o dia em que foi pago no Tecace?', { qtd: lista.length })}\n\n${linhas.join('\n')}${resto}\n\n${tx('Só a data muda: valor e comissão continuam iguais.')}`)) return 0;
    const outroMes = lista.filter(c => mudaDeMes(diaDaVenda(c.venda), c.novaData));
    if (outroMes.length && !window.confirm(tx('ATENÇÃO: {qtd} venda(s) vão mudar de MÊS ({ex}). Isso muda a meta e a comissão dos dois meses.\n\nConfirmar mesmo assim?', {
        qtd: outroMes.length, ex: outroMes.slice(0, 3).map(c => `${dataBR(diaDaVenda(c.venda))} → ${dataBR(c.novaData)}`).join(', '),
    }))) return 0;
    let ok = 0;
    const erros = [];
    for (const c of lista) {
        const { error } = await supabase.from('vendas').update({ data: c.novaData }).eq('id', c.venda.id);
        if (error) erros.push(`#${c.venda.id}: ${mensagemDaTrava(error) || error.message || ''}`);
        else ok += 1;
    }
    return { ok, erros };
};

/** Cadastro do aluno pelo CPF (para lançar a venda): { aluno, falta: [] } ou { aluno: null }. */
export const buscarAlunoParaVenda = async (cpf) => {
    const { data, error } = await supabase.from('alunos').select('*').in('cpf', formasDoCpf(chaveDocumento(cpf))).limit(2);
    if (error) throw error;
    if (!data?.length) return { aluno: null, falta: [] };
    return { aluno: data[0], falta: pendenciasCadastroAluno(data[0]) || [] };
};

/** Lança a venda do pagamento. item = linha do catálogo; vendedor = nome completo. Devolve { ok, erro }. */
export const lancarVendaDoPagamento = async ({ pagamento, aluno, item, vendedor, criadoPor }) => {
    const site = ehCompraNoSite(vendedor);
    const valor = site ? 0 : Math.round(Number(item.valor || 0) * 100) / 100; // compra no site: ninguém recebe comissão
    const linha = {
        unidade: norm(pagamento.unidade),
        data: String(pagamento.data).slice(0, 10),
        matricula: aluno.matricula || pagamento.matricula || '',
        nome_aluno: norm(aluno.nome || pagamento.nome),
        cpf: chaveDocumento(aluno.cpf || pagamento.cpf),
        produto: item.nome,
        vendedor: site ? VENDEDOR_SITE : norm(vendedor),
        valor,
        comissao: valor,
        quantidade: 1,
        conferiu: false,
        observacao: (site ? `${tx('Compra no site, sem comissão.')} ` : '') + tx('Lançada pela conferência com o Tecace (pago em {dia}: {plano})', { dia: dataBR(pagamento.data), plano: pagamento.plano }),
        criado_por: criadoPor || 'SISTEMA',
    };
    const { error } = await supabase.from('vendas').insert([linha]);
    if (error) return { ok: false, erro: mensagemDaTrava(error) || error.message || String(error) };
    // CRM: igual à Nova Venda (contato com este CPF fecha sozinho). Roda por trás: a tela não espera (11/12/2026).
    Promise.resolve()
        .then(() => fecharContatosPelaVenda({ cpf: linha.cpf, unidade: linha.unidade, itens: [{ nomeItem: item.nome, tipo: item.tipo }], dia: linha.data }))
        .catch(e => console.warn('Lançar venda do Tecace: CRM', e?.message || e));
    return { ok: true };
};

// ---------- Completar o cadastro na linha (11/12/2026) ----------
const limparTelefone = (t) => {
    let n = String(t || '').replace(/\D/g, '');
    if (n.length >= 12 && n.startsWith('55')) n = n.slice(2); // sem o 55 do Brasil (padrão do banco)
    return n;
};

/** Grava só os campos que faltavam. Devolve { ok, aluno } ou { ok: false, erro }. */
export const completarCadastroAluno = async (aluno, campos, falta = []) => {
    const mudar = {};
    if (falta.includes('nome')) {
        const nome = String(campos.nome || '').replace(/\s+/g, ' ').trim().toUpperCase();
        if (nome.split(' ').length < 2) return { ok: false, erro: tx('Escreva o nome completo.') };
        mudar.nome = nome;
    }
    if (falta.includes('data de nascimento')) {
        const d = String(campos.data_nascimento || '');
        const ano = Number(d.slice(0, 4));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || ano < 1900 || d > new Date().toISOString().slice(0, 10)) return { ok: false, erro: tx('Data de nascimento inválida.') };
        mudar.data_nascimento = d;
    }
    if (falta.includes('telefone')) {
        const t = limparTelefone(campos.telefone);
        if (t.length < 10 || t.length > 11) return { ok: false, erro: tx('Telefone inválido: DDD + número.') };
        mudar.telefone = t;
    }
    if (falta.includes('e-mail')) {
        const e = String(campos.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { ok: false, erro: tx('E-mail inválido.') };
        mudar.email = e;
    }
    if (!Object.keys(mudar).length) return { ok: false, erro: tx('Preencha o que falta.') };
    const { data, error } = await supabase.from('alunos').update(mudar).eq('id', aluno.id).select().single();
    if (error) {
        if (error.code === '23505') {
            const qual = /telefone/i.test(error.message || '') ? tx('telefone') : /email/i.test(error.message || '') ? tx('e-mail') : tx('dado');
            return { ok: false, erro: tx('Este {qual} já é de outro aluno: confira.', { qual }) };
        }
        return { ok: false, erro: error.message || String(error) };
    }
    return { ok: true, aluno: data || { ...aluno, ...mudar } };
};

// Equipe ativa de cada unidade, lida uma vez (antes era uma leitura por linha da lista)
const equipes = new Map();
export const equipeDaUnidade = (unidade) => {
    const u = norm(unidade);
    if (!equipes.has(u)) {
        equipes.set(u, colaboradoresDasUnidades([u], 'nome, ativo')
            .then((data) => (data || []).filter(c => c.ativo !== false).map(c => norm(c.nome)).sort((a, b) => a.localeCompare(b, 'pt-BR')))
            .catch(() => { equipes.delete(u); return []; }));
    }
    return equipes.get(u);
};

// ---------- Não é venda (4-A) ----------
// Vale só para ESTE pagamento (decisão do dono, 11/12/2026). Motivos prontos; "Outro" escreve.
export const MOTIVOS_NAO_E_VENDA = ['Comprou pelo site', 'Renovação', 'Cortesia', 'Pagamento de outro aluno', 'Lançado duas vezes no Tecace'];
const TABELA_IGNORADOS = 'tecace_pagamentos_ignorados';
const faltaTabela = (e) => Boolean(e) && (e.code === '42P01' || e.code === 'PGRST205' || /tecace_pagamentos_ignorados/i.test(e.message || ''));

export const AVISO_SEM_SQL_IGNORADOS = () => tx('Para guardar o "Não é venda", falta rodar o SQL 2026-12-11-tecace-nao-e-venda no banco.');

/** ids dos pagamentos marcados "Não é venda" (Set). Sem a tabela, Set vazio. */
export const lerIgnorados = async () => {
    const ids = new Set();
    for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase.from(TABELA_IGNORADOS).select('pagamento_id').range(de, de + 999);
        if (error) { if (!faltaTabela(error)) console.warn('Não é venda (Tecace)', error.message || error); return ids; }
        (data || []).forEach(r => ids.add(Number(r.pagamento_id)));
        if (!data || data.length < 1000) break;
    }
    return ids;
};

export const MOTIVO_TROCA_MANUAL = 'Troca de plano ou renovação (marcado à mão)';

/** Pagamentos que alguém marcou "É troca ou renovação" (para o sistema aprender): [{ id, cpfChave, matricula, unidade, data }] */
export const lerTrocasMarcadas = async () => {
    const ids = [];
    for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase.from(TABELA_IGNORADOS).select('pagamento_id').eq('motivo', MOTIVO_TROCA_MANUAL).range(de, de + 999);
        if (error) return [];
        ids.push(...(data || []).map(r => r.pagamento_id));
        if (!data || data.length < 1000) break;
    }
    const lista = [];
    for (let i = 0; i < ids.length; i += 200) {
        const { data } = await supabase.from('alunos_pagamentos_tecace').select('id, cpf, matricula, unidade, data').in('id', ids.slice(i, i + 200));
        (data || []).forEach(p => lista.push({ id: p.id, cpfChave: chaveDocumento(p.cpf), matricula: Number(String(p.matricula || '').replace(/\D/g, '')) || 0, unidade: norm(p.unidade), data: p.data }));
    }
    return lista;
};

export const marcarNaoEVenda = async (pagamento, motivo, nome) => {
    const { error } = await supabase.from(TABELA_IGNORADOS).insert([{
        pagamento_id: pagamento.id, unidade: norm(pagamento.unidade), motivo: String(motivo || '').trim(), marcado_por: nome || null,
    }]);
    if (error) return { ok: false, faltaSql: faltaTabela(error), erro: error.message || String(error) };
    return { ok: true };
};
