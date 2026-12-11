// Teste do Histórico × Tecace (10/12/2026). Só dados inventados.
import { conferirVendas, pagosSemVenda, coberturaPorUnidade, tipoPagamentoPlano, faixaDeLeitura, ehAlertaTecace, ehConfirmadaTecace, aplicarAprendizado } from '../src/pages/HistoricoVendas/tecace/conferenciaTecace.js';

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
    venda(1, '529.982.247-25', '2026-12-04', 'PLUS SLIM'),           // parcela 1 um dia antes → confirmada
    venda(11, A, '2026-12-05', 'PLUS SLIM'),                        // 2 dias depois e dia não importado → sem etiqueta
    venda(2, A, '2026-12-04', 'PRATIQUE NUTRI'),                    // só Nutri → procura o Nutri
    venda(3, B, '2026-12-04', 'PLUS SLIM'),                         // só mensalidade
    venda(4, C, '2026-12-02', 'FIT'),                               // dia importado, nada perto
    venda(5, C, '2026-12-20', 'FIT'),                               // a planilha só vai até 20/12 → aguardando
    venda(6, C, '2026-10-01', 'FIT'),                               // antes da 1ª importação → sem etiqueta
    { ...venda(7, A, '2026-12-05', 'WHEY 40G'), tipoCatalogo: 'produto' }, // produto sem pagamento no dia (dia não importado) → sem etiqueta
    { ...venda(8, C, '2026-12-19', 'WHEY BRIGADEIRO DOSE ÚNICA 40G'), tipoCatalogo: 'produto' }, // Tecace 20/12 (1 dia) → confirmado
    { ...venda(10, A, '2026-12-03', 'GARRAFA SLIM'), tipoCatalogo: 'produto' }, // dia importado, nada → não achado
];
const r = conferirVendas(vendas, pagamentos);
igual('estados', Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.estado])),
    { 1: 'CONFIRMADA', 2: 'CONFIRMADA', 3: 'MENSALIDADE', 4: 'NAO_ACHADA', 5: 'AGUARDANDO', 8: 'CONFIRMADA', 10: 'NAO_ACHADA' });
igual('produto marca item', [r[8].item, r[8].pagamento.plano], [true, 'WHEY 40G']);
igual('plano com parcela 1 dois dias antes não confirma (1 dia de folga)', conferirVendas([venda(1, A, '2026-12-05', 'PLUS SLIM')],
    [...pagamentos, pg(B, '2026-12-05', 'TOALHA', 1, 1)])[1]?.estado, 'NAO_ACHADA');
igual('produto com 2 dias de diferença não confirma', conferirVendas([{ id: 1, cpf: C, data: '2026-12-18', produto: 'WHEY 40G', unidade: U, tipoCatalogo: 'produto' }],
    [...pagamentos, pg(C, '2026-12-18', 'TOALHA', 1, 1)])[1]?.estado, 'NAO_ACHADA');
igual('reavaliação = SUPER BIO no Tecace', conferirVendas([{ id: 1, cpf: C, data: '2026-12-20', produto: 'REAVALIAÇÃO', unidade: U, tipoCatalogo: 'servico' }],
    [...pagamentos, pg(C, '2026-12-20', 'SUPER BIO - AVULSA', 1, 1)])[1]?.estado, 'CONFIRMADA');
