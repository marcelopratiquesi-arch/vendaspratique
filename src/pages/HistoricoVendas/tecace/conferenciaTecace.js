// ==========================================
// HISTÓRICO × TECACE (decisão do dono, 10/12/2026: "protege comissão"; começa só com a Santa Inês 2, que importa o Faturamento)
// Só AVISA: nunca muda venda, valor nem comissão (regras 5 e 12).
// REGRA ÚNICA (decisão do dono 1-A, 10/12/2026): Histórico, ficha do aluno e Fechamento → Conferência usam ESTA função
// e sempre dizem a mesma coisa. Folga de 1 dia (decisão 8-A; em 10/12, de 261 vendas de plano, 254 no mesmo dia,
// 3 com 1 dia e nenhuma entre 2 e 7 dias).
//
// 1) Cada VENDA DE PLANO lançada no sistema ganha uma etiqueta:
//    - CONFIRMADA: o aluno (mesmo CPF) tem no Tecace um pagamento de plano na PARCELA 1 (contrato começando)
//      até 1 dia antes/depois da venda. Venda só de Nutri procura o Nutri; plano procura o plano.
//      PARECE RENOVAÇÃO (11/12/2026, decisão do dono): se o aluno já pagava contrato do mesmo tipo nos 45 dias antes
//      dessa parcela 1 (a mesma regra da lista "pago sem venda"), a etiqueta vira amarela "parece renovação: conferir"
//      (info.renovacao = o pagamento anterior). Renovação não tem comissão: conta como ⚠️ (confere uma por uma, com motivo).
//    - MENSALIDADE: só achou pagamento de parcela 2 em diante (o aluno estava pagando a mensalidade, não comprou agora).
//    - NAO_ACHADA: nenhum pagamento de plano desse CPF perto da data.
//    - AGUARDANDO: não achou, mas a planilha importada ainda não chega ao dia seguinte à venda.
//    - sem etiqueta: unidade sem importação nesse período, ou o dia da venda não foi importado (não dá para saber).
//    PRODUTO e SERVIÇO (decisão do dono 5-A, 10/12/2026): mesmo CPF, mesmo item pelo nome (bateTecace.js, a regra da ficha
//    do aluno) até 1 dia antes/depois → CONFIRMADA, NAO_ACHADA ou AGUARDANDO (info.item = true).
// 2) PAGO SEM VENDA: pagamento de plano na parcela 1 no Tecace sem venda de plano lançada (rede inteira) para o
//    mesmo CPF até 1 dia antes/depois. Separado em:
//    - NOVO: cadastro no Tecace até 60 dias antes do pagamento (venda esquecida, provável comissão perdida);
//    - RENOVACAO (decisões do dono 1-A e 2-A, 10/12/2026; AMPLIADA em 11/12/2026): o aluno já pagou um contrato do MESMO
//      tipo (plano → plano, Nutri → Nutri) até 45 dias antes, em qualquer parcela e qualquer unidade. Ex.: tinha FIT,
//      cancelou e começou a pagar o PLUS = renovação, não é venda (dono: "renovação não tem comissão, é automático").
//      Antes só valia quando a parcela anterior era a última (12 de 12): a troca de plano no meio aparecia como venda.
//      Não precisa de venda: sai da lista (a tela só conta quantas).
//      Nutri que vira plano (ou plano que vira Nutri) NÃO é renovação: aparece para conferir (tem comissão, decisão de 10/12).
//    - JA_ERA: cadastro mais antigo ou pagou antes, mas parou mais de 45 dias (voltou depois de parar = pode ser venda);
//    - SEM_CADASTRO: CPF sem cadastro no nosso sistema.
// Teste: node scripts/teste-historico-tecace.mjs
// ==========================================
import { chaveDocumento, documentoCompleto } from '../../../components/documento.js';
import { ehPago, ehPlanoTecace, ehSoNutriTecace } from '../../Alunos/faturamentoTecace.js';
import { classificar } from '../../Lancamentos/planoRepetido.js';
import { mesmoItem, DIAS_TOLERANCIA_TECACE } from '../../Alunos/ficha/bateTecace.js';
import { ignoradoNoTecace, ligacaoDoTecace, grupoDoItemTecace } from '../../CadastroGeral/tecace/ligacoesTecace.js';

