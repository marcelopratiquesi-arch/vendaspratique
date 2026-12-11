// Teste do plano do Tecace pela planilha de faturamento (10/12/2026): node scripts/teste-faturamento-tecace.mjs
// Dados inventados (nunca CPF ou nome de aluno real em teste).
import {
    ehPlanilhaFaturamento, lerFaturamento, grupoPlanoTecace, ehSoNutriTecace, dataRenovacao,
    resumoPlanoTecace, nomePlanoResumo, alunosDoFaturamento, linhaPagamentoParaGravar, ehPlanoTecace, ehPago,
    ehNutriConvenioTecace, tipoItemTecace,
} from '../src/pages/Alunos/faturamentoTecace.js';
import { parseSmartPaste } from '../src/pages/CadastroGeral/utilsAlunos.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas += 1;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : ` — veio ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`}`);
};

// CPFs de teste válidos (gerados, não são de ninguém conhecido)
const CPF_A = '52998224725';
const CPF_B = '11144477735';
const CAB = ['Data Pagamento', 'Status', 'Matrícula', 'Aluno', 'CPF', 'Email', 'Celular', 'Tipo', 'Gateway', 'Cartão', 'Parcela', 'Parcelas', 'Valor Pago', 'Afiliado', 'Unidade', 'Plano/Produto'].join('\t');
const lin = (data, cpf, nome, parcela, valor, plano, extra = {}) => [
    data, extra.status || 'PAGO', extra.matricula || '1001', nome, cpf, extra.email || 'teste.a@exemplo.com', extra.cel || '5531988887777',
    extra.tipo || 'CARTÃO DE CRÉDITO', 'REDE', '5502 09** **** 1234', parcela, extra.parcelas || 12, valor, '', '00028 - SANTA INES 2', plano,
].join('\t');

const texto = [
    CAB,
    lin('10/12/2026 13:08', CPF_A, 'FULANA DE TESTE', 5, '138.22', 'PLUS SLIM'),
    lin('10/12/2026 13:08', CPF_A, 'FULANA DE TESTE', 5, '19.9', 'NUTRI'),
    lin('09/12/2026 10:00', CPF_B, 'BELTRANO TESTE', 12, '89,90', 'SSP SLIN 2027', { matricula: '1002', email: 'teste.b@exemplo.com', cel: '31977776666', tipo: 'PIX' }),
].join('\n');

// ---------- reconhecer ----------
igual('reconhece a planilha de faturamento', ehPlanilhaFaturamento(texto), true);
igual('exportação de alunos não é faturamento', ehPlanilhaFaturamento('Matrícula\tNome\tEmail\tTelefone\tStatus\tDocumento'), false);

// ---------- ler ----------
const { pagamentos, erro } = lerFaturamento(texto);
igual('lê sem erro', erro, null);
igual('3 pagamentos', pagamentos.length, 3);
igual('data e hora', [pagamentos[0].data, pagamentos[0].hora], ['2026-12-10', '13:08']);
igual('parcela 5 de 12', [pagamentos[0].parcela, pagamentos[0].parcelas], [5, 12]);
igual('valor com vírgula', pagamentos[2].valor, 89.9);
igual('forma sem acento e sem número do cartão', pagamentos[0].forma, 'CARTAO DE CREDITO');
igual('não guarda o cartão', Object.keys(pagamentos[0]).some(k => /cartao|gateway/i.test(k)), false);
igual('planilha sem cabeçalho = erro de formato', lerFaturamento(texto.split('\n').slice(1).join('\n')).erro, 'formato');

// ---------- grupos (decisão 7) ----------
igual('PLUS SLIM = Plus', grupoPlanoTecace('PLUS SLIM'), 'PLUS');
igual('MENSALIDADE PLUS PATRÃO 2027 = Plus', grupoPlanoTecace('MENSALIDADE PLUS PATRÃO 2027'), 'PLUS');
igual('PROMO CAMPANHA = Plus', grupoPlanoTecace('# PROMO| CAMPANHA 1200 - 139,90'), 'PLUS');
igual('SSP SLIN 2027 = Outros', grupoPlanoTecace('SSP SLIN 2027'), 'OUTROS');
igual('3ª IDADE SLIM 2027 = Outros', grupoPlanoTecace('3ª IDADE SLIM 2027'), 'OUTROS');
igual('MENSALIDADE FIT = Fit', grupoPlanoTecace('MENSALIDADE FIT'), 'FIT');
igual('PERSONAL CLASS = Personal', grupoPlanoTecace('PERSONAL CLASS | CLASS | 8 CRÉDITOS RECORRENTE'), 'PERSONAL');
igual('NUTRI sozinho = Nutri', grupoPlanoTecace('NUTRI'), 'NUTRI');
igual('PLUS + NUTRI não é Nutri sozinho', ehSoNutriTecace('PLUS + NUTRI'), false);

