// Motivo das vendas com ⚠️ e aviso do vendedor (11/12/2026; regras em motivosTecace.js). Só leitura.
// Usado pelo Histórico, Fechamento → Conferência e ficha do aluno: as três telas mostram o mesmo motivo.
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { chaveDocumento, documentoCompleto } from '../../../components/documento.js';
import { formasDoCpf } from '../../Alunos/pagamentosTecace.js';
import { diaDaVenda, ehAlertaTecace } from './conferenciaTecace.js';
import { motivoDaVenda, alertaVendedor, DIAS_PROCURA_MOTIVO } from './motivosTecace.js';
import { colaboradoresDasUnidades } from '../../CadastroGeral/vinculosEquipe.js';

const TABELA = 'alunos_pagamentos_tecace';
const COLUNAS = 'id, cpf, nome, matricula, unidade, data, status, plano, parcela, parcelas, valor_pago';
const lotes = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));
const somarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const doBanco = (r) => ({ ...r, valor: r.valor_pago == null ? 0 : Number(r.valor_pago) });

const lerPistas = async (alertas) => {
    const dias = alertas.map(diaDaVenda).filter(Boolean).sort();
    const de = somarDias(dias[0], -DIAS_PROCURA_MOTIVO);
    const ate = somarDias(dias[dias.length - 1], DIAS_PROCURA_MOTIVO);
    const cpfs = [...new Set(alertas.map(v => chaveDocumento(v.cpf)).filter(documentoCompleto))];
    const nomes = [...new Set(alertas.map(v => String(v.nome_aluno || v.nome || '').trim().toUpperCase()).filter(Boolean))];
    const pagamentos = [];
    for (const l of lotes(cpfs, 150)) {
        const { data, error } = await supabase.from(TABELA).select(COLUNAS).in('cpf', l.flatMap(formasDoCpf)).gte('data', de).lte('data', ate);
        if (error) throw error;
        pagamentos.push(...(data || []).map(doBanco));
    }
    const porNome = [];
    for (const l of lotes(nomes, 100)) {
        const { data, error } = await supabase.from(TABELA).select(COLUNAS).in('nome', l).gte('data', de).lte('data', ate);
        if (error) throw error;
        porNome.push(...(data || []).map(doBanco));
    }
    return { pagamentos, porNome };
};

const lerEquipe = async (unidades) => {
    if (!unidades.length) return [];
    // Quem trabalha na unidade como unidade extra também conta (15/12/2026)
    try { return await colaboradoresDasUnidades(unidades, 'nome, unidade, ativo, desligado_em'); } catch { /* campo desligado_em ainda não existe */ }
    return colaboradoresDasUnidades(unidades, 'nome, unidade, ativo');
};

/** vendas = as da tela (com tipoCatalogo, se tiver); etiquetas = { id: info }. Devolve as etiquetas com { motivo, vendedor }. */
export const useMotivosTecace = (vendas = [], etiquetas = {}) => {
    const alertas = useMemo(() => vendas.filter(v => ehAlertaTecace(etiquetas[v.id])), [vendas, etiquetas]);
    const chaveAlertas = alertas.map(v => `${v.id}:${chaveDocumento(v.cpf)}:${diaDaVenda(v)}:${v.produto}`).join('|');
    const unidades = useMemo(() => [...new Set(vendas.filter(v => etiquetas[v.id]).map(v => String(v.unidade || '').trim()).filter(Boolean))].sort(), [vendas, etiquetas]);
    const chaveUnidades = unidades.join('|');

    const [pistas, setPistas] = useState({ chave: '', pagamentos: [], porNome: [] });
    useEffect(() => {
        if (!chaveAlertas) return undefined;
        let vivo = true;
        lerPistas(alertas)
            .then(r => { if (vivo) setPistas({ chave: chaveAlertas, ...r }); })
            .catch(e => { console.warn('Motivo do Tecace: não deu para procurar', e?.message || e); if (vivo) setPistas({ chave: chaveAlertas, pagamentos: [], porNome: [], erro: true }); });
        return () => { vivo = false; };
        // a chave resume as vendas com ⚠️
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chaveAlertas]);

    const [equipe, setEquipe] = useState({ chave: '', lista: null });
    useEffect(() => {
        if (!chaveUnidades) return undefined;
        let vivo = true;
        lerEquipe(unidades)
            .then(l => { if (vivo) setEquipe({ chave: chaveUnidades, lista: l }); })
            .catch(e => { console.warn('Motivo do Tecace: equipe', e?.message || e); if (vivo) setEquipe({ chave: chaveUnidades, lista: null }); });
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chaveUnidades]);

    return useMemo(() => {
        // Relendo: usa as pistas anteriores (a venda que saiu do ⚠️ some sozinha; a tela não pisca)
        const temPistas = Boolean(pistas.chave) && !pistas.erro;
        const listaEquipe = equipe.chave ? equipe.lista : null;
        if (!temPistas && !listaEquipe) return etiquetas;
        const porCpf = new Map();
        pistas.pagamentos.forEach(p => {
            const c = chaveDocumento(p.cpf);
            if (!porCpf.has(c)) porCpf.set(c, []);
            porCpf.get(c).push(p);
        });
        const r = {};
        vendas.forEach(v => {
            const info = etiquetas[v.id];
            if (!info) return;
            const extra = {};
            if (temPistas && ehAlertaTecace(info) && !info.renovacao) {
                extra.motivo = motivoDaVenda(v, { pagamentosDoCpf: porCpf.get(chaveDocumento(v.cpf)) || [], pagamentosDoNome: pistas.porNome });
            }
            const av = alertaVendedor(v, listaEquipe);
            if (av) extra.vendedor = av;
            r[v.id] = Object.keys(extra).length ? { ...info, ...extra } : info;
        });
        return r;
    }, [vendas, etiquetas, pistas, equipe]);
};
