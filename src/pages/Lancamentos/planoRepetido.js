// ==========================================
// PLANO REPETIDO (decisão do dono, 03/12/2026) — regra única da Nova Venda e do Histórico. Só leitura e aviso.
// - Janela de 60 dias contados da última compra (o sistema não sabe a data do cancelamento).
// - Plano com plano base: mesmo plano = 'igual' (vermelho); outro plano = 'outro' (amarelo, pode ser troca).
// - Nutri sozinho (adicional): só repete se já houve Nutri NO MESMO DIA.
// - Produto, serviço, Reavaliação e Férias não entram. A rede inteira conta.
// ==========================================
import { decomporPlano } from '../AnaliseVendas/utils.js';
import { regraDoGrupo } from '../AnaliseVendas/regrasGrupos.js';

export const DIAS_PLANO_REPETIDO = 60;

export const MOTIVOS_REPETICAO = [
    { id: 'TROCA', rotulo: 'Troca de plano' },
    { id: 'VOLTOU', rotulo: 'Voltou depois de cancelar' },
    { id: 'CORRECAO', rotulo: 'Correção de lançamento' },
    { id: 'OUTRO', rotulo: 'Outro (escrever)' },
];
export const rotuloMotivo = (id) => MOTIVOS_REPETICAO.find(m => m.id === id)?.rotulo || id;

const normalizar = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// Data da venda em AAAA-MM-DD (aceita data com hora e o formato antigo DD/MM/AAAA)
export const diaDaVenda = (valor) => {
    const t = String(valor || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const br = t.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
    return br ? `${br[3]}-${br[2]}-${br[1]}` : '';
};

export const diasEntre = (antes, depois) => {
    const num = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
    return Math.round((num(depois) - num(antes)) / 86400000);
};

// null = não entra na regra. tipo = categoria do catálogo ('plano', 'produto', 'servico')
export const classificar = (nome, tipo) => {
    // Item no grupo "Só Nutri adicional" (ou outro de plano) conta mesmo cadastrado como Produto (Etapa 2, 10/12/2026)
    if (tipo && normalizar(tipo) !== 'PLANO' && regraDoGrupo(nome)?.categoria !== 'PLANO') return null;
    const n = normalizar(nome);
    if (!n || n.includes('REAVALIA') || n.startsWith('FERIAS')) return null;
    const { base, nutri } = decomporPlano(nome);
    if (!base && !nutri) return null;
    return { temBase: Boolean(base), nutri: Boolean(nutri) };
};

// Compara um lançamento (nome + dia) com uma compra anterior. null = não é repetição.
export const comparar = (nome, dia, anterior) => {
    const novo = classificar(nome);
    const velho = classificar(anterior?.produto);
    const diaAnterior = diaDaVenda(anterior?.data);
    if (!novo || !velho || !dia || !diaAnterior) return null;
    const dias = diasEntre(diaAnterior, dia);
    if (dias < 0 || dias > DIAS_PLANO_REPETIDO) return null;
    if (novo.temBase) {
        if (!velho.temBase) return null;
    } else if (!velho.nutri || dias !== 0) return null;
    return { ...anterior, dia: diaAnterior, dias, tipo: normalizar(nome) === normalizar(anterior.produto) ? 'igual' : 'outro' };
};

// Compras anteriores que fazem deste lançamento uma repetição (as mais recentes primeiro)
export const repeticoesDoItem = (nome, dia, compras) => (compras || [])
    .map(c => comparar(nome, dia, c))
    .filter(Boolean)
    .sort((a, b) => a.dias - b.dias || String(b.created_at || '').localeCompare(String(a.created_at || '')));

// Nova Venda: para cada linha, o que já foi comprado + o que se repete dentro desta mesma venda.
// itens = [{ id, tipo, nomeItem, quantidade }] → { [id]: { anteriores, naVenda, igual } }
export const avaliarItens = (itens, dia, compras) => {
    const avisos = {};
    const jaNaVenda = [];
    (itens || []).forEach(item => {
        if (!item.nomeItem || !classificar(item.nomeItem, item.tipo)) return;
        const anteriores = repeticoesDoItem(item.nomeItem, dia, compras);
        const repetidoNaVenda = (parseInt(item.quantidade) || 1) > 1
            || jaNaVenda.some(outro => comparar(item.nomeItem, dia, { produto: outro, data: dia }));
        jaNaVenda.push(item.nomeItem);
        if (anteriores.length === 0 && !repetidoNaVenda) return;
        avisos[item.id] = { anteriores, naVenda: repetidoNaVenda, igual: repetidoNaVenda || anteriores.some(a => a.tipo === 'igual') };
    });
    return avisos;
};

// Histórico: a compra anterior mais próxima desta venda (feita antes dela), ou null
export const compraAnterior = (venda, compras) => {
    const dia = diaDaVenda(venda?.data || venda?.created_at);
    const antes = (c) => {
        if (String(c.id) === String(venda.id)) return false;
        if (diaDaVenda(c.data) !== dia) return true; // dia posterior já é descartado pela comparação
        const a = String(c.created_at || '');
        const b = String(venda.created_at || '');
        const ta = Date.parse(a);
        const tb = Date.parse(b);
        if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta < tb;
        return Number(c.id) < Number(venda.id);
    };
    return repeticoesDoItem(venda?.produto, dia, (compras || []).filter(antes))[0] || null;
};
