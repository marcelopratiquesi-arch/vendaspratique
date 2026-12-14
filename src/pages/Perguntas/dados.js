import { supabase } from '../../supabaseClient.js';
import { prepararCatalogo, prepararPessoas } from './motor/entender.js';
import { normalizarNome } from './motor/texto.js';
import { iso, somarDias } from './motor/periodos.js';
import { carregarDadosPendencias } from '../Pendencias/pendencias.js';
import { lerImportacoes } from '../Pendencias/importacaoTecace.js';
import { ACOES_DE_CONTATO } from '../CadastroGeral/panorama/contasPanorama.js';

// ==========================================
// ABA PERGUNTAS — leitura dos dados no navegador (SÓ LÊ)
// Usa o que o App já carregou (vendas dos últimos 90 dias) e, para o que é mais antigo, busca no banco só o período
// pedido, de 1.000 em 1.000. Tudo com o login da própria pessoa: o banco devolve só as unidades dela.
// Se uma leitura falhar, dá erro (quem responde avisa): nunca segue com um pedaço como se fosse tudo.
// ==========================================
const POR_PAGINA = 1000;
const DIAS_NO_APP = 88; // o App guarda 90; 2 de folga
const VALE_POR = 60 * 1000;

const paginado = async (montar) => {
    const todas = [];
    for (let de = 0; ; de += POR_PAGINA) {
        const { data, error } = await montar().range(de, de + POR_PAGINA - 1);
        if (error) throw error;
        todas.push(...(data || []));
        if (!data || data.length < POR_PAGINA) return todas;
    }
};

const guardado = new Map();
const comMemoria = (chave, ler) => {
    const antes = guardado.get(chave);
    if (antes && Date.now() - antes.quando < VALE_POR) return antes.promessa;
    guardado.forEach((g, c) => { if (Date.now() - g.quando >= VALE_POR) guardado.delete(c); });
    const promessa = ler();
    guardado.set(chave, { quando: Date.now(), promessa });
    promessa.catch(() => guardado.delete(chave)); // falhou: tenta de novo na próxima
    return promessa;
};

const CAMPOS_MOVIMENTO = 'unidade, data, faturamento, cancelamentos, ativos, nutri_tecace';

/**
 * dono = e-mail do login (a memória nunca passa de um login para outro)
 * vendasAppProntas = true quando a lista do App já é da unidade que está no topo agora
 */
