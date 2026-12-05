// Análise da planilha "Faturamento" do Tecace x vendas do sistema (skill analisar-planilha, 04/12/2026).
// Usa AS MESMAS regras da tela (src/pages/FechamentoCaixa/tecace/cruzarTecace.js e lerXlsx.js), para que a
// "segunda opinião" compare com o que o sistema mostrou. Só lê arquivos: não mexe no banco.
//
// Uso:
//   node .claude/skills/analisar-planilha/analisar-tecace.mjs --tecace "C:/.../faturamento.xlsx" \
//        --vendas "C:/.../Auditoria_Fechamento_123.csv" --mes 2026-11 --unidade "SANTA INES 2" --saida "C:/.../pasta"
// --vendas aceita o CSV do botão "Exportar" da Conferência ou um JSON (lista de vendas do banco).
// --mapa (opcional): JSON { "NOME DO TECACE": "ITEM DO CATÁLOGO" | "__IGNORAR__" }. Padrão: tecace-depara.json desta pasta.
// --catalogo (opcional): JSON [{ nome, ativo }]. Sem ele, usa os nomes de item das próprias vendas.
// Saída: analise.json (tudo) e resumo.txt na pasta --saida (FORA do repositório: tem CPF e nome).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..', '..');
const imp = (p) => import(pathToFileURL(join(raiz, p)).href);
const { lerPlanilhaTecace, cruzarTecace, sugerirItem, normalizar, cpfLimpo, lerData, IGNORAR } = await imp('src/pages/FechamentoCaixa/tecace/cruzarTecace.js');
const { xlsxParaTexto } = await imp('src/pages/FechamentoCaixa/tecace/lerXlsx.js');

const args = {};
process.argv.slice(2).forEach((a, i, l) => { if (a.startsWith('--')) args[a.slice(2)] = l[i + 1]; });
if (!args.tecace || !args.vendas || !args.mes) {
    console.log('Faltou --tecace, --vendas ou --mes (AAAA-MM).');
    process.exit(1);
}
if (!args.saida) args.saida = join(raiz, '..', 'conferencias-tecace', `${args.mes}`);
if (resolve(args.saida).toLowerCase().startsWith(resolve(raiz).toLowerCase())) {
    console.log('A pasta de saída não pode ficar dentro do repositório (o relatório tem CPF).');
    process.exit(1);
}

// ---------- Tecace ----------
const bufT = readFileSync(args.tecace);
const textoT = /\.xlsx$/i.test(args.tecace) ? await xlsxParaTexto(bufT.buffer.slice(bufT.byteOffset, bufT.byteOffset + bufT.length)) : bufT.toString('utf-8');
const leitura = lerPlanilhaTecace(textoT);
if (leitura.erro) { console.log('Não reconheci a planilha do Tecace:', leitura.erro); process.exit(1); }
const unidadesPlanilha = [...new Set(leitura.pagamentos.map(p => p.unidade))];
const unidade = args.unidade || unidadesPlanilha[0];
let pagamentos = leitura.pagamentos.filter(p => normalizar(p.unidade) === normalizar(unidade));
if (pagamentos.length === 0) pagamentos = leitura.pagamentos;