export const DIAS_JANELA_TECACE = DIAS_TOLERANCIA_TECACE; // 1 dia, a mesma folga de produto e serviço
export const DIAS_ALUNO_NOVO = 60;
// Pagou plano mais de 7 dias antes deste contrato = já era aluno (ex.: a parcela 12 de 12 do contrato anterior)
const DIAS_CONTRATO_ANTERIOR = 7;
// Pagou contrato do mesmo tipo até 45 dias antes da parcela 1 nova = renovação (o aluno não parou)
export const DIAS_RENOVACAO = 45;
const MIN_MATRICULAS_REFERENCIA = 8; // precisa de pelo menos 8 contratos novos na unidade para comparar a matrícula
const FATOR_MATRICULA_ANTIGA = 0.7; // matrícula abaixo de 70% da típica = aluno antigo
const DIAS_HISTORICO_VENDAS = 400; // venda de plano anterior no sistema, até 400 dias antes

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
// Chave da unidade na cobertura (a mesma de coberturaPorUnidade)
export const chaveUnidadeTecace = (u) => normalizar(u);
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
    if (ignoradoNoTecace(p.plano)) return null; // "Não é venda" na ligação Tecace × Catálogo (ex.: INSTITUTO, CLASS TESTE)
    const nutri = temNutriNoNome(p.plano);
    const plano = ehPlanoTecace(p.plano, p.parcelas);
    if (!plano && !(nutri && ehConvenio(p.plano))) return null;
    const base = plano && !nutri && !ehSoNutriTecace(p.plano);
    return { base, nutri, inicio: Number(p.parcela || 1) === 1 };
};

// O pagamento serve para a venda? Plano procura plano; venda só de Nutri procura Nutri.
const servePara = (tipoVenda, tipoPag) => (tipoVenda.temBase ? tipoPag.base : tipoPag.nutri);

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

// Produto ou serviço: o mesmo item pago no mesmo CPF até 1 dia antes/depois (a regra da ficha do aluno)
const conferirItem = (v, pagamentosDoCpf, dia, cob) => {
    if (diasEntre(dia, cob.de) < DIAS_TOLERANCIA_TECACE) return null;
    const achou = pagamentosDoCpf
        .filter(p => ehPago(p.status) && p.data && Math.abs(diasEntre(p.data, dia)) <= DIAS_TOLERANCIA_TECACE && mesmoItem(v.produto, p.plano))
        .sort((a, b) => Math.abs(diasEntre(a.data, dia)) - Math.abs(diasEntre(b.data, dia)))[0];
    if (achou) return { estado: 'CONFIRMADA', pagamento: achou, item: true };
    if (diasEntre(cob.ate, dia) < DIAS_TOLERANCIA_TECACE) return { estado: 'AGUARDANDO', pagamento: null, item: true };
    if (!cob.dias?.has(dia)) return null; // o dia da venda não foi importado: não dá para saber
    return { estado: 'NAO_ACHADA', pagamento: null, item: true };
};

/**
 * Pagamento que mostra que o aluno já pagava contrato do mesmo tipo antes desta parcela 1 (renovação ou troca de plano):
 * até 45 dias antes, qualquer parcela; no mesmo dia, só parcela 2 em diante. O mais recente; null = contrato novo de verdade.
 */
export const pagamentoAnteriorDoContrato = (pagamento, pagamentosDoCpf = [], mesmoTipo = () => true) => {
    let melhor = null;
    pagamentosDoCpf.forEach(h => {
        if (h === pagamento || (h.id != null && h.id === pagamento.id)) return;
        const th = tipoPagamentoPlano(h);
        if (!th || !mesmoTipo(th)) return;
        const dias = diasEntre(pagamento.data, h.data);
        if (dias < 0 || dias > DIAS_RENOVACAO) return;
        if (dias === 0 && Number(h.parcela || 1) <= 1) return;
        if (!melhor || h.data > melhor.data) melhor = h;
    });
    return melhor;
};

