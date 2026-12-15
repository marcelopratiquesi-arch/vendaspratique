// Teste das regras puras do colaborador em várias unidades (15/12/2026). Rodar: node scripts/teste-equipe-varias-unidades.mjs
import assert from 'node:assert/strict';
import { expandirEquipe, mesclarColaborador, cadastroBase, mesmaUnidade, setorTemTurno } from '../src/pages/CadastroGeral/vinculosRegras.js';

let ok = 0;
const t = (nome, fn) => { fn(); ok += 1; console.log('✓', nome); };

const pessoas = [
    { id: 1, nome: 'ANA SAVER', unidade: 'SANTA INES 1', role: 'SAVER' },
    { id: 2, nome: 'BIA RECEPCAO', unidade: 'SANTA INES 2', role: 'RECEPCAO' },
];
const vinculos = [
    { colaborador_id: 1, unidade: 'SANTA INES 2' },
    { colaborador_id: 1, unidade: 'ELDORADO' },
    { colaborador_id: 1, unidade: 'santa ines 2' }, // repetido com outra escrita: conta uma vez
    { colaborador_id: 1, unidade: 'SANTA INES 1' }, // é a principal: não duplica
];

t('uma linha por unidade da pessoa, principal primeiro', () => {
    const l = expandirEquipe(pessoas, vinculos);
    const ana = l.filter(c => c.id === 1);
    assert.equal(ana.length, 3);
    assert.deepEqual(ana.map(c => c.unidade), ['SANTA INES 1', 'SANTA INES 2', 'ELDORADO']);
    assert.equal(ana[0].vinculoExtra, undefined);
    assert.equal(ana[1].vinculoExtra, true);
    assert.equal(ana[1].unidadePrincipal, 'SANTA INES 1');
    assert.deepEqual(ana[2].unidades, ['SANTA INES 1', 'SANTA INES 2', 'ELDORADO']);
});
t('quem não tem vínculo continua com uma linha só', () => {
    const l = expandirEquipe(pessoas, vinculos).filter(c => c.id === 2);
    assert.equal(l.length, 1);
    assert.deepEqual(l[0].unidades, ['SANTA INES 2']);
});
t('unidade escolhida no topo: só as linhas dela, inclusive quem está lá como extra', () => {
    const l = expandirEquipe(pessoas, vinculos, { unidade: 'SANTA INES 2' });
    assert.deepEqual(l.map(c => c.nome).sort(), ['ANA SAVER', 'BIA RECEPCAO']);
    assert.equal(l.find(c => c.id === 1).unidade, 'SANTA INES 2');
});
t('Líder/Mentor: a linha da unidade principal que não é dele some', () => {
    const l = expandirEquipe(pessoas, vinculos, { permitidas: ['SANTA INES 2'] });
    assert.deepEqual(l.map(c => `${c.id}-${c.unidade}`).sort(), ['1-SANTA INES 2', '2-SANTA INES 2']);
});
t('sem vínculos (SQL não rodado) tudo fica como antes', () => {
    assert.deepEqual(expandirEquipe(pessoas, []).map(c => c.unidade), ['SANTA INES 1', 'SANTA INES 2']);
});
t('sem limite de unidades', () => {
    const muitas = Array.from({ length: 8 }, (_, i) => ({ colaborador_id: 1, unidade: `UNIDADE ${i}` }));
    assert.equal(expandirEquipe([pessoas[0]], muitas).length, 9);
});
t('salvar o cadastro mantém as linhas das outras unidades', () => {
    const lista = expandirEquipe(pessoas, vinculos);
    const novo = { ...pessoas[0], telefone: '(31) 99999-0000' };
    const nova = mesclarColaborador(lista, novo);
    assert.equal(nova.length, lista.length);
    const extra = nova.find(c => c.id === 1 && c.unidade === 'ELDORADO');
    assert.equal(extra.telefone, '(31) 99999-0000');
    assert.equal(extra.vinculoExtra, true);
    assert.equal(extra.unidadePrincipal, 'SANTA INES 1');
});
t('cadastroBase acha a linha da unidade principal', () => {
    const lista = expandirEquipe(pessoas, vinculos);
    const extra = lista.find(c => c.id === 1 && c.vinculoExtra);
    assert.equal(cadastroBase(lista, extra).unidade, 'SANTA INES 1');
});
t('turno vale para Recepção e Bem-estar', () => {
    assert.equal(setorTemTurno('RECEPCAO'), true);
    assert.equal(setorTemTurno('Recepção'), true);
    assert.equal(setorTemTurno('BEM-ESTAR'), true);
    assert.equal(setorTemTurno('Bem estar'), true);
    assert.equal(setorTemTurno('SAVER'), false);
    assert.equal(setorTemTurno(''), false);
});
t('unidade escrita de jeitos diferentes é a mesma', () => {
    assert.equal(mesmaUnidade(' santa ines 2 ', 'SANTA INES 2'), true);
    assert.equal(mesmaUnidade('SANTA INES 1', 'SANTA INES 2'), false);
});
console.log(`\n${ok} testes passaram.`);
