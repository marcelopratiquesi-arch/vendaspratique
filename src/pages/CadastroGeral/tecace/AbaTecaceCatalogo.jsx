// ==========================================
// CADASTROS → CATÁLOGO GERAL → TECACE (decisões do dono 1-A, 3-A, 4-A, 5-A, 10/12/2026)
// Cada nome que já veio na planilha de Faturamento do Tecace ligado a um item do nosso catálogo, ou "Não é venda".
// Os nomes do nosso catálogo NÃO mudam (4-A): a ligação resolve. Nome novo no Tecace (ex.: plano 2028) aparece
// em "Sem ligação" com uma sugestão (5-A). Só o Admin altera; os outros só veem.
// Quem usa a ligação: etiqueta do Tecace (Histórico, ficha do aluno, Fechamento) e "pago no Tecace sem venda".
// Não mexe em vendas, comissão nem pagamentos.
// ==========================================
import React, { useEffect, useMemo, useState } from 'react';
import { Link2, Loader2, Search, Wand2, AlertTriangle, RefreshCw } from 'lucide-react';
import { supabase } from '../../../supabaseClient.js';
import { avisar } from '../../../components/avisar.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { normalizeString } from '../../AnaliseVendas/utils.js';
import { palavrasDoItem } from '../../Alunos/ficha/bateTecace.js';
import { chaveNomeTecace, sugerirItemDoCatalogo } from './ligacoesTecace.js';

const NAO_E_VENDA = '__NAO_E_VENDA__';
const ROTULO_CATEGORIA = { plano: 'Planos', produto: 'Produtos', servico: 'Serviços' };
const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
const dinheiro = (v) => (v == null ? '—' : Number(v).toLocaleString(localeAtual(), { style: 'currency', currency: 'BRL' }));

