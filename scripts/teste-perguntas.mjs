// Teste da aba Perguntas: node scripts/teste-perguntas.mjs
// 1) a prova inteira (dados inventados)  2) CONFERÊNCIA COM A TELA: a resposta é igual à conta do Dashboard
// 3) ensino, dicionário, lacuna e público  4) dados pessoais escondidos  5) falha de leitura nunca vira número
import assert from 'node:assert/strict';
import { fazerProva, contextoProva, textoInteiro, VENDAS_PROVA, AGORA_PROVA } from '../src/pages/Perguntas/prova.js';
import { responder } from '../src/pages/Perguntas/motor/responder.js';
import { esconderPessoais, limpar } from '../src/pages/Perguntas/motor/texto.js';
import { lerPeriodos } from '../src/pages/Perguntas/motor/periodos.js';
import { chaveDaPergunta } from '../src/pages/Perguntas/motor/ensino.js';
import { paraEnsinar, mudancasNaProva } from '../src/pages/Perguntas/fila.js';
import { contarPlanosDoCard, getCategoriaItem } from '../src/pages/AnaliseVendas/utils.js';
import { vendaNoPeriodo } from '../src/pages/AnaliseVendas/filtroVendasPeriodo.js';
import { montarLinhasRede } from '../src/pages/AnaliseVendas/visaoRede/calculosRede.js';
import { aplicarLimiteDoses, qtdValidaProduto } from '../src/pages/AnaliseVendas/limiteDoses.js';

let feitos = 0, falhas = 0;
const teste = async (nome, fn) => { feitos++; try { await fn(); console.log(`✅ ${nome}`); } catch (e) { falhas++; console.log(`❌ ${nome}\n   ${e.message}`); } };
const pergunta = (q, ctx, ensino, escolhas) => responder(q, contextoProva(ctx), ensino, escolhas);

const prova = await fazerProva();
Object.entries(prova.porAssunto).forEach(([a, n]) => console.log(`   ${a}: ${n.certas} de ${n.total}`));
await teste(`Prova: ${prova.certas} de ${prova.total}`, () => {
    prova.falhas.forEach(f => console.log(`   ✗ ${f.pergunta}\n     esperado: ${f.esperado}${f.proibido ? ` (sem "${f.proibido}")` : ''}\n     veio: ${f.recebido.slice(0, 300)}`));
    assert.equal(prova.falhas.length, 0);
});

