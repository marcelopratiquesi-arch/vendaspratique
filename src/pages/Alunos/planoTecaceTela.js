// Peças do "Plano (Tecace)" que não são tela (10/12/2026): formatação, aviso e leitura da página da lista.
import { useEffect, useState } from 'react';
import { chaveDocumento } from '../../components/documento.js';
import { buscarPlanosTecace } from './pagamentosTecace.js';
import { tx, localeAtual } from '../../i18n/traduzir.js';

export const dinheiro = (v) => Number(v || 0).toLocaleString(localeAtual(), { style: 'currency', currency: 'BRL' });
export const dataCurta = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

// Planos do Tecace dos alunos da página. Devolve { porCpf: Map, faltaSql }.
export const usePlanosTecace = (alunos = []) => {
    const chave = alunos.map(a => chaveDocumento(a.cpf)).filter(Boolean).sort().join(',');
    const [estado, setEstado] = useState({ porCpf: new Map(), faltaSql: false });
    useEffect(() => {
        if (!chave) { setEstado({ porCpf: new Map(), faltaSql: false }); return undefined; }
        const controle = new AbortController();
        buscarPlanosTecace(chave.split(','), { sinal: controle.signal })
            .then(r => { if (!controle.signal.aborted) setEstado(r); })
            .catch(err => { if (!controle.signal.aborted) console.warn('Plano (Tecace): não consegui ler', err); });
        return () => controle.abort();
    }, [chave]);
    return estado;
};

export const textoAvisoSemSql = () => tx("Plano (Tecace): falta rodar o SQL 2026-12-10-plano-tecace no banco.");
