// Janela "Conferência com o Tecace" do Histórico (10/12/2026): pagos no Tecace sem venda lançada e vendas não achadas.
// Só consulta (regras em conferenciaTecace.js). Nunca lança nem apaga venda.
import React, { useMemo, useState } from 'react';
import { ShieldCheck, Loader2, Copy, RefreshCw, AlertTriangle } from 'lucide-react';
import Janela from '../../../components/celular/Janela.jsx';
import CopyButton from '../CopyButton.jsx';
import { formatarCPF, copiarTextoSeguro } from '../../Alunos/utils.js';
import { avisar } from '../../../components/avisar.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { DIAS_JANELA_TECACE, DIAS_ALUNO_NOVO, DIAS_RENOVACAO, diaDaVenda } from './conferenciaTecace.js';

const somarDiasIso = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
const dinheiro = (v) => Number(v || 0).toLocaleString(localeAtual(), { style: 'currency', currency: 'BRL' });

const GRUPOS = [
    { id: 'NOVO', rotulo: 'Aluno novo: venda não lançada?', cor: 'text-rose-600 dark:text-rose-400', explica: 'Cadastro no Tecace até {dias} dias antes do pagamento. É o caso mais provável de venda esquecida (comissão que ninguém recebeu).' },
    { id: 'SEM_CADASTRO', rotulo: 'Sem cadastro no sistema', cor: 'text-amber-700 dark:text-amber-400', explica: 'O CPF não está no nosso cadastro de alunos: importe a planilha de alunos ou confira o CPF.' },
    { id: 'JA_ERA', rotulo: 'Voltou ou trocou de plano: confira se teve venda', cor: 'text-slate-600 dark:text-slate-300', explica: 'Cadastro antigo ou já pagou outro contrato antes, mas não é renovação (o contrato anterior não terminou logo antes, ou passou de Nutri para plano). Quem volta depois de parar é venda nova.' },
];

// Diária, reavaliação e produto pagos no Tecace sem venda (10/12/2026)
const GRUPOS_ITEM = [
    { id: 'DIARIA', rotulo: 'Diárias sem venda', cor: 'text-rose-600 dark:text-rose-400', explica: 'Diária paga no Tecace sem a venda de DIÁRIA lançada no sistema (mesmo CPF, até 1 dia). Diária de R$ 0,00 não entra.' },
    { id: 'REAVALIACAO', rotulo: 'Reavaliações sem venda', cor: 'text-rose-600 dark:text-rose-400', explica: 'SUPER BIO paga no Tecace sem a venda de REAVALIAÇÃO lançada no sistema (mesmo CPF, até 1 dia).' },
    { id: 'PRODUTO', rotulo: 'Produtos sem venda', cor: 'text-amber-700 dark:text-amber-400', explica: 'Produto pago no Tecace sem o mesmo produto lançado no sistema (mesmo CPF, até 1 dia). Pode ter sido lançado em outro CPF ou não lançado.' },
    { id: 'SEM_LIGACAO', rotulo: 'Nome do Tecace sem ligação no catálogo', cor: 'text-slate-600 dark:text-slate-300', explica: 'O Admin liga este nome a um item do catálogo (ou marca "Não é venda") em Cadastros → Catálogo Geral → Tecace.' },
];

