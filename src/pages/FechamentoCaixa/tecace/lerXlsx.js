// ==========================================
// Lê um arquivo do Excel (.xlsx) direto no navegador, sem biblioteca de fora (04/12/2026).
// Motivo: copiar do Excel e colar às vezes chega cortado (o dono colou e só vieram 15 das 2.987 linhas).
// O .xlsx é um "zip" com arquivos de texto (XML): abre o zip, pega a 1ª planilha e devolve o texto
// separado por TAB, igual ao que viria do Ctrl+C, para a mesma leitura de sempre (lerPlanilhaTecace).
// Funciona no navegador e no Node 18+ (DecompressionStream). Teste: scripts/teste-conferencia-tecace.mjs
// ==========================================

const descompactar = async (bytes, metodo) => {
    if (metodo === 0) return bytes; // guardado sem compactar
    if (metodo !== 8) throw new Error('compactacao');
    const ds = new DecompressionStream('deflate-raw');
    const saida = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(saida).arrayBuffer());
};

// Lista os arquivos de dentro do zip pelo "índice" do fim do arquivo
const arquivosDoZip = (buf) => {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let fim = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    }
    if (fim < 0) throw new Error('nao-e-xlsx');
    const total = dv.getUint16(fim + 10, true);
    let p = dv.getUint32(fim + 16, true);
    const dec = new TextDecoder();
    const lista = {};
    for (let k = 0; k < total; k++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const metodo = dv.getUint16(p + 10, true);
        const tamComp = dv.getUint32(p + 20, true);
        const nLen = dv.getUint16(p + 28, true);
        const xLen = dv.getUint16(p + 30, true);
        const cLen = dv.getUint16(p + 32, true);
        const local = dv.getUint32(p + 42, true);
        const nome = dec.decode(buf.subarray(p + 46, p + 46 + nLen));
        lista[nome] = { metodo, tamComp, local };
        p += 46 + nLen + xLen + cLen;
    }
    return lista;
};

const lerArquivoDoZip = async (buf, info) => {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const p = info.local;
    const nLen = dv.getUint16(p + 26, true);
    const xLen = dv.getUint16(p + 28, true);
    const ini = p + 30 + nLen + xLen;
    const bytes = await descompactar(buf.subarray(ini, ini + info.tamComp), info.metodo);
    return new TextDecoder('utf-8').decode(bytes);
};

const desescapar = (s) => s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');

// Texto de um <si> ou <is>: junta todos os <t> (texto com partes em negrito vem picado)
const textoDosT = (xml) => {
    let s = '';
    const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let m;
    while ((m = re.exec(xml))) s += m[1];
    return desescapar(s);
};

const colunaDaRef = (ref) => {
    const letras = (ref.match(/^[A-Z]+/) || [''])[0];
    let n = 0;
    for (const l of letras) n = n * 26 + (l.charCodeAt(0) - 64);
    return n - 1;
};

// Devolve o texto da 1ª planilha separado por TAB (uma linha por linha do Excel)
export const xlsxParaTexto = async (arrayBuffer) => {
    const buf = new Uint8Array(arrayBuffer);
    const zip = arquivosDoZip(buf);
    const nomes = Object.keys(zip);
    const nomePlanilha = nomes.includes('xl/worksheets/sheet1.xml')
        ? 'xl/worksheets/sheet1.xml'
        : nomes.filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0];
    if (!nomePlanilha) throw new Error('nao-e-xlsx');
    const compartilhados = [];
    if (zip['xl/sharedStrings.xml']) {
        const xml = await lerArquivoDoZip(buf, zip['xl/sharedStrings.xml']);
        const re = /<si>([\s\S]*?)<\/si>/g;
        let m;
        while ((m = re.exec(xml))) compartilhados.push(textoDosT(m[1]));
    }
    const xml = await lerArquivoDoZip(buf, zip[nomePlanilha]);
    const linhas = [];
    const reLinha = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
    let ml;
    while ((ml = reLinha.exec(xml))) {
        const conteudo = ml[1] || '';
        const cels = [];
        const reCel = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
        let mc;
        let proxima = 0;
        while ((mc = reCel.exec(conteudo))) {
            const attrs = mc[1];
            const dentro = mc[2] || '';
            const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
            const idx = ref ? colunaDaRef(ref) : proxima;
            proxima = idx + 1;
            const tipo = (attrs.match(/\bt="([^"]+)"/) || [])[1];
            const v = (dentro.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
            let valor = '';
            if (tipo === 's') valor = compartilhados[Number(v)] ?? '';
            else if (tipo === 'inlineStr') valor = textoDosT(dentro);
            else if (v != null) valor = desescapar(v);
            cels[idx] = String(valor).replace(/[\t\r\n]+/g, ' ');
        }
        linhas.push(Array.from(cels, c => c ?? '').join('\t'));
    }
    return linhas.join('\n');
};