igual('Nutri da venda só de Nutri', r[2].pagamento.plano, 'NUTRI');
// 11/12/2026: venda confirmada, mas o aluno já pagava plano antes = "parece renovação: conferir" (⚠️, com motivo)
const renovPag = [pg(B, '2026-11-08', 'MENSALIDADE FIT', 5), pg(B, '2026-12-08', 'PLUS SLIM', 1)];
const rr = conferirVendas([venda(1, B, '2026-12-08', 'PLUS SLIM')], renovPag)[1];
igual('venda de troca de plano: confirmada com aviso de renovação', [rr.estado, rr.renovacao?.plano, ehAlertaTecace(rr), ehConfirmadaTecace(rr)], ['CONFIRMADA', 'MENSALIDADE FIT', true, false]);
const rn = conferirVendas([venda(1, B, '2026-12-08', 'PLUS SLIM')], [pg(B, '2026-09-08', 'MENSALIDADE FIT', 5), pg(B, '2026-12-08', 'PLUS SLIM', 1)])[1];
igual('voltou depois de 3 meses: confirmada sem aviso', [rn.estado, Boolean(rn.renovacao), ehConfirmadaTecace(rn)], ['CONFIRMADA', false, true]);
const rnu = conferirVendas([venda(1, B, '2026-12-08', 'PLUS SLIM')], [pg(B, '2026-11-20', 'NUTRI', 3), pg(B, '2026-12-08', 'PLUS SLIM', 1)])[1];
igual('pagava só Nutri e comprou plano: sem aviso (tem comissão)', Boolean(rnu.renovacao), false);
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
    pg(E, '2026-12-09', 'MENSALIDADE FIT', 1),      // pagou contrato há mais de 45 dias → voltou (JA_ERA)
    pg(C, '2026-12-09', 'NUTRI', 1),                // sem cadastro
    pg(B, '2026-12-04', 'PLUS SLIM', 6),            // parcela 6 → não é contrato novo
];
const lista = pagosSemVenda(periodo, vendas, {
    historico: new Map([[E, [pg(E, '2026-09-09', 'MENSALIDADE FIT', 5)]]]), // parou em setembro e voltou em dezembro
    cadastro: new Map([[D, '2026-12-01'], [E, '2025-01-10']]),
});
igual('pagos sem venda: grupos e ordem', lista.map(p => [p.cpf, p.tipoAluno]), [[D, 'NOVO'], [C, 'SEM_CADASTRO'], [E, 'JA_ERA']]);
// ---------- renovação (decisões 1-A e 2-A) ----------
const R = '28625587887', N = '40442820135', V = '87748248800';
const renov = pagosSemVenda([
    pg(R, '2026-12-10', 'PLUS SLIM', 1),           // 12/12 em 10/11 → renovação
    pg(N, '2026-12-10', 'PLUS SLIM', 1),           // só Nutri 12/12 antes → virou plano: NÃO é renovação
    pg(V, '2026-12-10', 'PLUS SLIM', 1),           // 12/12 há 4 meses → voltou: aparece
], [], {
    historico: new Map([
        [R, [pg(R, '2026-11-10', 'PLUS SLIM', 12)]],
        [N, [pg(N, '2026-11-10', 'NUTRI', 12)]],
        [V, [pg(V, '2026-08-10', 'PLUS SLIM', 12)]],
    ]),
    cadastro: new Map([[R, '2024-01-01'], [N, '2024-01-01'], [V, '2024-01-01']]),
});
igual('renovação x volta x Nutri que vira plano', renov.map(p => [p.cpf, p.tipoAluno]), [[N, 'JA_ERA'], [V, 'JA_ERA'], [R, 'RENOVACAO']]);
igual('Nutri 12/12 → Nutri 1/12 é renovação', pagosSemVenda([pg(N, '2026-12-10', 'NUTRI', 1)], [], {
    historico: new Map([[N, [pg(N, '2026-11-10', 'NUTRI', 12)]]]), cadastro: new Map([[N, '2024-01-01']]) })[0].tipoAluno, 'RENOVACAO');
// 11/12/2026 (dono): já pagava plano no mês anterior = renovação, em qualquer parcela (não precisa ser a última)
igual('plano mensal à vista no mês anterior é renovação', pagosSemVenda([pg(R, '2026-12-10', 'PLUS SLIM', 1)], [], {
    historico: new Map([[R, [pg(R, '2026-11-20', 'PLUS SLIM', 1, 1)]]]), cadastro: new Map([[R, '2024-01-01']]) })[0].tipoAluno, 'RENOVACAO');
igual('FIT parcela 5 → PLUS parcela 1 (trocou de plano) é renovação', pagosSemVenda([pg(E, '2026-12-08', 'PLUS SLIM', 1)], [], {
    historico: new Map([[E, [pg(E, '2026-11-08', 'MENSALIDADE FIT', 5)]]]), cadastro: new Map([[E, '2025-01-10']]) })[0].tipoAluno, 'RENOVACAO');
igual('pagou plano em outra unidade no mês anterior também é renovação', pagosSemVenda([{ ...pg(E, '2026-12-08', 'PLUS SLIM', 1), unidade: 'CASTELINHO' }], [], {
    historico: new Map([[E, [{ ...pg(E, '2026-11-15', 'MENSALIDADE FIT', 3), unidade: 'GUTIERREZ' }]]]), cadastro: new Map([[E, '2025-01-10']]) })[0].tipoAluno, 'RENOVACAO');
igual('dois contratos novos no mesmo dia não se anulam', pagosSemVenda([{ ...pg(D, '2026-12-08', 'PLUS SLIM', 1), id: 1 }], [], {
    historico: new Map([[D, [{ ...pg(D, '2026-12-08', 'MENSALIDADE FIT', 1), id: 2 }]]]), cadastro: new Map([[D, '2026-12-01']]) })[0].tipoAluno, 'NOVO');
igual('o próprio pagamento no histórico não vira renovação', pagosSemVenda([{ ...pg(D, '2026-12-08', 'PLUS SLIM', 1), id: 7 }], [], {
    historico: new Map([[D, [{ ...pg(D, '2026-12-08', 'PLUS SLIM', 1), id: 7 }]]]), cadastro: new Map([[D, '2026-12-01']]) })[0].tipoAluno, 'NOVO');
