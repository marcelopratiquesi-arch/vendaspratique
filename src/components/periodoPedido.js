// ==========================================
// ABRIR UMA TELA JÁ NO PERÍODO CERTO (aba Perguntas, "Abrir no Dashboard" / "Abrir no Histórico"; 14/12/2026)
// Quem pede: pedirPeriodo('analise', { tipo: 'dia' | 'mes' | 'periodo', inicio, fim, mes, ano }). A tela aplica com
// usePeriodoPedido(tela, aplicarPeriodo), no mesmo formato do SeletorPeriodo. Só troca o filtro da tela: nada é gravado.
// ==========================================
import { useEffect, useRef, useState } from 'react';

const pedidos = {};
const EVENTO = 'pedir-periodo';

export const paraSeletor = ({ tipo, inicio, fim, mes, ano }) => {
    if (tipo === 'dia') return { preset: 'dia', tipo, dia: inicio };
    if (tipo === 'mes') return { preset: 'mes', tipo, mes, ano };
    return { preset: 'personalizado', tipo: 'periodo', inicio, fim };
};
export const pedirPeriodo = (tela, periodo) => {
    pedidos[tela] = paraSeletor(periodo);
    window.dispatchEvent(new CustomEvent(EVENTO, { detail: { tela } }));
};

// Chamar DEPOIS dos outros efeitos que mexem no período da tela (o pedido vale por último)
export const usePeriodoPedido = (tela, aplicar) => {
    const [pedido, setPedido] = useState(() => pedidos[tela] || null);
    const aplicarRef = useRef(aplicar);
    useEffect(() => { aplicarRef.current = aplicar; });
    useEffect(() => {
        const aoPedir = (e) => { if (e.detail?.tela === tela && pedidos[tela]) setPedido(pedidos[tela]); };
        window.addEventListener(EVENTO, aoPedir);
        return () => window.removeEventListener(EVENTO, aoPedir);
    }, [tela]);
    // O pedido só sai da fila depois de aplicado: trocar a unidade do topo monta a tela de novo, e a nova também precisa dele
    useEffect(() => {
        if (!pedido) return;
        if (pedidos[tela] === pedido) delete pedidos[tela];
        aplicarRef.current(pedido);
    }, [pedido, tela]);
};
