// ==========================================
// COLABORADOR EM VÁRIAS UNIDADES (15/12/2026, decisões do dono)
// Um cadastro só (CPF, conta Inter, telefone, setor e turno iguais) com uma lista de unidades, como o Mentor.
// A unidade que está no cadastro (`colaboradores.unidade`) é a PRINCIPAL; as outras ficam em `colaboradores_unidades`.
// Na tela, cada unidade da pessoa vira uma linha da lista da Equipe (`expandirEquipe`): assim Nova Venda, CRM, cobranças
// e relatórios, que filtram a equipe pela unidade, já enxergam a pessoa em todas as unidades dela.
// Quem vincula: Admin e Mentor (nas unidades dele) direto; o Líder PEDE e o Admin/Mentor aprovam.
// Líder tira a pessoa só da unidade dele; desligar da empresa é do cadastro (Admin/Mentor).
// SQL: sql/2026-12-15-colaborador-varias-unidades. Sem o SQL, tudo funciona como antes (uma unidade por pessoa).
// ==========================================
import { supabase } from '../../supabaseClient.js';
import { mesmaUnidade, setorTemTurno, expandirEquipe, cadastroBase, mesclarColaborador } from './vinculosRegras.js';
export { mesmaUnidade, setorTemTurno, expandirEquipe, cadastroBase, mesclarColaborador };

let avisouSemTabela = false;
const faltaSql = (erro) => Boolean(erro) && (erro.code === '42P01' || erro.code === 'PGRST205' || erro.code === 'PGRST202' || /colaboradores_unidades|equipe_(achar|vincular|tirar|pedir|decidir|pedidos|atualizar)/i.test(erro.message || ''));
export const semSqlVinculos = faltaSql;

// A tabela dos vínculos não usa o tempo real: quem muda avisa a tela por este evento e o App relê a Equipe
export const EVENTO_EQUIPE_MUDOU = 'pratique:equipe-mudou';
export const avisarEquipeMudou = () => window.dispatchEvent(new Event(EVENTO_EQUIPE_MUDOU));

/** Vínculos extras que a pessoa logada enxerga. Sem o SQL, devolve lista vazia (tudo como antes). */
export const lerVinculos = async () => {
    const { data, error } = await supabase.from('colaboradores_unidades').select('colaborador_id, unidade');
    if (error) {
        if (!avisouSemTabela) { avisouSemTabela = true; console.warn('Equipe: vínculos de unidade indisponíveis (rodar sql/2026-12-15-colaborador-varias-unidades).', error.message); }
        return [];
    }
    return data || [];
};

/** Equipe de uma ou mais unidades, já contando quem trabalha lá como unidade extra. Cada linha vem com `unidade` = a pedida. */
export const colaboradoresDasUnidades = async (unidades = [], colunas = '*') => {
    const lista = (Array.isArray(unidades) ? unidades : [unidades]).filter(Boolean);
    if (!lista.length) return [];
    const colunasComId = colunas === '*' || /\bid\b/.test(colunas) ? colunas : `id, ${colunas}`;
    const { data: vinc } = await supabase.from('colaboradores_unidades').select('colaborador_id, unidade').in('unidade', lista);
    const ids = [...new Set((vinc || []).map(v => v.colaborador_id))];
    const [principais, extras] = await Promise.all([
        supabase.from('colaboradores').select(colunasComId).in('unidade', lista),
        ids.length ? supabase.from('colaboradores').select(colunasComId).in('id', ids) : Promise.resolve({ data: [] }),
    ]);
    if (principais.error) throw principais.error;
    const porId = new Map();
    [...(principais.data || []), ...(extras.data || [])].forEach(c => porId.set(c.id, c));
    return expandirEquipe([...porId.values()], vinc || [], { permitidas: lista });
};

// ---------- Chamadas ao banco (as regras de quem pode estão nas funções) ----------
const chamar = async (nome, args) => {
    const { data, error } = await supabase.rpc(nome, args);
    if (error) throw Object.assign(new Error(faltaSql(error) ? 'Falta rodar o SQL 2026-12-15-colaborador-varias-unidades no Supabase.' : error.message), { falta: faltaSql(error) });
    return data;
};

/** Quem tem este CPF na Equipe: { id, nome, unidade, ativo, unidades[] } ou null. */
export const acharPorCpf = async (cpf) => {
    try {
        const data = await chamar('equipe_achar_por_cpf', { p_cpf: cpf });
        return (data || [])[0] || null;
    } catch (e) {
        console.warn('Equipe: não deu para achar o CPF pela consulta segura.', e.message);
        return null;
    }
};
/** Para a tela de cadastro (CPF primeiro): diz se o CPF está livre, já é de alguém, ou se não deu para conferir. */
export const consultarCpf = async (cpf) => {
    try {
        const pessoa = ((await chamar('equipe_achar_por_cpf', { p_cpf: cpf })) || [])[0] || null;
        return pessoa ? { status: 'achou', pessoa } : { status: 'livre' };
    } catch (e) {
        console.warn('Equipe: não deu para conferir o CPF antes de preencher.', e.message);
        return { status: 'erro' };
    }
};
export const vincularUnidade = (id, unidade) => chamar('equipe_vincular_unidade', { p_id: id, p_unidade: unidade });
export const tirarDaUnidade = (id, unidade) => chamar('equipe_tirar_da_unidade', { p_id: id, p_unidade: unidade });
export const pedirVinculo = (id, unidade, motivo) => chamar('equipe_pedir_vinculo', { p_id: id, p_unidade: unidade, p_motivo: motivo || null });
export const listarPedidos = async () => {
    try { return (await chamar('equipe_pedidos_listar', {})) || []; } catch (e) { if (!e.falta) console.warn('Equipe: pedidos de vínculo', e.message); return []; }
};
export const decidirPedido = (id, aprovar, resposta) => chamar('equipe_decidir_vinculo', { p_pedido: id, p_aprovar: aprovar, p_resposta: resposta || null });
/** Completa dados do cadastro compartilhado por quem só tem a unidade como extra (o banco libera só alguns campos). */
export const atualizarVinculado = async (id, campos) => {
    const permitido = ['telefone', 'tipo_conta', 'conta_inter', 'role', 'turno', 'cpf'];
    const limpos = Object.fromEntries(Object.entries(campos || {}).filter(([k]) => permitido.includes(k)));
    return chamar('equipe_atualizar_vinculado', { p_id: id, p_campos: limpos });
};
