// Desligamento (04/12/2026, decisão do dono): quem tem login pessoal (líder, Aspira, mentor) pode perder o acesso junto.
// O login da Recepção é da unidade e nunca entra aqui; o de Admin também não é mexido. Teste: scripts/teste-login-desligado.mjs
const nome = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const chaveTel = (v) => {
    let n = String(v || '').replace(/\D/g, '');
    if (n.startsWith('55') && n.length >= 12) n = n.slice(2);
    return n.length >= 10 ? n.slice(0, 2) + n.slice(-8) : '';
};

/** { estado: 'nenhum' } | { estado: 'unico', login } | { estado: 'duvida', logins } */
export const loginDoDesligado = (colaborador, logins = []) => {
    const meuNome = nome(colaborador?.nome);
    const meuTel = chaveTel(colaborador?.telefone);
    if (!meuNome) return { estado: 'nenhum' };
    const candidatos = logins
        .filter(l => !['RECEPCAO', 'ADMIN'].includes(String(l.role || '').toUpperCase()) && String(l.status || 'ATIVO').toUpperCase() === 'ATIVO')
        .map(l => ({ login: l, mesmoNome: nome(l.nome) === meuNome, mesmoTel: Boolean(meuTel) && chaveTel(l.telefone) === meuTel }))
        .filter(c => c.mesmoNome || c.mesmoTel);
    if (candidatos.length === 0) return { estado: 'nenhum' };
    const [c] = candidatos;
    // certeza: um só, com o mesmo nome, ou o mesmo telefone e o mesmo primeiro nome
    const certo = candidatos.length === 1 && (c.mesmoNome || nome(c.login.nome).split(' ')[0] === meuNome.split(' ')[0]);
    return certo ? { estado: 'unico', login: c.login } : { estado: 'duvida', logins: candidatos.map(x => x.login) };
};
