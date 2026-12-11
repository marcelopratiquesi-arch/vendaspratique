// BANCO BRUTO LEVE (04/12/2026, decisão do dono: vai receber milhares de alunos importados).
// O "estoque" (contato de lista, sem dona, em Novo) NÃO é mais baixado junto com a lista do CRM: o Banco Bruto é
// contado, buscado e paginado no banco (sql/2026-12-04-banco-bruto-leve).
import { useEffect, useState } from 'react';
import { supabase } from '../../supabaseClient.js';
import { ehContatoDeFila } from './utils.js';

export const ehEstoque = (lead) => String(lead?.origem || '') === 'CRM' && !lead?.puxado_em && !lead?.puxado_por
    && lead?.status === 'Novo' && !ehContatoDeFila(lead);

// A mesma regra, na busca do Supabase ("or" = basta uma para NÃO ser estoque)
export const FILTRO_FORA_DO_ESTOQUE = 'origem.is.null,origem.neq.CRM,puxado_em.not.is.null,puxado_por.not.is.null,status.is.null,status.neq.Novo,tipo_lead.in.("MIGRACAO","RESGATE","WELLHUB","RENOVACAO")';

export const consultarBancoBruto = async ({ unidade, busca = '', filtro = 'TODOS', antigos = false, limite = 50, offset = 0, soIds = false }) => {
    const { data, error } = await supabase.rpc('crm_banco_bruto', {
        p_unidade: unidade, p_busca: busca, p_filtro: filtro, p_antigos: antigos, p_limite: limite, p_offset: offset, p_so_ids: soIds
    });
    if (error) throw error;
    return data;
};

export const repetidosNoBancoBruto = async (unidade, cpfs, telefones) => {
    const { data, error } = await supabase.rpc('crm_banco_bruto_repetidos', { p_unidade: unidade, p_cpfs: cpfs, p_telefones: telefones });
    if (error) { console.warn('Banco Bruto: não foi possível conferir repetidos', error.message); return null; }
    return data;
};

/** Página atual do Banco Bruto. `versao` muda = busca de novo (a tela não pisca: mantém o que tinha). */
export const useBancoBruto = ({ ativo, unidade, busca, soErrados, pagina, porPagina, versao }) => {
    const [estado, setEstado] = useState({ chave: '', dados: null, erro: false });
    const [buscaPronta, setBuscaPronta] = useState(busca);
    useEffect(() => {
        const t = setTimeout(() => setBuscaPronta(busca), busca ? 350 : 0);
        return () => clearTimeout(t);
    }, [busca]);
    useEffect(() => {
        if (!ativo || !unidade) return undefined;
        let cancelado = false;
        consultarBancoBruto({ unidade, busca: buscaPronta, filtro: soErrados ? 'ERRADOS' : 'TODOS', limite: porPagina, offset: (pagina - 1) * porPagina })
            .then(dados => { if (!cancelado) setEstado({ chave: unidade, dados, erro: false }); })
            .catch(error => {
                console.error('Banco Bruto: erro ao consultar', error);
                if (!cancelado) setEstado({ chave: unidade, dados: null, erro: true });
            });
        return () => { cancelado = true; };
    }, [ativo, unidade, buscaPronta, soErrados, pagina, porPagina, versao]);
    // Nunca mostrar o Banco Bruto de outra unidade
    return estado.chave === unidade ? estado : { chave: unidade, dados: null, erro: false };
};