const AbaTecaceCatalogo = ({ dados, catalogoCompleto = [], ehAdmin }) => {
    const { carregando, nomes, ligacoes, faltaSql, erro, recarregar } = dados;
    const [filtro, setFiltro] = useState('TODOS'); // TODOS | SEM_LIGACAO | LIGADOS | NAO_E_VENDA
    const [busca, setBusca] = useState('');
    const [salvando, setSalvando] = useState('');
    const [email, setEmail] = useState('');
    useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data?.user?.email || '')); }, []);

    const porChave = useMemo(() => new Map(ligacoes.map(l => [chaveNomeTecace(l.nome_tecace), l])), [ligacoes]);
    const itensPorCategoria = useMemo(() => {
        const g = { plano: [], produto: [], servico: [] };
        catalogoCompleto.forEach(c => { if (g[c.tipo]) g[c.tipo].push(c); });
        Object.values(g).forEach(l => l.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')));
        return g;
    }, [catalogoCompleto]);

    // Linhas: os nomes que vieram do Tecace + ligações de nomes que ainda não apareceram nos pagamentos
    const linhas = useMemo(() => {
        const vistos = new Set();
        const l = nomes.map(n => { vistos.add(chaveNomeTecace(n.nome)); return { ...n, lig: porChave.get(chaveNomeTecace(n.nome)) || null }; });
        ligacoes.forEach(x => { if (!vistos.has(chaveNomeTecace(x.nome_tecace))) l.push({ nome: x.nome_tecace, qtd: 0, lig: x }); });
        return l.map(x => ({
            ...x,
            situacao: !x.lig ? 'SEM_LIGACAO' : x.lig.ignorar ? 'NAO_E_VENDA' : 'LIGADOS',
            sugestao: !x.lig ? sugerirItemDoCatalogo(x.nome, catalogoCompleto, palavrasDoItem) : null,
        }));
    }, [nomes, ligacoes, porChave, catalogoCompleto]);

    const resumo = useMemo(() => ({
        TODOS: linhas.length,
        SEM_LIGACAO: linhas.filter(l => l.situacao === 'SEM_LIGACAO').length,
        LIGADOS: linhas.filter(l => l.situacao === 'LIGADOS').length,
        NAO_E_VENDA: linhas.filter(l => l.situacao === 'NAO_E_VENDA').length,
    }), [linhas]);

    const visiveis = useMemo(() => {
        const termo = normalizeString(busca);
        const ordem = { SEM_LIGACAO: 0, LIGADOS: 1, NAO_E_VENDA: 2 };
        return linhas
            .filter(l => filtro === 'TODOS' || l.situacao === filtro)
            .filter(l => !termo || normalizeString(l.nome).includes(termo) || normalizeString(l.lig?.catalogo?.nome || '').includes(termo))
            .sort((a, b) => (ordem[a.situacao] - ordem[b.situacao]) || (Number(b.qtd) - Number(a.qtd)) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    }, [linhas, filtro, busca]);

    const salvar = async (linha, valor) => {
        if (!ehAdmin) return;
        const dadosLinha = valor === NAO_E_VENDA
            ? { catalogo_id: null, ignorar: true }
            : { catalogo_id: valor ? Number(valor) : null, ignorar: false };
        setSalvando(linha.nome);
        const quem = { atualizado_por: email || null, atualizado_em: new Date().toISOString() };
        let error;
        if (linha.lig?.id && !valor) {
            ({ error } = await supabase.from('tecace_catalogo').delete().eq('id', linha.lig.id));
        } else if (linha.lig?.id) {
            ({ error } = await supabase.from('tecace_catalogo').update({ ...dadosLinha, ...quem }).eq('id', linha.lig.id));
        } else if (valor) {
            ({ error } = await supabase.from('tecace_catalogo').insert([{ nome_tecace: linha.nome, ...dadosLinha, ...quem }]));
        }
        setSalvando('');
        if (error) return avisar(tx('Não deu para salvar a ligação: {message}', { message: error.message }), 'erro');
        avisar(tx('Ligação salva: {nome}.', { nome: linha.nome }), 'sucesso');
        recarregar();
    };

    const usarSugestoes = async () => {
        const comSugestao = linhas.filter(l => l.situacao === 'SEM_LIGACAO' && l.sugestao);
        if (!comSugestao.length) return;
        if (!window.confirm(tx('Ligar {qtd} nomes do Tecace ao item sugerido (pela palavra em comum)? Confira a lista depois. Vendas e comissões não mudam.', { qtd: comSugestao.length }))) return;
        setSalvando('*');
        const { error } = await supabase.from('tecace_catalogo').insert(comSugestao.map(l => ({ nome_tecace: l.nome, catalogo_id: l.sugestao.id, ignorar: false, atualizado_por: email || null })));
        setSalvando('');
        if (error) return avisar(tx('Não deu para salvar a ligação: {message}', { message: error.message }), 'erro');
        avisar(tx('{qtd} ligações salvas.', { qtd: comSugestao.length }), 'sucesso');
        recarregar();
    };

    if (faltaSql) {
        return (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-[12px] font-bold text-amber-800 flex items-start gap-2 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1">{tx('Falta rodar no Supabase o SQL da pasta sql/2026-12-10-tecace-catalogo (passo 1). Até lá, o Tecace continua comparando os itens pela palavra em comum.')}</span>
                <button type="button" onClick={() => recarregar()} className="shrink-0 h-9 px-3 rounded-xl bg-amber-600 text-white text-[10px] font-black uppercase tracking-widest hover:bg-amber-700">{tx('Verificar de novo')}</button>
            </div>
        );
    }

    const chip = (id, rotulo, cor) => (
        <button key={id} type="button" onClick={() => setFiltro(id)} aria-pressed={filtro === id}
            className={`h-10 md:h-8 px-2.5 rounded-lg text-[11px] font-black uppercase tracking-wide inline-flex items-center gap-1.5 ${filtro === id ? `${cor} text-white` : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
            {tx(rotulo)} <span className="text-[13px]">{resumo[id]}</span>
        </button>
    );

    return (
        <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center gap-2 dark:bg-slate-900 dark:border-slate-800">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                {chip('TODOS', 'Todos', 'bg-blue-600')}
                {chip('SEM_LIGACAO', 'Sem ligação', 'bg-rose-600')}
                {chip('LIGADOS', 'Ligados', 'bg-emerald-600')}
                {chip('NAO_E_VENDA', 'Não é venda', 'bg-slate-600')}
                <div className="flex-1" />
                {ehAdmin && resumo.SEM_LIGACAO > 0 && linhas.some(l => l.situacao === 'SEM_LIGACAO' && l.sugestao) && (
                    <button type="button" onClick={usarSugestoes} disabled={Boolean(salvando)}
                        className="h-10 md:h-8 px-3 rounded-lg bg-blue-600 text-white text-[11px] font-black uppercase tracking-wide inline-flex items-center gap-1.5 disabled:opacity-50">
                        <Wand2 className="w-3.5 h-3.5" />{tx('Usar as sugestões')}
                    </button>
                )}
                <button type="button" onClick={recarregar} title={tx('Atualizar')} className="h-10 md:h-8 w-10 md:w-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-slate-500 dark:border-slate-700">
                    <RefreshCw className={`w-3.5 h-3.5 ${carregando ? 'animate-spin' : ''}`} />
                </button>
            </div>

            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tx('Cada nome que vem na planilha de Faturamento do Tecace fica ligado a um item do nosso catálogo (ou "Não é venda"). Com isso o Histórico, a ficha do aluno e o Fechamento sabem que, por exemplo, "PLUS SLIM" do Tecace é o nosso PLUS. Os nomes do catálogo não mudam. Vendas e comissões não mudam.')}
                {!ehAdmin && ` ${tx('Só o Admin altera.')}`}
            </p>
            {resumo.SEM_LIGACAO > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 flex items-center gap-2 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {tx(resumo.SEM_LIGACAO === 1 ? '1 nome do Tecace sem ligação: escolha o item do sistema ou "Não é venda".' : '{qtd} nomes do Tecace sem ligação: escolha o item do sistema ou "Não é venda".', { qtd: resumo.SEM_LIGACAO })}
                </div>
            )}
            {erro && <p className="text-[11px] font-bold text-rose-600">{erro}</p>}

            <label className="h-10 px-3 bg-white border border-slate-200 rounded-xl flex items-center gap-2 focus-within:ring-2 focus-within:ring-blue-500 dark:bg-slate-900 dark:border-slate-800 max-w-md">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder={tx('Buscar nome do Tecace ou item do sistema')} className="flex-1 bg-transparent outline-none text-sm font-bold text-slate-700 dark:text-slate-200" />
            </label>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto tabela-arrasta dark:bg-slate-900 dark:border-slate-800">
                {carregando && !linhas.length ? (
                    <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-blue-500" /></div>
                ) : (
                    <table className="w-full text-left text-[12px]">
                        <thead className="bg-slate-50 dark:bg-slate-800/60">
                            <tr className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                                <th className="px-4 py-2.5">{tx('Nome no Tecace')}</th>
                                <th className="px-4 py-2.5 text-right">{tx('Pagamentos')}</th>
                                <th className="px-4 py-2.5 text-right">{tx('Valor médio')}</th>
                                <th className="px-4 py-2.5">{tx('Último')}</th>
                                <th className="px-4 py-2.5 min-w-[260px]">{tx('Item no sistema')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {visiveis.map(l => {
                                const valorAtual = l.lig ? (l.lig.ignorar ? NAO_E_VENDA : String(l.lig.catalogo_id || '')) : '';
                                return (
                                    <tr key={l.nome} className={l.situacao === 'SEM_LIGACAO' ? 'bg-rose-50/40 dark:bg-rose-500/5' : ''}>
                                        <td className="px-4 py-2 font-black uppercase text-slate-800 dark:text-white">
                                            {l.nome}
                                            {Number(l.max_parcelas) > 1 && <span className="block text-[10px] font-bold normal-case text-slate-400">{tx('até {n} parcelas', { n: l.max_parcelas })}</span>}
                                        </td>
                                        <td className="px-4 py-2 text-right font-bold text-slate-600 dark:text-slate-300">{l.qtd || 0}</td>
                                        <td className="px-4 py-2 text-right font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">{dinheiro(l.valor_medio)}</td>
                                        <td className="px-4 py-2 text-[11px] font-bold text-slate-500 whitespace-nowrap dark:text-slate-400">{dataBR(l.ultima)}</td>
                                        <td className="px-4 py-2">
                                            {ehAdmin ? (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <select value={valorAtual} disabled={Boolean(salvando)} onChange={e => salvar(l, e.target.value)}
                                                        className={`h-9 rounded-lg border px-2 text-[12px] font-bold max-w-[280px] ${l.situacao === 'SEM_LIGACAO' ? 'border-rose-300 text-rose-700 dark:text-rose-300' : 'border-slate-200 text-slate-700 dark:text-slate-200'} bg-white dark:bg-slate-900 dark:border-slate-700`}>
                                                        <option value="">{tx('— sem ligação —')}</option>
                                                        <option value={NAO_E_VENDA}>{tx('Não é venda')}</option>
                                                        {Object.entries(itensPorCategoria).map(([tipo, itens]) => (
                                                            <optgroup key={tipo} label={tx(ROTULO_CATEGORIA[tipo])}>
                                                                {itens.filter(c => c.ativo !== false || String(c.id) === valorAtual).map(c => (
                                                                    <option key={c.id} value={String(c.id)}>{c.nome}{c.ativo === false ? ` (${tx('desativado')})` : ''}</option>
                                                                ))}
                                                            </optgroup>
                                                        ))}
                                                    </select>
                                                    {salvando === l.nome && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
                                                    {l.sugestao && (
                                                        <button type="button" onClick={() => salvar(l, String(l.sugestao.id))} disabled={Boolean(salvando)}
                                                            className="text-[11px] font-black text-blue-600 hover:underline dark:text-blue-400">
                                                            {tx('Sugestão: {item}', { item: l.sugestao.nome })}
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className={`font-bold ${l.situacao === 'SEM_LIGACAO' ? 'text-rose-600' : l.situacao === 'NAO_E_VENDA' ? 'text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                                                    {l.situacao === 'SEM_LIGACAO' ? tx('sem ligação') : l.situacao === 'NAO_E_VENDA' ? tx('Não é venda') : (l.lig?.catalogo?.nome || '—')}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                            {!visiveis.length && (
                                <tr><td colSpan={5} className="py-10 text-center text-[11px] font-black uppercase tracking-widest text-slate-400">{tx('Nenhum nome nesta lista.')}</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default AbaTecaceCatalogo;