/**
 * Etiqueta de cada venda (plano, produto ou serviço). vendas = [{ id, cpf, data, produto, unidade, tipoCatalogo }].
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
        if (!documentoCompleto(cpf) || !dia || !cob) return;
        if (!tipoVenda) { const r = conferirItem(v, porCpf.get(cpf) || [], dia, cob); if (r) resultado[v.id] = r; return; }
        // Antes da primeira importação da unidade: não dá para saber
        if (diasEntre(dia, cob.de) < DIAS_JANELA_TECACE) return;
        const perto = (porCpf.get(cpf) || [])
            .map(p => ({ p, t: tipoPagamentoPlano(p) }))
            .filter(x => x.t && Math.abs(diasEntre(x.p.data, dia)) <= DIAS_JANELA_TECACE)
            .sort((a, b) => Math.abs(diasEntre(a.p.data, dia)) - Math.abs(diasEntre(b.p.data, dia)));
        const inicio = perto.find(x => x.t.inicio && servePara(tipoVenda, x.t));
        if (inicio) {
            const anterior = pagamentoAnteriorDoContrato(inicio.p, porCpf.get(cpf) || [], (t) => servePara(tipoVenda, t));
            resultado[v.id] = anterior
                ? { estado: 'CONFIRMADA', pagamento: inicio.p, renovacao: anterior }
                : { estado: 'CONFIRMADA', pagamento: inicio.p };
            return;
        }
        const mensalidade = perto.find(x => servePara(tipoVenda, x.t));
        if (mensalidade) { resultado[v.id] = { estado: 'MENSALIDADE', pagamento: mensalidade.p }; return; }
        // A planilha ainda não chega ao dia seguinte à venda: pode ser só atraso da importação
        if (diasEntre(cob.ate, dia) < DIAS_JANELA_TECACE) { resultado[v.id] = { estado: 'AGUARDANDO', pagamento: null }; return; }
        if (!cob.dias?.has(dia)) return; // o dia da venda não foi importado (importação com buracos não acusa à toa)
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
    // Matrícula típica dos contratos novos de cada unidade no período (mediana): matrícula bem menor = aluno antigo
    const matriculasPorUnidade = new Map();
    pagamentosDoPeriodo.forEach(p => {
        const t = tipoPagamentoPlano(p);
        const m = Number(String(p.matricula || '').replace(/\D/g, ''));
        if (!t || !t.inicio || !m) return;
        const u = normalizar(p.unidade);
        if (!matriculasPorUnidade.has(u)) matriculasPorUnidade.set(u, []);
        matriculasPorUnidade.get(u).push(m);
    });
    const medianaMatricula = (u) => {
        const l = (matriculasPorUnidade.get(normalizar(u)) || []).slice().sort((a, b) => a - b);
        return l.length >= MIN_MATRICULAS_REFERENCIA ? l[Math.floor(l.length / 2)] : 0;
    };
    const lista = [];
    pagamentosDoPeriodo.forEach(p => {
        const t = tipoPagamentoPlano(p);
        if (!t || !t.inicio) return;
        const cpf = chaveDocumento(p.cpf);
        if (!cpf) return;
        const temVenda = (vendasPorCpf.get(cpf) || []).some(v => Math.abs(diasEntre(v.dia, p.data)) <= DIAS_JANELA_TECACE && servePara(v.tipo, t));
        if (temVenda) return;
        const dataCadastro = cadastro.has(cpf) ? cadastro.get(cpf) : undefined;
        const anteriores = historico.get(cpf) || [];
        const ehBase = Boolean(t.base);
        // Já pagava contrato do mesmo tipo nos últimos 45 dias (qualquer parcela): não parou, é renovação/troca de plano.
        // No mesmo dia só conta parcela 2 em diante (dois contratos novos no mesmo dia não se anulam).
        const anterior = pagamentoAnteriorDoContrato(p, anteriores, (th) => Boolean(th.base) === ehBase);
        const renovacao = Boolean(anterior);
        const pagouAntes = anteriores.some(h => tipoPagamentoPlano(h) && diasEntre(p.data, h.data) > DIAS_CONTRATO_ANTERIOR);
        let tipoAluno;
        if (renovacao) tipoAluno = 'RENOVACAO';
        else if (pagouAntes) tipoAluno = 'JA_ERA';
        else if (dataCadastro === undefined) tipoAluno = 'SEM_CADASTRO';
        else if (dataCadastro && diasEntre(p.data, String(dataCadastro).slice(0, 10)) <= DIAS_ALUNO_NOVO) tipoAluno = 'NOVO';
        else if (dataCadastro) tipoAluno = 'JA_ERA';
        else tipoAluno = 'NOVO'; // cadastrado no sistema sem a data do Tecace: trata como novo (conferir)
        // Sem nenhum pagamento antigo guardado e sem data de cadastro do Tecace: não dá para saber se é aluno novo
        // ou troca/renovação (11/12/2026, decisão do dono 8): avisa em amarelo para conferir no Tecace.
        // Sinais de que pode ser troca/renovação (decisão do dono, 11/12/2026): só avisam, nunca decidem sozinhos.
        const sinaisTroca = [];
        let vendaAnteriorDia = null;
        if (!renovacao) {
            if (anteriores.length === 0 && !dataCadastro) sinaisTroca.push('SEM_HISTORICO');
            const mat = Number(String(p.matricula || '').replace(/\D/g, ''));
            const med = medianaMatricula(p.unidade);
            if (mat && med && mat < med * FATOR_MATRICULA_ANTIGA) sinaisTroca.push('MATRICULA_ANTIGA');
            const vendaAntes = (vendasPorCpf.get(cpf) || []).filter(v => { const d = diasEntre(p.data, v.dia); return d > DIAS_JANELA_TECACE && d <= DIAS_HISTORICO_VENDAS; }).sort((a, b) => b.dia.localeCompare(a.dia))[0];
            if (vendaAntes) sinaisTroca.push('VENDA_ANTERIOR');
            vendaAnteriorDia = vendaAntes?.dia || null;
        }
        const podeSerTroca = sinaisTroca.length > 0;
        lista.push({ ...p, cpfChave: cpf, nutri: t.nutri && !t.base, tipoAluno, dataCadastro: dataCadastro || null, anterior: anterior || null, podeSerTroca, sinaisTroca, vendaAnteriorDia });
    });
    const ordem = { NOVO: 0, SEM_CADASTRO: 1, JA_ERA: 2, RENOVACAO: 3 };
    return lista.sort((a, b) => (ordem[a.tipoAluno] - ordem[b.tipoAluno]) || String(b.data).localeCompare(String(a.data)));
};

/**
 * DIÁRIA, REAVALIAÇÃO e PRODUTO pagos no Tecace sem venda lançada (pedido do dono, 10/12/2026).
 * Pagamento PAGO, com valor (R$ 0,00 não é venda), que não é contrato de plano e não está como "Não é venda";
 * sem venda do MESMO item (mesmoItem) no mesmo CPF até 1 dia antes/depois. vendas = as que a tela tem (unidades da pessoa).
 * grupoItem: DIARIA | REAVALIACAO | PRODUTO | SEM_LIGACAO (nome do Tecace ainda sem ligação no catálogo).
 */
