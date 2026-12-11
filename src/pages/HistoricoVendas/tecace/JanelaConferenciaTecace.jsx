// Janela "Conferência com o Tecace" do Histórico (10/12/2026): pagos no Tecace sem venda lançada e vendas não achadas.
// Desde 11/12/2026 (decisões do dono 1-A a 6-A) cada linha diz o MOTIVO e tem o botão para resolver: corrigir a data,
// trocar o item/aluno, lançar a venda (só escolhe o vendedor) ou "Não é venda". Sempre pergunta antes. Nunca apaga venda.
import React, { useMemo, useState } from 'react';
import { ShieldCheck, Loader2, Copy, RefreshCw, AlertTriangle, CalendarCheck, UserX, Repeat, ArrowRight } from 'lucide-react';
import Janela from '../../../components/celular/Janela.jsx';
import CopyButton from '../CopyButton.jsx';
import { formatarCPF, copiarTextoSeguro } from '../../Alunos/utils.js';
import { avisar } from '../../../components/avisar.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { DIAS_JANELA_TECACE, DIAS_ALUNO_NOVO, DIAS_RENOVACAO, diaDaVenda } from './conferenciaTecace.js';
import { motivoDoPagoSemVenda } from './motivosTecace.js';
import EtiquetaTecace from './EtiquetaTecace.jsx';
import { textoDoMotivo } from './textosMotivoTecace.js';
import LancarVendaTecace from './LancarVendaTecace.jsx';
import { useAcoesTecace } from './contextoTecace.js';
import { marcarNaoEVenda, MOTIVO_TROCA_MANUAL } from './acoesTecace.js';

const somarDiasIso = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
const dinheiro = (v) => Number(v || 0).toLocaleString(localeAtual(), { style: 'currency', currency: 'BRL' });

const GRUPOS = [
    { id: 'NOVO', rotulo: 'Aluno novo: venda não lançada?', cor: 'text-rose-600 dark:text-rose-400', explica: 'Cadastro no Tecace até {dias} dias antes do pagamento. É o caso mais provável de venda esquecida (comissão que ninguém recebeu).' },
    { id: 'SEM_CADASTRO', rotulo: 'Sem cadastro no sistema', cor: 'text-amber-700 dark:text-amber-400', explica: 'O CPF não está no nosso cadastro de alunos: importe a planilha de alunos ou confira o CPF.' },
    { id: 'JA_ERA', rotulo: 'Voltou depois de parar: confira se teve venda', cor: 'text-slate-600 dark:text-slate-300', explica: 'Já foi aluno, mas ficou mais de 45 dias sem pagar plano (ou passou de Nutri para plano). Quem volta depois de parar é venda nova.' },
];

// Diária, reavaliação e produto pagos no Tecace sem venda (10/12/2026)
const GRUPOS_ITEM = [
    { id: 'DIARIA', rotulo: 'Diárias sem venda', cor: 'text-rose-600 dark:text-rose-400', explica: 'Diária paga no Tecace sem a venda de DIÁRIA lançada no sistema (mesmo CPF, até 1 dia). Diária de R$ 0,00 não entra.' },
    { id: 'REAVALIACAO', rotulo: 'Reavaliações sem venda', cor: 'text-rose-600 dark:text-rose-400', explica: 'SUPER BIO paga no Tecace sem a venda de REAVALIAÇÃO lançada no sistema (mesmo CPF, até 1 dia).' },
    { id: 'PRODUTO', rotulo: 'Produtos sem venda', cor: 'text-amber-700 dark:text-amber-400', explica: 'Produto pago no Tecace sem o mesmo produto lançado no sistema (mesmo CPF, até 1 dia). Pode ter sido lançado em outro CPF ou não lançado.' },
    { id: 'SEM_LIGACAO', rotulo: 'Nome do Tecace sem ligação no catálogo', cor: 'text-slate-600 dark:text-slate-300', explica: 'O Admin liga este nome a um item do catálogo (ou marca "Não é venda") em Cadastros → Catálogo Geral → Tecace.' },
];

