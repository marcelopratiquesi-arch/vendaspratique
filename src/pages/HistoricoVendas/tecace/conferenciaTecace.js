// ==========================================
// HISTÓRICO × TECACE (decisão do dono, 10/12/2026: "protege comissão"; começa só com a Santa Inês 2, que importa o Faturamento)
// Só AVISA: nunca muda venda, valor nem comissão (regras 5 e 12).
//
// 1) Cada VENDA DE PLANO lançada no sistema ganha uma etiqueta:
//    - CONFIRMADA: o aluno (mesmo CPF) tem no Tecace um pagamento de plano na PARCELA 1 (contrato começando)
//      até 5 dias antes/depois da venda. Venda só de Nutri procura o Nutri; plano procura o plano.
//    - MENSALIDADE: só achou pagamento de parcela 2 em diante (o aluno estava pagando a mensalidade, não comprou agora).
//    - NAO_ACHADA: nenhum pagamento de plano desse CPF perto da data.
//    - AGUARDANDO: não achou, mas a planilha importada ainda não chega até 5 dias depois da venda.
//    - sem etiqueta: unidade sem importação nesse período (não dá para saber).
// 2) PAGO SEM VENDA: pagamento de plano na parcela 1 no Tecace sem venda de plano lançada (rede inteira) para o
//    mesmo CPF até 5 dias antes/depois. Separado em:
//    - NOVO: cadastro no Tecace até 60 dias antes do pagamento (venda esquecida, provável comissão perdida);
//    - JA_ERA: cadastro mais antigo ou pagou outro contrato antes (renovação ou volta);
//    - SEM_CADASTRO: CPF sem cadastro no nosso sistema.
// Teste: node scripts/teste-historico-tecace.mjs
// ==========================================
import { chaveDocumento, documentoCompleto } from '../../../components/documento.js';
import { ehPago, ehPlanoTecace, ehSoNutriTecace } from '../../Alunos/faturamentoTecace.js';
import { classificar } from '../../Lancamentos/planoRepetido.js';

export const DIAS_JANELA_TECACE = 5;
export const DIAS_ALUNO_NOVO = 60;
// Pagou plano mais de 7 dias antes deste contrato = já era aluno (ex.: a parcela 12 de 12 do contrato anterior)
const DIAS_CONTRATO_ANTERIOR = 7;

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const temNutriNoNome = (nome) => /\bNUTRI\b/.test(normalizar(nome));
const ehConvenio = (nome) => /\b(WELLHUB|GYMPASS|TOTALPASS|TOTAL PASS|CONVENIO)\b/.test(normalizar(nome));

const diaMs = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const diasEntre = (a, b) => Math.round((diaMs(a) - diaMs(b)) / 86400000);
const somarDias = (iso, n) => new Date(diaMs(iso) + n * 86400000).toISOString().slice(0, 10);

// Dia da venda em AAAA-MM-DD (o banco às vezes guarda DD-MM-AAAA)
export const diaDaVenda = (v) => {
    const bruto = String(v?.data || v?.created_at || '').slice(0, 10);
    const partes = bruto.split(/[-/]/);
    if (partes.length !== 3) return '';
    return partes[0].length === 4 ? `${partes[0]}-${partes[1]}-${partes[2]}` : `${partes[2]}-${partes[1]}-${partes[0]}`;
};

/**
 * Pagamento do Tecace que conta como contrato de plano: { base, nutri, inicio } ou null.
 * Nutri de convênio (NUTRI GYMPASS) também conta como Nutri. Produto, diária e taxa: null.
 */
export const tipoPagamentoPlano = (p) => {
    if (!p || !ehPago(p.status) || !p.data) return null;
    const nutri = temNutriNoNome(p.plano);
    const plano = ehPlanoTecace(p.plano, p.parcelas);
    if (!plano && !(nutri && ehConvenio(p.plano))) return null;
    const base = plano && !nutri && !ehSoNutriTecace(p.plano);
    return { base, nutri, inicio: Number(p.parcela || 1) === 1 };
};

// O pagamento serve para a venda? Plano procura plano; venda só de Nutri procura Nutri.
const servePara = (tipoVenda, tipoPag) => (tipoVenda.temBase ? tipoPag.base : tipoPag.nutri);

// Dias com pagamento importado perto da venda para dar para conferir (importação com buracos não acusa à toa)
export const MIN_DIAS_IMPORTADOS = 3;

/** Cobertura de cada unidade: { UNIDADE: { de, ate, dias } } (primeiro e último dia importado e o conjunto dos dias). */
export const coberturaPorUnidade = (pagamentos = []) => {
    const c = {};
    pagamentos.forEach(p => {
        const u = normalizar(p.unidade);
        if (!u || !p.data) return;
        if (!c[u]) c[u] = { de: p.data, ate: p.data, dias: new Set() };
        c[u].dias.add(p.data);
        if (p.data < c[u].de) c[u].de = p.data;
        if (p.data > c[u].ate) c[u].ate = p.data;
    });
    return c;
};

const indexarPorCpf = (pagamentos) => {
    const m = new Map();
    pagamentos.forEach(p => {
        const chave = chaveDocumento(p.cpf);
        if (!chave) return;
        if (!m.has(chave)) m.set(chave, []);
        m.get(chave).push(p);
    });
    return m;
};

/**
 * Etiqueta de cada venda de plano. vendas = [{ id, cpf, data, produto, unidade, tipoCatalogo }].
 * Devolve { [id]: { estado, pagamento } } (vendas sem etiqueta não aparecem).
 */
