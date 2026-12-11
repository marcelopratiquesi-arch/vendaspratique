// Leitura do Histórico × Tecace (regras em conferenciaTecace.js). Só leitura; sem a tabela do Tecace, não mostra nada.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../supabaseClient.js';
import { chaveDocumento, documentoCompleto } from '../../../components/documento.js';
import { ehFaltaTabela, formasDoCpf, EVENTO_TECACE_IMPORTADO } from '../../Alunos/pagamentosTecace.js';
import { buscarPlanosDosCpfs } from '../../Lancamentos/comprasDePlanoDoAluno.js';
import { normalizeString } from '../utils.js';
import { useVersaoLigacoesTecace } from '../../CadastroGeral/tecace/useLigacoesTecace.js';
import { useMotivosTecace } from './useMotivosTecace.js';
import { lerIgnorados, lerTrocasMarcadas } from './acoesTecace.js';
import { conferirVendas, pagosSemVenda, itensPagosSemVenda, coberturaPorUnidade, aplicarAprendizado, faixaDeLeitura, diaDaVenda, tipoPagamentoPlano, diasEntre, DIAS_RENOVACAO } from './conferenciaTecace.js';

const TABELA = 'alunos_pagamentos_tecace';
const COLUNAS = 'id, cpf, nome, matricula, unidade, data, status, plano, parcela, parcelas, valor_pago, forma';
const SEM_PAGAMENTOS = [];
const doBanco = (r) => ({ ...r, valor: r.valor_pago == null ? 0 : Number(r.valor_pago) });
const emLotes = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));

const lerPagamentos = async (unidades, faixa) => {
    const todos = [];
    for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase.from(TABELA).select(COLUNAS)
            .in('unidade', unidades).gte('data', faixa.de).lte('data', faixa.ate)
            .order('data', { ascending: true }).range(de, de + 999);
        if (error) {
            if (ehFaltaTabela(error)) return [];
            throw error;
        }
        todos.push(...(data || []).map(doBanco));
        if (!data || data.length < 1000) break;
    }
    return todos;
};

// Até quanto tempo para trás o histórico é lido (para "já era aluno"; a renovação só olha 45 dias)
const DIAS_HISTORICO = 400;
const menosDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

// Todos os pagamentos anteriores de um lote de CPFs, de 1.000 em 1.000 (11/12/2026: sem isso o banco cortava em
// 1.000 linhas e aluno antigo aparecia como "venda não lançada")
const lerPagamentosAnteriores = async (lote, desde, antesDe) => {
    const todos = [];
    for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase.from(TABELA).select('id, cpf, data, status, plano, parcela, parcelas, valor_pago')
            .in('cpf', lote).gte('data', desde).lt('data', antesDe).order('id', { ascending: true }).range(de, de + 999);
        if (error) throw error;
        todos.push(...(data || []));
        if (!data || data.length < 1000) break;
    }
    return todos;
};

// Pagamentos anteriores dos CPFs (para saber se já era aluno) e a data de cadastro no Tecace
const lerHistoricoECadastro = async (cpfs, antesDe) => {
    const historico = new Map();
    const cadastro = new Map();
    const desde = menosDias(antesDe, DIAS_HISTORICO);
    for (const lote of emLotes(cpfs, 150)) {
        const [pagData, alu] = await Promise.all([
            lerPagamentosAnteriores(lote, desde, antesDe),
            supabase.from('alunos').select('cpf, data_cadastro').in('cpf', lote.flatMap(formasDoCpf)),
        ]);
        pagData.forEach(p => {
            const c = chaveDocumento(p.cpf);
            if (!historico.has(c)) historico.set(c, []);
            historico.get(c).push(p);
        });
        (alu.data || []).forEach(a => {
            const c = chaveDocumento(a.cpf);
            if (!cadastro.has(c) || a.data_cadastro) cadastro.set(c, a.data_cadastro || null);
        });
    }
    return { historico, cadastro };
};

// Primeiro dia importado de cada unidade (para avisar "histórico curto": sem o mês anterior, a renovação não é reconhecida)
const primeiraImportacao = new Map(); // guardada: muda só quando alguém importa um mês mais antigo
const lerPrimeiraImportacao = async (unidades) => {
    const r = {};
    await Promise.all(unidades.map(async u => {
        if (!primeiraImportacao.has(u)) {
            primeiraImportacao.set(u, supabase.from(TABELA).select('data').eq('unidade', u).order('data', { ascending: true }).limit(1)
                .then(({ data }) => data?.[0]?.data || null).catch(() => { primeiraImportacao.delete(u); return null; }));
        }
        const d = await primeiraImportacao.get(u);
        if (d) r[u] = d;
    }));
    return r;
};

/**
 * vendasPeriodo = vendas da tela no período (unidades da pessoa); todasVendas = as 90 dias carregadas;
 * noPeriodo(dia) = o pagamento cai no período escolhido? ativo = a pessoa tem a permissão 208.
 */
