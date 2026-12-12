import { diaExigidoImportacao, importacaoDaUnidade, ateDaUnidade, historicoDaUnidade } from '../src/pages/Pendencias/importacaoTecace.js';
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
// Registro: o que a planilha trazia conta mesmo sem pagamento no último dia
const imp = { ate: { 'SANTA INES 1': '2026-12-10' }, log: [
  { unidade: 'SANTA INES 1', quando: '2026-12-11T15:00:00Z', ate: '2026-12-11', por: 'a@b.com', linhas: 5 },
] };
ok(ateDaUnidade(imp, 'Santa Inês 1') === '2026-12-11', 'ate considera o registro (e acento)');
ok(ateDaUnidade(imp, 'VENEZA') === null, 'sem nada = nunca');
ok(ateDaUnidade(null, 'X') === null, 'não leu = null');
const h = historicoDaUnidade(imp, 'SANTA INES 1', d('2026-12-14T08:00:00'));
ok(h.dias.length === 7, '7 dias úteis');
ok(h.dias.every(x => x.data < '2026-12-14' && ![0, 6].includes(new Date(x.data + 'T12:00:00').getDay())), 'só dias úteis antes de hoje');
ok(h.dias.find(x => x.data === '2026-12-11').estado === 'feito', 'sexta 11 feita pelo registro');
ok(h.dias.find(x => x.data === '2026-12-11').por === 'a@b.com', 'quem importou');
ok(h.dias.find(x => x.data === '2026-12-10').estado === 'antes', 'quinta 10 é antes do início (11/12)');
ok(h.dias.find(x => x.data === '2026-12-03').estado === 'antes', 'antes do início não cobra');
const h2 = historicoDaUnidade({ ate: { X: '2026-12-10' }, log: [] }, 'X', d('2026-12-14T08:00:00'));
ok(h2.dias.find(x => x.data === '2026-12-11').estado === 'falta', 'sexta 11 sem planilha = falta');
ok(historicoDaUnidade(imp, 'SANTA INES 1', d('2026-12-13T10:00:00')).dias.length === 7, 'domingo também mostra o histórico');
console.log(falhas ? `${falhas} falha(s)` : 'importação: tudo certo');
process.exit(falhas ? 1 : 0);
