// Teste da ligação Tecace × Catálogo e da lista de diária/reavaliação/produto pagos sem venda (10/12/2026). Só dados inventados.
import { definirLigacoesTecace, ligacaoDoTecace, vendaBateComLigacao, grupoDoItemTecace, ignoradoNoTecace, sugerirItemDoCatalogo } from '../src/pages/CadastroGeral/tecace/ligacoesTecace.js';
import { mesmoItem, palavrasDoItem } from '../src/pages/Alunos/ficha/bateTecace.js';
import { itensPagosSemVenda, tipoPagamentoPlano, conferirVendas } from '../src/pages/HistoricoVendas/tecace/conferenciaTecace.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas++;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : `\n   esperado: ${JSON.stringify(esperado)}\n   obtido:   ${JSON.stringify(obtido)}`}`);
};

// Sem ligação: regra antiga (palavra em comum)
definirLigacoesTecace([]);
igual('sem ligação: palavra em comum', mesmoItem('WHEY BRIGADEIRO DOSE ÚNICA 40G', 'WHEY BAUNILHA DOSE ÚNICA 40G'), true);

const lig = (nome_tecace, nome, tipo, ignorar = false) => ({ nome_tecace, catalogo_id: ignorar ? null : 1, ignorar, catalogo: ignorar ? null : { nome, tipo } });
definirLigacoesTecace([
    lig('PLUS SLIM', 'PLUS', 'plano'),
    lig('NUTRI', 'PRATIQUE NUTRI', 'produto'),
    lig('GARRAFA', 'GARRAFA SLIM', 'produto'),
    lig('WHEY BAUNILHA DOSE ÚNICA 40G', 'WHEY BAUNILHA DOSE ÚNICA 40G', 'produto'),
    lig('DIÁRIA SLIM 2027', 'DIÁRIA', 'servico'),
    lig('SUPER BIO - AVULSA', 'REAVALIAÇÃO', 'servico'),
    lig('7 DIAS SLIM 2027', 'FÉRIAS 7 DIAS', 'plano'),
    lig('INSTITUTO', null, null, true),
]);
igual('maiúscula/acento não importa', Boolean(ligacaoDoTecace('diaria slim 2027')), true);
igual('PLUS SLIM = PLUS', mesmoItem('PLUS', 'PLUS SLIM'), true);
igual('PLUS SLIM = PLUS - BLACKFRIDAY (mesma base)', mesmoItem('PLUS - BLACKFRIDAY - 9,90', 'PLUS SLIM'), true);
igual('PLUS SLIM ≠ FIT', mesmoItem('FIT', 'PLUS SLIM'), false);
igual('combo PLUS + NUTRI bate com NUTRI', mesmoItem('PLUS + NUTRI', 'NUTRI'), true);
igual('NUTRI ≠ PLUS', mesmoItem('PLUS', 'NUTRI'), false);
igual('GARRAFA = GARRAFA SLIM', mesmoItem('GARRAFA SLIM', 'GARRAFA'), true);
igual('Whey baunilha ≠ Whey brigadeiro (ligado)', mesmoItem('WHEY BRIGADEIRO DOSE ÚNICA 40G', 'WHEY BAUNILHA DOSE ÚNICA 40G'), false);
igual('SUPER BIO = REAVALIAÇÃO', mesmoItem('REAVALIAÇÃO', 'SUPER BIO - AVULSA'), true);
igual('Não é venda nunca bate', mesmoItem('INSTITUTO', 'INSTITUTO'), false);
igual('Não é venda não é contrato', tipoPagamentoPlano({ plano: 'INSTITUTO', parcela: 1, parcelas: 12, status: 'PAGO', data: '2026-12-01' }), null);
igual('ignorado', ignoradoNoTecace('Instituto'), true);
igual('grupos', ['DIÁRIA SLIM 2027', 'SUPER BIO - AVULSA', 'GARRAFA', 'PROTEIN'].map(grupoDoItemTecace), ['DIARIA', 'REAVALIACAO', 'PRODUTO', 'SEM_LIGACAO']);
igual('não confunde ligação com vendaBate de nada', vendaBateComLigacao('PLUS', null), false);

// Sugestão para nome novo
const cat = [{ id: 1, nome: 'GARRAFA SLIM', ativo: true }, { id: 2, nome: 'TOALHA SAVER', ativo: true }, { id: 3, nome: 'MOLETOM', ativo: false }];
igual('sugestão pela palavra', sugerirItemDoCatalogo('GARRAFA 2028', cat, palavrasDoItem)?.id, 1);
igual('sem sugestão', sugerirItemDoCatalogo('APOSTILA', cat, palavrasDoItem), null);

// Pagos sem venda: diária, reavaliação, produto
const A = '52998224725', B = '11144477735';
const pg = (cpf, data, plano, valor = 50, parcelas = 1) => ({ cpf, data, plano, parcela: 1, parcelas, status: 'PAGO', valor, unidade: 'X' });
const lista = itensPagosSemVenda([
    pg(A, '2026-12-05', 'DIÁRIA SLIM 2027'),          // sem venda → DIARIA
    pg(A, '2026-12-05', 'GARRAFA', 30),               // tem venda de GARRAFA SLIM → fora
    pg(B, '2026-12-05', 'SUPER BIO - AVULSA', 99.9),  // sem venda → REAVALIACAO
    pg(B, '2026-12-05', 'DIÁRIA SLIM 2027', 0),       // R$ 0,00 → fora
    pg(B, '2026-12-05', 'PROTEIN', 12),               // sem ligação
    pg(B, '2026-12-05', 'INSTITUTO', 10, 12),         // não é venda → fora
    pg(B, '2026-12-05', 'PLUS SLIM', 140, 12),        // plano → fora (outra lista)
    pg(B, '2026-12-05', '7 DIAS SLIM 2027', 109.9),   // ligado a plano → fora (outra lista)
    pg(A, '2026-12-08', 'WHEY BAUNILHA DOSE ÚNICA 40G', 12), // venda 2 dias antes → sem venda
], [
    { cpf: A, data: '2026-12-05', produto: 'GARRAFA SLIM' },
    { cpf: A, data: '2026-12-06', produto: 'WHEY BAUNILHA DOSE ÚNICA 40G' },
]);
igual('itens sem venda', lista.map(p => [p.plano, p.grupoItem]), [['DIÁRIA SLIM 2027', 'DIARIA'], ['SUPER BIO - AVULSA', 'REAVALIACAO'], ['WHEY BAUNILHA DOSE ÚNICA 40G', 'PRODUTO'], ['PROTEIN', 'SEM_LIGACAO']]);
igual('item do sistema na linha', lista[0].itemNosso, 'DIÁRIA');

// Etiqueta do Histórico com a ligação
const r = conferirVendas([{ id: 1, cpf: A, data: '2026-12-05', produto: 'GARRAFA SLIM', unidade: 'X', tipoCatalogo: 'produto' }], [pg(A, '2026-12-05', 'GARRAFA', 30), pg(A, '2026-12-01', 'X', 1)]);
igual('etiqueta da garrafa', r[1]?.estado, 'CONFIRMADA');

definirLigacoesTecace([]);
console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
