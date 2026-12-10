// Teste: quem da Equipe fez a venda (aba Comissões). Rodar: node scripts/teste-pessoa-da-venda.mjs
import { criarPessoaDaVenda, AMBIGUO } from '../src/pages/FechamentoCaixa/pessoaDaVenda.js';

let falhas = 0;
const igual = (nome, obtido, esperado) => {
    const ok = obtido === esperado;
    if (!ok) falhas++;
    console.log(`${ok ? 'OK ' : 'ERRO'} ${nome}${ok ? '' : ` → veio ${obtido}, esperado ${esperado}`}`);
};

const equipe = [
    { id: 33, nome: 'JOAO TESTE DA SILVA', cpf: '123.456.789-09', unidade: 'GUTIERREZ', ativo: true },
    { id: 1, nome: 'ANA SILVA', cpf: '111.111.111-11', unidade: 'VENEZA', ativo: true },
    { id: 2, nome: 'ANA SILVA', cpf: '222.222.222-22', unidade: 'PRADO', ativo: true },
    { id: 3, nome: 'BIA LIMA', cpf: '333.333.333-33', unidade: 'VENEZA', ativo: false },
    { id: 4, nome: 'BIA LIMA', cpf: '444.444.444-44', unidade: 'VENEZA', ativo: true },
    { id: 5, nome: 'CAIO SOUZA', cpf: '555.555.555-55', unidade: 'NEVES', ativo: true },
    { id: 6, nome: 'CAIO SOUZA', cpf: '666.666.666-66', unidade: 'NEVES', ativo: true },
];
const pessoa = criarPessoaDaVenda(equipe);
const id = (v) => { const p = pessoa(v); return p === AMBIGUO ? 'AMBIGUO' : p?.id ?? null; };

igual('Joao: CPF antigo na venda, cai para o nome exato', id({ vendedor: 'JOAO TESTE DA SILVA', vendedor_cpf: '98765432100', unidade: 'GUTIERREZ' }), 33);
igual('Joao: CPF certo', id({ vendedor: 'JOAO TESTE DA SILVA', vendedor_cpf: '12345678909', unidade: 'GUTIERREZ' }), 33);
igual('CPF certo com nome escrito diferente: vale o CPF', id({ vendedor: 'JOAO T. SILVA', vendedor_cpf: '12345678909', unidade: 'GUTIERREZ' }), 33);
igual('nome com acento e espaço a mais', id({ vendedor: '  Joáo  Teste da Silva ', unidade: 'GUTIERREZ' }), 33);
igual('nome PARECIDO não vale', id({ vendedor: 'JOAO TESTE', unidade: 'GUTIERREZ' }), null);
igual('homônimo: a da unidade da venda', id({ vendedor: 'ANA SILVA', unidade: 'PRADO' }), 2);
igual('homônimo: a ativa', id({ vendedor: 'BIA LIMA', unidade: 'VENEZA' }), 4);
igual('homônimo empatado = ambíguo', id({ vendedor: 'CAIO SOUZA', unidade: 'NEVES' }), 'AMBIGUO');
igual('homônimo empatado mas com CPF na venda', id({ vendedor: 'CAIO SOUZA', vendedor_cpf: '66666666666', unidade: 'NEVES' }), 6);
igual('ninguém na Equipe', id({ vendedor: 'FULANO', vendedor_cpf: '99999999999', unidade: 'NEVES' }), null);

console.log(falhas ? `\n${falhas} teste(s) falharam` : '\nTodos os testes passaram');
process.exit(falhas ? 1 : 0);
