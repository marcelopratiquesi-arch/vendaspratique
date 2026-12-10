// Leitura e gravação do aviso de plano repetido (regra em planoRepetido.js). Nunca atrapalha a venda.
import { supabase } from '../../supabaseClient.js';
import { chaveDocumento, documentoCompleto, ehDocumentoEstrangeiro } from '../../components/documento.js';

// CPF só números; documento de fora com a sigla (10/12/2026)
const digitos = (v) => chaveDocumento(v);

// Compras de PLANO dos CPFs na rede. { linhas, completa } — sem o SQL: completa = false e linhas = null.
export const buscarPlanosDosCpfs = async (cpfs) => {
    const lista = [...new Set((cpfs || []).map(digitos).filter(documentoCompleto))];
    if (lista.length === 0) return { linhas: [], completa: true };
    const { data, error } = await supabase.rpc('planos_dos_alunos', { p_cpfs: lista.slice(0, 200) });
    if (!error) return { linhas: data || [], completa: true };
    console.warn('Plano repetido: consulta planos_dos_alunos indisponível (falta o SQL de 03/12/2026?)', error.message || error);
    return { linhas: null, completa: false };
};

// Nova Venda: um aluno. Sem o SQL usa a consulta da ficha do aluno (também na rede inteira). null = não deu para conferir.
export const buscarPlanosDoAluno = async (cpf) => {
    try {
        const res = await buscarPlanosDosCpfs([cpf]);
        if (res.completa) return res.linhas;
        const limpo = digitos(cpf);
        const formatado = ehDocumentoEstrangeiro(limpo) ? limpo : limpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        const { data, error } = await supabase.rpc('vendas_do_aluno', { p_cpf: limpo, p_cpf_formatado: formatado });
        if (error) throw error;
        return data || [];
    } catch (e) {
        console.warn('Plano repetido: não foi possível conferir as compras do aluno', e);
        return null;
    }
};

// Grava o motivo das vendas repetidas. Devolve false se não gravou (a venda continua salva).
export const gravarMotivoRepeticao = async (vendaIds, motivo, detalhe, informadoPor) => {
    const { error } = await supabase.from('vendas_repeticao_motivo').insert(
        vendaIds.map(id => ({ venda_id: String(id), motivo, detalhe: detalhe || null, informado_por: informadoPor || null }))
    );
    if (error) console.warn('Plano repetido: o motivo não foi gravado', error.message || error);
    return !error;
};
