// Teste das regras da Conferência pelo Tecace (src/pages/FechamentoCaixa/tecace/cruzarTecace.js)
// Rodar: node scripts/teste-conferencia-tecace.mjs
import { lerPlanilhaTecace, cruzarTecace, sugerirItem, IGNORAR, cpfLimpo, lerValor, lerData } from '../src/pages/FechamentoCaixa/tecace/cruzarTecace.js';

let falhas = 0;
const ok = (cond, nome) => { if (cond) console.log('  ok  ', nome); else { falhas++; console.log('  FALHOU', nome); } };

const CAB = ['Data Pagamento', 'Status', 'Matrícula', 'Aluno', 'CPF', 'Email', 'Celular', 'Tipo', 'Gateway', 'Cartão', 'Parcela', 'Parcelas', 'Valor Pago', 'Afiliado', 'Unidade', 'Plano/Produto'].join('\t');
const L = (data, aluno, cpf, item, parcela = 1, parcelas = 12, valor = '149,90', tipo = 'CARTÃO DE CRÉDITO') =>
    [data, 'PAGO', '1', aluno, cpf, '', '', tipo, '', '', parcela, parcelas, valor, '', '00028 - SANTA INES 2', item].join('\t');

console.log('Leitura');
ok(cpfLimpo('1329521650') === '01329521650', 'CPF sem o zero da frente volta com 11 números');
ok(lerValor('1.234,90') === 1234.9 && lerValor('34.9') === 34.9 && lerValor('R$ 19,90') === 19.9, 'valores com vírgula e ponto');
ok(lerData('04/12/2026 11:41') === '2026-12-04' && lerData('2026-11-03') === '2026-11-03', 'datas');

const texto = [CAB,
    L('03/11/2026 10:00', 'ANA SILVA', '11111111111', 'PLUS SLIM'),                    // confirma PLUS
    L('05/11/2026 10:00', 'BRUNO COSTA', '22222222222', 'MENSALIDADE FIT PATRÃO 2027'), // lançado FIT → plano diferente
    L('06/11/2026 09:00', 'CARLA DIAS', '33333333333', 'PLUS SLIM'),                    // combinado: só o plano
    L('08/11/2026 09:00', 'DANI LIMA', '44444444444', 'PLUS SLIM'),                     // combinado completo
    L('08/11/2026 09:05', 'DANI LIMA', '44444444444', 'NUTRI', 1, 12, '19,90'),
    L('01/11/2026 09:00', 'EDU ROCHA', '55555555555', 'MENSALIDADE FIT'),               // lançado no dia 18 → data
    L('10/11/2026 09:00', 'FABI MELO', '66666666666', 'MENSALIDADE FIT'),               // venda com CPF errado
    L('12/11/2026 09:00', 'GUI NUNES', '77777777777', 'PLUS SLIM', 5),                  // parcela 5 → mensalidade
    L('14/11/2026 09:00', 'HELO PIRES', '88888888888', 'PLUS SLIM', 1, 12, '0', 'SEM COBRANÇA'), // cortesia
    L('20/11/2026 09:00', 'IVO SALES', '99999999999', 'MENSALIDADE FIT'),               // pagou e ninguém lançou
    L('21/11/2026 09:00', 'JOAO REIS', '10101010101', 'RETENTION', 1, 1, '50,00'),      // ignorado no de → para
    L('15/11/2026 09:00', 'KIKO ALVES', '12121212121', 'PLUS SLIM', 2),                 // mensalidade sem venda: não aparece
    L('30/11/2026 23:00', 'LUA MOTA', '13131313131', 'MENSALIDADE FIT'),                // lançado 02/12? não: lançado 29/11 → confirma (1 dia)
].join('\n');

const { pagamentos, erro } = lerPlanilhaTecace(texto);
ok(!erro && pagamentos.length === 13, 'lê as 13 linhas com cabeçalho');
ok(pagamentos[0].unidade === 'SANTA INES 2', 'tira o número da unidade');
ok(pagamentos[7].compra === false && pagamentos[0].compra === true, 'parcela 5 é mensalidade; parcela 1 é compra');

const semCab = lerPlanilhaTecace(texto.split('\n').slice(1).join('\n'));
ok(!semCab.erro && semCab.pagamentos.length === 13, 'lê também sem o cabeçalho');

