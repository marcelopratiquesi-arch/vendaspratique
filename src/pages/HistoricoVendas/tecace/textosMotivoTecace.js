// Frases do motivo da conferência com o Tecace (11/12/2026): usadas na etiqueta, na janela e no "Copiar lista".
import { tx } from '../../../i18n/traduzir.js';
import { formatarCPF } from '../../Alunos/utils.js';
import { diaDaVenda } from './conferenciaTecace.js';

const dia = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');

/** O motivo em uma frase (também usado na lista da janela e no "Copiar lista"). */
export const textoDoMotivo = (info, venda) => {
    const m = info?.motivo;
    if (!m) return '';
    const p = m.pagamento;
    if (m.tipo === 'OUTRO_DIA') return m.outraUnidade
        ? tx('Pago no Tecace da {unidade} em {pago} ({plano}); a venda está em {venda}.', { unidade: p.unidade, pago: dia(p.data), plano: p.plano, venda: dia(diaDaVenda(venda)) })
        : tx('Pago no Tecace em {pago} ({plano}); a venda foi lançada em {venda}.', { pago: dia(p.data), plano: p.plano, venda: dia(diaDaVenda(venda)) });
    if (m.tipo === 'OUTRA_UNIDADE') return tx('Pago no Tecace da {unidade} em {pago} ({plano}), não na {venda}. Confira e conferir com o motivo.', { unidade: p.unidade, pago: dia(p.data), plano: p.plano, venda: venda?.unidade || '' });
    if (m.tipo === 'ITEM_DIFERENTE') return tx('No Tecace, em {pago}, pagou {plano} (a venda diz {produto}).', { pago: dia(p.data), plano: p.plano, produto: venda?.produto || '' });
    if (m.tipo === 'CPF_DIFERENTE') return tx('No Tecace, {nome} pagou {plano} em {pago} com o CPF {cpf} (a venda está em outro CPF).', { nome: p.nome, plano: p.plano, pago: dia(p.data), cpf: formatarCPF(p.cpf) });
    if (m.tipo === 'ESTORNADO') return tx('O pagamento de {plano} em {pago} está {status} no Tecace: confira se a venda deve ser apagada.', { plano: p.plano, pago: dia(p.data), status: String(p.status || '').toLowerCase() });
    if (info.estado === 'MENSALIDADE') return '';
    return tx('Nenhum pagamento deste CPF nem deste nome no Tecace nos 45 dias em volta da venda. Confirme com a recepção se foi pago.');
};

export const textoDoVendedor = (info, venda) => {
    if (info?.vendedor === 'DESLIGADO') return tx('Vendedor desligado: {nome}', { nome: venda?.vendedor || '' });
    if (info?.vendedor === 'FORA_DA_UNIDADE') return tx('Vendedor não está na Equipe da {unidade}: confira o nome', { unidade: venda?.unidade || '' });
    return '';
};

