// A venda está no período escolhido? Regra única do Dashboard e da aba Perguntas (14/12/2026): as duas usam esta
// função para o número da resposta ser sempre o mesmo da tela. Saiu do index.jsx sem mudar nenhuma conta.
import { safeIsoDate } from './utils.js';

export const vendaNoPeriodo = (v, { tipoFiltro, filtroMes = 'TODOS', filtroAno = 'TODOS', dataInicio = '', dataFim = '', diaEspecifico = '' }) => {
    if (!v.data && !v.created_at) return false;
    const partes = safeIsoDate(v.data || v.created_at).split('-');
    if (partes.length !== 3) return false;
    let [y, m, d] = partes;
    if (partes[2].length === 4) { y = partes[2]; m = partes[1]; d = partes[0]; }
    const dia = `${y}-${m}-${d}`;
    if (tipoFiltro === 'mes') return (filtroMes === 'TODOS' || m === filtroMes) && (filtroAno === 'TODOS' || y === filtroAno);
    if (tipoFiltro === 'periodo') return (!dataInicio || dia >= dataInicio) && (!dataFim || dia <= dataFim);
    if (tipoFiltro === 'dia') return !diaEspecifico || dia === diaEspecifico;
    return true;
};