igual('Nutri no mês anterior e plano agora continua aparecendo (tem comissão)', pagosSemVenda([pg(N, '2026-12-10', 'PLUS SLIM', 1)], [], {
    historico: new Map([[N, [pg(N, '2026-11-25', 'NUTRI', 4)]]]), cadastro: new Map([[N, '2024-01-01']]) })[0].tipoAluno, 'JA_ERA');
igual('venda de plano em outra data não serve', pagosSemVenda([pg(D, '2026-12-20', 'PLUS SLIM', 1)], [venda(9, D, '2026-12-01', 'PLUS SLIM')]).length, 1);
igual('troca guarda o pagamento anterior para mostrar Antes → Agora', pagosSemVenda([pg(E, '2026-12-08', 'PLUS SLIM', 1)], [], {
    historico: new Map([[E, [pg(E, '2026-11-08', 'MENSALIDADE FIT', 5)]]]), cadastro: new Map([[E, '2025-01-10']]) })[0].anterior.plano, 'MENSALIDADE FIT');
igual('sem histórico e sem data de cadastro: aviso "pode ser troca"', pagosSemVenda([pg(E, '2026-12-08', 'PLUS SLIM', 1)], [], { historico: new Map(), cadastro: new Map([[E, null]]) })[0].podeSerTroca, true);
igual('aluno novo de verdade (cadastro recente) não leva o aviso', pagosSemVenda([pg(E, '2026-12-08', 'PLUS SLIM', 1)], [], { historico: new Map(), cadastro: new Map([[E, '2026-12-01']]) })[0].podeSerTroca, false);
// Sinais de "pode ser troca": matrícula antiga e venda anterior no sistema (11/12/2026)
const refMat = Array.from({ length: 9 }, (_, i) => ({ ...pg(`9000000000${i}`, '2026-12-05', 'PLUS SLIM', 1), matricula: String(312000 + i * 400) }));
const antigo = { ...pg(E, '2026-12-08', 'PLUS SLIM', 1), matricula: '135597' };
const rA = pagosSemVenda([...refMat, antigo], [], { historico: new Map(), cadastro: new Map([[E, '2024-07-09']]) }).find(x => x.cpf === E);
igual('matrícula bem menor que a típica da unidade avisa', rA.sinaisTroca.includes('MATRICULA_ANTIGA'), true);
igual('matrícula normal não avisa', pagosSemVenda(refMat, [], { historico: new Map(), cadastro: new Map(refMat.map(x => [x.cpf, '2026-12-01'])) }).every(x => !x.podeSerTroca), true);
igual('poucos contratos na unidade: não compara matrícula', pagosSemVenda([antigo], [], { historico: new Map(), cadastro: new Map([[E, '2024-07-09']]) })[0].sinaisTroca.includes('MATRICULA_ANTIGA'), false);
igual('venda de plano anterior no sistema avisa', pagosSemVenda([pg(E, '2026-12-08', 'PLUS SLIM', 1)], [venda(77, E, '2026-08-10', 'MENSALIDADE FIT')], { historico: new Map(), cadastro: new Map([[E, '2025-01-10']]) })[0].sinaisTroca.includes('VENDA_ANTERIOR'), true);
// Aprender com as marcações "É troca ou renovação"
const base = { ...pg(E, '2026-12-08', 'PLUS SLIM', 1), cpfChave: E, matricula: '300000', id: 500, tipoAluno: 'NOVO', sinaisTroca: [], podeSerTroca: false };
const m = (id, cpf, mat) => ({ id, cpfChave: cpf, matricula: mat, unidade: U, data: '2026-11-20' });
igual('sem marcações nada muda', aplicarAprendizado([base], [])[0].podeSerTroca, false);
igual('mesmo aluno já marcado antes avisa', aplicarAprendizado([base], [m(1, E, 100)])[0].sinaisTroca.includes('JA_MARCADO'), true);
igual('com 3 marcações, matrícula igual ou menor que a maior marcada avisa', aplicarAprendizado([base], [m(1, 'x1', 120000), m(2, 'x2', 310000), m(3, 'x3', 150000)])[0].sinaisTroca.includes('PARECIDO_MARCADAS'), true);
igual('com só 2 marcações não aprende a matrícula', aplicarAprendizado([base], [m(1, 'x1', 310000), m(2, 'x2', 150000)])[0].podeSerTroca, false);
igual('matrícula maior que todas as marcadas não avisa', aplicarAprendizado([base], [m(1, 'x1', 120000), m(2, 'x2', 200000), m(3, 'x3', 150000)])[0].podeSerTroca, false);
igual('faixa de leitura com folga', faixaDeLeitura(['2026-12-10', '2026-12-01']), { de: '2026-11-30', ate: '2026-12-11' });

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