// ---------- renovação ----------
igual('5 de 12 em 10/12/2026 renova em 10/08/2027', dataRenovacao('2026-12-10', 5, 12), '2027-08-10');
igual('12 de 12 renova no mês seguinte', dataRenovacao('2026-12-10', 12, 12), '2027-01-10');
igual('dia 31 em mês curto', dataRenovacao('2026-12-31', 11, 12), '2027-02-28');
igual('1 de 1 não dá para saber', dataRenovacao('2026-12-10', 1, 1), null);

// ---------- resumo ----------
const doA = pagamentos.filter(p => p.cpf === CPF_A);
const rA = resumoPlanoTecace(doA, '2026-12-10');
igual('junta plano + Nutri', nomePlanoResumo(rA), 'PLUS SLIM + NUTRI');
igual('valor total = plano + Nutri', rA.valorTotal, 158.12);
igual('ativo pelo pagamento', rA.ativoPeloPagamento, true);
igual('35 dias ainda ativo', resumoPlanoTecace(doA, '2027-01-14').ativoPeloPagamento, true);
igual('36 dias não é mais ativo pelo pagamento', resumoPlanoTecace(doA, '2027-01-15').ativoPeloPagamento, false);
igual('Nutri de outro mês não junta', nomePlanoResumo(resumoPlanoTecace([
    { ...doA[0], data: '2026-12-10' }, { ...doA[1], data: '2026-09-01' },
], '2026-12-10')), 'PLUS SLIM');
igual('estornado não conta', resumoPlanoTecace([{ ...doA[0], status: 'ESTORNADO' }]), null);
igual('última parcela', resumoPlanoTecace(pagamentos.filter(p => p.cpf === CPF_B), '2026-12-10').ultimaParcela, true);

// ---------- revisão 360 (10/12/2026) ----------
const pg = (data, plano, parcela, valor, parcelas = 12) => ({ data, hora: '', status: 'PAGO', plano, parcela, parcelas, valor });
igual('Nutri do mês passado NÃO junta com o plano deste mês', nomePlanoResumo(resumoPlanoTecace([
    pg('2026-12-10', 'PLUS SLIM', 6, 138.22), pg('2026-11-10', 'PLUS SLIM', 5, 138.22), pg('2026-11-10', 'NUTRI', 5, 19.9),
], '2026-12-10')), 'PLUS SLIM');
igual('Nutri pago 3 dias depois do plano junta', nomePlanoResumo(resumoPlanoTecace([
    pg('2026-12-13', 'NUTRI', 5, 19.9), pg('2026-12-10', 'PLUS SLIM', 5, 138.22),
], '2026-12-13')), 'PLUS SLIM + NUTRI');
const avista = resumoPlanoTecace([pg('2026-09-01', 'PLUS ANUAL', 1, 1200, 1)], '2026-12-10');
igual('pago à vista há 100 dias não fica "sem pagamento"', [avista.semPagamento, avista.parcelaUnica], [false, true]);
igual('parcelado sem pagar há 40 dias fica "sem pagamento"', resumoPlanoTecace([pg('2026-10-31', 'PLUS SLIM', 3, 138.22)], '2026-12-10').semPagamento, true);
const serial = lerFaturamento([CAB, lin('46366.55', CPF_A, 'FULANA DE TESTE', 5, '138.22', 'PLUS SLIM')].join('\n')).pagamentos[0];
igual('data do Excel como número: dia e hora', [serial.data, serial.hora], ['2026-12-10', '13:12']);
const ssn = lerFaturamento([CAB, lin('10/12/2026 10:00', '123-45-6789', 'JOHN TEST', 1, '100', 'PLUS SLIM')].join('\n')).pagamentos[0];
igual('SSN dos EUA não vira CPF', ssn.cpf, 'US123456789');