const catalogo = [
    { nome: 'PLUS', ativo: true }, { nome: 'PLUS + NUTRI', ativo: true }, { nome: 'FIT', ativo: true },
    { nome: 'FIT PATRÃO', ativo: true }, { nome: 'NUTRI', ativo: true }, { nome: 'FIT + NUTRI', ativo: true },
];
console.log('Sugestões do de → para');
ok(sugerirItem('PLUS SLIM', catalogo)?.nome === 'PLUS', 'PLUS SLIM → PLUS');
ok(sugerirItem('MENSALIDADE FIT PATRÃO 2027', catalogo)?.nome === 'FIT PATRÃO', 'FIT PATRÃO 2027 → FIT PATRÃO (o maior ganha)');
ok(sugerirItem('MENSALIDADE FIT', catalogo)?.nome === 'FIT', 'MENSALIDADE FIT → FIT');
ok(sugerirItem('NUTRI', catalogo)?.nome === 'NUTRI', 'NUTRI → NUTRI');
ok(sugerirItem('SSP SLIN 2027', catalogo) === null, 'nome desconhecido fica sem sugestão');

const vendas = [
    { id: 1, data: '2026-11-03', cpf: '111.111.111-11', produto: 'PLUS', quantidade: 1, nome_aluno: 'ANA SILVA' },
    { id: 2, data: '2026-11-05', cpf: '22222222222', produto: 'FIT', quantidade: 1, nome_aluno: 'BRUNO COSTA' },
    { id: 3, data: '2026-11-06', cpf: '33333333333', produto: 'PLUS + NUTRI', quantidade: 1, nome_aluno: 'CARLA DIAS' },
    { id: 4, data: '2026-11-08', cpf: '44444444444', produto: 'PLUS + NUTRI', quantidade: 1, nome_aluno: 'DANI LIMA', conferiu: true },
    { id: 5, data: '2026-11-18', cpf: '55555555555', produto: 'FIT', quantidade: 1, nome_aluno: 'EDU ROCHA' },
    { id: 6, data: '2026-11-10', cpf: '60606060606', produto: 'FIT', quantidade: 1, nome_aluno: 'Fabi Melo' },
    { id: 7, data: '2026-11-12', cpf: '77777777777', produto: 'PLUS', quantidade: 1, nome_aluno: 'GUI NUNES' },
    { id: 8, data: '2026-11-14', cpf: '88888888888', produto: 'PLUS', quantidade: 1, nome_aluno: 'HELO PIRES' },
    { id: 9, data: '2026-11-25', cpf: '00000000191', produto: 'FIT', quantidade: 1, nome_aluno: 'NINGUEM' },
    { id: 10, data: '2026-11-29', cpf: '13131313131', produto: 'FIT', quantidade: 1, nome_aluno: 'LUA MOTA' },
    { id: 11, data: '2026-10-20', cpf: '11111111111', produto: 'PLUS', quantidade: 1, nome_aluno: 'ANA SILVA' }, // outro mês: fora
];
const mapa = { RETENTION: IGNORAR };
const r = cruzarTecace({ vendas, pagamentos, mapa, catalogo, mes: '2026-11' });
const ids = (g) => r.grupos[g].map(l => l.venda.id).sort((a, b) => a - b).join(',');

console.log('Cruzamento (novembro)');
ok(r.placar.vendas === 10, 'só as 10 vendas de novembro');
ok(ids('confirmadas') === '1,4,10', 'confirmadas: PLUS no dia, combinado completo e pagamento 1 dia depois');
ok(r.placar.jaConferidas === 1, 'conta a que já estava conferida');
const pd = r.grupos.planoDiferente;
ok(ids('planoDiferente') === '2,3', 'plano diferente: FIT x FIT PATRÃO e combinado sem o NUTRI');
ok(pd.find(l => l.venda.id === 2)?.sugestao === 'FIT PATRÃO', 'sugere trocar para FIT PATRÃO');
ok(pd.find(l => l.venda.id === 3)?.motivo === 'faltaNutri' && pd.find(l => l.venda.id === 3)?.sugestao === 'PLUS', 'combinado sem NUTRI sugere PLUS');
ok(ids('dataDiferente') === '5' && r.grupos.dataDiferente[0].sugestaoData === '2026-11-01', 'data diferente: lançou dia 18, pagou dia 01');
ok(ids('cpfDiferente') === '6' && r.grupos.cpfDiferente[0].sugestaoCpf === '66666666666', 'CPF diferente achado pelo nome');
ok(ids('mensalidade') === '7', 'parcela 5 lançada como venda = mensalidade');
ok(ids('cortesia') === '8', 'sem cobrança vai para cortesia');
ok(ids('naoAchei') === '9' && r.grupos.naoAchei[0].motivo === 'cpfNaoAparece', 'não achei: CPF não aparece');
const sem = r.grupos.pagouSemVenda.map(l => l.pagamento.aluno).join(',');
ok(sem === 'IVO SALES', 'pagou e ninguém lançou: só o IVO (ignora RETENTION, mensalidade e o que já foi usado)');