export const conferirVendas = (vendas = [], pagamentos = [], cobertura = coberturaPorUnidade(pagamentos)) => {
    const porCpf = indexarPorCpf(pagamentos);
    const resultado = {};
    vendas.forEach(v => {
        const tipoVenda = classificar(v.produto, v.tipoCatalogo);
        const cpf = chaveDocumento(v.cpf);
        const dia = diaDaVenda(v);
        const cob = cobertura[normalizar(v.unidade)];
        if (!tipoVenda || !documentoCompleto(cpf) || !dia || !cob) return;
        // Antes da primeira importação da unidade, ou poucos dias importados em volta: não dá para saber
        if (diasEntre(dia, cob.de) < DIAS_JANELA_TECACE) return;
        let importados = 0;
        for (let d = -DIAS_JANELA_TECACE; d <= DIAS_JANELA_TECACE; d++) if (cob.dias?.has(somarDias(dia, d))) importados++;
        const perto = (porCpf.get(cpf) || [])
            .map(p => ({ p, t: tipoPagamentoPlano(p) }))
            .filter(x => x.t && Math.abs(diasEntre(x.p.data, dia)) <= DIAS_JANELA_TECACE)
            .sort((a, b) => Math.abs(diasEntre(a.p.data, dia)) - Math.abs(diasEntre(b.p.data, dia)));
        const inicio = perto.find(x => x.t.inicio && servePara(tipoVenda, x.t));
        if (inicio) { resultado[v.id] = { estado: 'CONFIRMADA', pagamento: inicio.p }; return; }
        const mensalidade = perto.find(x => servePara(tipoVenda, x.t));
        if (mensalidade) { resultado[v.id] = { estado: 'MENSALIDADE', pagamento: mensalidade.p }; return; }
        // A planilha ainda não chega até 5 dias depois da venda: pode ser só atraso da importação
        if (diasEntre(cob.ate, dia) < DIAS_JANELA_TECACE) { resultado[v.id] = { estado: 'AGUARDANDO', pagamento: null }; return; }
        if (importados < MIN_DIAS_IMPORTADOS) return;
        resultado[v.id] = { estado: 'NAO_ACHADA', pagamento: null };
    });
    return resultado;
};

/**
 * Pagamentos de contrato novo (parcela 1) sem venda de plano lançada.
 * pagamentosDoPeriodo = os que caem no período da tela; vendasRede = vendas de plano dos mesmos CPFs (qualquer unidade),
 * [{ cpf, data, produto, tipoCatalogo }]; historico = Map(cpf → [pagamentos mais antigos]); cadastro = Map(cpf → data_cadastro).
 */
export const pagosSemVenda = (pagamentosDoPeriodo = [], vendasRede = [], { historico = new Map(), cadastro = new Map() } = {}) => {
    const vendasPorCpf = new Map();
    vendasRede.forEach(v => {
        const tipo = classificar(v.produto, v.tipoCatalogo);
        const cpf = chaveDocumento(v.cpf);
        const dia = diaDaVenda(v);
        if (!tipo || !cpf || !dia) return;
        if (!vendasPorCpf.has(cpf)) vendasPorCpf.set(cpf, []);
        vendasPorCpf.get(cpf).push({ dia, tipo });
    });
    const lista = [];
    pagamentosDoPeriodo.forEach(p => {
        const t = tipoPagamentoPlano(p);
        if (!t || !t.inicio) return;
        const cpf = chaveDocumento(p.cpf);
        if (!cpf) return;
        const temVenda = (vendasPorCpf.get(cpf) || []).some(v => Math.abs(diasEntre(v.dia, p.data)) <= DIAS_JANELA_TECACE && servePara(v.tipo, t));
        if (temVenda) return;
        const dataCadastro = cadastro.has(cpf) ? cadastro.get(cpf) : undefined;
        const pagouAntes = (historico.get(cpf) || []).some(h => tipoPagamentoPlano(h) && diasEntre(p.data, h.data) > DIAS_CONTRATO_ANTERIOR);
        let tipoAluno;
        if (pagouAntes) tipoAluno = 'JA_ERA';
        else if (dataCadastro === undefined) tipoAluno = 'SEM_CADASTRO';
        else if (dataCadastro && diasEntre(p.data, String(dataCadastro).slice(0, 10)) <= DIAS_ALUNO_NOVO) tipoAluno = 'NOVO';
        else if (dataCadastro) tipoAluno = 'JA_ERA';
        else tipoAluno = 'NOVO'; // cadastrado no sistema sem a data do Tecace: trata como novo (conferir)
        lista.push({ ...p, cpfChave: cpf, nutri: t.nutri && !t.base, tipoAluno, dataCadastro: dataCadastro || null });
    });
    const ordem = { NOVO: 0, SEM_CADASTRO: 1, JA_ERA: 2 };
    return lista.sort((a, b) => (ordem[a.tipoAluno] - ordem[b.tipoAluno]) || String(b.data).localeCompare(String(a.data)));
};

// Faixa de datas para ler do banco: do primeiro ao último dia das vendas, com a folga da janela
export const faixaDeLeitura = (dias = []) => {
    const validos = dias.filter(Boolean).sort();
    if (!validos.length) return null;
    return { de: somarDias(validos[0], -DIAS_JANELA_TECACE), ate: somarDias(validos[validos.length - 1], DIAS_JANELA_TECACE) };
};
