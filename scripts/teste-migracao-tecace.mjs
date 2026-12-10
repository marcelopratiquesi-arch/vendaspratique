// Teste da aba Migração com o plano do Tecace (10/12/2026). Só dados inventados.
import { mesclarMigracaoTecace, cpfsSoNoTecace } from '../src/pages/CrmVisitantes/migracaoTecace.js';
import { resumoPlanoTecace, inicioNutriTecace } from '../src/pages/Alunos/faturamentoTecace.js';
import { decomporPlano } from '../src/pages/AnaliseVendas/utils.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas++;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : `\n   esperado: ${JSON.stringify(esperado)}\n   obtido:   ${JSON.stringify(obtido)}`}`);
};

const HOJE = '2026-12-10';
const pg = (data, plano, parcela) => ({ data, hora: '', status: 'PAGO', plano, parcela, parcelas: 12, valor: 100 });
const tec = (cpf, pagamentos) => ({ chave: cpf, cpf, nome: 'TESTE', matricula: '9', resumo: resumoPlanoTecace(pagamentos, HOJE), inicioNutri: inicioNutriTecace(pagamentos) });

const A = '52998224725', B = '11144477735', C = '39053344705';
const lista = [
    { aluno_id: 'a', nome: 'ALUNO A', cpf: '529.982.247-25', telefone: '31988887777', ultimo_plano: 'PLUS SLIM + NUTRI', data_compra: '2026-08-01' },
    { aluno_id: 'b', nome: 'ALUNO B', cpf: B, telefone: '31988887776', ultimo_plano: 'FIT', data_compra: '2026-12-09' },
];
const tecace = [
    tec(A, [pg('2026-12-05', 'PLUS SLIM', 6)]),                 // no Tecace paga Plus sem Nutri → vira alvo
    tec(B, [pg('2026-12-01', 'PLUS SLIM', 3)]),                 // venda do sistema é mais nova → fica a do sistema
    tec(C, [pg('2026-12-02', 'FIT', 2)]),                       // só no Tecace
];
const cadastro = new Map([[C, { aluno_id: 'c', nome: 'ALUNO C', cpf: C, telefone: '31988887775' }]]);

igual('CPFs só no Tecace', cpfsSoNoTecace(lista, tecace), [C]);
const r = mesclarMigracaoTecace(lista, tecace, cadastro);
igual('A: plano do Tecace manda', [r[0].ultimo_plano, r[0].data_compra, decomporPlano(r[0].ultimo_plano).nutri], ['PLUS SLIM (TECACE)', '2026-12-05', false]);
igual('B: venda do sistema mais nova fica', r[1].ultimo_plano, 'FIT');
igual('C: entra pela planilha', [r[2].aluno_id, r[2].ultimo_plano, r[2].telefone], ['c', 'FIT (TECACE)', '31988887775']);
igual('sem cadastro não entra', mesclarMigracaoTecace([], tecace, new Map()).length, 0);

const comNutri = mesclarMigracaoTecace([lista[0]], [tec(A, [pg('2026-12-05', 'PLUS SLIM', 6), pg('2026-12-06', 'NUTRI', 1)])]);
igual('Nutri começou no Tecace: data do começo (vira Migrou se depois do andamento)', [comNutri[0].ultimo_plano, comNutri[0].data_compra, decomporPlano(comNutri[0].ultimo_plano).nutri], ['PLUS SLIM + NUTRI (TECACE)', '2026-12-06', true]);
const nutriAntigo = mesclarMigracaoTecace([lista[0]], [tec(A, [pg('2026-12-05', 'PLUS SLIM', 6), pg('2026-12-06', 'NUTRI', 6)])]);
igual('Nutri que já vinha de antes: sem data (sai da lista)', nutriAntigo[0].data_compra, null);
const antigo = mesclarMigracaoTecace([lista[0]], [tec(A, [pg('2026-09-01', 'PLUS SLIM', 3)])]);
igual('pagamento antigo (mais de 35 dias) não muda nada', antigo[0].ultimo_plano, 'PLUS SLIM + NUTRI');
const soWhey = mesclarMigracaoTecace([], [tec(C, [{ ...pg('2026-12-05', 'WHEY 40G', 1), parcelas: 1 }])], cadastro);
igual('só produto no Tecace não entra', soWhey.length, 0);

console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
process.exit(falhas ? 1 : 0);
