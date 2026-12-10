// Teste do Smart Paste de alunos com as correções na própria tela (decisões do dono, 10/12/2026).
// Banco de MENTIRA (nada vai para o Supabase). Só dados inventados.
// Rodar: node scripts/teste-importacao-corrigir.mjs
import { supabase } from '../src/supabaseClient.js';
import {
    SITUACAO, SITUACOES_CORRIGIVEIS, SITUACOES_ERRO, auditarImportacao, chaveUnidadePlanilha, chaveMatricula, linhaComDocumento, linhaSemCampo, linhaComCampo, mesmoNome,
} from '../src/pages/CadastroGeral/importacaoAlunos.js';
import { parseSmartPaste } from '../src/pages/CadastroGeral/utilsAlunos.js';
import { fatiar, emParalelo } from '../src/components/emLotes.js';

let ok = 0, falhas = 0;
const t = (nome, recebido, esperado) => {
    const igual = JSON.stringify(recebido) === JSON.stringify(esperado);
    if (igual) ok++; else { falhas++; console.log(`❌ ${nome}: veio ${JSON.stringify(recebido)}, esperado ${JSON.stringify(esperado)}`); }
};

// ---------- banco de mentira ----------
const UNI = 'UNIDADE TESTE';
const banco = {
    alunos: [
        // aluna de fora cadastrada com um CPF qualquer (caso real que motivou a mudança, com dados inventados)
        { id: 'a1', cpf: '12345678909', nome: 'FULANA DE TESTE', telefone: '31988887777', email: 'fulana@teste.com' },
        // mesma pessoa cadastrada 2 vezes
        { id: 'a2', cpf: '11144477735', nome: 'CICLANO DE TESTE', telefone: '31977776666', email: 'ciclano@teste.com' },
        { id: 'a3', cpf: '52998224725', nome: 'CICLANO DE TESTE', telefone: '31966665555', email: 'outro@teste.com' },
        // pessoa diferente que usa o mesmo e-mail (mãe e filha)
        { id: 'a4', cpf: '39053344705', nome: 'MAE DE TESTE', telefone: '31955554444', email: 'familia@teste.com' },
    ],
    alunos_unidades: [
        { aluno_id: 'a1', unidade: UNI, matricula: '100' },
        { aluno_id: 'a2', unidade: UNI, matricula: '200' },
        { aluno_id: 'a3', unidade: UNI, matricula: '201' },
        { aluno_id: 'a4', unidade: UNI, matricula: '300' },
    ],
};
const consulta = (tabela) => {
    const filtros = [];
    const q = {
        select: () => q,
        in: (col, vals) => { filtros.push([col, vals]); return q; },
        eq: () => q, neq: () => q,
        then: (res) => {
            let linhas = banco[tabela] || [];
            filtros.forEach(([col, vals]) => {
                if (col === 'alunos!inner') return;
                linhas = linhas.filter(l => vals.includes(l[col]));
            });
            if (tabela === 'alunos_unidades') linhas = linhas.map(v => ({ ...v, alunos: banco.alunos.find(a => a.id === v.aluno_id) }));
            return Promise.resolve({ data: linhas, error: null }).then(res);
        },
    };
    return q;
};
supabase.from = consulta;
supabase.rpc = async (nome, args) => ({
    data: banco.alunos_unidades.filter(v => (args.p_aluno_ids || []).includes(v.aluno_id)).map(v => ({ aluno_id: v.aluno_id, unidade: v.unidade })),
    error: null,
});

const linhaTecace = (mat, nome, email, tel, doc) => [mat, nome, email, tel, 'ATIVO', doc, '01/01/2026', UNI, 'F'].join('\t');
const colar = [
    linhaTecace('101', 'FULANA DE TESTE', 'fulana@teste.com', '5531988887777', '123456789'),   // documento de fora SEM tracinhos
    linhaTecace('2010', 'CICLANO DE TESTE', 'ciclano@teste.com', '5531966665555', '529.982.247-25'), // 2 cadastros (matrícula diferente da gravada, como no caso real)
    linhaTecace('301', 'FILHA DE TESTE', 'familia@teste.com', '5531944443333', '168.995.350-09'),   // e-mail da mãe
    linhaTecace('401', 'BELTRANO DE TESTE', 'beltrano@teste.com', '5531933332222', '123.456.789-00'), // CPF errado de verdade
].join('\n');

const auditar = async (base) => (await auditarImportacao({ parsed: base.map(p => ({ ...p })), destinoPorChave: Object.fromEntries(base.map(p => [chaveUnidadePlanilha(p), UNI])), unidadeTopo: UNI, unidadesPermitidas: [UNI] })).linhas;

