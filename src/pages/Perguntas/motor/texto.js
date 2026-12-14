// ==========================================
// ABA PERGUNTAS — preparo do texto (14/12/2026; modelo em docs/modelo-perguntas.md)
// Tudo aqui roda sem tela e sem banco (dá para testar com node). Nada de inteligência artificial: só palavras.
// ==========================================
export const limpar = (s) => String(s ?? '').replace(/[ºª]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const palavras = (s) => limpar(s).split(/[^a-z0-9]+/).filter(Boolean);

// No máximo UMA letra trocada, sobrando ou faltando (ou duas vizinhas invertidas)
export const distanciaAteUm = (a, b) => {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    let fa = a.length, fb = b.length;
    while (fa > i && fb > i && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
    if (fa - i <= 1 && fb - i <= 1) return true;
    return fa - i === 2 && fb - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
};

// "Chave de som": junta os jeitos de escrever que soam igual (o ditado troca Lorrane/Lohane, Thaís/Tais, Wesley/Uesley)
export const chaveDeSom = (p) => p
    .replace(/ph/g, 'f').replace(/[cs]h/g, 'x').replace(/h/g, '')
    .replace(/y/g, 'i').replace(/w/g, 'v').replace(/qu(?=[ei])/g, 'c').replace(/k/g, 'c')
    .replace(/c(?=[ei])/g, 's').replace(/g(?=[ei])/g, 'j').replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1').replace(/m$/, 'n');

// Nome escrito de outro jeito: só para palavras de 5 letras ou mais (curtas confundem demais: "Ana" x "Ane")
export const parecida = (a, b) => {
    if (a === b) return true;
    if (a.length < 5 || b.length < 5) return false;
    return distanciaAteUm(a, b) || distanciaAteUm(chaveDeSom(a), chaveDeSom(b));
};

// "planos" → "plano", "reavaliações" → "reavaliacao", "galões" → "galao"
export const formasNoSingular = (p) => {
    const formas = [p];
    if (p.endsWith('oes')) formas.push(`${p.slice(0, -3)}ao`);
    if (p.endsWith('ais')) formas.push(`${p.slice(0, -3)}al`);
    if (p.endsWith('es')) formas.push(p.slice(0, -2));
    if (p.endsWith('s')) formas.push(p.slice(0, -1));
    return formas;
};

// CPF, telefone e e-mail nunca vão para o caderno (o banco confere de novo: função perguntas_esconder no SQL)
export const esconderPessoais = (s) => String(s ?? '')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[e-mail]')
    .replace(/\+?\d(?:[\s().-]*\d){7,}/g, '[número]');

export const plural = (n, um, varios) => `${Number(n).toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
export const dinheiro = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const normalizarNome = (s) => limpar(s).toUpperCase();
