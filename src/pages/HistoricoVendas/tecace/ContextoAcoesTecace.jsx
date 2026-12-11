// Botões da conferência com o Tecace (11/12/2026): cada tela (Histórico, Fechamento, ficha do aluno) põe este provedor
// em volta da lista; a etiqueta da venda usa os botões dele. Sem provedor, a etiqueta só mostra o motivo.
import React, { useMemo, useState } from 'react';
import JanelaEditarVendaFicha from '../../Alunos/ficha/JanelaEditarVendaFicha.jsx';
import { avisar } from '../../../components/avisar.js';
import { tx } from '../../../i18n/traduzir.js';
import { corrigirDatas } from './acoesTecace.js';

import { Contexto } from './contextoTecace.js';

/** podeEditar(venda) = permissão 204 na unidade da venda; onMudou = recarregar a lista (a ficha precisa; o App atualiza sozinho). */
export const ProvedorAcoesTecace = ({ catalogo = [], podeEditar = () => false, onMudou, children }) => {
    const [editando, setEditando] = useState(null);
    const valor = useMemo(() => {
        const corrigir = async (pares) => {
            const r = await corrigirDatas(pares.filter(p => podeEditar(p.venda)));
            if (!r) return;
            if (r.ok) avisar(tx('{qtd} venda(s) com a data corrigida.', { qtd: r.ok }), 'sucesso');
            if (r.erros?.length) avisar(tx('Não deu para corrigir {qtd}: {erros}', { qtd: r.erros.length, erros: r.erros.slice(0, 3).join(' · ') }), 'erro');
            if (r.ok) onMudou?.();
        };
        return {
            catalogo,
            podeEditar,
            corrigirData: (venda, novaData) => corrigir([{ venda, novaData }]),
            corrigirVarias: corrigir,
            abrirEdicao: (venda, inicial, motivo) => setEditando({ venda, inicial, motivo }),
        };
    }, [podeEditar, onMudou, catalogo]);
    return (
        <Contexto.Provider value={valor}>
            {children}
            {editando && (
                <JanelaEditarVendaFicha venda={editando.venda} catalogo={catalogo} inicial={editando.inicial} motivoInicial={editando.motivo}
                    onFechar={() => setEditando(null)} onSalvou={() => onMudou?.()} />
            )}
        </Contexto.Provider>
    );
};
