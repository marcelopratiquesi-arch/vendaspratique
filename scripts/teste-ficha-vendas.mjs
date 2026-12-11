// Teste da ficha do aluno: editar/apagar venda e "bate com o Tecace" (10/12/2026): node scripts/teste-ficha-vendas.mjs
// Dados inventados (nunca CPF ou nome de aluno real em teste).
import { mesmoItem, palavrasDoItem } from '../src/pages/Alunos/ficha/bateTecace.js';
import { conferirVendas, ehAlertaTecace, ehConfirmadaTecace } from '../src/pages/HistoricoVendas/tecace/conferenciaTecace.js';
import { motivoFinal, MOTIVOS_TECACE } from '../src/pages/FechamentoCaixa/tecace/conferirComTecace.js';
import { podeMexerNaUnidade, comissaoUnitaria, montarPayloadEdicao, mudancasDaEdicao } from '../src/pages/Alunos/ficha/vendaNaFicha.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas++;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : `\n   esperado: ${JSON.stringify(esperado)}\n   obtido:   ${JSON.stringify(obtido)}`}`);
};

// ---------- mesmo item ----------
igual('palavras do item sem as genéricas', palavrasDoItem('GARRAFA SLIM'), ['GARRAFA']);
igual('GARRAFA SLIM x GARRAFA', mesmoItem('GARRAFA SLIM', 'GARRAFA'), true);
igual('NUTRI GYMPASS x NUTRI GYMPASS', mesmoItem('NUTRI GYMPASS', 'NUTRI GYMPASS'), true);
igual('PRATIQUE NUTRI x NUTRI', mesmoItem('PRATIQUE NUTRI', 'NUTRI'), true);
igual('PLUS + NUTRI x PLUS SLIM', mesmoItem('PLUS + NUTRI', 'PLUS SLIM'), true);
igual('GARRAFA SLIM x PLUS SLIM não é o mesmo (SLIM não conta)', mesmoItem('GARRAFA SLIM', 'PLUS SLIM'), false);
igual('WHEY x ENERGY não é o mesmo', mesmoItem('WHEY 40G CHOCOLATE', 'ENERGY 20G'), false);
igual('WHEY BRIGADEIRO DOSE ÚNICA x PROTEIN do Tecace', mesmoItem('WHEY BRIGADEIRO DOSE ÚNICA 40G', 'PROTEIN'), true);
igual('WHEY BAUNILHA x PROTEIN do Tecace', mesmoItem('WHEY BAUNILHA DOSE ÚNICA 40G', 'PROTEIN'), true);
igual('ENERGY LARANJA x ENERGY do Tecace', mesmoItem('ENERGY LARANJA DOSE ÚNICA 20G', 'ENERGY'), true);
igual('ENERGY x PROTEIN não é o mesmo', mesmoItem('ENERGY LIMÃO DOSE ÚNICA 20G', 'PROTEIN'), false);
igual('GARRAFA x PROTEIN não é o mesmo', mesmoItem('GARRAFA SLIM', 'PROTEIN'), false);

// ---------- bate com o Tecace: a ficha usa a REGRA ÚNICA (a mesma do Histórico e do Fechamento) ----------
const CPF = '52998224725', U = 'SANTA INES 2';
const pg = (data, plano, status = 'PAGO', parcela = 1, parcelas = 1) => ({ cpf: CPF, unidade: U, data, plano, status, parcela, parcelas });
const pagos = [pg('2026-12-10', 'GARRAFA'), pg('2026-12-10', 'NUTRI GYMPASS', 'PAGO', 1, 12), pg('2026-11-05', 'PLUS SLIM', 'ESTORNADO', 1, 12)];
const cob = { [U]: { de: '2026-11-01', ate: '2026-12-20', dias: new Set(['2026-11-05', '2026-12-10', '2026-12-11', '2026-12-12']) } };
const est = (data, produto, tipoCatalogo, cobertura = cob) => conferirVendas([{ id: 1, cpf: CPF, unidade: U, data, produto, tipoCatalogo }], pagos, cobertura)[1]?.estado || null;
igual('produto com pagamento no mesmo dia = confirmado', est('2026-12-10', 'GARRAFA SLIM', 'produto'), 'CONFIRMADA');
igual('Nutri 1 dia depois ainda confirma', est('2026-12-11', 'NUTRI GYMPASS', 'produto'), 'CONFIRMADA');
igual('2 dias de diferença = não achado', est('2026-12-12', 'NUTRI GYMPASS', 'produto'), 'NAO_ACHADA');
igual('pagamento estornado não conta', est('2026-11-05', 'PLUS SLIM', 'plano'), 'NAO_ACHADA');
igual('dia não importado = não mostra nada', est('2026-12-15', 'GARRAFA', 'produto'), null);
igual('unidade sem Tecace = não mostra nada', est('2026-12-10', 'GARRAFA', 'produto', {}), null);
igual('⚠️ e ✓', [ehAlertaTecace({ estado: 'NAO_ACHADA' }), ehAlertaTecace({ estado: 'MENSALIDADE' }), ehAlertaTecace({ estado: 'AGUARDANDO' }), ehConfirmadaTecace({ estado: 'CONFIRMADA' })], [true, true, false, true]);

// ---------- motivo da venda com ⚠️ ----------
igual('motivos do dono', MOTIVOS_TECACE, ['Pagamento em outro dia', 'Lançado no aluno errado, já corrigi', 'Outro']);
igual('motivo pronto', motivoFinal('Pagamento em outro dia', ''), 'Pagamento em outro dia');
igual('Outro sem texto não vale', motivoFinal('Outro', '  '), '');
igual('Outro com texto', motivoFinal('Outro', ' pagou no cartão da mãe '), 'Outro: pagou no cartão da mãe');

// ---------- quem pode mexer ----------
igual('Admin (null) mexe em qualquer unidade', podeMexerNaUnidade('CASTELINHO', null), true);
igual('Líder só na dele', [podeMexerNaUnidade('castelinho ', ['CASTELINHO']), podeMexerNaUnidade('PRADO', ['CASTELINHO'])], [true, false]);
igual('sem a lista = não mexe', podeMexerNaUnidade('CASTELINHO', undefined), false);

// ---------- edição ----------
igual('comissão unitária do catálogo', comissaoUnitaria({ valor: 99, quantidade: 1 }, { valor: '2.99' }), 2.99);
igual('fora do catálogo: a da venda ÷ quantidade', comissaoUnitaria({ valor: 10, quantidade: 2 }, null), 5);
const venda = { data: '2026-12-10', produto: 'GARRAFA SLIM', vendedor: 'FULANA TESTE', quantidade: 1, cpf: '11144477735', valor: 2.99, matricula: '1', nome_aluno: 'CICLANO TESTE' };
const payload = montarPayloadEdicao({ ...venda, quantidade: '2', vendedor: 'beltrana teste' }, 2.99);
igual('valor e comissão iguais e do catálogo', [payload.valor, payload.comissao, payload.quantidade, payload.vendedor], [5.98, 5.98, 2, 'BELTRANA TESTE']);
igual('mudanças listadas', mudancasDaEdicao(venda, payload).map(m => m.campo), ['vendedor', 'quantidade', 'valor']);
igual('sem mudança = lista vazia', mudancasDaEdicao(venda, montarPayloadEdicao(venda, 2.99)), []);

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
