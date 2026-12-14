// Teste da aba Perguntas: node scripts/teste-perguntas.mjs
// 1) a prova inteira (dados inventados)  2) CONFERÊNCIA COM A TELA: a resposta é igual à conta do Dashboard
// 3) ensino, dicionário, lacuna e público  4) dados pessoais escondidos  5) falha de leitura nunca vira número
import assert from 'node:assert/strict';
import { fazerProva, contextoProva, conversar, textoInteiro, VENDAS_PROVA, AGORA_PROVA, PERGUNTAS_PROVA } from '../src/pages/Perguntas/prova.js';
import { responder } from '../src/pages/Perguntas/motor/responder.js';
import { esconderPessoais, limpar } from '../src/pages/Perguntas/motor/texto.js';
import { memoriaViva } from '../src/pages/Perguntas/motor/memoria.js';
import { lerPeriodos } from '../src/pages/Perguntas/motor/periodos.js';
import { chaveDaPergunta } from '../src/pages/Perguntas/motor/ensino.js';
import { paraEnsinar, mudancasNaProva } from '../src/pages/Perguntas/fila.js';
import { temas, sugestoesDeAbertura } from '../src/pages/Perguntas/temas.js';
import { EXEMPLOS } from '../src/pages/Perguntas/motor/responder.js';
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
            const vendidos = Number((textoInteiro(r).match(/Vendidos no sistema — (\d+)/) || r.texto.match(/^(\d+)/))?.[1] || 0);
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
    rede.filter(u => u.planos).forEach(u => assert.ok(r.blocos[0].itens.some(i => i.nome === u.chave && i.valor === u.planos.toLocaleString('pt-BR')), `${u.chave} ${u.planos}: ${JSON.stringify(r.blocos)}`));
});
await teste('O detalhe ("como cheguei") soma o mesmo número da resposta', async () => {
    const r = await pergunta('quantos planos vendeu este mês');
    assert.equal(r.detalhe.vendas.reduce((s, v) => s + v.qtd, 0), 6); assert.equal(r.detalhe.total, 6);
});
await teste('Nome de aluno só no detalhe, nunca no texto', async () => {
    const r = await pergunta('quem vendeu plus este mês');
    assert.ok(!textoInteiro(r).includes('INVENTADO')); assert.ok(r.detalhe.vendas[0].aluno.includes('INVENTADO'));
});