// ---------- CONFERÊNCIA COM A TELA ----------
const ctx = contextoProva();
const PERIODOS = [
    ['hoje', { tipoFiltro: 'dia', diaEspecifico: '2026-12-14' }], ['ontem', { tipoFiltro: 'dia', diaEspecifico: '2026-12-13' }],
    ['este mês', { tipoFiltro: 'mes', filtroMes: '12', filtroAno: '2026' }], ['mês passado', { tipoFiltro: 'mes', filtroMes: '11', filtroAno: '2026' }],
    ['nos últimos 30 dias', { tipoFiltro: 'periodo', dataInicio: '2026-11-15', dataFim: '2026-12-14' }],
];
for (const [quando, filtro] of PERIODOS) {
    for (const topo of [null, 'PRAIA 1', 'PRAIA 2', 'SERRA']) {
        await teste(`Igual à tela: ${quando} · ${topo || 'todas'}`, async () => {
            // As mesmas contas do DashboardTab.jsx sobre as mesmas vendas
            const daUnidade = VENDAS_PROVA.filter(v => !topo || v.unidade === topo);
            const tela = daUnidade.filter(v => vendaNoPeriodo(v, filtro));
            const planos = contarPlanosDoCard(tela, ctx.planos, ctx.produtos);
            const categoria = (c) => tela.filter(v => getCategoriaItem(v.produto, ctx.planos, ctx.produtos) === c).reduce((s, v) => s + (parseInt(v.quantidade) || 1), 0);
            const numero = async (q) => Number((await pergunta(q, { topo })).texto.match(/^(\d+)/)?.[1] || 0);
            assert.equal(await numero(`quantos planos vendeu ${quando}`), planos.total, 'planos');
            assert.equal(await numero(`quantos plus vendeu ${quando}`), planos.grupos.PLUS.total, 'plus');
            assert.equal(await numero(`quantos fit vendeu ${quando}`), planos.grupos.FIT.total, 'fit');
            assert.equal(await numero(`quantos produtos vendeu ${quando}`), categoria('PRODUTO'), 'produtos');
            assert.equal(await numero(`quantos serviços vendeu ${quando}`), categoria('SERVICO'), 'serviços');
            const r = await pergunta(`quantos nutri vendeu ${quando}`, { topo });
            const vendidos = Number((textoInteiro(r).match(/Vendidos no sistema: (\d+)/) || r.texto.match(/^(\d+)/))?.[1] || 0);
            assert.equal(vendidos, planos.nutri.total, 'nutri');
            const comissao = tela.reduce((s, v) => s + Number(v.comissao), 0);
            if (tela.length) assert.ok(textoInteiro(await pergunta(`quanto vendeu ${quando}`, { topo })).includes(comissao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })), 'comissão');
        });
    }
}
await teste('Igual à tela: planos por unidade (quadro da Rede)', async () => {
    const filtradas = VENDAS_PROVA.filter(v => vendaNoPeriodo(v, PERIODOS[2][1]));
    const doses = aplicarLimiteDoses(VENDAS_PROVA, ctx.planos, ctx.produtos);
    const rede = montarLinhasRede({ unidadesRede: ctx.unidadesTodas.map(u => ({ chave: u, nome: u })), contagemPlanos: contarPlanosDoCard(filtradas, ctx.planos, ctx.produtos), vendasFiltradas: filtradas, planos: ctx.planos, produtos: ctx.produtos, qtdValidaProduto: v => qtdValidaProduto(v, doses), faixa: null, hojeIso: '2026-12-14' });
    const r = await pergunta('planos por unidade este mês');
    rede.filter(u => u.planos).forEach(u => assert.ok(r.linhas.some(l => l.startsWith(`${u.chave}: ${u.planos} `)), `${u.chave} ${u.planos}: ${r.linhas}`));
});
await teste('O detalhe ("como cheguei") soma o mesmo número da resposta', async () => {
    const r = await pergunta('quantos planos vendeu este mês');
    assert.equal(r.detalhe.vendas.reduce((s, v) => s + v.qtd, 0), 6); assert.equal(r.detalhe.total, 6);
});
await teste('Nome de aluno só no detalhe, nunca no texto', async () => {
    const r = await pergunta('quem vendeu plus este mês');
    assert.ok(!textoInteiro(r).includes('INVENTADO')); assert.ok(r.detalhe.vendas[0].aluno.includes('INVENTADO'));
});

// ---------- DÚVIDA E ESCOLHA ----------
await teste('Duas Marias: o botão responde da escolhida', async () => {
    const r = await pergunta('quanto a Maria vendeu hoje');
    assert.equal(r.duvida, true); assert.equal(r.opcoes.length, 2);
    const clara = r.opcoes.find(o => o.rotulo.includes('Clara'));
    assert.match((await pergunta('quanto a Maria vendeu hoje', {}, {}, clara.escolhas)).texto, /^Maria Clara vendeu 3 itens hoje/);
});
await teste('"Praia" sem número: pergunta qual e responde da escolhida', async () => {
    const r = await pergunta('quantos planos praia vendeu hoje');
    assert.match((await pergunta('quantos planos praia vendeu hoje', {}, {}, r.opcoes.find(o => o.rotulo === 'PRAIA 2').escolhas)).texto, /^1 plano hoje em PRAIA 2/);
});
await teste('Botões de "um de cada vez" funcionam', async () => {
    const r = await pergunta('quantos plus e quantos fit hoje?');
    const textos = await Promise.all(r.opcoes.map(async o => (await pergunta(o.pergunta)).texto));
    assert.match(textos[0], /^2 Plus hoje/); assert.match(textos[1], /^1 Fit hoje/);
});

