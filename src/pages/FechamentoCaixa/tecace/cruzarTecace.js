// ==========================================
// CONFERÊNCIA PELO TECACE (decisões do dono, 04/12/2026; teste só Admin, permissão 409)
// O dono cola a planilha "Faturamento" do Tecace e o sistema compara cada venda lançada no mês com os pagamentos.
// - Compara por CPF + item + data. O VALOR NÃO entra: no sistema o valor é a COMISSÃO; no Tecace é o preço pago.
// - Só "compra" conta como venda: parcela 1 (ou pagamento à vista, 1 de 1). Parcelas 2 a 12 são a mensalidade.
// - Até 7 dias de diferença entre o lançamento e o pagamento = confirmada (mostra a diferença).
// - Venda combinada (ex.: PLUS + NUTRI) só confirma com as DUAS linhas pagas no Tecace (plano + NUTRI).
// - Os nomes do Tecace são ligados aos itens do catálogo pelo "de → para" (guardado no computador por enquanto).
// - Nada aqui grava no banco: só monta o relatório. As correções usam os caminhos de sempre do Fechamento.
// Teste: node scripts/teste-conferencia-tecace.mjs
// ==========================================

export const DIAS_CONFIRMA = 7;          // até 7 dias = confirmada
export const DIAS_DATA_DIFERENTE = 45;   // mesmo item pago mais longe que 7 dias (até 45) = "data diferente"
export const DIAS_MENSALIDADE = 40;      // mesmo item como parcela 2+ perto da venda = "é mensalidade"
export const IGNORAR = '__IGNORAR__';    // no "de → para": nome do Tecace que não é venda (não confere nem cobra)

// ---------- textos ----------
export const normalizar = (s) => String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const soNumeros = (s) => String(s ?? '').replace(/\D/g, '');

// CPF com 11 números (o Excel às vezes apaga o zero da frente)
export const cpfLimpo = (s) => {
    const n = soNumeros(s);
    if (!n) return '';
    if (n.length >= 9 && n.length < 11) return n.padStart(11, '0');
    return n;
};

// "34,90" / "1.234,90" / "34.9" / "R$ 34,90" → número
export const lerValor = (s) => {
    if (typeof s === 'number') return s;
    let t = String(s ?? '').replace(/[^\d,.-]/g, '');
    if (!t) return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    return Number.isFinite(n) ? n : 0;
};

// "04/12/2026 11:41" / "04/12/26" / "2026-12-04" → "2026-12-04"
export const lerData = (s) => {
    const t = String(s ?? '').trim();
    let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) {
        const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
        return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // Data guardada como número do Excel (dias desde 30/12/1899)
    if (/^\d{5}(\.\d+)?$/.test(t)) {
        const n = Number(t);
        if (n > 30000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0, 10);
    }
    return '';
};

export const diasEntre = (a, b) => {
    if (!a || !b) return Infinity;
    return Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);
};

// "00028 - SANTA INES 2" → "SANTA INES 2"
export const unidadeDaPlanilha = (s) => String(s ?? '').replace(/^\s*\d+\s*-\s*/, '').trim();

// ---------- leitura da planilha colada ----------
const COLUNAS = {
    data: ['DATA PAGAMENTO', 'DATA'],
    status: ['STATUS'],
    matricula: ['MATRICULA'],
    aluno: ['ALUNO', 'NOME'],
    cpf: ['CPF', 'DOCUMENTO'],
    tipo: ['TIPO'],
    parcela: ['PARCELA'],
    parcelas: ['PARCELAS'],
    valor: ['VALOR PAGO', 'VALOR'],
    unidade: ['UNIDADE'],
    item: ['PLANO PRODUTO', 'PLANO', 'PRODUTO'],
};
// Ordem da exportação "Faturamento" do Tecace (para a cópia sem o cabeçalho)
const ORDEM_PADRAO = { data: 0, status: 1, matricula: 2, aluno: 3, cpf: 4, tipo: 7, parcela: 10, parcelas: 11, valor: 12, unidade: 14, item: 15 };

const acharColunas = (cab) => {
    const nomes = cab.map(normalizar);
    const achou = {};
    Object.entries(COLUNAS).forEach(([campo, opcoes]) => {
        for (const op of opcoes) {
            const i = nomes.findIndex((n, idx) => n === op && !Object.values(achou).includes(idx));
            if (i >= 0) { achou[campo] = i; break; }
        }
    });
    return achou;
};

