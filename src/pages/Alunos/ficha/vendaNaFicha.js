// ==========================================
// FICHA DO ALUNO: editar e apagar venda (decisões do dono 3-A, 4, 5-A, 10/12/2026)
// As mesmas regras do Histórico: editar = permissão 204, apagar = 205 (com motivo, vai para a Lixeira),
// só nas unidades da pessoa. Editar troca data, item, consultor, quantidade e o aluno (pelo CPF completo).
// A comissão nunca é digitada: mesmo item = a da venda; item trocado = a do catálogo (valor do item × quantidade).
// Só regras (sem tela e sem banco): teste em scripts/teste-ficha-vendas.mjs
// ==========================================
import { chaveDocumento } from '../../../components/documento.js';

const norm = (s) => String(s || '').trim().toUpperCase();

// Tem Editar ou Apagar? (para mostrar a coluna Ações)
export const temAlgumaAcao = (acoes) => Boolean(acoes?.onEditar || acoes?.onApagar);

// minhas = lista de unidades da pessoa (função seg_minhas_unidades do banco); null = todas (Admin)
export const podeMexerNaUnidade = (unidade, minhas) => {
    if (minhas === null) return true;
    if (!Array.isArray(minhas)) return false;
    return minhas.some(u => norm(u) === norm(unidade));
};

const numero = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
};

// Comissão de uma unidade do item: a do catálogo; item fora do catálogo = a da venda dividida pela quantidade
export const comissaoUnitaria = (venda, itemCatalogo) => {
    if (itemCatalogo) return numero(itemCatalogo.valor);
    const qtd = parseInt(venda?.quantidade, 10) || 1;
    return numero(venda?.valor) / qtd;
};

// Mesmo formato que o Histórico grava (valor e comissão = o mesmo número)
export const montarPayloadEdicao = (dados, unitario) => {
    const quantidade = parseInt(dados.quantidade, 10) || 1;
    const valor = Math.round(numero(unitario) * quantidade * 100) / 100;
    return {
        data: dados.data,
        matricula: dados.matricula || '',
        nome_aluno: norm(dados.nome_aluno),
        cpf: dados.cpf ? chaveDocumento(dados.cpf) : null,
        produto: norm(dados.produto),
        vendedor: norm(dados.vendedor),
        quantidade,
        valor,
        comissao: valor,
    };
};

// O que mudou (para a confirmação antes de salvar): [{ campo, antes, depois }]
export const mudancasDaEdicao = (venda, payload) => {
    const campos = [
        ['data', 'Data', (v) => String(v.data || '').slice(0, 10)],
        ['produto', 'Item', (v) => norm(v.produto)],
        ['vendedor', 'Consultor', (v) => norm(v.vendedor)],
        ['quantidade', 'Quantidade', (v) => String(parseInt(v.quantidade, 10) || 1)],
        ['cpf', 'Aluno (CPF)', (v) => chaveDocumento(v.cpf || '') || ''],
        ['valor', 'Comissão', (v) => numero(v.valor).toFixed(2)],
    ];
    return campos
        .map(([campo, rotulo, ler]) => ({ campo, rotulo, antes: ler(venda), depois: ler(payload) }))
        .filter(m => m.antes !== m.depois);
};
