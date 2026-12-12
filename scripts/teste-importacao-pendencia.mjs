import { diaExigidoImportacao, importacaoDaUnidade } from '../src/pages/Pendencias/importacaoTecace.js';
let falhas = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log('FALHOU:', m); } };
const d = (s) => new Date(s); // local
// 2026-12-14 = segunda; 15 = terça; 12 = sábado; 13 = domingo
ok(diaExigidoImportacao(d('2026-12-15T06:59:00')) === null, 'antes das 7h não cobra');
ok(diaExigidoImportacao(d('2026-12-15T07:00:00')) === '2026-12-14', 'terça 7h exige segunda');
ok(diaExigidoImportacao(d('2026-12-14T08:00:00')) === '2026-12-11', 'segunda exige sexta');
ok(diaExigidoImportacao(d('2026-12-12T09:00:00')) === null, 'sábado não cobra');
ok(diaExigidoImportacao(d('2026-12-13T09:00:00')) === null, 'domingo não cobra');
ok(diaExigidoImportacao(d('2026-12-11T09:00:00')) === null, 'antes do início (exigiria 10/12)');
ok(importacaoDaUnidade('2026-12-14', d('2026-12-15T08:00:00')) === null, 'em dia');
ok(importacaoDaUnidade('2026-12-15', d('2026-12-15T08:00:00')) === null, 'adiantada vale');
ok(importacaoDaUnidade('2026-12-11', d('2026-12-15T08:00:00'))?.ate === '2026-12-11', 'atrasada');
ok(importacaoDaUnidade(null, d('2026-12-15T08:00:00'))?.nunca === true, 'nunca importou');
ok(importacaoDaUnidade(null, d('2026-12-15T05:00:00')) === null, 'madrugada não cobra');
console.log(falhas ? `${falhas} falha(s)` : 'importação: tudo certo');
process.exit(falhas ? 1 : 0);
