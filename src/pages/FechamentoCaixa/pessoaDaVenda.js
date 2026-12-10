// Quem da Equipe fez esta venda? (aba Comissões do Fechamento)
// Corrigido em 10/12/2026 (decisão do dono, caso do Rubens/Gutierrez): o CPF do colaborador foi corrigido na
// Equipe, a venda guardava o CPF antigo e a tela dizia "nome não está na Equipe" com o nome escrito igualzinho.
// Regra:
//   1. CPF do vendedor gravado na venda (vendedor_cpf) que é de alguém da Equipe → essa pessoa (a ativa primeiro).
//   2. Sem CPF, ou CPF que não é de ninguém → NOME EXATO (sem acento/espaço extra), nunca nome parecido.
//      Com mais de uma pessoa com o mesmo nome: a ativa; depois a da unidade da venda. Se ainda empatar
//      com CPFs diferentes = 'ambiguo' (não chuta a conta bancária).
//   3. Não achou ninguém = null ("Conferir cadastro: nome não está na Equipe" de verdade).
// Mesma ideia do setorDaVenda.js (que já caía para o nome).

const soNumeros = (v) => String(v || '').replace(/\D/g, '');
export const normalizarNome = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

export const AMBIGUO = 'AMBIGUO';

// Devolve uma função (com memória) venda → pessoa da Equipe | AMBIGUO | null
export const criarPessoaDaVenda = (colaboradores = []) => {
    const porCpf = new Map();
    const porNome = new Map();
    (colaboradores || []).forEach(c => {
        const cpf = soNumeros(c.cpf);
        if (cpf.length === 11) { if (!porCpf.has(cpf)) porCpf.set(cpf, []); porCpf.get(cpf).push(c); }
        const nome = normalizarNome(c.nome);
        if (nome) { if (!porNome.has(nome)) porNome.set(nome, []); porNome.get(nome).push(c); }
    });
    const memoria = new Map();

    return (venda) => {
        const cpf = soNumeros(venda?.vendedor_cpf);
        const nome = normalizarNome(venda?.vendedor);
        const unidade = String(venda?.unidade || '').toUpperCase();
        const chave = `${cpf}|${nome}|${unidade}`;
        if (memoria.has(chave)) return memoria.get(chave);

        let resultado = null;
        const doCpf = cpf.length === 11 ? porCpf.get(cpf) : null;
        if (doCpf?.length) {
            resultado = doCpf.find(c => c.ativo !== false) || doCpf[0];
        } else if (nome) {
            let candidatos = porNome.get(nome) || [];
            if (candidatos.length > 1) {
                const ativos = candidatos.filter(c => c.ativo !== false);
                if (ativos.length) candidatos = ativos;
            }
            if (candidatos.length > 1) {
                const daUnidade = candidatos.filter(c => String(c.unidade || '').toUpperCase() === unidade);
                if (daUnidade.length) candidatos = daUnidade;
            }
            const cpfsDiferentes = new Set(candidatos.map(c => soNumeros(c.cpf))).size;
            if (candidatos.length > 1 && cpfsDiferentes > 1) resultado = AMBIGUO;
            else resultado = candidatos[0] || null;
        }
        memoria.set(chave, resultado);
        return resultado;
    };
};
