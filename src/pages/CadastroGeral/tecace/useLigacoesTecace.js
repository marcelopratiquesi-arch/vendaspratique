// Leitura da tabela de ligação Tecace × Catálogo (tecace_catalogo). Uma vez por entrada; o Admin recarrega ao salvar.
// Sem o SQL (sql/2026-12-10-tecace-catalogo), tudo continua com a regra antiga pelo nome.
import { useEffect, useState } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { definirLigacoesTecace, ouvirLigacoesTecace, versaoLigacoesTecace } from './ligacoesTecace.js';

let carregando = null;
let faltaSql = false;

const ehFaltaTabela = (e) => ['42P01', 'PGRST205', 'PGRST202', '42883'].includes(e?.code) || /does not exist|schema cache/i.test(e?.message || '');

export const carregarLigacoesTecace = (forcar = false) => {
    if (carregando && !forcar) return carregando;
    carregando = (async () => {
        const { data, error } = await supabase.from('tecace_catalogo').select('id, nome_tecace, catalogo_id, ignorar, atualizado_por, atualizado_em, catalogo:catalogo_id(nome, tipo, ativo)');
        if (error) {
            faltaSql = ehFaltaTabela(error);
            if (!faltaSql) console.warn('Tecace × Catálogo: não deu para ler a ligação', error.message);
            definirLigacoesTecace([]);
            return { linhas: [], faltaSql, erro: faltaSql ? '' : error.message };
        }
        faltaSql = false;
        definirLigacoesTecace(data || []);
        return { linhas: data || [], faltaSql: false, erro: '' };
    })();
    return carregando;
};

export const faltaSqlLigacoesTecace = () => faltaSql;

/** Garante a leitura e devolve a versão (muda quando a ligação é recarregada): use nas dependências dos cálculos. */
export const useVersaoLigacoesTecace = () => {
    const [versao, setVersao] = useState(versaoLigacoesTecace());
    useEffect(() => {
        const parar = ouvirLigacoesTecace(setVersao);
        carregarLigacoesTecace();
        return parar;
    }, []);
    return versao;
};