export const itensPagosSemVenda = (pagamentosDoPeriodo = [], vendas = []) => {
    const vendasPorCpf = new Map();
    vendas.forEach(v => {
        const cpf = chaveDocumento(v.cpf);
        const dia = diaDaVenda(v);
        if (!cpf || !dia) return;
        if (!vendasPorCpf.has(cpf)) vendasPorCpf.set(cpf, []);
        vendasPorCpf.get(cpf).push({ dia, produto: v.produto });
    });
    const lista = [];
    pagamentosDoPeriodo.forEach(p => {
        if (!p || !ehPago(p.status) || !p.data || ignoradoNoTecace(p.plano)) return;
        if (!(Number(p.valor ?? p.valor_pago ?? 0) > 0)) return;
        if (tipoPagamentoPlano(p)) return; // contrato de plano: está na outra lista
        const lig = ligacaoDoTecace(p.plano);
        if (lig?.tipo === 'plano') return;
        const cpf = chaveDocumento(p.cpf);
        if (!documentoCompleto(cpf)) return;
        const temVenda = (vendasPorCpf.get(cpf) || []).some(v => Math.abs(diasEntre(v.dia, p.data)) <= DIAS_TOLERANCIA_TECACE && mesmoItem(v.produto, p.plano));
        if (temVenda) return;
        lista.push({ ...p, cpfChave: cpf, grupoItem: grupoDoItemTecace(p.plano), itemNosso: lig?.catalogoNome || null });
    });
    const ordem = { DIARIA: 0, REAVALIACAO: 1, PRODUTO: 2, SEM_LIGACAO: 3, PLANO: 4 };
    return lista.sort((a, b) => ((ordem[a.grupoItem] ?? 9) - (ordem[b.grupoItem] ?? 9)) || String(b.data).localeCompare(String(a.data)));
};