// ---------- só plano conta (decisão 1 do dono, 10/12/2026) ----------
igual('plano é plano', [ehPlanoTecace('PLUS SLIM', 12), ehPlanoTecace('SSP SLIN', 1), ehPlanoTecace('NUTRI', 12), ehPlanoTecace('# PROMO/CAMPANHA', 1)], [true, true, true, true]);
igual('produto, diária, taxa e convênio não são plano', [ehPlanoTecace('WHEY 40G CHOCOLATE', 1), ehPlanoTecace('DIARIA', 1), ehPlanoTecace('TAXA DE ADESAO', 1), ehPlanoTecace('WELLHUB', 1), ehPlanoTecace('DAY USE', 1)], [false, false, false, false, false]);
igual('nome desconhecido parcelado conta', [ehPlanoTecace('XYZ', 12), ehPlanoTecace('XYZ', 1)], [true, false]);
igual('só comprou Whey = sem plano (não fica ativo)', resumoPlanoTecace([pg('2026-12-09', 'WHEY 40G', 1, 15, 1)], '2026-12-10'), null);
igual('Whey depois do plano não vira o plano', nomePlanoResumo(resumoPlanoTecace([pg('2026-12-09', 'WHEY 40G', 1, 15, 1), pg('2026-12-01', 'PLUS SLIM', 5, 138.22)], '2026-12-10')), 'PLUS SLIM');
const soWhey = alunosDoFaturamento([{ ...pagamentos[0], plano: 'WHEY 40G', parcela: 1, parcelas: 1 }], '2026-12-10');
igual('só Whey na planilha = status vazio', parseSmartPaste(soWhey.texto).map(l => l.status_tecace), ['']);
igual('estorno não é pago', [ehPago('ESTORNADO'), ehPago('PAGO'), ehPago('')], [false, true, true]);
const comNutri = resumoPlanoTecace([pg('2026-12-03', 'NUTRI', 1, 19.9), pg('2026-12-01', 'PLUS SLIM', 5, 138.22)], '2026-12-10');
igual('data e parcela do Nutri no resumo', [comNutri.dataNutri, comNutri.parcelaNutri], ['2026-12-03', 1]);

// ---------- Nutri de convênio (decisão 2-B do dono, 10/12/2026) ----------
igual('NUTRI GYMPASS é Nutri de convênio', [ehNutriConvenioTecace('NUTRI GYMPASS'), ehNutriConvenioTecace('NUTRI WELLHUB'), ehNutriConvenioTecace('NUTRI'), ehNutriConvenioTecace('GYMPASS')], [true, true, false, false]);
igual('aba de cada pagamento', [tipoItemTecace('NUTRI GYMPASS', 12), tipoItemTecace('PLUS SLIM', 12), tipoItemTecace('GARRAFA', 1), tipoItemTecace('WELLHUB', 1)], ['NUTRI_CONVENIO', 'PLANO', 'PRODUTO', 'PRODUTO']);
const conv = resumoPlanoTecace([pg('2026-12-10', 'NUTRI GYMPASS', 1, 89.9), pg('2026-12-10', 'GARRAFA', 1, 29.9, 1)], '2026-12-10');
igual('só Nutri Gympass: Nutri, mas NÃO ativo e sem renovação', [conv.grupo, conv.nutri, conv.ativoPeloPagamento, conv.semPagamento, conv.renovaEm, nomePlanoResumo(conv)], ['NUTRI', true, false, false, null, 'NUTRI GYMPASS']);
const soConv = alunosDoFaturamento([{ ...pagamentos[0], plano: 'NUTRI GYMPASS', parcela: 1, parcelas: 12 }], '2026-12-10');
igual('só Nutri Gympass na planilha = status vazio (não vira ATIVO)', parseSmartPaste(soConv.texto).map(l => l.status_tecace), ['']);
igual('plano de verdade continua mandando', nomePlanoResumo(resumoPlanoTecace([pg('2026-12-10', 'NUTRI GYMPASS', 1, 89.9), pg('2026-12-05', 'PLUS SLIM', 5, 138.22)], '2026-12-10')).startsWith('PLUS SLIM'), true);

// ---------- planilha → linhas da importação ----------
const { texto: lista, alunos } = alunosDoFaturamento(pagamentos, '2026-12-10');
const linhas = parseSmartPaste(lista);
igual('uma linha por aluno', linhas.length, 2);
igual('mesma ordem dos resumos', alunos.length, linhas.length);
igual('pagou há pouco = ATIVO', linhas.map(l => l.status_tecace), ['ATIVO', 'ATIVO']);
igual('CPF e matrícula', [linhas[0].cpf, linhas[0].matricula], [CPF_A, '1001']);
igual('telefone sem o 55', linhas[0].telefone, '31988887777');
igual('unidade da planilha', [linhas[0].unidade_planilha, linhas[0].unidade_codigo], ['SANTA INES 2', '00028']);
igual('sem sexo e sem data de cadastro (mantém o que já houver)', [linhas[0].sexo, linhas[0].data_cadastro], ['', null]);
const antigo = alunosDoFaturamento(pagamentos, '2027-03-01');
igual('pagamento antigo = status vazio (não muda a situação)', parseSmartPaste(antigo.texto).map(l => l.status_tecace), ['', '']);

// ---------- gravação ----------
igual('linha para gravar', linhaPagamentoParaGravar(pagamentos[0], CPF_A, 'SANTA INES 2'), {
    cpf: CPF_A, matricula: '1001', nome: 'FULANA DE TESTE', unidade: 'SANTA INES 2', unidade_tecace: '00028 - SANTA INES 2',
    data: '2026-12-10', hora: '13:08', status: 'PAGO', plano: 'PLUS SLIM', parcela: 5, parcelas: 12, valor_pago: 138.22, forma: 'CARTAO DE CREDITO',
});

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
