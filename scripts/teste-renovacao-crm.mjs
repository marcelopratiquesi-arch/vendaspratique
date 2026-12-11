// Teste da aba Renovação do CRM (10/12/2026, regra 35): node scripts/teste-renovacao-crm.mjs
// Dados inventados (nenhum CPF ou nome real).
import { naJanelaDeRenovacao, renovouDesde, montarListaRenovacao, ordemDaRenovacao, renovadosNoFunil, TIPO_RENOVACAO } from '../src/pages/CrmVisitantes/renovacaoTecace.js';
import { resumoPlanoTecace } from '../src/pages/Alunos/faturamentoTecace.js';
import { ehContatoDeFila, classeTipoLead, chaveMensagemDoLead } from '../src/pages/CrmVisitantes/utils.js';
import { MENSAGENS_PADRAO, ROTULOS_MENSAGENS, separarVersoes } from '../src/pages/CrmVisitantes/embaralhador.js';
import { decidirPuxada } from '../src/pages/CrmVisitantes/contatosPorCpf.js';
import { decidirPelasCompras } from '../src/pages/CrmVisitantes/compraDePlano.js';
import { FILTRO_FORA_DO_ESTOQUE } from '../src/pages/CrmVisitantes/bancoBruto.js';

let falhas = 0;
const confere = (nome, obtido, esperado) => { const ok = obtido === esperado; if (!ok) falhas++; console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome}: ${obtido} (esperado ${esperado})`); };
const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const hoje = iso(0);
const pag = (data, parcela, parcelas, plano = 'PLUS SLIM') => ({ data, parcela, parcelas, plano, status: 'PAGO', valor: 100 });

// Quem entra na janela
const ultima = resumoPlanoTecace([pag(iso(-10), 12, 12)], hoje);
const onze = resumoPlanoTecace([pag(iso(-5), 11, 12)], hoje);           // renova em ~2 meses: fora
const proxima = resumoPlanoTecace([pag(iso(-20), 12, 12)], hoje);
const antigo = resumoPlanoTecace([pag(iso(-60), 12, 12)], hoje);        // pagou há 60 dias: não está ativo
const avista = resumoPlanoTecace([pag(iso(-10), 1, 1)], hoje);          // parcela única: não dá para saber
const novo = resumoPlanoTecace([pag(iso(-3), 1, 12)], hoje);
confere('12 de 12 pago há 10 dias entra', naJanelaDeRenovacao(ultima), true);
confere('11 de 12 pago há 5 dias fica de fora (renova em ~2 meses)', naJanelaDeRenovacao(onze), false);
confere('12 de 12 pago há 20 dias entra', naJanelaDeRenovacao(proxima), true);
confere('pagou há 60 dias (inativo) fica de fora', naJanelaDeRenovacao(antigo), false);
confere('parcela única fica de fora', naJanelaDeRenovacao(avista), false);
confere('acabou de pagar a 1 de 12 fica de fora', naJanelaDeRenovacao(novo), false);
confere('sem resumo', naJanelaDeRenovacao(null), false);

// Renovou
confere('parcela 1 paga depois de entrar = renovou', renovouDesde(novo, iso(-7)), true);
confere('parcela 1 paga antes de entrar = não renovou', renovouDesde(novo, iso(-1)), false);
confere('última parcela não é renovação', renovouDesde(ultima, iso(-30)), false);

// Lista
const tecace = [
    { chave: '11111111111', cpf: '11111111111', nome: 'ALUNO UM', resumo: ultima },
    { chave: '22222222222', cpf: '22222222222', nome: 'ALUNO DOIS', resumo: onze },
    { chave: '33333333333', cpf: '33333333333', nome: 'ALUNO TRES', resumo: novo },
    { chave: '44444444444', cpf: '44444444444', nome: 'ALUNO QUATRO', resumo: proxima },
];
const cadastro = new Map([['11111111111', { aluno_id: 'a1', nome: 'ALUNO UM', cpf: '111.111.111-11', telefone: '31999990001' }]]);
const lista = montarListaRenovacao(tecace, cadastro, new Map([['33333333333', iso(-7)]]));
confere('lista: entram 3 (2 na janela + 1 que renovou)', lista.length, 3);
confere('lista: aluno com cadastro tem o aluno_id', lista.find(l => l.chave === '11111111111').aluno_id, 'a1');
confere('lista: aluno sem cadastro fica marcado', lista.find(l => l.chave === '44444444444').semCadastro, true);
confere('lista: quem renovou depois de entrar aparece como renovou', lista.find(l => l.chave === '33333333333').renovou, true);
const ordem = [...lista].filter(l => !l.renovou).sort(ordemDaRenovacao).map(l => l.chave).join(',');
confere('ordem: quem renova primeiro vem primeiro', ordem, '44444444444,11111111111');

// Funil: renovados vão para Fechado
const leads = [
    { id: 1, cpf: '33333333333', tipo_lead: 'RENOVACAO', status: 'Em Contato', puxado_em: `${iso(-7)}T12:00:00` },
    { id: 2, cpf: '11111111111', tipo_lead: 'RENOVACAO', status: 'Novo', puxado_em: `${iso(-2)}T12:00:00` },
    { id: 3, cpf: '33333333333', tipo_lead: 'RENOVACAO', status: 'Fechado', puxado_em: `${iso(-7)}T12:00:00` },
    { id: 4, cpf: '33333333333', tipo_lead: 'MIGRACAO', status: 'Novo', puxado_em: `${iso(-7)}T12:00:00` },
];
const resumos = new Map([['33333333333', novo], ['11111111111', ultima]]);
confere('funil: só o contato RENOVACAO aberto que renovou fecha', renovadosNoFunil(leads, resumos).map(r => r.lead.id).join(','), '1');

// Peças do CRM
confere('RENOVACAO é contato de fila (fora do Banco Bruto)', ehContatoDeFila({ tipo_lead: TIPO_RENOVACAO }), true);
confere('Banco Bruto (tela) deixa a RENOVACAO de fora', FILTRO_FORA_DO_ESTOQUE.includes('"RENOVACAO"'), true);
confere('etiqueta própria (verde-limão)', classeTipoLead('RENOVACAO').includes('lime'), true);
confere('mensagem do contato em Novo = RENOVACAO', chaveMensagemDoLead({ tipo_lead: 'RENOVACAO', status: 'Novo' }), 'RENOVACAO');
confere('mensagem do contato Fechado volta a ser a da fase', chaveMensagemDoLead({ tipo_lead: 'RENOVACAO', status: 'Fechado' }) !== 'RENOVACAO', true);
confere('10 versões da mensagem', separarVersoes(MENSAGENS_PADRAO.RENOVACAO).length, 10);
confere('rótulo da mensagem', ROTULOS_MENSAGENS.RENOVACAO, 'Renovação do plano');
confere('nenhuma versão fala de preço (R$)', separarVersoes(MENSAGENS_PADRAO.RENOVACAO).some(v => v.includes('R$')), false);

// "Já é aluno" só é aceito na Renovação
const jaAluno = [{ unidade: 'X', status: 'Arquivado', motivo_perda: 'Já é aluno' }];
confere('Já é aluno: Migração/Resgate não puxam', decidirPuxada(jaAluno, { unidade: 'X', operador: 'ANA' }).acao, 'FORA_DA_FILA');
confere('Já é aluno: Renovação reabre', decidirPuxada(jaAluno, { unidade: 'X', operador: 'ANA', aceitarJaAluno: true }).acao, 'REABRIR');
const telefone = [{ unidade: 'X', status: 'Arquivado', motivo_perda: 'Telefone com problema' }];
confere('Telefone com problema continua travado na Renovação', decidirPuxada(telefone, { unidade: 'X', operador: 'ANA', aceitarJaAluno: true }).acao, 'FORA_DA_FILA');

// Compra antiga não fecha o contato da Renovação; compra depois de puxado fecha
const leadRen = { id: 9, cpf: '55555555555', tipo_lead: 'RENOVACAO', status: 'Novo', unidade: 'X', puxado_em: `${iso(-2)}T12:00:00`, created_at: `${iso(-400)}T12:00:00` };
confere('venda antiga não fecha', decidirPelasCompras([leadRen], [{ cpf: '55555555555', dia: iso(-200), unidade: 'X', produto: 'PLUS' }]).length, 0);
confere('venda depois de puxado fecha', decidirPelasCompras([leadRen], [{ cpf: '55555555555', dia: iso(0), unidade: 'X', produto: 'PLUS' }]).map(d => d.acao).join(), 'FECHAR');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