// O que fazer com um pagamento sem venda: corrigir a venda que já existe (outro dia / outro CPF) ou lançar
const AcaoPagoSemVenda = ({ pagamento, todasVendas, nomeUsuario, onAbrirAluno, comSite = false, onFeito }) => {
    const acoes = useAcoesTecace();
    const motivo = useMemo(() => motivoDoPagoSemVenda(pagamento, todasVendas), [pagamento, todasVendas]);
    if (!acoes) return null;
    const botao = 'inline-flex items-center gap-1 h-8 max-md:h-10 px-2 rounded-lg border border-blue-200 bg-blue-50 text-[10px] font-black uppercase tracking-widest text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300';
    if (motivo?.tipo === 'VENDA_OUTRO_DIA') {
        const v = motivo.venda;
        return (
            <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300">{tx('Já tem a venda de {produto} deste aluno, lançada em {dia}: a data está diferente do pagamento.', { produto: v.produto, dia: dataBR(diaDaVenda(v)) })}</p>
                {acoes.podeEditar(v) && <button type="button" className={botao} onClick={() => acoes.corrigirData(v, String(pagamento.data).slice(0, 10))}><CalendarCheck className="w-3 h-3" />{tx('Corrigir a data para {dia}', { dia: dataBR(pagamento.data).slice(0, 5) })}</button>}
            </div>
        );
    }
    if (motivo?.tipo === 'VENDA_OUTRO_CPF') {
        const v = motivo.venda;
        return (
            <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300">{tx('A venda de {produto} em {dia} está no CPF {cpf}, de outro cadastro com o mesmo nome.', { produto: v.produto, dia: dataBR(diaDaVenda(v)), cpf: formatarCPF(v.cpf) })}</p>
                {acoes.podeEditar(v) && <button type="button" className={botao} onClick={() => acoes.abrirEdicao(v, { cpf: pagamento.cpf, data: String(pagamento.data).slice(0, 10) }, tx('No Tecace este pagamento é do CPF {cpf}.', { cpf: formatarCPF(pagamento.cpf) }))}><UserX className="w-3 h-3" />{tx('Trocar o aluno da venda')}</button>}
            </div>
        );
    }
    if (!acoes.podeEditar({ unidade: pagamento.unidade })) return <span className="text-[10px] font-bold text-slate-400">{tx('Sem venda lançada.')}</span>;
    return <LancarVendaTecace pagamento={pagamento} catalogo={acoes.catalogo} nomeUsuario={nomeUsuario} onAbrirAluno={onAbrirAluno} onLancou={onFeito} comSite={comSite} />;
};

// Botão "É troca/renovação" (decisão do dono 9): registra quem marcou e tira a linha da lista para sempre. Não mexe em venda nem comissão.
const BotaoEhTroca = ({ pagamento, nomeUsuario, onFeito }) => {
    const acoes = useAcoesTecace();
    const [salvando, setSalvando] = useState(false);
    if (!acoes?.podeEditar({ unidade: pagamento.unidade }) || !pagamento.id) return null;
    const marcar = async () => {
        if (!window.confirm(tx('Marcar este pagamento como troca de plano ou renovação? Ele sai desta lista (não vira venda nem comissão) e fica registrado quem marcou.'))) return;
        setSalvando(true);
        const r = await marcarNaoEVenda(pagamento, MOTIVO_TROCA_MANUAL, nomeUsuario);
        setSalvando(false);
        if (!r.ok) { avisar(r.faltaSql ? tx('Falta rodar o SQL da lista "Não é venda" no Supabase.') : tx('Não deu para marcar: {erro}', { erro: r.erro }), 'erro'); return; }
        avisar(tx('Marcado como troca ou renovação.'), 'sucesso');
        onFeito?.();
    };
    return (
        <button type="button" onClick={marcar} disabled={salvando}
            className="mt-1.5 inline-flex items-center gap-1 h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[10px] font-black uppercase tracking-widest text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Repeat className="w-3 h-3" />}{tx('É troca ou renovação')}
        </button>
    );
};

