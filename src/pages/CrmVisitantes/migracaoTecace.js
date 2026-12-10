// ==========================================
// ABA MIGRAÇÃO + PLANO DO TECACE (decisão 4 do dono, 10/12/2026)
// A aba Migração olhava só o último plano vendido no SISTEMA. Quem renova direto no Tecace (planilha de
// Faturamento importada no Smart Paste de Alunos) passa a contar também:
//  - pagou plano no Tecace nos últimos 35 dias (ativo pelo pagamento) → o plano do Tecace vale como
//    "último plano", com "(TECACE)" no nome; se a venda do sistema for MAIS NOVA que o último pagamento
//    do Tecace, vale a venda do sistema (a planilha pode estar desatualizada);
//  - plano do Tecace SEM Nutri → é alvo da Migração (mesmo que nunca tenha comprado pelo sistema);
//  - plano do Tecace COM Nutri → sai da lista; vira "Migrou" só se o Nutri COMEÇOU (parcela 1) depois de o
//    aluno entrar no andamento da Migração (a conta do "Migrou" continua na AbaMigracao).
// Pagamento antigo (mais de 35 dias) não muda nada. Só leitura: não mexe em vendas, comissão nem metas.
// ==========================================
import { chaveDocumento } from '../../components/documento.js';
import { nomePlanoResumo } from '../Alunos/faturamentoTecace.js';

export const SUFIXO_TECACE = ' (TECACE)';

const doTecace = (t) => ({
    ultimo_plano: `${nomePlanoResumo(t.resumo)}${SUFIXO_TECACE}`,
    // Com Nutri: a "compra" é o começo do Nutri (sem começo no período lido = já tinha Nutri → sai da lista)
    data_compra: t.resumo.nutri ? (t.inicioNutri || null) : t.resumo.ultimoPagamento,
    tecace: true,
});

/**
 * lista = alunos da consulta crm_migracao_alunos ({ aluno_id, nome, cpf, telefone, ultimo_plano, data_compra });
 * tecace = [{ chave, cpf, nome, matricula, resumo, inicioNutri }] (buscarResumosDaUnidade);
 * cadastro = Map(chave do CPF → { aluno_id, nome, cpf, telefone }) dos alunos que só aparecem no Tecace.
 * Devolve a lista no mesmo formato, já com o Tecace.
 */
export const mesclarMigracaoTecace = (lista = [], tecace = [], cadastro = new Map()) => {
    const ativos = new Map((tecace || []).filter(t => t?.resumo?.ativoPeloPagamento && t.chave).map(t => [t.chave, t]));
    if (ativos.size === 0) return lista || [];
    const usados = new Set();
    const saida = (lista || []).map(a => {
        const chave = chaveDocumento(a.cpf);
        const t = chave ? ativos.get(chave) : null;
        if (!t) return a;
        usados.add(chave);
        // Venda do sistema mais nova que o último pagamento do Tecace: vale a venda
        if (a.data_compra && String(a.data_compra) > String(t.resumo.ultimoPagamento || '')) return a;
        return { ...a, ...doTecace(t) };
    });
    ativos.forEach((t, chave) => {
        if (usados.has(chave)) return;
        const al = cadastro.get(chave);
        if (!al?.aluno_id) return; // sem cadastro no sistema não dá para puxar (a fila é pelo aluno)
        if (saida.some(a => a.aluno_id === al.aluno_id)) return;
        saida.push({ aluno_id: al.aluno_id, nome: al.nome || t.nome, cpf: al.cpf || t.cpf, telefone: al.telefone || '', matricula: t.matricula || '', ...doTecace(t) });
    });
    return saida;
};

/** CPFs do Tecace (ativos pelo pagamento) que não estão na lista do sistema: precisam do cadastro. */
export const cpfsSoNoTecace = (lista = [], tecace = []) => {
    const naLista = new Set((lista || []).map(a => chaveDocumento(a.cpf)).filter(Boolean));
    return (tecace || []).filter(t => t?.resumo?.ativoPeloPagamento && t.chave && !naLista.has(t.chave)).map(t => t.chave);
};
