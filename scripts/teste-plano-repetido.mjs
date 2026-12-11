// Teste do aviso de plano repetido (03/12/2026): node scripts/teste-plano-repetido.mjs
import { avaliarItens, compraAnterior, repeticoesDoItem, diaDaVenda, classificar } from '../src/pages/Lancamentos/planoRepetido.js';
import { definirRegrasGrupos } from '../src/pages/AnaliseVendas/regrasGrupos.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
    if (!ok) falhas += 1;
    console.log(`${ok ? '✅' : '❌'} ${nome}${ok ? '' : ` — veio ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`}`);
};
const resumo = (lista) => lista.map(r => `${r.produto}|${r.dias}|${r.tipo}`);
const compra = (produto, data, id = 1, created_at = `${data}T10:00:00Z`) => ({ id, produto, data, created_at });
const HOJE = '2026-12-03';

igual('mesmo plano há 12 dias', resumo(repeticoesDoItem('FIT', HOJE, [compra('FIT', '2026-11-21')])), ['FIT|12|igual']);
igual('outro plano = amarelo', resumo(repeticoesDoItem('PLUS', HOJE, [compra('FIT', '2026-11-21')])), ['FIT|12|outro']);
igual('60 dias ainda avisa', repeticoesDoItem('FIT', HOJE, [compra('FIT', '2026-10-04')]).length, 1);
igual('61 dias não avisa', repeticoesDoItem('FIT', HOJE, [compra('FIT', '2026-10-03')]).length, 0);
igual('compra posterior à data da venda não conta', repeticoesDoItem('FIT', '2026-11-01', [compra('FIT', '2026-11-21')]).length, 0);
igual('Nutri sozinho em outro dia não avisa', repeticoesDoItem('PRATIQUE NUTRI', HOJE, [compra('PRATIQUE NUTRI', '2026-11-21')]).length, 0);
igual('Nutri sozinho no mesmo dia avisa', repeticoesDoItem('PRATIQUE NUTRI', HOJE, [compra('PRATIQUE NUTRI', HOJE)]).length, 1);
igual('Nutri no mesmo dia de FIT + NUTRI avisa', repeticoesDoItem('PRATIQUE NUTRI', HOJE, [compra('FIT + NUTRI', HOJE)]).length, 1);
igual('plano depois só de Nutri não avisa', repeticoesDoItem('FIT', HOJE, [compra('PRATIQUE NUTRI', HOJE)]).length, 0);
igual('Reavaliação não entra', repeticoesDoItem('REAVALIAÇÃO', HOJE, [compra('REAVALIAÇÃO', HOJE)]).length, 0);
igual('Férias não conta como compra', repeticoesDoItem('FIT', HOJE, [compra('FÉRIAS', HOJE)]).length, 0);
igual('data antiga DD/MM/AAAA', diaDaVenda('21/11/2026'), '2026-11-21');

const linha = (id, nomeItem, quantidade = 1, tipo = 'plano') => ({ id, nomeItem, quantidade, tipo });
igual('plano repetido na mesma venda', Object.keys(avaliarItens([linha(1, 'FIT'), linha(2, 'FIT')], HOJE, [])), ['2']);
igual('quantidade 2 de plano', Object.keys(avaliarItens([linha(1, 'FIT', 2)], HOJE, [])), ['1']);
igual('plano + Nutri na mesma venda é normal', Object.keys(avaliarItens([linha(1, 'FIT'), linha(2, 'PRATIQUE NUTRI')], HOJE, [])), []);
igual('produto não entra', Object.keys(avaliarItens([linha(1, 'WHEY 40G', 3, 'produto')], HOJE, [])), []);

const venda = { id: 10, produto: 'FIT', data: HOJE, created_at: `${HOJE}T15:00:00Z` };
igual('Histórico: acha a anterior mais próxima', compraAnterior(venda, [compra('FIT', '2026-10-20', 2), compra('FIT', '2026-11-21', 3), venda])?.dias, 12);
igual('Histórico: lançamento posterior do mesmo dia não conta', compraAnterior(venda, [compra('FIT', HOJE, 11, `${HOJE}T16:00:00Z`)]), null);
igual('Histórico: lançamento anterior do mesmo dia conta', compraAnterior(venda, [compra('FIT', HOJE, 9, `${HOJE}T14:00:00Z`)])?.dias, 0);

// Etapa 2 (10/12/2026): Nutri cadastrado como PRODUTO no grupo "Só Nutri adicional" continua na regra
igual('produto sem grupo não entra', classificar('PRATIQUE NUTRI', 'produto'), null);
definirRegrasGrupos([{ nome: 'PRATIQUE NUTRI', tipo: 'produto', grupo_id: 1 }], [{ id: 1, nome: 'Nutri adicional', conta_como: 'NUTRI' }]);
igual('Nutri como produto no grupo Nutri continua', classificar('PRATIQUE NUTRI', 'produto'), { temBase: false, nutri: true });
igual('Garrafa continua fora', classificar('GARRAFA SLIM', 'produto'), null);
definirRegrasGrupos([], []);

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
