// ==========================================
// CONFERIR COM O TECACE (10/12/2026, decisões do dono 1-C, 2-B, 3-A, 4-B)
// - A marca de conferido é a de sempre (vendas.conferiu / conferido_por / conferido_em): ficha do aluno = Fechamento.
// - ✓ (CONFIRMADA): pode conferir várias de uma vez ("Conferir as ✓").
// - ⚠️ (MENSALIDADE ou NAO_ACHADA): só uma por uma, com MOTIVO.
// - "Aguardando a importação" e sem etiqueta: conferem como hoje, sem motivo (decisão 3-A).
// - O que foi conferido com etiqueta fica guardado em vendas_conferencia_tecace (relatório por líder, Etapa 2).
//   Sem o SQL (sql/2026-12-10-conferencia-tecace/) a conferência funciona e avisa que o motivo não foi guardado.
// Só a gravação (sem tela). Regras das etiquetas: HistoricoVendas/tecace/conferenciaTecace.js (regra única).
// ==========================================
import { tx } from '../../../i18n/traduzir.js';

export const TABELA_CONFERENCIA_TECACE = 'vendas_conferencia_tecace';
export const OUTRO_MOTIVO = 'Outro';
// Motivos escolhidos pelo dono (10/12/2026). O banco guarda o texto em português.
export const MOTIVOS_TECACE = ['Pagamento em outro dia', 'Lançado no aluno errado, já corrigi', OUTRO_MOTIVO];
// Venda que "parece renovação" (11/12/2026): só confere se foi venda de verdade; se for renovação, apaga no Histórico
export const MOTIVOS_RENOVACAO = ['Foi venda: o consultor fez a troca de plano', 'Foi venda: o aluno tinha cancelado e voltou', OUTRO_MOTIVO];

export const motivoFinal = (escolhido, texto) => {
    if (!escolhido) return '';
    if (escolhido !== OUTRO_MOTIVO) return escolhido;
    const t = String(texto || '').trim();
    return t ? `${OUTRO_MOTIVO}: ${t}` : '';
};

const faltaTabela = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|Could not find the table/i.test(e.message || ''));

/** Guarda a conferência com etiqueta. linhas = [{ venda_id, unidade, situacao, motivo }]. Devolve { ok, faltaSql, erro }. */
export const guardarConferenciaTecace = async (supabase, linhas, nome) => {
    if (!linhas.length) return { ok: true };
    const { error } = await supabase.from(TABELA_CONFERENCIA_TECACE)
        .insert(linhas.map(l => ({ ...l, motivo: l.motivo || null, conferido_por: nome || null })));
    if (!error) return { ok: true };
    if (faltaTabela(error)) {
        console.warn('Conferência com o Tecace: rode o SQL sql/2026-12-10-conferencia-tecace/ para guardar os motivos.');
        return { ok: false, faltaSql: true };
    }
    return { ok: false, erro: error };
};

export const AVISO_SEM_SQL_TECACE = () => tx('Conferida. O motivo não foi guardado: falta rodar o SQL da conferência com o Tecace (sql/2026-12-10-conferencia-tecace).');

/**
 * Marca as vendas como conferidas (o mesmo update do Fechamento) e guarda a situação do Tecace.
 * vendas = [{ id, unidade }]; situacao/motivo valem para todas. Devolve { ok, erro, faltaSql, conferido_por, conferido_em }.
 * Ordem: primeiro o motivo (se o banco recusar por permissão, nada é marcado), depois a marca de conferido.
 */
export const conferirVendasComTecace = async (supabase, vendas, { situacao, motivo, nome }) => {
    const unidade = (v) => String(v.unidade || '').trim().toUpperCase();
    const guardado = situacao
        ? await guardarConferenciaTecace(supabase, vendas.map(v => ({ venda_id: v.id, unidade: unidade(v), situacao, motivo })), nome)
        : { ok: true };
    if (!guardado.ok && !guardado.faltaSql) return { ok: false, erro: guardado.erro };
    const conferido_por = nome || null;
    const conferido_em = new Date().toISOString();
    const { error } = await supabase.from('vendas').update({ conferiu: true, conferido_por, conferido_em }).in('id', vendas.map(v => v.id));
    if (error) return { ok: false, erro: error };
    return { ok: true, faltaSql: Boolean(guardado.faltaSql), conferido_por, conferido_em };
};
