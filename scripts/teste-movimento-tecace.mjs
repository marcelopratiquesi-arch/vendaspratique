// Teste da conferência Movimentação × Tecace (regra 35, item 4). Rodar: node scripts/teste-movimento-tecace.mjs
import { conferirComTecace, totaisTecaceDoLancamento, diaAnterior, unidadeComAvisoTecace, ehEntradaTecace, entradasTecace, preenchimentoTecace } from '../src/pages/AnaliseVendas/movimentoTecace.js';

let ok = 0, falhou = 0;
const teste = (nome, cond) => { if (cond) ok++; else { falhou++; console.log('FALHOU:', nome); } };

// Pagamentos de mentira: um por dia com o valor do dia (somas parecidas com dezembro da SI2)
const pag = (data, valor, plano = 'PLUS SLIM', parcela = 3, status = 'PAGO') => ({ data, valor_pago: valor, plano, parcela, status });
const pagamentos = [
    pag('2026-11-30', 9999),                       // outro mês: não entra
    pag('2026-12-01', 7522.90),
    pag('2026-12-02', 4631.06),                    // até 02 = 12.153,96
    pag('2026-12-09', 39838.10),                   // até 09 = 51.992,06
    pag('2026-12-10', 7045.66),                    // até 10 = 59.037,72
    pag('2026-12-05', 500, 'PLUS SLIM', 1, 'ESTORNADO'), // estorno: não conta
];
for (let i = 0; i < 23; i++) pagamentos.push(pag('2026-12-05', 0, 'PRATIQUE NUTRI', 1));
pagamentos.push(pag('2026-12-05', 0, 'PRATIQUE NUTRI', 2));   // Nutri parcela 2 = renovação, não conta
for (let i = 0; i < 3; i++) pagamentos.push(pag('2026-12-10', 0, 'NUTRI GYMPASS', 1)); // Nutri do dia 10

const base = { unidade: 'SANTA INES 2', pagamentos, importadoAte: '2026-12-10' };

const t = totaisTecaceDoLancamento(pagamentos, '2026-12-10');
teste('soma até ontem', t.fatOntem === 51992.06);
teste('soma até o dia', t.fatDia === 59037.72);
teste('Nutri parcela 1 até ontem', t.nutriOntem === 23);
teste('Nutri parcela 1 até o dia', t.nutriDia === 26);
teste('dia anterior', diaAnterior('2026-12-01') === '2026-11-30');
teste('só SI2', unidadeComAvisoTecace('Santa Inês 2') && !unidadeComAvisoTecace('PRADO'));

// Faturamento
teste('igual até ontem = OK', conferirComTecace({ ...base, data: '2026-12-03', faturamento: 12153.96 }).situacao === 'OK');
teste('10/12 digitado 52.293,46 = OK', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 52293.46 }).situacao === 'OK');
teste('incluiu parte do dia = OK', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 58000 }).situacao === 'OK');
const baixo = conferirComTecace({ ...base, data: '2026-12-10', faturamento: 31297.20 });
teste('muito abaixo = DIFERENTE', baixo.situacao === 'DIFERENTE' && baixo.faturamento.tecace === 51992.06 && baixo.faturamento.diferenca === -20694.86);
teste('muito acima = DIFERENTE', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 70000 }).situacao === 'DIFERENTE');
teste('3% abaixo de ontem ainda OK', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 50500 }).situacao === 'OK');
teste('pouco dinheiro: diferença abaixo de R$ 500 = OK', conferirComTecace({ ...base, data: '2026-12-02', faturamento: 7522.90 + 450 + 4631.06 }).situacao === 'OK');
teste('pouco dinheiro: acima de R$ 500 = DIFERENTE', conferirComTecace({ ...base, data: '2026-12-02', faturamento: 7000 }).situacao === 'DIFERENTE');

