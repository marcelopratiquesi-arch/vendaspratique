// ==========================================
// FICHA DO ALUNO: etiquetas do Tecace pela REGRA ÚNICA (10/12/2026, decisão do dono 1-A)
// A ficha diz o mesmo que o Histórico e o Fechamento → Conferência: conferirVendas (HistoricoVendas/tecace/conferenciaTecace.js).
// Os pagamentos já são os do aluno (lidos uma vez na ficha). Para saber se a unidade já importou aquele dia, lê só:
// o primeiro e o último dia importado de cada unidade das vendas e, para cada dia de venda, se existe algum pagamento.
// ==========================================
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { conferirVendas, diaDaVenda, chaveUnidadeTecace } from '../../HistoricoVendas/tecace/conferenciaTecace.js';
import { normalizeString } from '../../HistoricoVendas/utils.js';
import { useVersaoLigacoesTecace } from '../../CadastroGeral/tecace/useLigacoesTecace.js';

const TABELA = 'alunos_pagamentos_tecace';
const VAZIO = {};

const lerCobertura = async (vendas) => {
    const porUnidade = new Map();
    vendas.forEach(v => {
        const u = String(v.unidade || '').trim();
        const d = diaDaVenda(v);
        if (!u || !d) return;
        if (!porUnidade.has(u)) porUnidade.set(u, new Set());
        porUnidade.get(u).add(d);
    });
    const cobertura = {};
    await Promise.all([...porUnidade].map(async ([u, dias]) => {
        const base = () => supabase.from(TABELA).select('data').eq('unidade', u);
        const [pri, ult] = await Promise.all([
            base().order('data', { ascending: true }).limit(1),
            base().order('data', { ascending: false }).limit(1),
        ]);
        if (pri.error) throw pri.error;
        if (!pri.data?.[0]?.data || !ult.data?.[0]?.data) return;
        const presentes = await Promise.all([...dias].map(async d => {
            const { data } = await base().eq('data', d).limit(1);
            return data?.length ? d : null;
        }));
        cobertura[chaveUnidadeTecace(u)] = {
            de: String(pri.data[0].data).slice(0, 10),
            ate: String(ult.data[0].data).slice(0, 10),
            dias: new Set(presentes.filter(Boolean)),
        };
    }));
    return cobertura;
};

/** vendas = planos + produtos da ficha; pagamentos = do aluno; catalogo = [{ nome, tipo }]. Devolve { [id]: { estado, pagamento } }. */
export const useEtiquetasTecaceDaFicha = (vendas, pagamentos, catalogo) => {
    const chave = useMemo(() => (pagamentos?.length ? vendas.map(v => `${v.id}:${v.unidade}:${diaDaVenda(v)}`).join('|') : ''), [vendas, pagamentos]);
    const [cob, setCob] = useState({ chave: '', cobertura: null });
    const versaoLig = useVersaoLigacoesTecace(); // ligação Tecace × Catálogo: recalcula quando chega ou muda
    useEffect(() => {
        if (!chave) return undefined;
        let vivo = true;
        lerCobertura(vendas)
            .then(c => { if (vivo) setCob({ chave, cobertura: c }); })
            .catch(e => { console.warn('Etiquetas do Tecace na ficha:', e?.message || e); if (vivo) setCob({ chave, cobertura: {} }); });
        return () => { vivo = false; };
        // a chave resume as vendas (id, unidade e dia)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chave]);

    return useMemo(() => {
        if (!chave || cob.chave !== chave || !cob.cobertura) return VAZIO;
        // o mesmo tipo do catálogo que o Histórico usa (nome normalizado)
        const tipos = new Map((catalogo || []).map(c => [normalizeString(c.nome || ''), c.tipo]));
        const comTipo = vendas.map(v => ({ ...v, tipoCatalogo: tipos.get(normalizeString(v.produto || '')) || 'outro' }));
        return conferirVendas(comTipo, pagamentos, cob.cobertura);
        // versaoLig: a ligação Tecace × Catálogo mudou (mesmoItem lê dela)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chave, cob, vendas, pagamentos, catalogo, versaoLig]);
};