const base = parseSmartPaste(colar);
let linhas = await auditar(base);
t('9 números que não são CPF = CPF INVÁLIDO (vai para Ação necessária)', linhas[0].status, SITUACAO.CPF_INVALIDO);
t('CPF inválido é corrigível', SITUACOES_CORRIGIVEIS.includes(linhas[0].status), true);
t('mesma pessoa com 2 cadastros', linhas[1].status, SITUACAO.DOIS_CADASTROS);
t('2 cadastros fica em Erros (não dá para resolver na tela)', SITUACOES_ERRO.includes(linhas[1].status), true);
t('e-mail da mãe = dado de outro aluno', linhas[2].status, SITUACAO.DADO_DE_OUTRO);
t('dado de outro aluno diz qual campo', linhas[2].campoConflito, 'email');
t('CPF errado de verdade = CPF INVÁLIDO', linhas[3].status, SITUACAO.CPF_INVALIDO);

// 1-A: conferir documento → SSN dos EUA
let base2 = base.map((p, i) => (i === 0 ? linhaComDocumento(p, 'US123456789', base) : p));
t('documento conferido fica com a sigla', base2[0].cpf, 'US123456789');
t('linha marcada como corrigida', base2[0].corrigida, true);
linhas = await auditar(base2);
t('mesmo nome + e-mail de um cadastro com outro CPF = CPF DIFERENTE', linhas[0].status, SITUACAO.CPF_DIFERENTE);
t('guarda o cadastro antigo para corrigir', linhas[0].cadastroAntigo?.id, 'a1');

// 2-A: o banco trocou o CPF do cadastro (como faria corrigir_cpf_aluno) → aluno reconhecido
banco.alunos[0].cpf = 'US123456789';
linhas = await auditar(base2);
t('depois de corrigir o CPF do cadastro: já nesta unidade / matrícula nova', [SITUACAO.JA_NESTA_UNIDADE, SITUACAO.ATUALIZAR_MATRICULA].includes(linhas[0].status), true);

// 3-C: importar sem o e-mail da mãe
base2 = base2.map((p, i) => (i === 2 ? linhaSemCampo(p, 'email') : p));
linhas = await auditar(base2);
t('sem o e-mail repetido: entra como aluno novo', linhas[2].status, SITUACAO.NOVO_ALUNO);
t('e-mail fica vazio', linhas[2].email, '');

// 3-C: digitar o e-mail certo
base2 = base2.map((p, i) => (i === 2 ? linhaComCampo(p, 'email', 'filha@teste.com') : p));
linhas = await auditar(base2);
t('com o e-mail certo: aluno novo', linhas[2].status, SITUACAO.NOVO_ALUNO);
t('grava o e-mail digitado', linhas[2].email, 'filha@teste.com');

// Corrigir para um documento que já está em outra linha da lista = duplicado
const dup = linhaComDocumento(base[3], base[2].cpf, base);
t('documento igual ao de outra linha = duplicado na lista', dup.status, SITUACAO.DUPLICADO);

t('mesmo nome ignora acento e espaço', mesmoNome('Lúcia  da Silva', 'LUCIA DA SILVA'), true);
t('nome diferente', mesmoNome('MAE DE TESTE', 'FILHA DE TESTE'), false);