const JanelaConferenciaTecace = ({ tecace, vendas = [], onFechar, onAbrirAluno }) => {
    const [aba, setAba] = useState('SEM_VENDA');
    const semVenda = tecace.semVenda || [];
    const vendasComAviso = useMemo(() => vendas
        .filter(v => ['NAO_ACHADA', 'MENSALIDADE'].includes(tecace.etiquetas[v.id]?.estado))
        .map(v => ({ ...v, info: tecace.etiquetas[v.id] }))
        .sort((a, b) => diaDaVenda(b).localeCompare(diaDaVenda(a))), [vendas, tecace.etiquetas]);

    const itensSemVenda = tecace.itensSemVenda || [];
    const copiarLista = async () => {
        const linhas = aba === 'ITENS'
            ? itensSemVenda.map(p => [dataBR(p.data), p.nome, formatarCPF(p.cpf), p.plano, p.itemNosso || '', dinheiro(p.valor), tx(GRUPOS_ITEM.find(g => g.id === p.grupoItem)?.rotulo || '')])
            : aba === 'SEM_VENDA'
            ? semVenda.map(p => [dataBR(p.data), p.nome, formatarCPF(p.cpf), p.matricula || '', p.plano, `${p.parcela || 1}/${p.parcelas || 1}`, dinheiro(p.valor), tx(GRUPOS.find(g => g.id === p.tipoAluno)?.rotulo || '')])
            : vendasComAviso.map(v => [dataBR(diaDaVenda(v)), v.nome_aluno || v.nome || '', formatarCPF(v.cpf), v.produto, v.vendedor || '', v.info.estado === 'MENSALIDADE' ? tx('só mensalidade') : tx('não achada')]);
        if (await copiarTextoSeguro(linhas.map(l => l.join('\t')).join('\n'))) avisar(tx('Lista copiada: {qtd} linhas.', { qtd: linhas.length }), 'sucesso');
    };

    const abas = [
        { id: 'SEM_VENDA', rotulo: tx('Pago no Tecace sem venda'), qtd: semVenda.length },
        { id: 'ITENS', rotulo: tx('Diária, reavaliação e produtos sem venda'), qtd: itensSemVenda.length },
        { id: 'NAO_ACHADAS', rotulo: tx('Vendas não achadas no Tecace'), qtd: vendasComAviso.length },
    ];
    const lista = aba === 'SEM_VENDA' ? semVenda : aba === 'ITENS' ? itensSemVenda : vendasComAviso;

    return (
        <Janela titulo={tx('Conferência com o Tecace')} subtitulo={tx('Período e unidade do Histórico')} icone={ShieldCheck} onFechar={onFechar} largura={980}
            rodape={(
                <div className="flex justify-between gap-2 w-full">
                    <button type="button" onClick={copiarLista} disabled={!lista.length} className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-[11px] font-black uppercase tracking-widest flex items-center gap-2 disabled:opacity-40 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200">
                        <Copy className="w-4 h-4" />{tx('Copiar lista')}
                    </button>
                    <button type="button" onClick={onFechar} className="h-10 px-5 rounded-xl bg-slate-800 text-white text-[11px] font-black uppercase tracking-widest">{tx('Fechar')}</button>
                </div>
            )}>
            <p className="mb-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tx('Cruza as vendas de plano lançadas com os pagamentos importados da planilha de Faturamento do Tecace (Alunos → Smart Paste), pelo CPF, até {dias} dias antes ou depois. Renovação (última parcela do contrato anterior até {renova} dias antes) não precisa de venda e não aparece. Só avisa: nada é lançado, alterado ou apagado, e a comissão não muda.', { dias: DIAS_JANELA_TECACE, renova: DIAS_RENOVACAO })}
            </p>
            <div className="flex flex-wrap gap-1.5 mb-3">
                {abas.map(a => (
                    <button key={a.id} type="button" onClick={() => setAba(a.id)}
                        className={`h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-widest border ${aba === a.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'}`}>
                        {a.rotulo} · {a.qtd}
                    </button>
                ))}
            </div>

            {aba === 'SEM_VENDA' && tecace.semVenda !== null && (() => {
                const curtas = Object.entries(tecace.inicioImportacao || {})
                    .filter(([u]) => semVenda.some(p => p.historicoCurto && String(p.unidade || '').trim().toUpperCase() === u));
                if (!curtas.length) return null;
                return (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{curtas.map(([u, inicio]) => tx('Histórico curto em {unidade}: a planilha começa em {inicio}. Até {ate} uma renovação pode aparecer aqui como sem venda. Importe também a planilha do mês anterior.', { unidade: u, inicio: dataBR(inicio), ate: dataBR(somarDiasIso(inicio, DIAS_RENOVACAO - 1)) })).join(' ')}</span>
                    </div>
                );
            })()}

            {aba === 'SEM_VENDA' && tecace.semVenda === null ? (
                <div className="py-12 flex flex-col items-center gap-2 text-[11px] font-bold text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-500" />{tx('Conferindo as vendas na rede inteira...')}
                </div>
            ) : lista.length === 0 ? (
                <p className="py-10 text-center text-[11px] font-black uppercase tracking-widest text-slate-400">{tx('Ninguém nesta lista.')}</p>
            ) : aba === 'ITENS' ? (
                <div className="space-y-4">
                    {GRUPOS_ITEM.map(g => {
                        const doGrupo = itensSemVenda.filter(p => p.grupoItem === g.id);
                        if (!doGrupo.length) return null;
                        return (
                            <div key={g.id}>
                                <p className={`text-[11px] font-black uppercase tracking-widest ${g.cor}`}>{tx(g.rotulo)} · {doGrupo.length}</p>
                                <p className="mb-1.5 text-[10px] font-medium text-slate-400">{tx(g.explica)}</p>
                                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                    <table className="w-full text-left text-[11px]">
                                        <thead className="bg-slate-50 dark:bg-slate-800/60">
                                            <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                                <th className="px-3 py-2">{tx('Pago em')}</th>
                                                <th className="px-3 py-2">{tx('Aluno')}</th>
                                                <th className="px-3 py-2">{tx('Item (Tecace)')}</th>
                                                <th className="px-3 py-2">{tx('Item no sistema')}</th>
                                                <th className="px-3 py-2 text-right">{tx('Valor pago')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {doGrupo.map((p, i) => (
                                                <tr key={`${p.cpfChave}-${p.data}-${p.plano}-${i}`} className="align-top">
                                                    <td className="px-3 py-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dataBR(p.data)}</td>
                                                    <td className="px-3 py-2">
                                                        <p className="flex items-center gap-1 font-black uppercase text-slate-800 dark:text-white">
                                                            {onAbrirAluno && p.cpf
                                                                ? <button type="button" className="uppercase hover:text-blue-600 hover:underline text-left" onClick={() => onAbrirAluno({ cpf: p.cpf, nome: p.nome })}>{p.nome || '—'}</button>
                                                                : (p.nome || '—')}
                                                            {p.nome && <CopyButton textToCopy={p.nome} />}
                                                        </p>
                                                        <p className="flex items-center gap-1 font-mono text-[10px] font-bold text-slate-400">
                                                            {formatarCPF(p.cpf)}<CopyButton textToCopy={formatarCPF(p.cpf)} />{p.matricula ? ` · ${tx('Mat.')} ${p.matricula}` : ''}
                                                        </p>
                                                    </td>
                                                    <td className="px-3 py-2 font-black uppercase text-slate-700 dark:text-slate-200">
                                                        {p.plano}
                                                        {p.forma && <span className="block text-[10px] font-bold normal-case text-slate-400">{p.forma}</span>}
                                                    </td>
                                                    <td className="px-3 py-2 font-bold uppercase text-slate-600 dark:text-slate-300">{p.itemNosso || '—'}</td>
                                                    <td className="px-3 py-2 text-right font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dinheiro(p.valor)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : aba === 'SEM_VENDA' ? (
                <div className="space-y-4">
                    {GRUPOS.map(g => {
                        const doGrupo = semVenda.filter(p => p.tipoAluno === g.id);
                        if (!doGrupo.length) return null;
                        return (
                            <div key={g.id}>
                                <p className={`text-[11px] font-black uppercase tracking-widest ${g.cor}`}>{tx(g.rotulo)} · {doGrupo.length}</p>
                                <p className="mb-1.5 text-[10px] font-medium text-slate-400">{tx(g.explica, { dias: DIAS_ALUNO_NOVO })}</p>
                                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                    <table className="w-full text-left text-[11px]">
                                        <thead className="bg-slate-50 dark:bg-slate-800/60">
                                            <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                                <th className="px-3 py-2">{tx('Pago em')}</th>
                                                <th className="px-3 py-2">{tx('Aluno')}</th>
                                                <th className="px-3 py-2">{tx('Plano (Tecace)')}</th>
                                                <th className="px-3 py-2 text-right">{tx('Valor pago')}</th>
                                                <th className="px-3 py-2">{tx('Cadastro')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {doGrupo.map((p, i) => (
                                                <tr key={`${p.cpfChave}-${p.data}-${p.plano}-${i}`} className="align-top">
                                                    <td className="px-3 py-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dataBR(p.data)}</td>
                                                    <td className="px-3 py-2">
                                                        <p className="flex items-center gap-1 font-black uppercase text-slate-800 dark:text-white">
                                                            {onAbrirAluno && p.cpf
                                                                ? <button type="button" className="uppercase hover:text-blue-600 hover:underline text-left" onClick={() => onAbrirAluno({ cpf: p.cpf, nome: p.nome })}>{p.nome || '—'}</button>
                                                                : (p.nome || '—')}
                                                            {p.nome && <CopyButton textToCopy={p.nome} />}
                                                        </p>
                                                        <p className="flex items-center gap-1 font-mono text-[10px] font-bold text-slate-400">
                                                            {formatarCPF(p.cpf)}<CopyButton textToCopy={formatarCPF(p.cpf)} />{p.matricula ? ` · ${tx('Mat.')} ${p.matricula}` : ''}
                                                        </p>
                                                    </td>
                                                    <td className="px-3 py-2 font-black uppercase text-slate-700 dark:text-slate-200">
                                                        {p.plano}
                                                        <span className="block text-[10px] font-bold normal-case text-slate-400">{tx('parcela {p} de {n}', { p: p.parcela || 1, n: p.parcelas || 1 })}{p.forma ? ` · ${p.forma}` : ''}</span>
                                                        {p.historicoCurto && <span className="block text-[10px] font-bold normal-case text-amber-700 dark:text-amber-400">{tx('histórico curto: pode ser renovação')}</span>}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dinheiro(p.valor)}</td>
                                                    <td className="px-3 py-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">{p.dataCadastro ? dataBR(p.dataCadastro) : '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 dark:bg-slate-800/60">
                            <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                <th className="px-3 py-2">{tx('Venda em')}</th>
                                <th className="px-3 py-2">{tx('Aluno')}</th>
                                <th className="px-3 py-2">{tx('Item')}</th>
                                <th className="px-3 py-2">{tx('Vendedor')}</th>
                                <th className="px-3 py-2">{tx('No Tecace')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {vendasComAviso.map(v => (
                                <tr key={v.id} className="align-top">
                                    <td className="px-3 py-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dataBR(diaDaVenda(v))}</td>
                                    <td className="px-3 py-2">
                                        <p className="flex items-center gap-1 font-black uppercase text-slate-800 dark:text-white">{v.nome_aluno || v.nome || '—'}</p>
                                        <p className="flex items-center gap-1 font-mono text-[10px] font-bold text-slate-400">{formatarCPF(v.cpf)}<CopyButton textToCopy={formatarCPF(v.cpf)} /></p>
                                    </td>
                                    <td className="px-3 py-2 font-black uppercase text-slate-700 dark:text-slate-200">{v.produto}</td>
                                    <td className="px-3 py-2 font-bold uppercase text-slate-600 dark:text-slate-300">{v.vendedor || '—'}</td>
                                    <td className={`px-3 py-2 font-black ${v.info.estado === 'MENSALIDADE' ? 'text-amber-700 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                        {v.info.estado === 'MENSALIDADE'
                                            ? tx('só mensalidade (parcela {p} de {n}, {dia})', { p: v.info.pagamento.parcela || 1, n: v.info.pagamento.parcelas || 1, dia: dataBR(v.info.pagamento.data) })
                                            : tx('não achada')}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {aba === 'SEM_VENDA' && tecace.semVenda !== null && tecace.renovacoes > 0 && (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <RefreshCw className="w-3.5 h-3.5" />
                    {tx(tecace.renovacoes === 1 ? '1 renovação não aparece (não precisa de venda).' : '{qtd} renovações não aparecem (não precisam de venda).', { qtd: tecace.renovacoes })}
                </p>
            )}
        </Janela>
    );
};

export default JanelaConferenciaTecace;
