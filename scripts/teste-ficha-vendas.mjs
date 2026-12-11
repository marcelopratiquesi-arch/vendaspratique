// Teste da ficha do aluno: editar/apagar venda e "bate com o Tecace" (10/12/2026): node scripts/teste-ficha-vendas.mjs
// Dados inventados (nunca CPF ou nome de aluno real em teste).
import { mesmoItem, situacaoTecaceDaVenda, palavrasDoItem } from '../src/pages/Alunos/ficha/bateTecace.js';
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

// ---------- bate com o Tecace ----------
const pg = (data, plano, status = 'PAGO') => ({ data, plano, status });
const pagos = [pg('2026-12-10', 'GARRAFA'), pg('2026-12-10', 'NUTRI GYMPASS'), pg('2026-11-05', 'PLUS SLIM', 'ESTORNADO')];
igual('venda com pagamento no mesmo dia = bate', situacaoTecaceDaVenda({ data: '2026-12-10', produto: 'GARRAFA SLIM' }, pagos), 'bate');
igual('1 dia de diferença ainda bate', situacaoTecaceDaVenda({ data: '2026-12-11', produto: 'NUTRI GYMPASS' }, pagos), 'bate');
igual('2 dias de diferença não bate', situacaoTecaceDaVenda({ data: '2026-12-12', produto: 'NUTRI GYMPASS' }, pagos), 'nao_bate');
igual('item sem pagamento no mês importado = não bate', situacaoTecaceDaVenda({ data: '2026-12-10', produto: 'WHEY 40G' }, pagos), 'nao_bate');
igual('pagamento estornado não conta', situacaoTecaceDaVenda({ data: '2026-11-05', produto: 'PLUS SLIM' }, pagos), 'nao_bate');
igual('mês sem nada importado = não mostra nada', situacaoTecaceDaVenda({ data: '2026-09-10', produto: 'PLUS SLIM' }, pagos), null);
igual('aluno sem Tecace = não mostra nada', situacaoTecaceDaVenda({ data: '2026-12-10', produto: 'GARRAFA' }, []), null);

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
