// ==========================================
// MOTIVO DO "NÃO ACHADO" (decisões do dono 1-A a 6-A, 11/12/2026: "não é só falar que não tem, tem que procurar um motivo
// e me dar ação"). Regra para o sistema inteiro: nenhuma conferência diz só "não achado".
// Só regras (sem tela e sem banco). Teste: node scripts/teste-motivos-tecace.mjs
//
// VENDA com ⚠️ (não achada ou só mensalidade): procura, nesta ordem
//   1) OUTRO_DIA       mesmo CPF, mesmo item, pago até 45 dias antes/depois → "Corrigir a data para dd/mm"
//                      (pago em outra unidade no mesmo dia = OUTRA_UNIDADE: só conferir)
//   2) ITEM_DIFERENTE  mesmo CPF, pagou OUTRA coisa até 1 dia → "Trocar o item" (sugere o item ligado no catálogo)
//   3) CPF_DIFERENTE   mesmo NOME com outro CPF pagou o mesmo item até 45 dias → "Trocar o aluno da venda"
//   4) ESTORNADO       o pagamento existe, mas foi estornado/cancelado → conferir com motivo ou apagar
//   5) NADA            nenhum pagamento do CPF nem do nome nos 45 dias → confirmar com a recepção
// PAGO SEM VENDA: antes de oferecer "Lançar venda", procura venda do mesmo CPF em outro dia (→ corrigir a data dela)
// ou no CPF de outra pessoa com o mesmo nome (→ trocar o aluno dela).
// VENDEDOR (5-A): o Tecace não diz quem vendeu; avisa só vendedor fora da Equipe da unidade ou desligado.
// ==========================================
import { chaveDocumento } from '../../../components/documento.js';
import { ehPago } from '../../Alunos/faturamentoTecace.js';
import { classificar } from '../../Lancamentos/planoRepetido.js';
import { mesmoItem } from '../../Alunos/ficha/bateTecace.js';
import { ligacaoDoTecace, ignoradoNoTecace } from '../../CadastroGeral/tecace/ligacoesTecace.js';
import { tipoPagamentoPlano, diaDaVenda, diasEntre, DIAS_JANELA_TECACE } from './conferenciaTecace.js';

export const DIAS_PROCURA_MOTIVO = 45;

// Venda sem vendedor (decisão do dono, 11/12/2026): o aluno comprou pelo site. Entra como venda (conta o plano na meta),
// com este nome no lugar do vendedor e comissão R$ 0,00 (ninguém recebe).
export const VENDEDOR_SITE = 'COMPRA NO SITE';
export const ehCompraNoSite = (vendedor) => String(vendedor || '').trim().toUpperCase() === VENDEDOR_SITE;

export const normalizarNome = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const normUni = (u) => normalizarNome(u);

// O pagamento é do mesmo item da venda? Plano: contrato de plano do mesmo tipo (plano ↔ plano, Nutri ↔ Nutri).
// Produto/serviço: o mesmo item pelo nome (mesmoItem, que segue a ligação Tecace × Catálogo).
const tipoDoPagamentoSemStatus = (p) => tipoPagamentoPlano({ ...p, status: 'PAGO' });
export const pagamentoServeParaVenda = (venda, p) => {
    const tv = classificar(venda.produto, venda.tipoCatalogo);
    if (tv) {
        const tp = tipoDoPagamentoSemStatus(p);
        if (!tp) return false;
        return tv.temBase ? Boolean(tp.base) : Boolean(tp.nutri);
    }
    return mesmoItem(venda.produto, p.plano);
};

const comValor = (p) => Number(p.valor ?? p.valor_pago ?? 0) > 0;

/**
 * Motivo de uma venda com ⚠️. pagamentosDoCpf = do CPF da venda (qualquer unidade, ±45 dias);
 * pagamentosDoNome = de OUTROS CPFs com o mesmo nome do aluno. Devolve { tipo, pagamento, novaData?, itemSugerido?, cpfNovo? }.
 */
