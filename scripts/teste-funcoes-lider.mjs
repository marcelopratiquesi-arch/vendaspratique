import assert from 'node:assert/strict';
import { acoesDaPessoa, perguntasDaMudanca, quemViraTemporario, precisaMotivo } from '../src/components/acesso/regrasFuncoes.js';

const lia = { email: 'l@x.com', role: 'LIDER', posto: 'TITULAR' };
const ana = { email: 'a@x.com', role: 'LIDER', posto: 'ASPIRA' };
const adm = { email: 'adm@x.com', role: 'ADMIN', posto: 'TITULAR' };
const temp = { email: 't@x.com' };

assert.deepEqual(acoesDaPessoa({ pessoa: lia, de: 'TITULAR' }), ['ASPIRA', 'TEMPORARIO', 'SAIR']);
assert.deepEqual(acoesDaPessoa({ pessoa: ana, de: 'ASPIRA' }), ['TITULAR', 'TEMPORARIO', 'SAIR']);
assert.deepEqual(acoesDaPessoa({ pessoa: temp, de: 'TEMP' }), ['TITULAR', 'ASPIRA']);
assert.deepEqual(acoesDaPessoa({ pessoa: adm, de: 'TITULAR' }), []);
assert.deepEqual(acoesDaPessoa({ pessoa: adm, de: 'TITULAR', ehAdmin: true }), ['ASPIRA', 'SAIR']);

// troca de lugar
assert.deepEqual(perguntasDaMudanca({ pessoa: ana, de: 'ASPIRA', destino: 'TITULAR', lideres: [lia, ana] }).opcoesOcupante, ['OUTRO_POSTO', 'TEMPORARIO', 'SAIR']);
// temporário assume com as duas vagas cheias: não há "outra vaga"
assert.deepEqual(perguntasDaMudanca({ pessoa: temp, de: 'TEMP', destino: 'TITULAR', lideres: [lia, ana] }).opcoesOcupante, ['TEMPORARIO', 'SAIR']);
// líder sai e há aspira: pergunta se sobe
assert.equal(perguntasDaMudanca({ pessoa: lia, de: 'TITULAR', destino: 'SAIR', lideres: [lia, ana] }).aspira, ana);
assert.equal(perguntasDaMudanca({ pessoa: ana, de: 'ASPIRA', destino: 'SAIR', lideres: [lia, ana] }).aspira, null);
// Mentor não mexe em Admin que está na vaga
assert.equal(perguntasDaMudanca({ pessoa: ana, de: 'ASPIRA', destino: 'TITULAR', lideres: [adm, ana] }).bloqueado, true);
assert.equal(quemViraTemporario({ pessoa: lia, destino: 'TEMPORARIO' }), lia);
assert.equal(quemViraTemporario({ pessoa: ana, destino: 'TITULAR', ocupante: lia, escolha: 'TEMPORARIO' }), lia);
assert.equal(precisaMotivo({ destino: 'ASPIRA', escolha: 'OUTRO_POSTO' }), false);
assert.equal(precisaMotivo({ destino: 'SAIR' }), true);
console.log('funções de líder: ok');