// ---------- vendas ----------
const lerCsv = (txt) => {
    txt = txt.replace(/^\uFEFF/, '');
    const linhas = []; let cel = ''; let linha = []; let aspas = false;
    for (let i = 0; i < txt.length; i++) {
        const c = txt[i];
        if (aspas) {
            if (c === '"' && txt[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') aspas = false; else cel += c;
        } else if (c === '"') aspas = true;
        else if (c === ';') { linha.push(cel); cel = ''; } else if (c === '\n' || c === '\r') {
            if (c === '\r' && txt[i + 1] === '\n') i++;
            linha.push(cel); cel = ''; if (linha.some(x => x !== '')) linhas.push(linha); linha = [];
        } else cel += c;
    }
    linha.push(cel); if (linha.some(x => x !== '')) linhas.push(linha);
    const cab = linhas.shift().map(normalizar);
    const col = (n) => cab.indexOf(n);
    return linhas.map((l, i) => ({
        id: `csv${i + 1}`,
        data: lerData(l[col('DATA DA VENDA')]),
        unidade: l[col('UNIDADE')],
        cpf: l[col('CPF')],
        nome_aluno: l[col('NOME DO ALUNO')],
        produto: l[col('ITEM VENDIDO')],
        categoria: l[col('CATEGORIA')],
        vendedor: l[col('VENDEDOR')],
        quantidade: Number(l[col('QUANTIDADE')]) || 1,
        valor: l[col('VALOR')],
        conferiu: normalizar(l[col('STATUS')]) === 'CONFERIDO',
        conferido_por: l[col('CONFERIDO POR')],
    }));
};
const txtV = readFileSync(args.vendas, 'utf-8');
let vendas = /\.json$/i.test(args.vendas) ? JSON.parse(txtV) : lerCsv(txtV);
vendas = vendas.map(v => ({ ...v, data: String(v.data || '').slice(0, 10) })).filter(v => !v.unidade || normalizar(v.unidade) === normalizar(unidade));

// ---------- catálogo e de → para ----------
const catalogo = args.catalogo
    ? JSON.parse(readFileSync(args.catalogo, 'utf-8'))
    : [...new Set(vendas.map(v => v.produto).filter(Boolean))].map(nome => ({ nome, ativo: true }));
const arqMapa = args.mapa || join(aqui, 'tecace-depara.json');
const mapaBruto = existsSync(arqMapa) ? JSON.parse(readFileSync(arqMapa, 'utf-8')) : {};
const mapa = {};
Object.entries(mapaBruto).forEach(([k, v]) => { if (!k.startsWith('_')) mapa[normalizar(k)] = v; });

const r = cruzarTecace({ vendas, pagamentos, mapa, catalogo, mes: args.mes });

// ---------- números extras para a análise ----------
const doMes = pagamentos.filter(p => p.data.slice(0, 7) === args.mes);
const nomes = {};
pagamentos.forEach(p => {
    const n = nomes[p.itemNorm] || (nomes[p.itemNorm] = { nome: p.item, linhas: 0, compras: 0, mapa: mapa[p.itemNorm] || null, sugestao: sugerirItem(p.itemNorm, catalogo) });
    n.linhas++; if (p.compra) n.compras++;
});
const faixa = { de: pagamentos.map(p => p.data).sort()[0], ate: pagamentos.map(p => p.data).sort().at(-1) };
// Renovação: compra (parcela 1) de quem já pagava o mesmo item antes no Tecace → pode ser renovação, não venda nova
const renovacoes = doMes.filter(p => p.compra && pagamentos.some(o => o.cpf === p.cpf && o.itemNorm === p.itemNorm && o.data < p.data && !o.compra));

const mascara = (c) => { const n = cpfLimpo(c); return n.length === 11 ? `***.${n.slice(3, 6)}.***-${n.slice(9)}` : '—'; };
const linhaVenda = (l) => `${l.venda.data} · ${l.venda.nome_aluno || '—'} (${mascara(l.venda.cpf)}) · lançado ${l.venda.produto}${l.venda.quantidade > 1 ? ` x${l.venda.quantidade}` : ''} · ${l.venda.vendedor || ''}`;
const linhaPag = (p) => `${p.data} ${p.item} parc ${p.parcela}/${p.parcelas} R$ ${p.valor}`;

const saida = [];
saida.push(`ANÁLISE TECACE · ${unidade} · ${args.mes}`);
saida.push(`Planilha: ${leitura.pagamentos.length} linhas (${faixa.de} a ${faixa.ate}); desta unidade ${pagamentos.length}; do mês ${doMes.length} (${doMes.filter(p => p.compra).length} compras)`);
saida.push(`Vendas do mês no sistema: ${r.placar.vendas} · confirmadas ${r.placar.confirmadas} (${r.placar.pct}%) · problemas ${r.placar.problemas} · cortesia ${r.placar.cortesia} · pagou sem venda ${r.placar.pagouSemVenda}`);
if (faixa.de > `${args.mes}-01`) saida.push(`ATENÇÃO: a planilha começa em ${faixa.de}, depois do dia 1º do mês.`);
saida.push('');
saida.push(`Nomes do Tecace sem ligação ao catálogo (${r.nomesSemLigacao.length}): ${r.nomesSemLigacao.join(' | ') || 'nenhum'}`);
saida.push('');
const secoes = [['planoDiferente', 'PLANO DIFERENTE'], ['dataDiferente', 'DATA DIFERENTE'], ['cpfDiferente', 'CPF DIFERENTE'], ['mensalidade', 'É MENSALIDADE'], ['naoAchei', 'NÃO ACHEI'], ['cortesia', 'CORTESIA']];
secoes.forEach(([g, t]) => {
    const lista = r.grupos[g];
    saida.push(`== ${t} (${lista.length})`);
    lista.forEach(l => saida.push(`- ${linhaVenda(l)}${l.motivo ? ` [${l.motivo}]` : ''}${l.sugestao ? ` → sugere ${l.sugestao}` : ''}${l.sugestaoData ? ` → data ${l.sugestaoData}` : ''}${l.sugestaoCpf ? ` → CPF ${mascara(l.sugestaoCpf)}` : ''}${l.pagamentos?.length ? ` · Tecace: ${l.pagamentos.map(linhaPag).join(' + ')}` : ''}`));
    saida.push('');
});
saida.push(`== PAGOU E NINGUÉM LANÇOU (${r.grupos.pagouSemVenda.length})`);
r.grupos.pagouSemVenda.forEach(({ pagamento: p }) => saida.push(`- ${p.aluno} (${mascara(p.cpf)}) · ${linhaPag(p)}${renovacoes.includes(p) ? ' · PODE SER RENOVAÇÃO (já pagava antes)' : ''}`));

mkdirSync(args.saida, { recursive: true });
writeFileSync(join(args.saida, 'resumo.txt'), saida.join('\n'), 'utf-8');
writeFileSync(join(args.saida, 'analise.json'), JSON.stringify({ unidade, mes: args.mes, faixa, placar: r.placar, nomes, grupos: r.grupos, renovacoes: renovacoes.map(p => p.id), ignorar: IGNORAR }, null, 2), 'utf-8');
console.log(saida.slice(0, 6).join('\n'));
console.log(`\nRelatório completo: ${join(args.saida, 'resumo.txt')}`);