// Devolve { pagamentos, erro, semCabecalho }. Cada pagamento: { id, data, cpf, aluno, matricula, tipo, parcela,
// parcelas, valor, unidade, item, itemNorm, compra, cortesia }
export const lerPlanilhaTecace = (texto) => {
    const linhas = String(texto || '').split(/\r?\n/).filter(l => l.trim());
    if (linhas.length === 0) return { pagamentos: [], erro: 'vazio' };
    const celulas = linhas.map(l => l.split('\t'));
    let inicio = 0;
    let col = null;
    const idxCab = celulas.findIndex(c => { const n = c.map(normalizar); return n.includes('CPF') && n.some(x => x.startsWith('PLANO')); });
    if (idxCab >= 0) { col = acharColunas(celulas[idxCab]); inicio = idxCab + 1; }
    const semCabecalho = idxCab < 0;
    if (semCabecalho) {
        if ((celulas[0] || []).length < 16) return { pagamentos: [], erro: 'formato' };
        col = ORDEM_PADRAO;
    }
    if (col.cpf == null || col.item == null || col.data == null) return { pagamentos: [], erro: 'formato' };
    const pega = (c, campo) => (col[campo] == null ? '' : (c[col[campo]] ?? '')).toString().trim();
    const pagamentos = [];
    for (let i = inicio; i < celulas.length; i++) {
        const c = celulas[i];
        const data = lerData(pega(c, 'data'));
        const item = pega(c, 'item');
        if (!data || !item) continue;
        const status = normalizar(pega(c, 'status'));
        if (status && status !== 'PAGO') continue; // só o que foi pago
        const parcela = parseInt(pega(c, 'parcela'), 10) || 1;
        const parcelas = parseInt(pega(c, 'parcelas'), 10) || 1;
        const valor = lerValor(pega(c, 'valor'));
        const tipo = pega(c, 'tipo');
        pagamentos.push({
            id: pagamentos.length,
            data,
            cpf: cpfLimpo(pega(c, 'cpf')),
            aluno: pega(c, 'aluno'),
            matricula: pega(c, 'matricula'),
            tipo,
            parcela,
            parcelas,
            valor,
            unidade: unidadeDaPlanilha(pega(c, 'unidade')),
            item,
            itemNorm: normalizar(item),
            compra: parcela === 1, // 1ª parcela (ou à vista) = compra; 2 a 12 = mensalidade
            cortesia: valor === 0 || normalizar(tipo).includes('SEM COBRANCA'),
        });
    }
    if (pagamentos.length === 0) return { pagamentos: [], erro: 'formato' };
    return { pagamentos, erro: null, semCabecalho };
};

// ---------- itens: combinado (plano + NUTRI) ----------
const temNutri = (n) => /\bNUTRI\b/.test(n);
const tiraNutri = (n) => n.replace(/\+?\s*\bNUTRI\b\s*\+?/g, ' ').replace(/\s+/g, ' ').trim();
// Mesma ideia do decomporPlano: tem NUTRI e o resto é um plano (PLUS/AFL, FIT, PERSONAL) → combinado
export const ehCombinado = (nomeNorm) => {
    if (!temNutri(nomeNorm)) return false;
    const resto = tiraNutri(nomeNorm);
    return /\b(PLUS|AFL|FIT|PERSONAL)\b/.test(resto);
};
export const baseDoCombinado = (nomeNorm) => tiraNutri(nomeNorm);
export const ehSoNutri = (nomeNorm) => temNutri(nomeNorm) && !ehCombinado(nomeNorm);

// ---------- "de → para": nome do Tecace → item do catálogo ----------
const PALAVRAS_FORA = new Set(['MENSALIDADE', 'SLIM', 'SLIN', 'RECORRENTE', 'DE', 'DA', 'DO', '2024', '2025', '2026', '2027', '2028', '+']);
const palavras = (n) => n.split(' ').filter(p => p && !PALAVRAS_FORA.has(p));