// Toda pergunta que a tela SUGERE (abertura e lista lateral) tem que ser respondida de verdade
for (const [quem, c] of [['Admin', {}], ['Admin numa unidade', { topo: 'PRAIA 1' }], ['Líder', { papel: 'LIDER', unidades: ['PRAIA 1'], nome: 'OLGA DIAS TESTE' }], ['Recepção', { papel: 'RECEPCAO', unidades: ['PRAIA 1'], nome: 'PRAIA 1' }]]) {
    await teste(`Toda pergunta sugerida é respondida: ${quem}`, async () => {
        const x = contextoProva(c);
        const sugeridas = [...temas(x).flatMap(t => t.itens), ...EXEMPLOS(x).flatMap(g => g.itens.map(i => i[1])), ...sugestoesDeAbertura(x).map(i => i[1])];
        assert.ok(sugeridas.length > 10);
        for (const q of sugeridas) {
            const r = await responder(q, x);
            assert.ok(r.entendeu && !r.duvida && !r.partes && r.assunto && !/^(Ainda não sei|Não achei "|Não entendi|Só estou vendo|Seu acesso)|não tem meta própria/.test(r.texto), `${q} → ${r.texto}`);
        }
    });
}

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
await teste('Duas perguntas numa frase: uma resposta para cada, cada uma com a sua conta', async () => {
    const r = await pergunta('quantos plus e quantos fit hoje?');
    assert.equal(r.partes.length, 2); assert.equal(r.partes[0].detalhe.total, 2); assert.equal(r.partes[1].detalhe.total, 1);
    const demais = await pergunta('quantos plus, fit, whey, energy e nutri hoje?');
    assert.equal(demais.duvida, true); assert.equal(demais.opcoes.length, 5); // demais: escolhe uma
    assert.match((await pergunta(demais.opcoes[2].pergunta)).texto, /^3 Whey hoje/);
});
await teste('Duas pessoas e uma em dúvida: o botão responde só da parte dela', async () => {
    const r = await pergunta('quanto a Maria e a Thaís venderam hoje');
    const o = r.partes[0].opcoes.find(x => x.rotulo.includes('Clara'));
    assert.match((await pergunta(o.pergunta, {}, {}, o.escolhas)).texto, /^Maria Clara vendeu 3 itens hoje/);
});

// ---------- MEMÓRIA DA CONVERSA (etapa 2) ----------
await teste('Esquece depois de 15 minutos', () => {
    const m = { quando: 1000 };
    assert.equal(memoriaViva(m, 1000 + 14.9 * 60000), m); assert.equal(memoriaViva(m, 1000 + 15 * 60000), null); assert.equal(memoriaViva(null), null);
});
await teste('"Ela" em empate: o botão escolhe e a conversa continua dela', async () => {
    const r = await conversar(['quem vendeu Plus hoje?', 'quanto ela vendeu no mês?'], contextoProva());
    const o = r.opcoes.find(x => x.rotulo.startsWith('Thaís'));
    const escolhida = await responder(o.pergunta, contextoProva(), {}, o.escolhas, null);
    assert.match(escolhida.texto, /^Thaís Moura vendeu 1 item este mês/);
    assert.match((await responder('e em novembro?', contextoProva(), {}, {}, escolhida.memoria)).texto, /^Thaís Moura vendeu 1 item em novembro/);
});
await teste('A escolha de uma dúvida continua valendo na pergunta seguinte', async () => {
    const r = await pergunta('quanto a Maria vendeu hoje');
    const c = await pergunta('quanto a Maria vendeu hoje', {}, {}, r.opcoes.find(o => o.rotulo.includes('Clara')).escolhas);
    assert.match((await responder('e ontem?', contextoProva(), {}, {}, c.memoria)).texto, /^Maria Clara vendeu 1 item ontem/);
});
await teste('O caderno recebe a pergunta inteira, que o motor entende sozinha', async () => {
    for (const [conversa, , contexto] of PERGUNTAS_PROVA.Conversa) {
        const r = await conversar(conversa, contextoProva(contexto));
        if (!r.continuou || r.duvida) continue;
        const sozinha = await pergunta(r.pergunta, contexto);
        assert.equal(sozinha.entendeu, r.entendeu, r.pergunta);
        if (!sozinha.duvida) assert.equal(sozinha.texto, r.texto, r.pergunta);
    }
});
await teste('Próximas perguntas: no máximo 3, e todas têm resposta', async () => {
    let total = 0;
    for (const [conversa, , contexto] of Object.values(PERGUNTAS_PROVA).flat()) {
        const r = await conversar(conversa, contextoProva(contexto));
        assert.ok(r.proximas.length <= 3);
        for (const o of r.proximas) {
            total++;
            const x = await pergunta(o.pergunta, contexto, {}, o.escolhas);
            assert.ok(x.entendeu && !x.duvida && !x.falhou, `${o.pergunta}: ${x.texto}`);
        }
    }
    assert.ok(total > 100, String(total));
});
await teste('"Abrir na tela": mesmo período, só telas permitidas, nunca com número que a tela não mostra', async () => {
    const telas = async (q, c) => (await pergunta(q, c)).telas;
    assert.deepEqual((await telas('quantos planos vendeu ontem')).map(t => [t.tela, t.periodo.inicio, t.unidade]), [['analise', '2026-12-13', null], ['assinaturas', '2026-12-13', null]]);
    assert.equal((await telas('quantos planos vendeu ontem em serra'))[0].unidade, 'SERRA');
    assert.deepEqual((await telas('quanto falta para a meta de plus'))[0].periodo, { tipo: 'mes', inicio: '2026-12-01', fim: '2026-12-31', mes: '12', ano: '2026' });
    assert.equal((await telas('quantos planos em agosto')).length, 0);                                   // mais de 90 dias: a tela não tem tudo
    assert.equal((await telas('quem não vendeu hoje', { topo: 'PRAIA 1' })).length, 0);                  // olhou a rede toda
    assert.deepEqual((await telas('quantos planos hoje', { negadas: ['003'] })).map(t => t.tela), ['assinaturas']);
});
await teste('Ensinada com texto não apaga a conversa; a pergunta completada também acha a ensinada', async () => {
    const ensino = { respostas: [{ pergunta: 'qual a regra do brinde', modo: 'texto', valor: 'Regra do brinde.' }] };
    assert.match((await conversar(['quantos planos vendeu hoje', 'qual a regra do brinde?', 'e ontem?'], contextoProva(), ensino)).texto, /^1 plano ontem/);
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
    for (const [q] of Object.values(PERGUNTAS_PROVA).flat()) {
        const r = textoInteiro(await conversar(q, contextoProva({ papel: 'RECEPCAO', unidades: ['PRAIA 1'], nome: 'PRAIA 1' })));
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