/**
 * Aprende com as marcações "É troca ou renovação" (decisão do dono, 11/12/2026). Só acrescenta avisos amarelos:
 *  · JA_MARCADO: o mesmo aluno já teve outro pagamento marcado como troca/renovação;
 *  · PARECIDO_MARCADAS: matrícula igual ou menor que a maior já marcada na unidade (precisa de 3 marcações na unidade).
 * marcadas = [{ id, cpfChave, matricula, unidade, data }].
 */
export const MIN_MARCACOES_APRENDER = 3;
export const aplicarAprendizado = (lista = [], marcadas = []) => {
    if (!marcadas.length) return lista;
    const limite = new Map();
    const contagem = new Map();
    const porCpf = new Map();
    marcadas.forEach(m => {
        const u = normalizar(m.unidade);
        contagem.set(u, (contagem.get(u) || 0) + 1);
        if (m.matricula) limite.set(u, Math.max(limite.get(u) || 0, m.matricula));
        if (m.cpfChave && (!porCpf.has(m.cpfChave) || m.data > porCpf.get(m.cpfChave).data)) porCpf.set(m.cpfChave, m);
    });
    return lista.map(p => {
        if (p.tipoAluno === 'RENOVACAO') return p;
        const sinais = [...(p.sinaisTroca || [])];
        let marcadaEm = null;
        const antes = porCpf.get(p.cpfChave);
        if (antes && antes.id !== p.id) { sinais.push('JA_MARCADO'); marcadaEm = antes.data; }
        const u = normalizar(p.unidade);
        const mat = Number(String(p.matricula || '').replace(/\D/g, ''));
        if (mat && (contagem.get(u) || 0) >= MIN_MARCACOES_APRENDER && mat <= (limite.get(u) || 0) && !sinais.includes('MATRICULA_ANTIGA')) sinais.push('PARECIDO_MARCADAS');
        if (sinais.length === (p.sinaisTroca || []).length) return p;
        return { ...p, sinaisTroca: sinais, podeSerTroca: true, marcadaEm };
    });
};

// Faixa de datas para ler do banco: do primeiro ao último dia das vendas, com a folga da janela
export const faixaDeLeitura = (dias = []) => {
    const validos = dias.filter(Boolean).sort();
    if (!validos.length) return null;
    return { de: somarDias(validos[0], -DIAS_JANELA_TECACE), ate: somarDias(validos[validos.length - 1], DIAS_JANELA_TECACE) };
};

// Etiqueta que pede atenção (⚠️): só mensalidade ou não achada. Conferir essas só uma por uma e com motivo (decisões 1-C e 4-B).
export const ehAlertaTecace = (info) => info?.estado === 'MENSALIDADE' || info?.estado === 'NAO_ACHADA' || Boolean(info?.renovacao);
export const ehConfirmadaTecace = (info) => info?.estado === 'CONFIRMADA' && !info?.renovacao;
