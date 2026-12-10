// =====================================================================
// CORRIGIR O CPF DE UM ALUNO JÁ CADASTRADO (decisão do dono, 09/12/2026)
// Qualquer login, qualquer unidade (o cadastro é um só para a rede). Motivo obrigatório.
// Quem faz a troca é o banco (função segura corrigir_cpf_aluno): leva junto as vendas,
// avaliações, contato do CRM e "Não contatar" que estavam com o CPF antigo, inclusive em
// mês com comissão já aprovada (só o CPF muda; valor e comissão não).
// CPF novo que já é de outro aluno = bloqueado (juntar cadastros é com o Admin).
// SQL: sql/2026-12-09-corrigir-cpf/ (sem ele, o CPF continua sem poder ser corrigido e a tela avisa).
// =====================================================================
import { supabase } from '../../supabaseClient.js';
import { tx } from '../../i18n/traduzir.js';
import { mascaraCPF } from '../CadastroGeral/utilsAlunos.js';
import { chaveDocumento } from '../../components/documento.js';

// Mudou o CPF? (compara só os números: "111.444.777-35" = "11144477735").
// Documento de fora (10/12/2026) compara com a sigla: "US123456789" ≠ "123456789".
export const cpfMudou = (antigo, novo) => {
    const a = chaveDocumento(antigo);
    const n = chaveDocumento(novo);
    return Boolean(a) && Boolean(n) && a !== n;
};

const faltaOSql = (error) => Boolean(error) && (error.code === 'PGRST202' || error.code === '42883'
    || /could not find the function|schema cache|corrigir_cpf_aluno/i.test(String(error.message || '')));

export const MENSAGEM_FALTA_SQL = 'A correção de CPF ainda não foi ligada no banco (falta rodar o SQL de 09/12/2026). Fale com o administrador.';

// Traduz a resposta da prévia em uma frase para a tela
export const mensagemDaPrevia = (previa, cpfNovo) => {
    if (!previa || previa.ok) return '';
    if (previa.erro === 'CPF_DE_OUTRO_ALUNO') {
        return tx('🚨 BLOQUEADO: O CPF {cpf} já é de {nome}. Se for a mesma pessoa cadastrada duas vezes, peça ao Admin para juntar os cadastros.', { cpf: mascaraCPF(cpfNovo), nome: String(previa.conflito_nome || '').toUpperCase() });
    }
    if (previa.erro === 'CPF_INVALIDO') return tx('O CPF digitado não é válido. Confira os números.');
    if (previa.erro === 'CPF_IGUAL') return tx('O CPF novo é igual ao atual.');
    if (previa.erro === 'ALUNO_NAO_ENCONTRADO') return tx('Aluno não encontrado. Feche a janela e abra de novo.');
    return tx('Não foi possível conferir o CPF novo.');
};

// Só conta o que vai junto (não muda nada). Devolve { ok, previa } ou { ok: false, erro }
export const previaCorrecaoCpf = async (alunoId, cpfNovo) => {
    const { data, error } = await supabase.rpc('corrigir_cpf_aluno_previa', { p_aluno_id: alunoId, p_cpf_novo: chaveDocumento(cpfNovo) });
    if (error) {
        if (faltaOSql(error)) return { ok: false, erro: tx(MENSAGEM_FALTA_SQL) };
        console.error('Prévia da correção de CPF:', error);
        return { ok: false, erro: tx('Não foi possível conferir o CPF novo. Verifique sua conexão.') };
    }
    // O banco já está com o CPF novo (ex.: a correção entrou e a gravação do resto falhou): só gravar o resto
    if (data?.erro === 'CPF_IGUAL') return { ok: true, jaCorrigido: true };
    if (!data?.ok) return { ok: false, erro: mensagemDaPrevia(data, cpfNovo) };
    return { ok: true, previa: data };
};

// Faz a troca. Devolve { ok, resultado } ou { ok: false, erro }
export const corrigirCpfAluno = async (alunoId, cpfNovo, motivo) => {
    const { data, error } = await supabase.rpc('corrigir_cpf_aluno', {
        p_aluno_id: alunoId, p_cpf_novo: chaveDocumento(cpfNovo), p_motivo: String(motivo || '').trim(),
    });
    if (error) {
        if (faltaOSql(error)) return { ok: false, erro: tx(MENSAGEM_FALTA_SQL) };
        console.error('Correção de CPF:', error);
        // As mensagens do banco já vêm em português claro (ex.: "O CPF ... já é de FULANO")
        return { ok: false, erro: error.message || tx('Não foi possível corrigir o CPF.') };
    }
    return { ok: true, resultado: data };
};

// Frase do que vai junto, para a janela de confirmação e o aviso final
export const resumoDoQueVaiJunto = (p) => {
    const partes = [];
    if (p?.vendas) partes.push(tx('{n} venda(s)', { n: p.vendas }));
    if (p?.avaliacoes) partes.push(tx('{n} avaliação(ões)', { n: p.avaliacoes }));
    if (p?.contatos_crm) partes.push(tx('{n} contato(s) do CRM', { n: p.contatos_crm }));
    if (p?.nao_contatar) partes.push(tx('o registro do "Não contatar"'));
    return partes.length ? partes.join(' · ') : tx('nenhuma venda, avaliação ou contato com o CPF antigo');
};
