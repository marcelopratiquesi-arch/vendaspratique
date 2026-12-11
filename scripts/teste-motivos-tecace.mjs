// Teste da regra "nunca só não achado" (11/12/2026): motivo e ação de cada ⚠️ do Tecace. Só dados inventados.
import { motivoDaVenda, motivoDoPagoSemVenda, alertaVendedor, mudaDeMes, ehCompraNoSite, VENDEDOR_SITE } from '../src/pages/HistoricoVendas/tecace/motivosTecace.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas++;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : `\n   esperado: ${JSON.stringify(esperado)}\n   obtido:   ${JSON.stringify(obtido)}`}`);
};

const A = '52998224725', B = '11144477735';
const U = 'UNIDADE TESTE', OUTRA = 'OUTRA UNIDADE';
const pg = (cpf, data, plano, parcela = 1, extra = {}) => ({ cpf, data, plano, parcela, parcelas: 12, status: 'PAGO', unidade: U, valor: 100, nome: 'FULANO DE TAL', ...extra });
const venda = (data, produto, tipoCatalogo = 'plano', extra = {}) => ({ id: 1, cpf: A, data, produto, unidade: U, tipoCatalogo, nome_aluno: 'FULANO DE TAL', vendedor: 'CICLANO', ...extra });

// 1) Pago em outro dia
let m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-12-03', 'PLUS SLIM')] });
igual('outro dia: tipo', m.tipo, 'OUTRO_DIA');
igual('outro dia: data nova', m.novaData, '2026-12-03');
// Prefere a parcela 1
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-12-06', 'PLUS SLIM', 2), pg(A, '2026-11-20', 'PLUS SLIM', 1)] });
igual('outro dia: prefere parcela 1', m.novaData, '2026-11-20');
// Longe demais (mais de 45 dias) → nada
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-09-01', 'PLUS SLIM')] });
igual('mais de 45 dias: nada', m.tipo, 'NADA');
// Mesmo dia em outra unidade
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-12-10', 'PLUS SLIM', 1, { unidade: OUTRA })] });
igual('mesmo dia outra unidade', m.tipo, 'OUTRA_UNIDADE');

// 2) Item diferente (plano × plano)
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-12-10', 'NUTRI')] });
igual('item diferente (plano pago Nutri)', m.tipo, 'ITEM_DIFERENTE');
// Produto × plano não se mistura
m = motivoDaVenda(venda('2026-12-10', 'WHEY 40G CHOCOLATE', 'produto'), { pagamentosDoCpf: [pg(A, '2026-12-10', 'PLUS SLIM')] });
igual('produto não vira item diferente de plano', m.tipo, 'NADA');

// 3) CPF diferente com o mesmo nome
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoNome: [pg(B, '2026-12-10', 'PLUS SLIM')] });
igual('cpf diferente: tipo', m.tipo, 'CPF_DIFERENTE');
igual('cpf diferente: cpf novo', m.cpfNovo, B);
igual('cpf diferente mesmo dia: sem data nova', m.novaData, null);
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoNome: [pg(B, '2026-12-01', 'PLUS SLIM', 1, { nome: 'OUTRA PESSOA' })] });
igual('nome diferente não conta', m.tipo, 'NADA');

// 4) Estornado
m = motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), { pagamentosDoCpf: [pg(A, '2026-12-10', 'PLUS SLIM', 1, { status: 'ESTORNADO' })] });
igual('estornado', m.tipo, 'ESTORNADO');

// 5) Nada
igual('nada encontrado', motivoDaVenda(venda('2026-12-10', 'PLUS SLIM'), {}).tipo, 'NADA');

// Pago sem venda
const vendas = [venda('2026-12-12', 'PLUS SLIM', 'plano', { id: 7 }), venda('2026-12-03', 'PLUS SLIM', 'plano', { id: 8, cpf: B })];
let r = motivoDoPagoSemVenda(pg(A, '2026-12-03', 'PLUS SLIM'), [vendas[0]]);
igual('pago sem venda: venda em outro dia', [r?.tipo, r?.venda.id], ['VENDA_OUTRO_DIA', 7]);
r = motivoDoPagoSemVenda(pg(A, '2026-12-03', 'PLUS SLIM'), [vendas[1]]);
igual('pago sem venda: venda em outro CPF', [r?.tipo, r?.venda.id], ['VENDA_OUTRO_CPF', 8]);
igual('pago sem venda: nada = lançar', motivoDoPagoSemVenda(pg(A, '2026-12-03', 'PLUS SLIM'), []), null);

// Vendedor
const equipe = [{ nome: 'CICLANO', unidade: U, ativo: true }, { nome: 'BELTRANO', unidade: U, ativo: false }];
igual('vendedor ok', alertaVendedor(venda('2026-12-10', 'PLUS SLIM'), equipe), null);
igual('vendedor desligado', alertaVendedor(venda('2026-12-10', 'PLUS SLIM', 'plano', { vendedor: 'BELTRANO' }), equipe), 'DESLIGADO');
igual('vendedor fora da unidade', alertaVendedor(venda('2026-12-10', 'PLUS SLIM', 'plano', { vendedor: 'NINGUEM' }), equipe), 'FORA_DA_UNIDADE');
igual('sem equipe carregada: não avisa', alertaVendedor(venda('2026-12-10', 'PLUS SLIM'), null), null);

igual('compra no site não avisa vendedor', alertaVendedor(venda('2026-12-10', 'PLUS SLIM', 'plano', { vendedor: VENDEDOR_SITE }), equipe), null);
igual('compra no site reconhecida', ehCompraNoSite(' compra no site '), true);

// Mês
igual('muda de mês', mudaDeMes('2026-12-02', '2026-11-28'), true);
igual('mesmo mês', mudaDeMes('2026-12-10', '2026-12-03'), false);

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