// comSemVenda = false: só as etiquetas (Fechamento → Conferência), sem a lista "pago no Tecace sem venda" (Etapa 2)
export const useConferenciaTecace = ({ vendasPeriodo, todasVendas, mapCatalogo, noPeriodo, chavePeriodo, ativo, comSemVenda = true }) => {
    const tipoDe = (v) => mapCatalogo.get(normalizeString(v.produto || ''))?.tipo || 'outro';
    // Ligação Tecace × Catálogo (Cadastros → Catálogo → Tecace): recalcula quando ela chega ou muda
    const versaoLig = useVersaoLigacoesTecace();

    // Planilha nova importada (nesta aba) ou pedido de atualizar: lê tudo de novo, inclusive o primeiro dia importado
    const [versaoImport, setVersaoImport] = useState(0);
    const atualizar = useCallback(() => { primeiraImportacao.clear(); setVersaoImport(v => v + 1); }, []);
    useEffect(() => {
        window.addEventListener(EVENTO_TECACE_IMPORTADO, atualizar);
        return () => window.removeEventListener(EVENTO_TECACE_IMPORTADO, atualizar);
    }, [atualizar]);

    const { unidades, faixa } = useMemo(() => {
        if (!ativo) return { unidades: [], faixa: null };
        const us = [...new Set(vendasPeriodo.map(v => String(v.unidade || '').trim().toUpperCase()).filter(Boolean))].sort();
        return { unidades: us, faixa: faixaDeLeitura(vendasPeriodo.map(diaDaVenda)) };
    }, [vendasPeriodo, ativo]);
    const chaveLeitura = faixa ? `${unidades.join(',')}|${faixa.de}|${faixa.ate}|${versaoImport}` : '';

    const [leitura, setLeitura] = useState({ chave: '', pagamentos: [], erro: '' });
    useEffect(() => {
        if (!chaveLeitura) return undefined;
        let vivo = true;
        // 45 dias a mais para trás: para saber se a venda confirmada "parece renovação" (o aluno já pagava antes)
        lerPagamentos(unidades, { de: menosDias(faixa.de, DIAS_RENOVACAO), ate: faixa.ate })
            .then(p => { if (vivo) setLeitura({ chave: chaveLeitura, pagamentos: p, erro: '' }); })
            .catch(e => { if (vivo) setLeitura({ chave: chaveLeitura, pagamentos: [], erro: e?.message || String(e) }); });
        return () => { vivo = false; };
        // a chave resume unidades e faixa
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chaveLeitura]);
    // Enquanto relê (ex.: entrou uma venda nova e a faixa mudou), continua mostrando a leitura anterior das MESMAS
    // unidades: a tela não pisca nem volta a "carregando" (11/12/2026, o dono esperava ~3 min depois de lançar)
    const mesmasUnidades = leitura.chave && leitura.chave.split('|')[0] === unidades.join(',');
    const pagamentos = useMemo(() => (leitura.chave === chaveLeitura || mesmasUnidades ? leitura.pagamentos : SEM_PAGAMENTOS), [leitura, chaveLeitura, mesmasUnidades]);
    const carregando = Boolean(chaveLeitura) && !leitura.chave;
    const cobertura = useMemo(() => coberturaPorUnidade(pagamentos), [pagamentos]);

    const vendasComTipo = useMemo(() => vendasPeriodo.map(v => ({ ...v, tipoCatalogo: tipoDe(v) })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [vendasPeriodo, mapCatalogo]);
    const etiquetasBase = useMemo(() => {
        if (!pagamentos.length) return {};
        return conferirVendas(vendasComTipo, pagamentos, cobertura);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pagamentos, vendasComTipo, cobertura, versaoLig]);
    // Motivo de cada ⚠️ e aviso do vendedor (11/12/2026: nunca só "não achada")
    const etiquetas = useMotivosTecace(ativo ? vendasComTipo : SEM_PAGAMENTOS, etiquetasBase);

    // "Não é venda" (4-A): pagamentos tirados das listas para sempre
    const [ignorados, setIgnorados] = useState({ versao: 0, ids: new Set() });
    const recarregarIgnorados = () => setIgnorados(i => ({ ...i, versao: i.versao + 1 }));
    useEffect(() => {
        if (!ativo || !comSemVenda) return undefined;
        let vivo = true;
        lerIgnorados().then(ids => { if (vivo) setIgnorados(i => ({ ...i, ids })); });
        return () => { vivo = false; };
    }, [ativo, comSemVenda, ignorados.versao]);

    // O que já foi marcado "É troca ou renovação": o sistema aprende com isso (só avisos)
    const [marcadas, setMarcadas] = useState([]);
    useEffect(() => {
        if (!ativo || !comSemVenda) return undefined;
        let vivo = true;
        lerTrocasMarcadas().then(l => { if (vivo) setMarcadas(l); }).catch(() => {});
        return () => { vivo = false; };
    }, [ativo, comSemVenda, ignorados.versao]);

    // Diária, reavaliação e produto pagos no Tecace sem venda (só com as vendas que a tela tem: unidades da pessoa, 90 dias)
    const itensSemVenda = useMemo(() => {
        if (!pagamentos.length || !comSemVenda) return [];
        return itensPagosSemVenda(pagamentos.filter(p => noPeriodo(p.data) && !ignorados.ids.has(Number(p.id))), todasVendas);
        // noPeriodo muda junto com chavePeriodo
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pagamentos, todasVendas, chavePeriodo, comSemVenda, versaoLig, ignorados.ids]);

    // Pagos sem venda: primeiro com as vendas que a tela já tem; os CPFs que sobram são conferidos na rede inteira
    const [semVenda, setSemVenda] = useState({ chave: '', lista: [], trocas: [], renovacoes: 0, inicioImportacao: {} });
    const chaveSemVenda = `${chaveLeitura}|${chavePeriodo}|${pagamentos.length}|${todasVendas.length}|${versaoLig}`;
    useEffect(() => {
        if (!pagamentos.length || !comSemVenda) return undefined;
        let vivo = true;
        (async () => {
            const doPeriodo = pagamentos.filter(p => noPeriodo(p.data));
            const locais = todasVendas.map(v => ({ ...v, tipoCatalogo: tipoDe(v) }));
            const primeira = pagosSemVenda(doPeriodo, locais);
            const cpfs = [...new Set(primeira.map(p => p.cpfChave).filter(documentoCompleto))];
            const rede = [];
            for (const lote of emLotes(cpfs, 200)) {
                const r = await buscarPlanosDosCpfs(lote);
                if (r.linhas) rede.push(...r.linhas);
            }
            const antesDe = faixa.de;
            const { historico, cadastro } = cpfs.length ? await lerHistoricoECadastro(cpfs, antesDe) : { historico: new Map(), cadastro: new Map() };
            // Pagamentos lidos agora também contam como histórico (contrato anterior dentro da própria faixa)
            pagamentos.forEach(p => {
                if (!tipoPagamentoPlano(p)) return;
                const c = chaveDocumento(p.cpf);
                if (!cpfs.includes(c)) return;
                if (!historico.has(c)) historico.set(c, []);
                historico.get(c).push(p);
            });
            const inicioImportacao = await lerPrimeiraImportacao(unidades);
            const todos = pagosSemVenda(primeira, [...locais, ...rede], { historico, cadastro });
            // Renovação não precisa de venda (decisão do dono 1-A): sai da lista, a tela só mostra quantas foram
            const lista = todos.filter(p => p.tipoAluno !== 'RENOVACAO').map(p => {
                const inicio = inicioImportacao[String(p.unidade || '').trim().toUpperCase()];
                return { ...p, historicoCurto: Boolean(inicio) && diasEntre(p.data, inicio) < DIAS_RENOVACAO };
            });
            const trocas = todos.filter(p => p.tipoAluno === 'RENOVACAO');
            if (vivo) setSemVenda({ chave: chaveSemVenda, lista, trocas, renovacoes: trocas.length, inicioImportacao });
        })().catch(e => { console.warn('Histórico × Tecace: não deu para conferir os pagos sem venda', e?.message || e); });
        return () => { vivo = false; };
        // a chave resume o que muda
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chaveSemVenda]);

    const resumo = useMemo(() => {
        const r = { CONFIRMADA: 0, MENSALIDADE: 0, NAO_ACHADA: 0, AGUARDANDO: 0, RENOVACAO: 0 };
        Object.values(etiquetasBase).forEach(e => { r[e.renovacao ? 'RENOVACAO' : e.estado] += 1; });
        return r;
    }, [etiquetasBase]);

    return {
        ativo: Boolean(ativo) && pagamentos.length > 0,
        carregando,
        erro: leitura.chave === chaveLeitura ? leitura.erro : '',
        etiquetas,
        resumo,
        // Recalculando (venda nova, etc.): mostra a lista anterior até a nova chegar (null só na primeira vez)
        semVenda: semVenda.chave && semVenda.chave.split('|')[0] === unidades.join(',') ? aplicarAprendizado(semVenda.lista.filter(p => !ignorados.ids.has(Number(p.id))), marcadas) : null,
        recarregarIgnorados,
        atualizar,
        renovacoes: semVenda.chave ? semVenda.trocas.filter(p => !ignorados.ids.has(Number(p.id))).length : 0,
        // Trocas de plano e renovações (informativo, sem venda): o aluno já pagava plano nos 45 dias antes
        trocas: semVenda.chave ? semVenda.trocas.filter(p => !ignorados.ids.has(Number(p.id))) : [],
        inicioImportacao: semVenda.inicioImportacao,
        itensSemVenda,
        cobertura,
    };
};