export const motivoDaVenda = (venda, { pagamentosDoCpf = [], pagamentosDoNome = [] } = {}) => {
    const dia = diaDaVenda(venda);
    if (!dia) return null;
    const uni = normUni(venda.unidade);
    const ehPlano = Boolean(classificar(venda.produto, venda.tipoCatalogo));
    const dist = (p) => Math.abs(diasEntre(p.data, dia));
    const perto = (lista, dias) => lista.filter(p => p?.data && dist(p) <= dias).sort((a, b) => dist(a) - dist(b));

    // 1) Mesmo item pago em outro dia (plano: de preferência a parcela 1, que é a venda)
    const servem = perto(pagamentosDoCpf.filter(p => ehPago(p.status) && !ignoradoNoTecace(p.plano) && pagamentoServeParaVenda(venda, p)), DIAS_PROCURA_MOTIVO);
    const candidatos = ehPlano ? servem.filter(p => Number(p.parcela || 1) === 1) : servem;
    const achado = candidatos[0];
    if (achado) {
        if (dist(achado) <= DIAS_JANELA_TECACE) {
            // Mesmo dia, mas o pagamento foi de outra unidade (a conferência olha só a unidade da venda)
            if (normUni(achado.unidade) !== uni) return { tipo: 'OUTRA_UNIDADE', pagamento: achado };
        } else {
            return { tipo: 'OUTRO_DIA', pagamento: achado, novaData: achado.data, outraUnidade: normUni(achado.unidade) !== uni };
        }
    }
    // 2) Pagou outra coisa no mesmo dia (±1)
    // (plano só se compara com contrato de plano; produto/serviço só com outro produto/serviço)
    const outroItem = perto(pagamentosDoCpf.filter(p => ehPago(p.status) && comValor(p) && !ignoradoNoTecace(p.plano)
        && Boolean(tipoDoPagamentoSemStatus(p)) === ehPlano && !pagamentoServeParaVenda(venda, p)), DIAS_JANELA_TECACE)[0];
    if (outroItem) {
        const lig = ligacaoDoTecace(outroItem.plano);
        return { tipo: 'ITEM_DIFERENTE', pagamento: outroItem, itemSugerido: lig && !lig.ignorar ? lig.catalogoNome || null : null };
    }
    // 3) O mesmo nome pagou o mesmo item com outro CPF
    const meuCpf = chaveDocumento(venda.cpf);
    const doNome = perto(pagamentosDoNome.filter(p => ehPago(p.status) && chaveDocumento(p.cpf) !== meuCpf
        && normalizarNome(p.nome) === normalizarNome(venda.nome_aluno || venda.nome) && pagamentoServeParaVenda(venda, p)), DIAS_PROCURA_MOTIVO)[0];
    if (doNome) return { tipo: 'CPF_DIFERENTE', pagamento: doNome, cpfNovo: chaveDocumento(doNome.cpf), novaData: dist(doNome) > DIAS_JANELA_TECACE ? doNome.data : null };
    // 4) Estornado / cancelado
    const estornado = perto(pagamentosDoCpf.filter(p => !ehPago(p.status) && pagamentoServeParaVenda(venda, p)), DIAS_PROCURA_MOTIVO)[0];
    if (estornado) return { tipo: 'ESTORNADO', pagamento: estornado };
    // Só mensalidade (plano): o motivo já está na etiqueta
    return { tipo: 'NADA', pagamento: null };
};

/**
 * Pago no Tecace sem venda: procura uma venda que deveria ser dele. vendas = as que a tela tem.
 * Devolve { tipo: 'VENDA_OUTRO_DIA' | 'VENDA_OUTRO_CPF', venda } ou null (= lançar a venda).
 */
export const motivoDoPagoSemVenda = (pagamento, vendas = []) => {
    const cpf = chaveDocumento(pagamento.cpf);
    const nome = normalizarNome(pagamento.nome);
    const dist = (v) => Math.abs(diasEntre(diaDaVenda(v), pagamento.data));
    const serve = (v) => diaDaVenda(v) && pagamentoServeParaVenda(v, pagamento);
    const mesmoCpf = vendas.filter(v => chaveDocumento(v.cpf) === cpf && serve(v) && dist(v) > DIAS_JANELA_TECACE && dist(v) <= DIAS_PROCURA_MOTIVO)
        .sort((a, b) => dist(a) - dist(b))[0];
    if (mesmoCpf) return { tipo: 'VENDA_OUTRO_DIA', venda: mesmoCpf };
    const outroCpf = nome && vendas.filter(v => chaveDocumento(v.cpf) !== cpf && normalizarNome(v.nome_aluno || v.nome) === nome
        && serve(v) && dist(v) <= DIAS_PROCURA_MOTIVO).sort((a, b) => dist(a) - dist(b))[0];
    if (outroCpf) return { tipo: 'VENDA_OUTRO_CPF', venda: outroCpf };
    return null;
};

/** Vendedor (5-A): 'DESLIGADO' | 'FORA_DA_UNIDADE' | null. equipe = [{ nome, unidade, ativo, desligado_em }] das unidades. */
export const alertaVendedor = (venda, equipe) => {
    if (!Array.isArray(equipe) || !venda?.vendedor || ehCompraNoSite(venda.vendedor)) return null;
    const nome = normalizarNome(venda.vendedor);
    const daUnidade = equipe.filter(c => normUni(c.unidade) === normUni(venda.unidade) && normalizarNome(c.nome) === nome);
    if (!daUnidade.length) return 'FORA_DA_UNIDADE';
    if (daUnidade.every(c => c.ativo === false || c.desligado_em)) return 'DESLIGADO';
    return null;
};

// Data nova em outro mês? (pede uma confirmação a mais: muda a meta e a comissão daquele mês)
export const mudaDeMes = (diaAntigo, diaNovo) => Boolean(diaAntigo && diaNovo) && String(diaAntigo).slice(0, 7) !== String(diaNovo).slice(0, 7);

const normItem = (s) => String(s || '').trim().toUpperCase();
// Item do nosso catálogo para o nome do Tecace: a ligação manda; sem ela, o único ativo com palavra em comum
export const itemSugerido = (pagamento, catalogo = []) => {
    const ativos = catalogo.filter(c => c.ativo !== false);
    const lig = ligacaoDoTecace(pagamento.plano);
    if (lig?.catalogoNome) return ativos.find(c => normItem(c.nome) === normItem(lig.catalogoNome)) || null;
    const parecidos = ativos.filter(c => mesmoItem(c.nome, pagamento.plano));
    return parecidos.length === 1 ? parecidos[0] : null;
};

