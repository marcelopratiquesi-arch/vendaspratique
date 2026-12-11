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
import { mudaDeMes } from './motivosTecace.js';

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
    const valor = Math.round(Number(item.valor || 0) * 100) / 100;
    const linha = {
        unidade: norm(pagamento.unidade),
        data: String(pagamento.data).slice(0, 10),
        matricula: aluno.matricula || pagamento.matricula || '',
        nome_aluno: norm(aluno.nome || pagamento.nome),
        cpf: chaveDocumento(aluno.cpf || pagamento.cpf),
        produto: item.nome,
        vendedor: norm(vendedor),
        valor,
        comissao: valor,
        quantidade: 1,
        conferiu: false,
        observacao: tx('Lançada pela conferência com o Tecace (pago em {dia}: {plano})', { dia: dataBR(pagamento.data), plano: pagamento.plano }),
        criado_por: criadoPor || 'SISTEMA',
    };
    const { error } = await supabase.from('vendas').insert([linha]);
    if (error) return { ok: false, erro: mensagemDaTrava(error) || error.message || String(error) };
    // CRM: igual à Nova Venda (contato com este CPF fecha sozinho). Nunca atrapalha a venda.
    try {
        await fecharContatosPelaVenda({ cpf: linha.cpf, unidade: linha.unidade, itens: [{ nomeItem: item.nome, tipo: item.tipo }], dia: linha.data });
    } catch (e) { console.warn('Lançar venda do Tecace: CRM', e?.message || e); }
    return { ok: true };
};

// ---------- Não é venda (4-A) ----------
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

export const marcarNaoEVenda = async (pagamento, motivo, nome) => {
    const { error } = await supabase.from(TABELA_IGNORADOS).insert([{
        pagamento_id: pagamento.id, unidade: norm(pagamento.unidade), motivo: String(motivo || '').trim(), marcado_por: nome || null,
    }]);
    if (error) return { ok: false, faltaSql: faltaTabela(error), erro: error.message || String(error) };
    return { ok: true };
};