// ---------- ENSINO ----------
await teste('Dicionário: só palavra inteira e numa passada', async () => {
    const ensino = { apelidos: [{ de: 'Lô', para: 'Lorrane' }, { de: 'marombinha', para: 'whey' }] };
    assert.match((await pergunta('quanto a Lô vendeu hoje', {}, ensino)).texto, /^Lorrane Invento vendeu/);
    assert.match((await pergunta('quantos marombinha hoje', {}, ensino)).texto, /^3 Whey/);
    assert.match((await pergunta('quantos planos a loja vendeu hoje', {}, ensino)).texto, /^3 planos/); // "loja" não vira "Lorraneja"
});
await teste('Ensinada "igual": vale com outras palavras de enchimento, não para outra data', async () => {
    const ensino = { respostas: [{ pergunta: 'como tá a lojinha hoje?', modo: 'igual', valor: 'quantos planos vendeu hoje' }] };
    const r = await pergunta('Como está a lojinha hoje', {}, ensino);
    assert.match(r.texto, /^3 planos hoje/); assert.equal(r.ensinada, true);
    assert.equal((await pergunta('como tá a lojinha ontem', {}, ensino)).entendeu, false);
});
await teste('Ensinada com lacuna vale para qualquer pessoa e período', async () => {
    const ensino = { respostas: [{ pergunta: 'como foi o desempenho da [pessoa] em [período]?', modo: 'igual', valor: 'quanto a [pessoa] vendeu [período]?' }] };
    assert.match((await pergunta('como foi o desempenho da Lorrane em novembro', {}, ensino)).texto, /^Lorrane Invento vendeu 1 item em novembro/);
    assert.match((await pergunta('como foi o desempenho da Thaís hoje', {}, ensino)).texto, /^Thaís Moura vendeu 1 item hoje/);
    assert.equal((await pergunta('como foi o desempenho da Joaquina hoje', {}, ensino)).entendeu, false);
    assert.equal((await pergunta('como foi o desempenho da Maria hoje', {}, ensino)).duvida, true);
});
await teste('Resposta escrita respeita o público (só gestão / só Admin)', async () => {
    const ensino = { respostas: [{ pergunta: 'qual a regra do brinde', modo: 'texto', valor: 'Só a gestão sabe.', publico: 'GESTAO' }] };
    assert.equal((await pergunta('qual a regra do brinde?', { papel: 'LIDER', unidades: ['PRAIA 1'] }, ensino)).texto, 'Só a gestão sabe.');
    assert.equal((await pergunta('qual a regra do brinde?', { papel: 'RECEPCAO', unidades: ['PRAIA 1'] }, ensino)).entendeu, false);
});
await teste('"Você quis dizer": 3 perguntas no máximo, e todas têm resposta', async () => {
    for (const q of ['me diz o placar de vendedores hoje', 'cancelamento de plano hoje quem fez xpto', 'qual produto bombou este mês']) {
        const r = await pergunta(q);
        assert.equal(r.entendeu, false, q); assert.ok(r.opcoes.length > 0 && r.opcoes.length <= 3, `${q}: ${r.opcoes.length}`);
        for (const o of r.opcoes) assert.equal((await pergunta(o.pergunta)).entendeu, true, o.pergunta);
    }
});
await teste('Fila do Ensinar: junta repetidas e tira a que já entende', async () => {
    const caderno = [
        { id: 1, pergunta: 'como tá a lojinha hoje', respondida: false }, { id: 2, pergunta: 'Como está a lojinha hoje?', respondida: false },
        { id: 3, pergunta: 'quantos planos hoje', respondida: false }, { id: 4, pergunta: 'quantos planos ontem', respondida: true, voto: 'nao', esperado: 'x' }, { id: 5, pergunta: 'abobrinha', respondida: false, resolvida: true },
    ];
    const fila = await paraEnsinar(caderno, {}, contextoProva());
    assert.deepEqual(fila.map(f => f.ids), [[1, 2], [4]]);
});
await teste('Apelido que estraga a prova é denunciado antes de salvar', async () => {
    const estragou = await mudancasNaProva({}, { apelidos: [{ de: 'planos', para: 'produtos' }] });
    assert.ok(estragou.length > 5);
    assert.equal((await mudancasNaProva({}, { apelidos: [{ de: 'marombinha', para: 'whey' }] })).length, 0);
});
await teste('Chave da pergunta ignora ordem, acento e pontuação', () => assert.equal(chaveDaPergunta('Tá faltando a meta?'), chaveDaPergunta('meta faltando')));

