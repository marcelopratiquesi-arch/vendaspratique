// Nomes que já vieram do Tecace (consulta tecace_nomes_pagamentos) + a ligação de cada um. Usado pela aba Catálogo → Tecace
// e pelo número vermelho "sem ligação" na aba.
import { useEffect, useState } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { chaveNomeTecace } from './ligacoesTecace.js';
import { carregarLigacoesTecace } from './useLigacoesTecace.js';

/** Nomes do Tecace + ligações. Usado também pelo número "sem ligação" na aba do catálogo. */
export const useNomesTecace = () => {
    const [estado, setEstado] = useState({ carregando: true, nomes: [], ligacoes: [], faltaSql: false, erro: '' });
    const recarregar = async () => {
        setEstado(e => ({ ...e, carregando: true }));
        const [lig, nomes] = await Promise.all([
            carregarLigacoesTecace(true),
            supabase.rpc('tecace_nomes_pagamentos'),
        ]);
        const faltaSql = lig.faltaSql || ['PGRST202', '42883'].includes(nomes.error?.code);
        setEstado({
            carregando: false,
            nomes: nomes.data || [],
            ligacoes: lig.linhas || [],
            faltaSql,
            erro: faltaSql ? '' : (nomes.error?.message || lig.erro || ''),
        });
    };
    useEffect(() => { recarregar(); }, []);
    return { ...estado, recarregar };
};

export const contarSemLigacao = ({ nomes = [], ligacoes = [] }) => {
    const ligados = new Set(ligacoes.map(l => chaveNomeTecace(l.nome_tecace)));
    return nomes.filter(n => !ligados.has(chaveNomeTecace(n.nome))).length;
};