const JanelaConferenciaTecace = ({ tecace, vendas = [], todasVendas = [], nomeUsuario, onFechar, onAbrirAluno }) => {
    const [aba, setAba] = useState('SEM_VENDA');
    const acoes = useAcoesTecace();
    // Pagamentos já resolvidos nesta janela (somem na hora; a lista se refaz quando a venda chega)
    const [feitos, setFeitos] = useState(() => new Set());
    const chavePag = (p) => `${p.id || ''}|${p.cpfChave}|${p.data}|${p.plano}|${p.parcela}`;
    const marcarFeito = (p) => setFeitos(f => new Set(f).add(chavePag(p)));
    const [vendaDaTroca, setVendaDaTroca] = useState(null);
    const trocas = (tecace.trocas || []).filter(p => !feitos.has(chavePag(p)));
    const semVenda = (tecace.semVenda || []).filter(p => !feitos.has(chavePag(p)));
    const vendasComAviso = useMemo(() => vendas
        .filter(v => ['NAO_ACHADA', 'MENSALIDADE'].includes(tecace.etiquetas[v.id]?.estado))
        .map(v => ({ ...v, info: tecace.etiquetas[v.id] }))
        .sort((a, b) => diaDaVenda(b).localeCompare(diaDaVenda(a))), [vendas, tecace.etiquetas]);

    const itensSemVenda = (tecace.itensSemVenda || []).filter(p => !feitos.has(chavePag(p)));
    const datasParaCorrigir = vendasComAviso.filter(v => v.info.motivo?.tipo === 'OUTRO_DIA' && !v.conferiu && acoes?.podeEditar(v))
        .map(v => ({ venda: v, novaData: v.info.motivo.novaData }));
    const copiarLista = async () => {
        const linhas = aba === 'TROCAS'
            ? trocas.map(p => [dataBR(p.data), p.nome, formatarCPF(p.cpf), `${p.anterior?.plano || ''} (${dataBR(p.anterior?.data)})`, p.plano, dinheiro(p.valor)])
            : aba === 'ITENS'
            ? itensSemVenda.map(p => [dataBR(p.data), p.nome, formatarCPF(p.cpf), p.plano, p.itemNosso || '', dinheiro(p.valor), tx(GRUPOS_ITEM.find(g => g.id === p.grupoItem)?.rotulo || '')])
            : aba === 'SEM_VENDA'
            ? semVenda.map(p => [dataBR(p.data), p.nome, formatarCPF(p.cpf), p.matricula || '', p.plano, `${p.parcela || 1}/${p.parcelas || 1}`, dinheiro(p.valor), tx(GRUPOS.find(g => g.id === p.tipoAluno)?.rotulo || '')])
            : vendasComAviso.map(v => [dataBR(diaDaVenda(v)), v.nome_aluno || v.nome || '', formatarCPF(v.cpf), v.produto, v.vendedor || '', (v.info.estado === 'MENSALIDADE' ? tx('só mensalidade') : tx('não achada')) + (textoDoMotivo(v.info, v) ? ` · ${textoDoMotivo(v.info, v)}` : '')]);
        if (await copiarTextoSeguro(linhas.map(l => l.join('\t')).join('\n'))) avisar(tx('Lista copiada: {qtd} linhas.', { qtd: linhas.length }), 'sucesso');
    };

    const abas = [
        { id: 'SEM_VENDA', rotulo: tx('Pago no Tecace sem venda'), qtd: semVenda.length },
        { id: 'TROCAS', rotulo: tx('Trocas de plano e renovações (só informativo)'), qtd: trocas.length },
        { id: 'ITENS', rotulo: tx('Diária, reavaliação e produtos sem venda'), qtd: itensSemVenda.length },
        { id: 'NAO_ACHADAS', rotulo: tx('Vendas não achadas no Tecace'), qtd: vendasComAviso.length },
    ];
    const lista = aba === 'SEM_VENDA' ? semVenda : aba === 'TROCAS' ? trocas : aba === 'ITENS' ? itensSemVenda : vendasComAviso;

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
                {tx('Cruza as vendas lançadas com os pagamentos importados da planilha de Faturamento do Tecace (Alunos → Smart Paste), pelo CPF, até {dias} dias antes ou depois. Renovação ou troca de plano (o aluno já pagava plano nos {renova} dias antes, em qualquer parcela) não tem comissão e não aparece. Cada linha diz o motivo e tem o botão para resolver (corrigir a data, trocar o item ou o aluno, lançar a venda); o sistema sempre pergunta antes.', { dias: DIAS_JANELA_TECACE, renova: DIAS_RENOVACAO })}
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
            ) : aba === 'TROCAS' ? (
                <div>
                    <p className="mb-1.5 text-[10px] font-medium text-slate-400">{tx('O aluno já pagava plano nos {dias} dias antes: é troca de plano ou renovação, não tem comissão e não precisa de venda. Fica aqui só para você ver. Se o sistema errou e foi venda de verdade, use "Foi venda?".', { dias: DIAS_RENOVACAO })}</p>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-50 dark:bg-slate-800/60">
                                <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    <th className="px-3 py-2">{tx('Pago em')}</th>
                                    <th className="px-3 py-2">{tx('Aluno')}</th>
                                    <th className="px-3 py-2">{tx('Antes → Agora')}</th>
                                    <th className="px-3 py-2">{tx('Se foi venda')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {trocas.map((p, i) => {
                                    const k = chavePag(p);
                                    const ant = p.anterior;
                                    const valorAnt = Number(ant?.valor ?? ant?.valor_pago ?? 0);
                                    return (
                                        <tr key={`${k}-${i}`} className="align-top">
                                            <td className="px-3 py-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">{dataBR(p.data)}</td>
                                            <td className="px-3 py-2">
                                                <p className="flex items-center gap-1 font-black uppercase text-slate-800 dark:text-white">{p.nome || '—'}{p.nome && <CopyButton textToCopy={p.nome} />}</p>
                                                <p className="flex items-center gap-1 font-mono text-[10px] font-bold text-slate-400">{formatarCPF(p.cpf)}<CopyButton textToCopy={formatarCPF(p.cpf)} /></p>
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex flex-wrap items-center gap-1.5 font-black uppercase text-slate-700 dark:text-slate-200">
                                                    <span>{ant?.plano || '—'}</span>
                                                    <ArrowRight className="w-3 h-3 text-slate-400" />
                                                    <span>{p.plano}</span>
                                                </div>
                                                <p className="text-[10px] font-bold normal-case text-slate-400">
                                                    {tx('antes: parcela {p} de {n} em {dia}', { p: ant?.parcela || 1, n: ant?.parcelas || 1, dia: dataBR(ant?.data) })}{valorAnt > 0 ? ` · ${dinheiro(valorAnt)}` : ''}
                                                    {' · '}{tx('agora: parcela {p} de {n}', { p: p.parcela || 1, n: p.parcelas || 1 })} · {dinheiro(p.valor)}
                                                </p>
                                            </td>
                                            <td className="px-3 py-2 min-w-[200px]">
                                                {vendaDaTroca === k
                                                    ? <AcaoPagoSemVenda pagamento={p} todasVendas={todasVendas} nomeUsuario={nomeUsuario} onAbrirAluno={onAbrirAluno} comSite onFeito={() => marcarFeito(p)} />
                                                    : <button type="button" onClick={() => setVendaDaTroca(k)} className="h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[10px] font-black uppercase tracking-widest text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">{tx('Foi venda?')}</button>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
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
                                                <th className="px-3 py-2">{tx('O que fazer')}</th>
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
                                                    <td className="px-3 py-2 min-w-[260px]">
                                                        <AcaoPagoSemVenda pagamento={p} todasVendas={todasVendas} nomeUsuario={nomeUsuario} onAbrirAluno={onAbrirAluno}
                                                            onFeito={() => marcarFeito(p)} />
                                                    </td>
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
                                                <th className="px-3 py-2">{tx('O que fazer')}</th>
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
                                                    <td className="px-3 py-2 min-w-[260px]">
                                                        {p.podeSerTroca && (
                                                            <p className="mb-1.5 flex items-start gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                                                                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                                                                <span>
                                                                    {tx('Pode ser troca de plano ou renovação. Confira no Tecace antes de lançar:')}
                                                                    {(p.sinaisTroca || []).includes('MATRICULA_ANTIGA') && <span className="block">· {tx('matrícula antiga (bem menor que a dos alunos novos da unidade)')}</span>}
                                                                    {(p.sinaisTroca || []).includes('VENDA_ANTERIOR') && <span className="block">· {tx('já tem venda de plano no sistema em {dia}', { dia: dataBR(p.vendaAnteriorDia) })}</span>}
                                                                    {(p.sinaisTroca || []).includes('JA_MARCADO') && <span className="block">· {tx('este aluno já foi marcado como troca ou renovação em {dia}', { dia: dataBR(p.marcadaEm) })}</span>}
                                                                    {(p.sinaisTroca || []).includes('PARECIDO_MARCADAS') && <span className="block">· {tx('matrícula parecida com as que vocês já marcaram como troca nesta unidade')}</span>}
                                                                    {(p.sinaisTroca || []).includes('SEM_HISTORICO') && <span className="block">· {tx('nenhum pagamento antigo guardado e cadastro sem data do Tecace')}</span>}
                                                                </span>
                                                            </p>
                                                        )}
                                                        <AcaoPagoSemVenda pagamento={p} todasVendas={todasVendas} nomeUsuario={nomeUsuario} onAbrirAluno={onAbrirAluno} comSite
                                                            onFeito={() => marcarFeito(p)} />
                                                        <BotaoEhTroca pagamento={p} nomeUsuario={nomeUsuario} onFeito={() => { marcarFeito(p); tecace.recarregarIgnorados?.(); }} />
                                                    </td>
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
                <>
                {datasParaCorrigir.length > 0 && (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 dark:border-blue-500/30 dark:bg-blue-500/10">
                        <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300">{tx('{qtd} venda(s) foram pagas no Tecace em outro dia: dá para corrigir a data de todas de uma vez.', { qtd: datasParaCorrigir.length })}</span>
                        <button type="button" onClick={() => acoes.corrigirVarias(datasParaCorrigir)} className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                            <CalendarCheck className="w-3.5 h-3.5" />{tx('Corrigir todas as datas ({qtd})', { qtd: datasParaCorrigir.length })}
                        </button>
                    </div>
                )}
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
                                    <td className="px-3 py-2 min-w-[280px]"><EtiquetaTecace info={v.info} venda={v} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                </>
            )}
            {aba === 'SEM_VENDA' && tecace.semVenda !== null && tecace.renovacoes > 0 && (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <RefreshCw className="w-3.5 h-3.5" />
                    {tx(tecace.renovacoes === 1 ? '1 troca ou renovação (não precisa de venda): veja na aba "Trocas de plano".' : '{qtd} trocas ou renovações (não precisam de venda): veja na aba "Trocas de plano".', { qtd: tecace.renovacoes })}
                </p>
            )}
        </Janela>
    );
};

export default JanelaConferenciaTecace;
