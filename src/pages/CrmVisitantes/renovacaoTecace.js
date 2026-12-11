// ==========================================
// ABA RENOVAÇÃO DO CRM — regras sem banco (decisões do dono, 10/12/2026: 1-A, 2-A e B, 3-A, 4-A; regra 35)
// Quem entra (pelos pagamentos do Tecace importados no Smart Paste de Alunos, resumoPlanoTecace):
//   - pagou plano nos últimos 35 dias (ativo pelo pagamento), sem ser só Nutri de convênio, E
//   - está na ÚLTIMA parcela (ex.: 12 de 12) OU renova nos próximos 30 dias (inclui quem já passou da data, ainda ativo).
// RENOVOU (automático, decisão 2-A): pagou plano com PARCELA 1 (contrato novo) no dia em que entrou na Renovação ou depois.
// Funciona igual à Migração/Resgate desde 16/11: PUXAR leva o aluno direto para o funil da recepcionista (Novo, etiqueta
// RENOVACAO), onde o contato é feito e conta na meta de 150 (decisão 3-A). A mensagem é a situação RENOVACAO do embaralhador.
// Teste: node scripts/teste-renovacao-crm.mjs
// ==========================================
import { chaveDocumento } from '../../components/documento.js';
import { DIAS_RENOVA_EM_BREVE } from '../Alunos/faturamentoTecace.js';
import { dataLocalISO, normalizarStatus } from './utils.js';

export const TIPO_RENOVACAO = 'RENOVACAO';

/** O aluno (resumo do plano no Tecace) está na janela da renovação? */
export const naJanelaDeRenovacao = (resumo) => Boolean(resumo)
    && !resumo.convenio
    && resumo.ativoPeloPagamento === true
    && (resumo.ultimaParcela === true || (resumo.diasParaRenovar != null && resumo.diasParaRenovar <= DIAS_RENOVA_EM_BREVE));

/** Renovou depois de "desde" (AAAA-MM-DD)? = último pagamento de plano é parcela 1 e foi pago no dia ou depois. */
export const renovouDesde = (resumo, desde) => Boolean(resumo && desde)
    && !resumo.convenio
    && Number(resumo.parcela || 0) === 1
    && String(resumo.ultimoPagamento || '') >= String(desde).slice(0, 10);

/**
 * Junta os alunos do Tecace (buscarResumosDaUnidade) com o cadastro (buscarAlunosPorCpf) e os contatos de renovação do funil.
 * tecace = [{ chave, cpf, nome, matricula, resumo }]; cadastro = Map(chave → { aluno_id, nome, cpf, telefone });
 * entradas = Map(chave → data AAAA-MM-DD em que o aluno foi puxado para a Renovação: contato RENOVACAO do funil).
 * Devolve as linhas: na janela da renovação OU que renovaram depois de entrar (para o "Renovaram").
 */
export const montarListaRenovacao = (tecace = [], cadastro = new Map(), entradas = new Map()) => {
    const linhas = [];
    (tecace || []).forEach(t => {
        const chave = t.chave || chaveDocumento(t.cpf);
        if (!chave) return;
        const entrou = entradas.get(chave) || null;
        const renovou = entrou ? renovouDesde(t.resumo, entrou) : false;
        if (!renovou && !naJanelaDeRenovacao(t.resumo)) return;
        const cad = cadastro.get(chave) || null;
        linhas.push({
            chave,
            aluno_id: cad?.aluno_id || `cpf:${chave}`,
            semCadastro: !cad,
            nome: cad?.nome || t.nome || '',
            cpf: cad?.cpf || t.cpf || '',
            telefone: cad?.telefone || '',
            matricula: t.matricula || '',
            resumo: t.resumo,
            renovou,
            entrou,
        });
    });
    return linhas;
};

/** Ordem do "Puxar": quem renova primeiro (já vencidos no topo). */
export const ordemDaRenovacao = (a, b) => {
    const da = a.resumo?.diasParaRenovar ?? 9999;
    const db = b.resumo?.diasParaRenovar ?? 9999;
    return da - db || String(a.nome || '').localeCompare(String(b.nome || ''));
};

/**
 * Contatos RENOVACAO do funil que já renovaram (para ir sozinhos para "Fechado", em nome de "Sistema", sem contar na meta).
 * leads = contatos da unidade; resumos = Map(chave do CPF → resumo do Tecace).
 * Devolve [{ lead, resumo }]. Só Novo, Em Contato e Perdido; a data de entrada é puxado_em (ou a criação do contato).
 */
export const renovadosNoFunil = (leads = [], resumos = new Map()) => (leads || [])
    .filter(l => String(l?.tipo_lead || '').toUpperCase() === TIPO_RENOVACAO && ['Novo', 'Em Contato', 'Perdido'].includes(normalizarStatus(l.status)))
    .map(l => {
        const resumo = resumos.get(chaveDocumento(l.cpf));
        const desde = dataLocalISO(l.puxado_em || l.criado_em || l.created_at);
        return resumo && desde && renovouDesde(resumo, desde) ? { lead: l, resumo } : null;
    })
    .filter(Boolean);