// Sugere o item do catálogo para um nome do Tecace: nome igual (tirando MENSALIDADE, SLIM, 2027...) ou o item cujas
// palavras estão TODAS no nome do Tecace (o maior ganha: "FIT PATRAO" ganha de "FIT"). Sem certeza = nada.
export const sugerirItem = (nomeTecace, catalogo = []) => {
    const t = normalizar(nomeTecace);
    const pt = palavras(t);
    if (pt.length === 0) return null;
    const conjunto = new Set(pt);
    const itens = catalogo.filter(c => c?.nome);
    const ordenar = (a, b) => (b.ativo !== false) - (a.ativo !== false);
    const iguais = itens.filter(c => palavras(normalizar(c.nome)).join(' ') === pt.join(' ')).sort(ordenar);
    if (iguais.length) return { nome: iguais[0].nome, certeza: 'igual' };
    let melhor = null;
    itens.slice().sort(ordenar).forEach(c => {
        const pc = palavras(normalizar(c.nome));
        if (pc.length === 0 || !pc.every(p => conjunto.has(p))) return;
        if (ehCombinado(normalizar(c.nome)) !== ehCombinado(t)) return;
        if (!melhor || pc.length > melhor.tam) melhor = { nome: c.nome, tam: pc.length };
    });
    return melhor ? { nome: melhor.nome, certeza: 'parecido' } : null;
};

// Item do catálogo (normalizado) que vale para um pagamento: o escolhido no "de → para"; sem escolha, a sugestão
// "igual". IGNORAR = não é venda. null = ainda sem ligação.
export const itemDoPagamento = (p, mapa, sugestoes) => {
    const escolhido = mapa[p.itemNorm];
    if (escolhido === IGNORAR) return IGNORAR;
    if (escolhido) return normalizar(escolhido);
    const s = sugestoes[p.itemNorm];
    return s && s.certeza === 'igual' ? normalizar(s.nome) : null;
};