// ---------- Matrícula com/sem o zero da frente (decisão do dono A, 10/12/2026) ----------
t('chave sem o zero', chaveMatricula('012345'), '12345');
t('chave sem o .0 do Excel', chaveMatricula('12345.0'), '12345');
t('chave de matrícula com letra fica igual', chaveMatricula('LIVRE-1-AB'), 'LIVRE-1-AB');
t('zero sozinho continua zero', chaveMatricula('000'), '0');
banco.alunos.push({ id: 'a5', cpf: '11122233396', nome: 'ZERO DE TESTE', telefone: '31922221111', email: 'zero@teste.com' });
banco.alunos_unidades.push({ aluno_id: 'a5', unidade: UNI, matricula: '012345' });
banco.alunos_unidades.push({ aluno_id: 'a4', unidade: UNI, matricula: '777' });
banco.alunos_unidades = banco.alunos_unidades.filter(v => !(v.aluno_id === 'a4' && v.matricula === '300'));
const colarZero = [
    linhaTecace('12345', 'ZERO DE TESTE', 'zero@teste.com', '5531922221111', '111.222.333-96'),       // planilha sem o zero
    linhaTecace('12345.0', 'ZERO DE TESTE', 'zero@teste.com', '5531922221111', '111.222.333-96'),     // com .0 do Excel
    linhaTecace('0777', 'NOVO DE TESTE', 'novo@teste.com', '5531911110000', '444.555.666-19'),        // igual à de outro aluno sem o zero
].join('\n');
const baseZero = parseSmartPaste(colarZero);
t('Smart Paste tira o .0 da matrícula', baseZero[1].matricula, '12345');
const lz = (await auditarImportacao({ parsed: [baseZero[0]].map(p => ({ ...p })), destinoPorChave: Object.fromEntries(baseZero.map(p => [chaveUnidadePlanilha(p), UNI])), unidadeTopo: UNI, unidadesPermitidas: [UNI] })).linhas;
t('sem o zero = mesma matrícula: só atualizar dados', lz[0].status, SITUACAO.JA_NESTA_UNIDADE);
t('não marca matrícula antiga', lz[0].matriculaAntiga, undefined);
const lz2 = (await auditarImportacao({ parsed: [baseZero[2]].map(p => ({ ...p })), destinoPorChave: Object.fromEntries(baseZero.map(p => [chaveUnidadePlanilha(p), UNI])), unidadeTopo: UNI, unidadesPermitidas: [UNI] })).linhas;
t('matrícula parecida com a de outro aluno = conferir', lz2[0].status, SITUACAO.CONFLITO_MATRICULA);
t('guarda a matrícula como está no banco', lz2[0].matriculaOcupante, '777');
const lz3 = (await auditarImportacao({ parsed: [baseZero[0], baseZero[2]].map((p, i) => ({ ...p, matricula: i === 1 ? '012345' : p.matricula })), destinoPorChave: Object.fromEntries(baseZero.map(p => [chaveUnidadePlanilha(p), UNI])), unidadeTopo: UNI, unidadesPermitidas: [UNI] })).linhas;
t('mesma matrícula na lista com e sem zero = repetida', lz3[1].status, SITUACAO.MATRICULA_REPETIDA);

// Correção de UMA linha só (10/12/2026): confere só ela, as outras linhas entram como referência
const colarUma = [
    linhaTecace('9001', 'UMA DE TESTE', 'uma@teste.com', '5531900001111', '987.654.321-00'),
].join('\n');
const baseUma = parseSmartPaste(colarUma);
const destUma = Object.fromEntries(baseUma.map(p => [chaveUnidadePlanilha(p), UNI]));
const sozinha = async (linha, outrasLinhas) => (await auditarImportacao({ parsed: [{ ...linha }], destinoPorChave: destUma, unidadeTopo: UNI, unidadesPermitidas: [UNI], outrasLinhas })).linhas[0];
const outraNaLista = { cpf: '22233344405', nome: 'OUTRA DA LISTA', destino: UNI, matricula: '09001', telefone: '31900002222', email: 'outra@teste.com', status: SITUACAO.NOVO_ALUNO };
t('uma linha: matrícula de outra linha da lista = repetida', (await sozinha(baseUma[0], [outraNaLista])).status, SITUACAO.MATRICULA_REPETIDA);
t('uma linha: telefone de outra linha da lista = dado de outro', (await sozinha(baseUma[0], [{ ...outraNaLista, matricula: '5', telefone: '31900001111' }])).status, SITUACAO.DADO_DE_OUTRO);
t('uma linha: e-mail de outra linha da lista = dado de outro', (await sozinha(baseUma[0], [{ ...outraNaLista, matricula: '5', email: 'uma@teste.com' }])).campoConflito, 'email');
t('uma linha: linha com erro não conta como referência', (await sozinha(baseUma[0], [{ ...outraNaLista, status: SITUACAO.MATRICULA_REPETIDA }])).status, SITUACAO.NOVO_ALUNO);
t('uma linha sem referência = aluno novo', (await sozinha(baseUma[0], [])).status, SITUACAO.NOVO_ALUNO);
const completa = await auditar(base);
const soUma = await sozinha(base[3], completa.filter((_, i) => i !== 3));
t('uma linha dá o mesmo resultado que a lista inteira', soUma.status, completa[3].status);

// Buscas em paralelo: mesma ordem e no máximo 4 ao mesmo tempo
let aoMesmoTempo = 0, maximo = 0;
const res = await emParalelo(fatiar([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1), async ([n]) => {
    aoMesmoTempo++; maximo = Math.max(maximo, aoMesmoTempo);
    await new Promise(r => setTimeout(r, 11 - n));
    aoMesmoTempo--;
    return n * 2;
});
t('em paralelo devolve na mesma ordem', res.join(','), '2,4,6,8,10,12,14,16,18,20');
t('no máximo 4 ao mesmo tempo', maximo, 4);

console.log(`\nImportação com correções: ${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