// ---------- SEGURANÇA ----------
await teste('CPF, telefone e e-mail somem antes de gravar; data e valor ficam', () => {
    assert.equal(esconderPessoais('cpf 000.000.000-00 fone (31) 90000-0000 e nome@exemplo.com'), 'cpf [número] fone [número] e [e-mail]'.replace('fone [número]', 'fone ([número]'));
    assert.equal(esconderPessoais('vendas de 01/12/2026: R$ 51.992,06'), 'vendas de 01/12/2026: R$ 51.992,06');
});
await teste('Se a leitura falha, avisa; nunca responde com um pedaço', async () => {
    const quebrado = { ...contextoProva(), ler: { vendas: async () => { throw new Error('caiu'); } } };
    const aviso = console.error; console.error = () => {};
    const r = await responder('quantos planos hoje', quebrado); console.error = aviso;
    assert.match(r.texto, /Não consegui ler/); assert.ok(!/\d/.test(r.texto));
});
await teste('Recepção nunca recebe comissão, em nenhuma pergunta da prova', async () => {
    const { PERGUNTAS_PROVA } = await import('../src/pages/Perguntas/prova.js');
    for (const [q] of Object.values(PERGUNTAS_PROVA).flat()) {
        const r = textoInteiro(await pergunta(q, { papel: 'RECEPCAO', unidades: ['PRAIA 1'], nome: 'PRAIA 1' }));
        assert.ok(!/comiss[aã]o[^.\n]*R\$/i.test(r), `${q}: ${r}`); assert.ok(!/(SERRA|PRAIA 2)[^.\n]*\d+ (plano|item|itens)/.test(r), q);
    }
});

// ---------- PERÍODOS ----------
const faixa = (t, dia = AGORA_PROVA) => { const { periodos } = lerPeriodos(t, dia); return periodos.map(p => `${p.inicio}/${p.fim}`).join(' + '); };
await teste('Períodos: virada de mês, de ano e domingo', () => {
    assert.equal(faixa('mês passado', new Date(2027, 0, 5)), '2026-12-01/2026-12-31');
    assert.equal(faixa('esta semana', new Date(2026, 11, 13)), '2026-12-07/2026-12-13');
    assert.equal(faixa('mesmo período do mês passado', new Date(2026, 11, 31)), '2026-11-01/2026-11-30');
    assert.equal(faixa('dia 31'), '2026-10-31/2026-10-31');
    assert.equal(faixa('de 25 a 5', new Date(2026, 11, 14)), '2026-11-05/2026-11-25');
    assert.equal(faixa('fim de semana'), '2026-12-12/2026-12-13');
    assert.equal(faixa('na segunda quinzena de novembro'), '2026-11-16/2026-11-30');
    assert.equal(faixa('últimos sete dias'), '2026-12-08/2026-12-14');
    assert.equal(faixa('5/12'), '2026-12-05/2026-12-05'); assert.equal(faixa('25/12'), '2025-12-25/2025-12-25');
    assert.equal(limpar('1º  Lugar Ção'), '1 lugar cao');
});

console.log(falhas ? `\n${falhas} de ${feitos} testes FALHARAM.` : `\nTodos os ${feitos} testes passaram.`);
process.exit(falhas ? 1 : 0);