// ---------- o cruzamento ----------
// vendas: as do sistema (data 'AAAA-MM-DD', cpf, produto, quantidade, nome_aluno, unidade, conferiu, id)
// pagamentos: os da planilha (já só da unidade escolhida)
// mes: 'AAAA-MM'. ignoradas: Set de ids de venda marcadas "está certo assim".
// Devolve { grupos, placar, nomesSemLigacao }.
export const cruzarTecace = ({ vendas = [], pagamentos = [], mapa = {}, catalogo = [], mes, ignoradas = new Set() }) => {
    const sugestoes = {};
    [...new Set(pagamentos.map(p => p.itemNorm))].forEach(n => { sugestoes[n] = sugerirItem(n, catalogo); });
    const pags = pagamentos.map(p => {
        const chave = itemDoPagamento(p, mapa, sugestoes);
        return { ...p, chave, soNutri: chave && chave !== IGNORAR ? ehSoNutri(chave) : ehSoNutri(p.itemNorm) };
    });
    const usados = new Set();
    const porCpf = new Map();
    pags.forEach(p => { if (!porCpf.has(p.cpf)) porCpf.set(p.cpf, []); porCpf.get(p.cpf).push(p); });

    const doMes = vendas
        .filter(v => String(v.data || '').slice(0, 7) === mes)
        .sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.id).localeCompare(String(b.id)));

    const catalogoPorNome = new Map(catalogo.filter(c => c?.nome).map(c => [normalizar(c.nome), c]));
    const partesDaVenda = (v) => {
        const n = normalizar(v.produto);
        if (ehCombinado(n)) return [{ tipo: 'base', chave: baseDoCombinado(n) }, { tipo: 'nutri', chave: 'NUTRI' }];
        return [{ tipo: 'item', chave: n }];
    };
    const serve = (p, parte) => {
        if (!p.chave || p.chave === IGNORAR) return parte.tipo === 'nutri' && !p.chave && p.soNutri;
        if (parte.tipo === 'nutri') return p.soNutri;
        return p.chave === parte.chave;
    };
    const maisPerto = (lista, dataVenda) => lista.slice().sort((a, b) => Math.abs(diasEntre(a.data, dataVenda)) - Math.abs(diasEntre(b.data, dataVenda)) || a.id - b.id)[0];
    const livres = (cpf) => (porCpf.get(cpf) || []).filter(p => !usados.has(p.id));

    const grupos = { confirmadas: [], cortesia: [], planoDiferente: [], dataDiferente: [], cpfDiferente: [], mensalidade: [], naoAchei: [], ignoradas: [], pagouSemVenda: [] };
    const pendentes = [];

    // 1ª passada: tudo certo (todas as partes pagas como compra em até 7 dias)
    doMes.forEach(v => {
        const cpf = cpfLimpo(v.cpf);
        const partes = partesDaVenda(v);
        const qtd = Math.max(1, parseInt(v.quantidade, 10) || 1);
        const achados = [];
        let ok = !!cpf;
        if (ok) {
            for (const parte of partes) {
                const cand = livres(cpf).filter(p => p.compra && serve(p, parte) && !achados.includes(p) && Math.abs(diasEntre(p.data, v.data)) <= DIAS_CONFIRMA);
                const vezes = parte.tipo === 'item' ? qtd : 1;
                const pegos = cand.sort((a, b) => Math.abs(diasEntre(a.data, v.data)) - Math.abs(diasEntre(b.data, v.data))).slice(0, vezes);
                if (pegos.length === 0) { ok = false; break; }
                achados.push(...pegos);
            }
        }
        if (!ok) { pendentes.push(v); return; }
        achados.forEach(p => usados.add(p.id));
        const linha = { venda: v, pagamentos: achados, dias: Math.max(...achados.map(p => diasEntre(p.data, v.data)).map(Math.abs)) };
        const faltaQtd = partes.length === 1 && achados.length < qtd;
        if (ignoradas.has(v.id)) grupos.ignoradas.push(linha);
        else if (faltaQtd) grupos.planoDiferente.push({ ...linha, motivo: 'quantidade', qtdTecace: achados.length });
        else if (achados.some(p => p.cortesia)) grupos.cortesia.push(linha);
        else grupos.confirmadas.push(linha);
    });

    // 2ª passada: o que não bateu de primeira
    pendentes.forEach(v => {
        const cpf = cpfLimpo(v.cpf);
        const partes = partesDaVenda(v);
        const nomeVenda = normalizar(v.produto);
        const guardar = (grupo, linha) => {
            (linha.pagamentos || []).forEach(p => usados.add(p.id));
            if (ignoradas.has(v.id)) grupos.ignoradas.push({ ...linha, grupoOriginal: grupo });
            else grupos[grupo].push(linha);
        };
        const perto = (p) => Math.abs(diasEntre(p.data, v.data)) <= DIAS_CONFIRMA;

        if (cpf) {
            const meus = livres(cpf);
            // a) Combinado: o plano foi pago, o NUTRI não aparece
            if (partes.length === 2) {
                const base = maisPerto(meus.filter(p => p.compra && perto(p) && serve(p, partes[0])), v.data);
                if (base) {
                    const sugestao = catalogoPorNome.get(partes[0].chave);
                    guardar('planoDiferente', { venda: v, pagamentos: [base], motivo: 'faltaNutri', sugestao: sugestao ? sugestao.nome : null });
                    return;
                }
            }
            // b) O mesmo item foi pago, mas longe da data lançada → data diferente
            const mesmoItemLonge = meus.filter(p => p.compra && partes.some(pt => serve(p, pt)) && Math.abs(diasEntre(p.data, v.data)) <= DIAS_DATA_DIFERENTE);
            if (mesmoItemLonge.length) {
                const p = maisPerto(mesmoItemLonge, v.data);
                guardar('dataDiferente', { venda: v, pagamentos: [p], dias: diasEntre(p.data, v.data), sugestaoData: p.data });
                return;
            }
            // c) Pagou outra coisa perto da data → plano diferente (com a troca sugerida)
            const outros = meus.filter(p => p.compra && perto(p) && p.chave !== IGNORAR);
            if (outros.length) {
                const baseOutro = maisPerto(outros.filter(p => !p.soNutri), v.data);
                const nutriOutro = maisPerto(outros.filter(p => p.soNutri), v.data);
                let pegos;
                let sugestao = null;
                if (baseOutro && nutriOutro && partes.length === 2) {
                    pegos = [baseOutro, nutriOutro];
                    if (baseOutro.chave) {
                        const combo = catalogo.find(c => c?.nome && ehCombinado(normalizar(c.nome)) && baseDoCombinado(normalizar(c.nome)) === baseOutro.chave && c.ativo !== false)
                            || catalogo.find(c => c?.nome && ehCombinado(normalizar(c.nome)) && baseDoCombinado(normalizar(c.nome)) === baseOutro.chave);
                        sugestao = combo ? combo.nome : null;
                    }
                } else {
                    const p = maisPerto(outros, v.data);
                    pegos = [p];
                    // Lançou só o plano, mas o Tecace tem plano + NUTRI juntos
                    if (!p.soNutri && nutriOutro && p.chave) {
                        const combo = catalogo.find(c => c?.nome && ehCombinado(normalizar(c.nome)) && baseDoCombinado(normalizar(c.nome)) === p.chave);
                        if (combo) { pegos = [p, nutriOutro]; sugestao = combo.nome; }
                    }
                    if (!sugestao && p.chave) sugestao = catalogoPorNome.get(p.chave)?.nome || null;
                }
                if (sugestao && normalizar(sugestao) === nomeVenda) sugestao = null;
                guardar('planoDiferente', { venda: v, pagamentos: pegos, motivo: 'item', sugestao });
                return;
            }
            // d) O item aparece, mas como mensalidade (parcela 2 a 12)
            const mensal = (porCpf.get(cpf) || []).filter(p => !p.compra && partes.some(pt => serve(p, pt)) && Math.abs(diasEntre(p.data, v.data)) <= DIAS_MENSALIDADE);
            if (mensal.length) {
                guardar('mensalidade', { venda: v, pagamentos: [maisPerto(mensal, v.data)] });
                return;
            }
        }
        // e) CPF não aparece: procura pelo NOME do aluno perto da data
        const nomeAluno = normalizar(v.nome_aluno || v.nome);
        if (nomeAluno) {
            const peloNome = pags.filter(p => !usados.has(p.id) && p.compra && normalizar(p.aluno) === nomeAluno && p.cpf && p.cpf !== cpf && Math.abs(diasEntre(p.data, v.data)) <= DIAS_CONFIRMA);
            if (peloNome.length) {
                const p = maisPerto(peloNome, v.data);
                guardar('cpfDiferente', { venda: v, pagamentos: [p], sugestaoCpf: p.cpf });
                return;
            }
        }
        // f) Não achei
        let motivo = 'semCpf';
        if (cpf) motivo = (porCpf.get(cpf) || []).length ? 'semCompraPerto' : 'cpfNaoAparece';
        guardar('naoAchei', { venda: v, pagamentos: [], motivo });
    });

    // Pagou e ninguém lançou: compra do mês que não foi usada por nenhuma venda (e que é venda)
    pags.forEach(p => {
        if (usados.has(p.id) || !p.compra || p.chave === IGNORAR) return;
        if (p.data.slice(0, 7) !== mes) return;
        grupos.pagouSemVenda.push({ pagamento: p });
    });
    grupos.pagouSemVenda.sort((a, b) => a.pagamento.data.localeCompare(b.pagamento.data));

    const nomesSemLigacao = [...new Set(pags.filter(p => p.chave == null).map(p => p.itemNorm))];
    const problemas = grupos.planoDiferente.length + grupos.dataDiferente.length + grupos.cpfDiferente.length + grupos.mensalidade.length + grupos.naoAchei.length;
    const placar = {
        vendas: doMes.length,
        confirmadas: grupos.confirmadas.length,
        jaConferidas: grupos.confirmadas.filter(l => l.venda.conferiu).length,
        problemas,
        cortesia: grupos.cortesia.length,
        ignoradas: grupos.ignoradas.length,
        pagouSemVenda: grupos.pagouSemVenda.length,
        pct: doMes.length ? Math.floor((grupos.confirmadas.length / doMes.length) * 100) : 0,
    };
    return { grupos, placar, nomesSemLigacao, sugestoes };
};

// Meses que a planilha cobre (para o seletor) e o primeiro/último dia
export const mesesDaPlanilha = (pagamentos) => [...new Set(pagamentos.map(p => p.data.slice(0, 7)))].sort();
export const faixaDaPlanilha = (pagamentos) => {
    const datas = pagamentos.map(p => p.data).sort();
    return { de: datas[0] || '', ate: datas[datas.length - 1] || '' };
};