// Nutri
teste('Nutri 24 = OK', conferirComTecace({ ...base, data: '2026-12-10', nutri: 24 }).situacao === 'OK');
teste('Nutri 21 (2 a menos) = OK', conferirComTecace({ ...base, data: '2026-12-10', nutri: 21 }).situacao === 'OK');
const n20 = conferirComTecace({ ...base, data: '2026-12-10', nutri: 20 });
teste('Nutri 20 (3 a menos) = DIFERENTE', n20.situacao === 'DIFERENTE' && n20.nutri.diferenca === -3 && n20.faturamento === null);
teste('Nutri 29 (3 acima do dia) = DIFERENTE', conferirComTecace({ ...base, data: '2026-12-10', nutri: 29 }).situacao === 'DIFERENTE');
teste('Nutri vazio não confere', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 52000, nutri: null }).situacao === 'OK');

// Quando não compara
teste('Tecace importado só até anteontem = SEM_IMPORTACAO', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 1, importadoAte: '2026-12-08' }).situacao === 'SEM_IMPORTACAO');
teste('importado até ontem compara', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 1, importadoAte: '2026-12-09' }).situacao === 'DIFERENTE');
teste('nunca importado = SEM_IMPORTACAO', conferirComTecace({ ...base, data: '2026-12-10', faturamento: 1, importadoAte: null }).situacao === 'SEM_IMPORTACAO');
teste('outra unidade = FORA', conferirComTecace({ ...base, unidade: 'PRADO', data: '2026-12-10', faturamento: 1 }).situacao === 'FORA');
teste('dia 1º: nada até ontem no mês, digitado pequeno = OK', conferirComTecace({ ...base, data: '2026-12-01', faturamento: 926.48 }).situacao === 'OK');

// Entradas pelo Tecace (decisão do dono, 11/12/2026): parcela 1 de plano, Spinning, Pilates e Single Body
const e = (plano, parcela = 1, parcelas = 12, data = '2026-12-05', status = 'PAGO') => ({ plano, parcela, parcelas, data, status, valor_pago: 0 });
teste('plano parcela 1 = entrada', ehEntradaTecace(e('PLUS SLIM')));
teste('plano parcela 2 = não', !ehEntradaTecace(e('PLUS SLIM', 2)));
teste('estornado = não', !ehEntradaTecace(e('PLUS SLIM', 1, 12, '2026-12-05', 'ESTORNADO')));
teste('Nutri sozinho = não', !ehEntradaTecace(e('NUTRI')) && !ehEntradaTecace(e('MED + NUTRI')) && !ehEntradaTecace(e('NUTRI GYMPASS')));
teste('diária = não', !ehEntradaTecace(e('DIÁRIA SLIM', 1, 1)) && !ehEntradaTecace(e('DIÁRIA PREMIUM 189,90', 1, 1)));
teste('Spinning = sim', ehEntradaTecace(e('SPINNING 2X')));
teste('Single Body à vista = sim', ehEntradaTecace(e('SINGLE BODY | 12 CRÉDITOS', 1, 1)));
teste('Pilates à vista = sim', ehEntradaTecace(e('PILATES 2X', 1, 1)));
teste('Personal créditos à vista = sim', ehEntradaTecace(e('PERSONAL CLASS | CLASS | 30 CRÉDITOS', 1, 1)));
teste('produto = não', !ehEntradaTecace(e('WHEY BAUNILHA DOSE ÚNICA 40G', 1, 1)) && !ehEntradaTecace(e('GARRAFA', 1, 1)) && !ehEntradaTecace(e('DRY BELLY', 1, 1)));
const ents = [e('PLUS SLIM', 1, 12, '2026-12-01'), e('MENSALIDADE FIT', 1, 12, '2026-12-09'), e('FIT', 1, 12, '2026-12-10'), e('FIT', 1, 12, '2026-11-30')];
teste('entradas até ontem, só do mês', entradasTecace(ents, '2026-12-10') === 2);
const pre = preenchimentoTecace({ ...base, data: '2026-12-10' });
teste('preenche faturamento e Nutri até ontem', pre && pre.faturamento === 51992.06 && pre.nutri === 23 && pre.ate === '2026-12-09');
teste('sem importação não preenche', preenchimentoTecace({ ...base, data: '2026-12-10', importadoAte: '2026-12-08' }) === null);
teste('outra unidade não preenche', preenchimentoTecace({ ...base, unidade: 'SANTO AGOSTINHO', data: '2026-12-10' }) === null);

console.log(`Movimentação × Tecace: ${ok} ok, ${falhou} falharam`);
if (falhou) process.exit(1);
