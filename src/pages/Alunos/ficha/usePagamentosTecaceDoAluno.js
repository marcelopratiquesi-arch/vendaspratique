// Lê os pagamentos do Tecace do aluno (ficha do aluno, 10/12/2026)
import { useEffect, useState } from 'react';
import { buscarPagamentosDoAluno } from '../pagamentosTecace.js';

// Lê os pagamentos do Tecace do aluno UMA vez para a ficha toda (abas Planos e Produtos e o "bate com o Tecace")
export const usePagamentosTecaceDoAluno = (cpf) => {
    const [estado, setEstado] = useState({ carregando: true, pagamentos: [], faltaSql: false, erro: false });
    useEffect(() => {
        let vivo = true;
        if (!cpf) { setEstado({ carregando: false, pagamentos: [], faltaSql: false, erro: false }); return undefined; }
        setEstado(e => ({ ...e, carregando: true }));
        buscarPagamentosDoAluno(cpf)
            .then(r => { if (vivo) setEstado({ carregando: false, pagamentos: r.pagamentos, faltaSql: r.faltaSql, erro: false }); })
            .catch(err => { console.warn('Plano (Tecace) da ficha', err); if (vivo) setEstado({ carregando: false, pagamentos: [], faltaSql: false, erro: true }); });
        return () => { vivo = false; };
    }, [cpf]);
    return estado;
};

