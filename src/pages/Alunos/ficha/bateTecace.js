// ==========================================
// "Mesmo item" entre a venda do sistema e o pagamento do Tecace (nomes diferentes nos dois sistemas) e a folga de 1 dia.
// Usado pela regra única do Tecace (Histórico, ficha do aluno e Fechamento).
// Só regras (sem tela e sem banco): teste em scripts/teste-ficha-vendas.mjs
// ==========================================
import { normalizar } from '../../FechamentoCaixa/tecace/cruzarTecace.js';
import { ligacaoDoTecace, vendaBateComLigacao } from '../../CadastroGeral/tecace/ligacoesTecace.js';

export const DIAS_TOLERANCIA_TECACE = 1;

// Palavras que não ajudam a dizer qual é o item (SLIM aparece em plano e em produto: "PLUS SLIM", "GARRAFA SLIM")
const PALAVRAS_GENERICAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'COM', 'PRATIQUE', 'PLANO', 'SLIM', 'SLIN', 'MENSAL', 'UN', 'UND']);

// Mesmo item com nomes diferentes nos dois sistemas (dono, 10/12/2026):
// - a reavaliação é a "SUPER BIO" no Tecace;
// - qualquer WHEY dose única cai no Tecace como "PROTEIN" (sem o sabor);
// - qualquer ENERGY (vários sabores) cai no Tecace como "ENERGY" (já bate pela palavra ENERGY).
const SINONIMOS = [
    [/SUPER ?BIO|BIOIMPED|REAVALIA/, 'REAVALIACAO'],
    [/\bWHEY\b|\bPROTEIN\b/, 'WHEY'],
];

export const palavrasDoItem = (nome) => {
    const n = normalizar(nome);
    const palavras = n.split(/[^A-Z0-9]+/)
        .filter(p => p.length > 1 && !PALAVRAS_GENERICAS.has(p) && !/^\d+$/.test(p));
    SINONIMOS.forEach(([re, palavra]) => { if (re.test(n)) palavras.push(palavra); });
    return palavras;
};

// Os dois nomes falam do mesmo item?
// 1) Nome do Tecace LIGADO no catálogo (Cadastros → Catálogo → Tecace, 10/12/2026): vale a ligação ("Não é venda" = nunca).
// 2) Sem ligação: basta uma palavra importante em comum (PLUS + NUTRI x NUTRI = sim).
export const mesmoItem = (nomeVenda, nomeTecace) => {
    const lig = ligacaoDoTecace(nomeTecace);
    if (lig) return vendaBateComLigacao(nomeVenda, lig);
    const a = new Set(palavrasDoItem(nomeVenda));
    if (a.size === 0) return false;
    return palavrasDoItem(nomeTecace).some(p => a.has(p));
};

// A situação da venda (✓ / ⚠️) é decidida pela REGRA ÚNICA em HistoricoVendas/tecace/conferenciaTecace.js
// (decisão do dono 1-A, 10/12/2026): aqui ficam só as peças de comparar nomes e a folga de 1 dia.
