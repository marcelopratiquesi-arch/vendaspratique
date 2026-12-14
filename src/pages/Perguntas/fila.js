// ABA PERGUNTAS — fila do Ensinar e o aviso "isto vai estragar o que já estava certo" (sem tela e sem banco)
import { chaveDaPergunta } from './motor/ensino.js';
import { responder } from './motor/responder.js';
import { fazerProva } from './prova.js';

// Perguntas em aberto que falharam, com as repetidas juntas (da mais nova para a mais velha).
// Sai da fila sozinha a que ela não entendeu na época e hoje já entende. A marcada "não ajudou" só sai quando o Admin resolve.
export const paraEnsinar = async (caderno, ensino, ctx) => {
    const grupos = new Map();
    caderno.filter(p => !p.resolvida && (!p.respondida || p.voto === 'nao')).forEach(p => {
        const chave = chaveDaPergunta(p.pergunta, ensino?.apelidos) || String(p.id);
        const g = grupos.get(chave);
        if (g) { g.ids.push(p.id); g.esperado ||= p.esperado; g.sugestao ||= p.sugestao; if (p.voto === 'nao') g.voto = 'nao'; } else grupos.set(chave, { ...p, ids: [p.id] });
    });
    // Leituras vazias: aqui só interessa se ela ENTENDE a pergunta, não o número
    const semLer = { ...ctx, ler: { vendas: async () => [], movimento: async () => [], metas: async () => [], semPersonal: async () => [] } };
    const fila = [];
    for (const g of grupos.values()) if (g.voto === 'nao' || !(await responder(g.pergunta, semLer, ensino)).entendeu) fila.push(g);
    return fila;
};

// Perguntas da prova que passam hoje e deixariam de passar com o ensino novo
export const mudancasNaProva = async (antes, depois) => {
    const [a, d] = [await fazerProva(antes), await fazerProva(depois)];
    return d.falhas.filter(f => !a.falhas.some(x => x.pergunta === f.pergunta && x.esperado === f.esperado));
};
