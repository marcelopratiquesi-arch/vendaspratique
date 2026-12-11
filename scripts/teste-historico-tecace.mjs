// Teste do Histórico × Tecace (10/12/2026). Só dados inventados.
import { conferirVendas, pagosSemVenda, coberturaPorUnidade, tipoPagamentoPlano, faixaDeLeitura } from '../src/pages/HistoricoVendas/tecace/conferenciaTecace.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas++;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : `\n   esperado: ${JSON.stringify(esperado)}\n   obtido:   ${JSON.stringify(obtido)}`}`);
};

const A = '52998224725', B = '11144477735', C = '39053344705';
const U = 'SANTA INES 2';
const E_ = '15350946056';
const pg = (cpf, data, plano, parcela, parcelas = 12, status = 'PAGO') => ({ cpf, data, plano, parcela, parcelas, status, unidade: U, valor: 100 });
const pagamentos = [
    pg(A, '2026-12-03', 'PLUS SLIM', 1),
    pg(A, '2026-12-03', 'NUTRI', 1),
    pg(B, '2026-12-04', 'PLUS SLIM', 6),
    pg(C, '2026-11-01', 'MENSALIDADE FIT', 3),
    pg(C, '2026-12-20', 'WHEY 40G', 1, 1),
    pg(E_, '2026-11-29', 'PLUS SLIM', 4), pg(E_, '2026-11-30', 'PLUS SLIM', 4), pg(E_, '2026-12-02', 'PLUS SLIM', 4),
];
igual('importação com buracos não acusa', Object.keys(conferirVendas([{ id: 1, cpf: C, data: '2026-12-01', produto: 'FIT', unidade: U, tipoCatalogo: 'plano' }],
    [pg(C, '2026-11-01', 'FIT', 3), pg(A, '2026-12-30', 'FIT', 3)])).length, 0);
const venda = (id, cpf, data, produto) => ({ id, cpf, data, produto, unidade: U, tipoCatalogo: 'plano' });
const vendas = [
    venda(1, '529.982.247-25', '2026-12-05', 'PLUS SLIM'),           // parcela 1 dois dias antes → confirmada
    venda(2, A, '2026-12-05', 'PRATIQUE NUTRI'),                    // só Nutri → procura o Nutri
    venda(3, B, '2026-12-04', 'PLUS SLIM'),                         // só mensalidade
    venda(4, C, '2026-12-01', 'FIT'),                               // nada perto
    venda(5, C, '2026-12-19', 'FIT'),                               // a planilha só vai até 20/12 → aguardando
    venda(6, C, '2026-10-01', 'FIT'),                               // antes da 1ª importação → sem etiqueta
    { ...venda(7, A, '2026-12-05', 'WHEY 40G'), tipoCatalogo: 'produto' }, // produto: fora
];
const r = conferirVendas(vendas, pagamentos);
igual('estados', Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.estado])),
    { 1: 'CONFIRMADA', 2: 'CONFIRMADA', 3: 'MENSALIDADE', 4: 'NAO_ACHADA', 5: 'AGUARDANDO' });
igual('Nutri da venda só de Nutri', r[2].pagamento.plano, 'NUTRI');
const cob = coberturaPorUnidade(pagamentos)[U];
igual('cobertura', [cob.de, cob.ate, cob.dias.size], ['2026-11-01', '2026-12-20', 7]);
igual('produto não é contrato', tipoPagamentoPlano(pagamentos[4]), null);
igual('estornado não conta', tipoPagamentoPlano(pg(A, '2026-12-03', 'PLUS SLIM', 1, 12, 'ESTORNADO')), null);
igual('Nutri de convênio conta como Nutri', tipoPagamentoPlano(pg(A, '2026-12-03', 'NUTRI GYMPASS', 1)), { base: false, nutri: true, inicio: true });

// ---------- pagos sem venda ----------
const D = '86288366757', E = '71428793860';
const periodo = [
    pg(A, '2026-12-03', 'PLUS SLIM', 1),            // tem venda → fora
    pg(D, '2026-12-08', 'PLUS SLIM', 1),            // cadastro recente → NOVO
    pg(E, '2026-12-09', 'MENSALIDADE FIT', 1),      // pagou contrato antes → JA_ERA
    pg(C, '2026-12-09', 'NUTRI', 1),                // sem cadastro
    pg(B, '2026-12-04', 'PLUS SLIM', 6),            // parcela 6 → não é contrato novo
];
const lista = pagosSemVenda(periodo, vendas, {
    historico: new Map([[E, [pg(E, '2026-11-09', 'MENSALIDADE FIT', 12)]]]),
    cadastro: new Map([[D, '2026-12-01'], [E, '2025-01-10']]),
});
igual('pagos sem venda: grupos e ordem', lista.map(p => [p.cpf, p.tipoAluno]), [[D, 'NOVO'], [C, 'SEM_CADASTRO'], [E, 'JA_ERA']]);
igual('venda de plano em outra data não serve', pagosSemVenda([pg(D, '2026-12-20', 'PLUS SLIM', 1)], [venda(9, D, '2026-12-01', 'PLUS SLIM')]).length, 1);
igual('faixa de leitura com folga', faixaDeLeitura(['2026-12-10', '2026-12-01']), { de: '2026-11-26', ate: '2026-12-15' });

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
