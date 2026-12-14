import { supabase } from '../../supabaseClient.js';
import { esconderPessoais } from './motor/texto.js';

// ==========================================
// ABA PERGUNTAS — o caderno e o que o Admin ensinou (sql/2026-12-14-perguntas)
// Cada pessoa grava e vota só na própria pergunta (funções do banco). Só o Admin lê o caderno e ensina.
// Sem o SQL rodado a aba responde do mesmo jeito e avisa que não está guardando.
// ==========================================
export const lerEnsino = async () => {
    const { data, error } = await supabase.from('perguntas_ensino').select('*').order('id', { ascending: true }).limit(1000);
    if (error) throw error;
    return { apelidos: (data || []).filter(x => x.tipo === 'apelido'), respostas: (data || []).filter(x => x.tipo === 'resposta') };
};

const cortar = (texto, n) => (texto ? esconderPessoais(texto).slice(0, n) : null);

// id = completa a mesma linha (a pessoa tocou num botão da resposta)
export const gravarPergunta = async ({ id = null, pergunta, r, unidade, sugestao = null }) => {
    const { data, error } = await supabase.rpc('perguntas_gravar', {
        p_pergunta: cortar(pergunta, 300), p_resposta: cortar(r.texto, 500), p_respondida: r.entendeu,
        p_unidade: unidade || null, p_sugestao: cortar(sugestao, 300), p_id: id,
    });
    if (error) throw error;
    if (!data) throw new Error('A pergunta não foi guardada');
    return data;
};

export const votarPergunta = async (id, voto, esperado = null) => {
    const { data, error } = await supabase.rpc('perguntas_votar', { p_id: id, p_voto: voto, p_esperado: cortar(esperado, 300) });
    if (error) throw error;
    if (!data) throw new Error('Pergunta não encontrada no caderno');
};

// Só o Admin: tudo que está em aberto e falhou + as 100 últimas
export const lerCaderno = async () => {
    const ler = () => supabase.from('perguntas_feitas').select('*').order('id', { ascending: false });
    const [aberto, ultimas] = await Promise.all([
        ler().eq('resolvida', false).or('respondida.eq.false,voto.eq.nao').limit(500),
        ler().limit(100),
    ]);
    if (aberto.error || ultimas.error) throw aberto.error || ultimas.error;
    return { aberto: aberto.data || [], ultimas: ultimas.data || [] };
};

const conferir = async (consulta) => {
    const { data, error } = await consulta.select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('O banco não aceitou a mudança');
};
export const marcarResolvidas = (ids) => conferir(supabase.from('perguntas_feitas').update({ resolvida: true }).in('id', ids));
export const apagarPerguntas = (ids) => conferir(supabase.from('perguntas_feitas').delete().in('id', ids));
export const salvarEnsino = (linha, id) => conferir(id ? supabase.from('perguntas_ensino').update(linha).eq('id', id) : supabase.from('perguntas_ensino').insert(linha));
export const apagarEnsino = (id) => conferir(supabase.from('perguntas_ensino').delete().eq('id', id));