const r2 = cruzarTecace({ vendas, pagamentos, mapa, catalogo, mes: '2026-11', ignoradas: new Set([2]) });
ok(r2.grupos.ignoradas.some(l => l.venda.id === 2) && !r2.grupos.planoDiferente.some(l => l.venda.id === 2), '"Está certo assim" tira a venda dos problemas');

// Quantidade 2: precisa de 2 pagamentos
const tq = [CAB, L('03/11/2026 10:00', 'Z', '31313131313', 'WHEY', 1, 1, '9,90')].join('\n');
const rq = cruzarTecace({ vendas: [{ id: 50, data: '2026-11-03', cpf: '31313131313', produto: 'WHEY', quantidade: 2 }], pagamentos: lerPlanilhaTecace(tq).pagamentos, catalogo: [{ nome: 'WHEY' }], mes: '2026-11' });
ok(rq.grupos.planoDiferente[0]?.motivo === 'quantidade' && rq.grupos.planoDiferente[0]?.qtdTecace === 1, 'quantidade 2 com 1 pagamento = aviso de quantidade');

// Arquivo .xlsx lido direto (copiar e colar do Excel chegou cortado para o dono em 04/12/2026)
console.log('Arquivo do Excel (.xlsx)');
ok(lerData('46360') === '2026-12-04', 'data guardada como número do Excel');
const zipSimples = (arquivos) => {
    const enc = new TextEncoder();
    const partes = []; const indice = []; let pos = 0;
    for (const [nome, texto] of Object.entries(arquivos)) {
        const n = enc.encode(nome); const d = enc.encode(texto);
        const loc = new Uint8Array(30 + n.length); const dl = new DataView(loc.buffer);
        dl.setUint32(0, 0x04034b50, true); dl.setUint32(18, d.length, true); dl.setUint32(22, d.length, true); dl.setUint16(26, n.length, true); loc.set(n, 30);
        const cen = new Uint8Array(46 + n.length); const dc = new DataView(cen.buffer);
        dc.setUint32(0, 0x02014b50, true); dc.setUint32(20, d.length, true); dc.setUint32(24, d.length, true); dc.setUint16(28, n.length, true); dc.setUint32(42, pos, true); cen.set(n, 46);
        partes.push(loc, d); indice.push(cen); pos += loc.length + d.length;
    }
    const tamIndice = indice.reduce((s, x) => s + x.length, 0);
    const fim = new Uint8Array(22); const df = new DataView(fim.buffer);
    df.setUint32(0, 0x06054b50, true); df.setUint16(8, indice.length, true); df.setUint16(10, indice.length, true); df.setUint32(12, tamIndice, true); df.setUint32(16, pos, true);
    const tudo = [...partes, ...indice, fim]; const total = tudo.reduce((s, x) => s + x.length, 0);
    const out = new Uint8Array(total); let o = 0; tudo.forEach(x => { out.set(x, o); o += x.length; });
    return out.buffer;
};
const sst = ['Data Pagamento', 'Status', 'CPF', 'Plano/Produto', 'PAGO', '01329521650', 'GALÃO &amp; CIA', '04/12/2026 11:41'];
const xlsx = zipSimples({
    'xl/sharedStrings.xml': `<sst>${sst.map(s => `<si><t>${s}</t></si>`).join('')}</sst>`,
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData>'
        + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>'
        + '<row r="2"><c r="A2" t="s"><v>7</v></c><c r="B2" t="s"><v>4</v></c><c r="C2" t="s"><v>5</v></c><c r="D2" t="s"><v>6</v></c></row>'
        + '<row r="3"><c r="A3"><v>46359</v></c><c r="B3" t="s"><v>4</v></c><c r="C3"><v>1329521650</v></c><c r="D3" t="inlineStr"><is><t>PLUS SLIM</t></is></c></row>'
        + '</sheetData></worksheet>',
});
const { xlsxParaTexto } = await import('../src/pages/FechamentoCaixa/tecace/lerXlsx.js');
const lidoX = lerPlanilhaTecace(await xlsxParaTexto(xlsx));
ok(!lidoX.erro && lidoX.pagamentos.length === 2, 'lê as 2 linhas do arquivo');
ok(lidoX.pagamentos[0].cpf === '01329521650' && lidoX.pagamentos[0].item === 'GALÃO & CIA', 'CPF e nome do item com acento e &');
ok(lidoX.pagamentos[1].cpf === '01329521650' && lidoX.pagamentos[1].data === '2026-12-03', 'CPF guardado como número volta com o zero; data como número');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