export const montarContexto = ({ dono, papel, nomeUsuario, pode, unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo, equipe, planos, produtos, servicos, vendasApp, vendasAppProntas }) => {
    const unidades = unidadeTopo ? [unidadeTopo] : unidadesPermitidas;
    const escopo = `${dono}|${unidades.join(',')}`;
    const soDaqui = (q) => q.in('unidade', unidades);

    const doBanco = (inicio, fim, quais = unidades) => comMemoria(`v|${dono}|${quais.join(',')}|${inicio}|${fim}`, () => paginado(() =>
        supabase.from('vendas').select('*').in('unidade', quais).gte('data', inicio).lte('data', fim).order('id', { ascending: true })));

    // Quem vendeu e não está na Equipe (ex.: COMPRA NO SITE) também pode ser perguntado
    const daEquipe = new Set(equipe.map(c => normalizarNome(c.nome)));
    const extras = new Map();
    (vendasApp || []).forEach(v => { const n = normalizarNome(v.vendedor); if (n && !daEquipe.has(n) && !extras.has(n)) extras.set(n, { nome: String(v.vendedor).trim(), foraDaEquipe: true }); });

    return {
        get agora() { return new Date(); }, // a janela pode ficar aberta na virada do dia
        papel, nomeUsuario, pode, ehLoginDaUnidade: papel === 'RECEPCAO',
        verComissao: pode('004') && pode('402'), // decisão do dono 1-A: comissão só para quem vê a aba Comissões
        unidadesTodas, unidadesPermitidas, unidadesDesativadas, unidadeTopo: unidadeTopo || null,
        equipe, pessoas: prepararPessoas([...equipe, ...extras.values()]),
        catalogo: prepararCatalogo({ planos, produtos, servicos }), planos, produtos, servicos,
        ler: {
            vendas: async ({ inicio, fim, unidades: pedidas = unidades }) => {
                // Pergunta da rede toda com o topo numa unidade só: a lista do App não serve, lê no banco
                if (pedidas.some(u => !unidades.includes(u))) return doBanco(inicio, fim, pedidas);
                if (!vendasAppProntas) return doBanco(inicio, fim);
                const corte = somarDias(iso(new Date()), -DIAS_NO_APP);
                const doApp = vendasApp.filter(v => v.data >= inicio && v.data <= fim);
                if (inicio >= corte) return doApp;
                // Parte antiga do banco + parte recente do App, sem repetir a mesma venda
                const antigas = await doBanco(inicio, fim < corte ? fim : corte);
                const juntas = new Map(antigas.map(v => [v.id, v]));
                doApp.forEach(v => juntas.set(v.id, v));
                return [...juntas.values()];
            },
            // Desde o dia 1º do mês anterior: o número do dia é a diferença entre os acumulados
            movimento: ({ inicio, fim }) => {
                const [a, m] = inicio.split('-').map(Number);
                const desde = iso(new Date(a, m - 2, 1));
                return comMemoria(`m|${escopo}|${desde}|${fim}`, () => paginado(() =>
                    soDaqui(supabase.from('movimento_diario').select(CAMPOS_MOVIMENTO)).gte('data', desde).lte('data', fim).order('data', { ascending: true }).order('unidade')));
            },
            metas: ({ ano, mes }) => comMemoria(`t|${escopo}|${ano}|${mes}`, () => paginado(() =>
                soDaqui(supabase.from('metas_unidades').select('*')).eq('ano', String(ano)).eq('mes', String(mes).padStart(2, '0')).order('unidade'))),
            // A mesma leitura da aba Pendências (o que não der para ler volta vazio e a resposta avisa)
            pendencias: () => comMemoria(`p|${escopo}`, async () => {
                const [dados, importacao] = await Promise.all([carregarDadosPendencias(new Date()), lerImportacoes(unidadesPermitidas).catch(() => null)]);
                return { ...dados, importacao };
            }),
            pagamentos: ({ mes }) => comMemoria(`g|${dono}|${mes}`, async () => {
                const { data, error } = await supabase.from('comissoes_pagamentos').select('*').eq('mes', mes).order('aprovado_em', { ascending: false }).limit(2000);
                if (error) throw error;
                return data || [];
            }),
            // Histórico e contatos do CRM no período (o banco só devolve o que a pessoa pode ver)
            crm: ({ inicio, fim }) => comMemoria(`c|${dono}|${inicio}|${fim}`, async () => {
                const de = new Date(`${inicio}T00:00:00`).toISOString();
                const ate = new Date(`${somarDias(fim, 1)}T00:00:00`).toISOString();
                const [historico, feitos] = await Promise.all([
                    paginado(() => supabase.from('historico_leads').select('id, lead_id, consultor, tipo_acao, observacao, data_registro')
                        .in('tipo_acao', ACOES_DE_CONTATO).gte('data_registro', de).lt('data_registro', ate).order('data_registro', { ascending: true }).order('id')),
                    paginado(() => supabase.from('crm_contatos_feitos').select('id, unidade, criado_em, consultor, tipo, canal, lead_id, aluno_id')
                        .gte('criado_em', de).lt('criado_em', ate).order('criado_em', { ascending: true }).order('id')),
                ]);
                return { historico, feitos };
            }),
            semPersonal: () => comMemoria(`s|${escopo}`, async () => {
                const { data, error } = await supabase.from('unidades_sem_personal').select('unidade, sem_personal');
                if (error) throw error;
                return data || [];
            }),
        },
    };
};
