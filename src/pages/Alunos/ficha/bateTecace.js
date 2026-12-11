// ==========================================
// FICHA DO ALUNO: a venda do sistema "bate com o Tecace"? (decisão do dono 6-A, 10/12/2026)
// Ao lado de cada venda: ✓ quando existe pagamento PAGO no Tecace com o mesmo item até 1 dia antes/depois;
// ⚠️ quando não existe. Só AVISA, nunca bloqueia (o nome pode ser escrito diferente nos dois sistemas).
// Só marca vendas de meses em que este aluno tem algum pagamento importado: antes da importação não dá para saber.
// Só regras (sem tela e sem banco): teste em scripts/teste-ficha-vendas.mjs
// ==========================================
import { normalizar, diasEntre } from '../../FechamentoCaixa/tecace/cruzarTecace.js';
import { ehPago } from '../faturamentoTecace.js';

export const DIAS_TOLERANCIA_TECACE = 1;

// Palavras que não ajudam a dizer qual é o item (SLIM aparece em plano e em produto: "PLUS SLIM", "GARRAFA SLIM")
const PALAVRAS_GENERICAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'COM', 'PRATIQUE', 'PLANO', 'SLIM', 'SLIN', 'MENSAL', 'UN', 'UND']);

// Mesmo item com nomes diferentes nos dois sistemas (dono, 10/12/2026: a reavaliação é a "SUPER BIO" no Tecace)
const SINONIMOS = [[/SUPER ?BIO|BIOIMPED|REAVALIA/, 'REAVALIACAO']];

export const palavrasDoItem = (nome) => {
    const n = normalizar(nome);
    const palavras = n.split(/[^A-Z0-9]+/)
        .filter(p => p.length > 1 && !PALAVRAS_GENERICAS.has(p) && !/^\d+$/.test(p));
    SINONIMOS.forEach(([re, palavra]) => { if (re.test(n)) palavras.push(palavra); });
    return palavras;
};

// Os dois nomes falam do mesmo item? Basta uma palavra importante em comum (PLUS + NUTRI x NUTRI = sim).
export const mesmoItem = (nomeVenda, nomeTecace) => {
    const a = new Set(palavrasDoItem(nomeVenda));
    if (a.size === 0) return false;
    return palavrasDoItem(nomeTecace).some(p => a.has(p));
};

const dataDaVenda = (v) => String(v?.data || v?.created_at || '').slice(0, 10);

/**
 * Situação de UMA venda frente aos pagamentos do Tecace do aluno.
 * Devolve 'bate' | 'nao_bate' | null (null = mês sem nada importado: não dá para saber, não mostra nada).
 */
export const situacaoTecaceDaVenda = (venda, pagamentos = []) => {
    const dia = dataDaVenda(venda);
    if (!dia || !pagamentos.length) return null;
    const mesesImportados = new Set(pagamentos.map(p => String(p.data || '').slice(0, 7)).filter(Boolean));
    if (!mesesImportados.has(dia.slice(0, 7))) return null;
    const achou = pagamentos.some(p => ehPago(p.status) && p.data
        && Math.abs(diasEntre(p.data, dia)) <= DIAS_TOLERANCIA_TECACE
        && mesmoItem(venda.produto, p.plano));
    return achou ? 'bate' : 'nao_bate';
};
