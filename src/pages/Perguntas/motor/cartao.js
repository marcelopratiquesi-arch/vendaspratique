// ==========================================
// ABA PERGUNTAS — a cara das respostas (decisão do dono, 14/12/2026): colorida, com emojis, no modelo da mensagem
// de metas que ele manda no WhatsApp, e com "Copiar para o WhatsApp" em todas. Sem tela e sem banco.
//
// Resposta = { emoji, titulo, texto, blocos, avisosZap, semTextoNoZap }
// bloco = { emoji, titulo, nota, itens: [{ marca, nome, valor, sub, extra, barra (0..1), soTela }] }
// extra e soTela aparecem só na tela: é onde fica a COMISSÃO, que nunca vai para a mensagem copiada.
// ==========================================
import { ddmm, iso } from './periodos.js';

export const bloco = (emoji, titulo, itens, nota = '') => ({ emoji, titulo, nota, itens });
export const item = (marca, nome, valor = '', mais = {}) => ({ marca, nome, valor: valor === '' ? '' : String(valor), ...mais });

// Cor de cada linha, pela marca
const TONS = { '✅': 'verde', '🟢': 'verde', '🥗': 'verde', '🟡': 'amarelo', '🥇': 'amarelo', '🟠': 'laranja', '🔴': 'vermelho', '🟣': 'roxo', '🩷': 'rosa', '⚪': 'cinza', '▫️': 'cinza', '🥈': 'cinza', '🥉': 'laranja' };
export const tomDaMarca = (marca) => TONS[marca] || 'azul';

// Medalha pela posição (empate = mesma medalha). lista já em ordem, do maior para o menor
export const medalhas = (quantidades) => {
    const degraus = [...new Set(quantidades)].sort((a, b) => b - a);
    return quantidades.map(q => (q > 0 ? ['🥇', '🥈', '🥉'][degraus.indexOf(q)] || '▫️' : '🔴'));
};

// "DEZEMBRO (até 14/12)", "NOVEMBRO", "HOJE (14/12)", "DE 01/11 A 10/11/2026"
export const tituloPeriodo = (p, agora) => {
    const hoje = iso(agora);
    if (p.tipo === 'mes') {
        const nome = new Date(p.ano, p.mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long' }).toUpperCase();
        const outroAno = String(p.ano) !== hoje.slice(0, 4) ? `/${p.ano}` : '';
        return `${nome}${outroAno}${p.inicio.slice(0, 7) === hoje.slice(0, 7) ? ` (até ${ddmm(hoje)})` : ''}`;
    }
    if (p.tipo === 'dia') return p.inicio === hoje ? `HOJE (${ddmm(hoje)})` : ddmm(p.inicio);
    return String(p.rotulo || '').toUpperCase();
};

export const linhaDoItem = (i) => `${i.marca} ${i.nome}${i.valor !== '' ? ` — ${i.valor}` : ''}`;

export const paraWhatsApp = (r) => {
    const partes = [];
    if (r.titulo) partes.push(`${r.emoji || '📊'} *${r.titulo}*`);
    if (r.texto && !r.semTextoNoZap) partes.push(r.texto);
    (r.blocos || []).forEach(b => {
        const itens = b.itens.filter(i => !i.soTela);
        if (!itens.length) return;
        const cabeca = b.titulo ? [`${b.emoji} *${b.titulo}*${b.nota ? ` — ${b.nota}` : ''}`] : [];
        partes.push([...cabeca, ...itens.map(i => `${linhaDoItem(i)}${i.sub ? `\n      _${i.sub}_` : ''}`)].join('\n'));
    });
    if (r.avisosZap?.length) partes.push(r.avisosZap.map(a => `⚠️ ${a}`).join('\n'));
    return partes.join('\n\n');
};
