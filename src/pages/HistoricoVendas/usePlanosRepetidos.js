// "Também adquiriu há X dias" no Histórico (03/12/2026). Consulta só os CPFs das linhas da página.
import { useEffect, useMemo, useState } from 'react';
import { classificar, compraAnterior } from '../Lancamentos/planoRepetido.js';
import { buscarPlanosDosCpfs } from '../Lancamentos/comprasDePlanoDoAluno.js';
import { normalizeString } from './utils.js';
import { chaveDocumento, documentoCompleto } from '../../components/documento.js';

// CPF só números; documento de fora com a sigla (10/12/2026)
const digitos = (v) => chaveDocumento(v);

export const usePlanosRepetidos = (linhas, mapCatalogo, vendasCarregadas) => {
    // Só linhas de plano com CPF
    const planos = linhas.filter(v => documentoCompleto(digitos(v.cpf)) && classificar(v.produto, mapCatalogo.get(normalizeString(v.produto || ''))?.tipo || 'outro'));
    const chave = planos.map(v => `${v.id}:${digitos(v.cpf)}:${v.produto}:${v.data}`).join('|');
    const [busca, setBusca] = useState({ chave: '', linhas: null });

    useEffect(() => {
        if (!chave) return undefined;
        let ativo = true;
        buscarPlanosDosCpfs(chave.split('|').map(p => p.split(':')[1])).then(res => { if (ativo) setBusca({ chave, linhas: res.linhas }); });
        return () => { ativo = false; };
    }, [chave]);

    return useMemo(() => {
        // Sem o SQL: usa as vendas que a tela já tem (90 dias, só as unidades que a pessoa vê)
        const compras = busca.linhas || (vendasCarregadas || []).filter(v => classificar(v.produto, mapCatalogo.get(normalizeString(v.produto || ''))?.tipo || 'outro'));
        const porCpf = new Map();
        compras.forEach(c => {
            const cpf = digitos(c.cpf);
            if (!porCpf.has(cpf)) porCpf.set(cpf, []);
            porCpf.get(cpf).push(c);
        });
        const resultado = {};
        planos.forEach(v => {
            const minhas = porCpf.get(digitos(v.cpf)) || [];
            const anterior = compraAnterior(v, minhas);
            if (!anterior) return;
            const propria = minhas.find(c => String(c.id) === String(v.id));
            resultado[v.id] = { ...anterior, motivoDaVenda: propria?.motivo || null, detalheDaVenda: propria?.detalhe || null, informadoPor: propria?.informado_por || null };
        });
        return resultado;
        // "planos" é recalculado a cada desenho; a chave diz quando mudou de verdade
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chave, busca, vendasCarregadas, mapCatalogo]);
};
