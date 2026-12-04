import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, CheckCircle2, AlertTriangle, XCircle, CalendarClock, Repeat, Gift, Search, EyeOff, Lock, Loader2, ChevronDown, ChevronRight, Link2, RotateCcw, Trash2, Check, FileSpreadsheet } from 'lucide-react';
import Janela from '../../../components/celular/Janela.jsx';
import CopyButton from '../../HistoricoVendas/CopyButton.jsx';
import { avisar } from '../../../components/avisar.js';
import { tx } from '../../../i18n/traduzir.js';
import { formatMoney, formatDataBR } from '../utils.js';
import {
    lerPlanilhaTecace, cruzarTecace, sugerirItem, normalizar, cpfLimpo, IGNORAR, mesesDaPlanilha, faixaDaPlanilha, DIAS_CONFIRMA,
} from './cruzarTecace.js';
import { xlsxParaTexto } from './lerXlsx.js';

// ==========================================
// CONFERIR COM O TECACE (04/12/2026, decisão do dono; teste só Admin, permissão 409)
// Cola a planilha "Faturamento" do Tecace, escolhe unidade e mês e vê o relatório: confirmadas (conferir as marcadas)
// e os problemas com os botões de correção. Regras em cruzarTecace.js. As correções usam as funções de sempre do
// Fechamento (editar com a comissão do catálogo, excluir com motivo → Lixeira). O "de → para" dos nomes e as vendas
// marcadas "está certo assim" ficam guardados NESTE computador (fase de teste).
// ==========================================

const CHAVE_MAPA = 'tecace_depara_v1';
const CHAVE_IGNORADAS = 'tecace_ignoradas_v1';
const lerLocal = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const gravarLocal = (chave, valor) => { try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* sem espaço: segue sem guardar */ } };

const mascaraCpf = (c) => { const n = cpfLimpo(c); return n.length === 11 ? n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (c || '—'); };
const diasAte = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const rotuloMes = (m) => { const [a, mm] = m.split('-'); return new Date(Number(a), Number(mm) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); };

const GRUPOS = [
    { chave: 'planoDiferente', titulo: 'Plano diferente', icone: Repeat, cor: 'amber', explica: 'O aluno pagou, mas o item no Tecace não é o que foi lançado (ou o NUTRI da venda combinada não aparece).' },
    { chave: 'dataDiferente', titulo: 'Data diferente', icone: CalendarClock, cor: 'amber', explica: 'O mesmo item foi pago, mas mais de 7 dias longe da data lançada. Confira a data da venda.' },
    { chave: 'cpfDiferente', titulo: 'CPF diferente', icone: Search, cor: 'amber', explica: 'O CPF da venda não aparece no Tecace, mas o mesmo nome pagou perto da data com outro CPF.' },
    { chave: 'mensalidade', titulo: 'É mensalidade, não venda nova', icone: RotateCcw, cor: 'rose', explica: 'No Tecace esse pagamento é uma parcela 2 a 12 (a mensalidade caindo), não uma compra nova.' },
    { chave: 'naoAchei', titulo: 'Não achei no Tecace', icone: XCircle, cor: 'rose', explica: 'Nenhum pagamento que explique a venda. Pode ser venda que não aconteceu, CPF errado ou item sem ligação no "de → para".' },
    { chave: 'cortesia', titulo: 'Cortesia (sem cobrança)', icone: Gift, cor: 'amber', explica: 'Bateu com o Tecace, mas o pagamento foi R$ 0 / "Sem cobrança". Decida se gera comissão.' },
    { chave: 'confirmadas', titulo: 'Confirmadas', icone: CheckCircle2, cor: 'emerald', explica: `Lançado e pago no Tecace (mesmo CPF e item, até ${DIAS_CONFIRMA} dias de diferença, parcela 1).` },
    { chave: 'pagouSemVenda', titulo: 'Pagou e ninguém lançou', icone: AlertTriangle, cor: 'slate', explica: 'Compra paga no Tecace (parcela 1) sem venda no sistema. Pode ser venda esquecida ou renovação. Só informação: nada é lançado.' },
    { chave: 'ignoradas', titulo: 'Marcadas "está certo assim"', icone: EyeOff, cor: 'slate', explica: 'Vendas que você marcou como certas. Ficam guardadas neste computador.' },
];
const COR = {
    emerald: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/30',
    amber: 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/30',
    rose: 'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-400 dark:bg-rose-500/10 dark:border-rose-500/30',
    slate: 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-800/60 dark:border-slate-700',
};
const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wide border transition-colors disabled:opacity-50';
const btnAzul = `${btn} bg-blue-600 hover:bg-blue-700 text-white border-blue-600`;
const btnClaro = `${btn} bg-white hover:bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 dark:border-slate-700`;
const btnVermelho = `${btn} bg-white hover:bg-rose-50 text-rose-600 border-rose-200 dark:bg-slate-900 dark:hover:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30`;

const MOTIVO_NAO_ACHEI = {
    semCpf: 'A venda está sem CPF.',
    cpfNaoAparece: 'Esse CPF não aparece na planilha.',
    semCompraPerto: 'O CPF aparece na planilha, mas sem compra que explique esta venda.',
};

// ---------- pedaços da tela ----------
const Pagamento = ({ p }) => (
    <div className="text-[12px] text-slate-700 dark:text-slate-200">
        <span className="font-bold">{p.item}</span>
        <span className="text-slate-500 dark:text-slate-400"> · {ddmm(p.data)} · {tx('parcela {a} de {b}', { a: p.parcela, b: p.parcelas })} · {formatMoney(p.valor)}{p.tipo ? ` · ${p.tipo}` : ''}</span>
    </div>
);

const Venda = ({ v }) => (
    <div className="min-w-0">
        <div className="flex items-center gap-1 text-[13px] font-black text-slate-800 dark:text-white">
            <span className="truncate">{v.nome_aluno || v.nome || '—'}</span>
            <CopyButton textToCopy={v.nome_aluno || v.nome} />
        </div>
        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{mascaraCpf(v.cpf)}</span>{cpfLimpo(v.cpf) && <CopyButton textToCopy={cpfLimpo(v.cpf)} />}
        </div>
    </div>
);

const Lancado = ({ v }) => (
    <div className="text-[12px] text-slate-700 dark:text-slate-200">
        <span className="font-bold">{v.produto}</span>{Number(v.quantidade) > 1 ? ` ×${v.quantidade}` : ''}
        <span className="text-slate-500 dark:text-slate-400"> · {formatDataBR(v.data)} · {String(v.vendedor || '').split(' ').slice(0, 2).join(' ')} · {tx('comissão')} {formatMoney(v.valor)}</span>
    </div>
);

const Etiquetas = ({ v, travada }) => (
    <>
        {v.conferiu && <span className="text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">{tx('já conferida')}</span>}
        {travada && <span className="inline-flex items-center gap-0.5 text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"><Lock className="w-3 h-3" />{tx('pago')}</span>}
    </>
);

const TrocarPara = ({ v, catalogoOrdenado, onTrocar }) => {
    const [escolha, setEscolha] = useState('');
    return (
        <span className="inline-flex items-center gap-1">
            <select value={escolha} onChange={(e) => setEscolha(e.target.value)} className="h-8 max-w-[11rem] rounded-lg border border-slate-200 bg-white px-1.5 text-[11px] font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white">
                <option value="">{tx('Trocar para...')}</option>
                {catalogoOrdenado.map(c => <option key={c.nome} value={c.nome}>{c.nome}{c.ativo === false ? ` (${tx('desativado')})` : ''}</option>)}
            </select>
            <button type="button" disabled={!escolha} onClick={() => onTrocar(v, escolha)} className={btnClaro}>{tx('Trocar')}</button>
        </span>
    );
};

const JanelaConferenciaTecace = ({ onFechar, vendas = [], catalogo = [], unidadeInicial, onConferir, onSalvarEdicao, onExcluirVenda, estaTravada = () => false }) => {
    const [texto, setTexto] = useState('');
    const [nomeArquivo, setNomeArquivo] = useState('');
    const [lendoArquivo, setLendoArquivo] = useState(false);
    const escolherArquivo = async (e) => {
        const arq = e.target.files?.[0];
        e.target.value = '';
        if (!arq) return;
        setLendoArquivo(true);
        try {
            const buf = await arq.arrayBuffer();
            const ehXlsx = /\.xlsx$/i.test(arq.name) || new Uint8Array(buf.slice(0, 2)).join() === '80,75';
            const conteudo = ehXlsx ? await xlsxParaTexto(buf) : new TextDecoder('utf-8').decode(buf);
            setNomeArquivo(arq.name);
            setTexto(conteudo);
        } catch (err) {
            console.warn('Tecace: não consegui ler o arquivo', err);
            avisar(tx('Não consegui abrir esse arquivo. Use a planilha .xlsx baixada do Tecace (ou copie e cole).'), 'erro');
        } finally {
            setLendoArquivo(false);
        }
    };
    const linhasColadas = useMemo(() => (texto ? texto.split(/\r?\n/).filter(l => l.trim()).length : 0), [texto]);
    const leitura = useMemo(() => (texto.trim() ? lerPlanilhaTecace(texto) : null), [texto]);
    const pagamentosTodos = useMemo(() => leitura?.pagamentos || [], [leitura]);

    // Unidades: as das vendas que a pessoa vê
    const unidades = useMemo(() => [...new Set(vendas.map(v => v.unidade).filter(Boolean))].sort(), [vendas]);
    const unidadesPlanilha = useMemo(() => [...new Set(pagamentosTodos.map(p => p.unidade).filter(Boolean))], [pagamentosTodos]);
    const [unidade, setUnidade] = useState(unidadeInicial && unidadeInicial !== 'TODOS' ? unidadeInicial : '');
    useEffect(() => {
        if (unidade || unidadesPlanilha.length === 0) return;
        const achou = unidades.find(u => unidadesPlanilha.some(p => normalizar(p) === normalizar(u)));
        if (achou) setUnidade(achou);
    }, [unidadesPlanilha, unidades, unidade]);
    const planilhaTemUnidade = !unidade || unidadesPlanilha.length === 0 || unidadesPlanilha.some(p => normalizar(p) === normalizar(unidade));
    const pagamentos = useMemo(() => {
        if (!unidade) return pagamentosTodos;
        const daUnidade = pagamentosTodos.filter(p => normalizar(p.unidade) === normalizar(unidade));
        return daUnidade.length ? daUnidade : pagamentosTodos; // nome diferente: usa a planilha inteira (aviso na tela)
    }, [pagamentosTodos, unidade]);

    const meses = useMemo(() => mesesDaPlanilha(pagamentos), [pagamentos]);
    const faixa = useMemo(() => faixaDaPlanilha(pagamentos), [pagamentos]);
    const [mes, setMes] = useState('');
    useEffect(() => {
        if (meses.length === 0 || meses.includes(mes)) return;
        const hoje = new Date();
        const mesPassado = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
        const mp = `${mesPassado.getFullYear()}-${String(mesPassado.getMonth() + 1).padStart(2, '0')}`;
        setMes(meses.includes(mp) ? mp : meses[meses.length - 1]);
    }, [meses, mes]);

    const [mapa, setMapa] = useState(() => lerLocal(CHAVE_MAPA, {}));
    const mudarMapa = (nome, valor) => setMapa(prev => { const novo = { ...prev }; if (valor) novo[nome] = valor; else delete novo[nome]; gravarLocal(CHAVE_MAPA, novo); return novo; });
    const [ignoradasLista, setIgnoradasLista] = useState(() => lerLocal(CHAVE_IGNORADAS, []));
    const ignoradas = useMemo(() => new Set(ignoradasLista), [ignoradasLista]);
    const alternarIgnorada = (id) => setIgnoradasLista(prev => { const novo = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]; gravarLocal(CHAVE_IGNORADAS, novo); return novo; });

    const vendasDaUnidade = useMemo(() => vendas.filter(v => !unidade || normalizar(v.unidade) === normalizar(unidade)), [vendas, unidade]);
    const resultado = useMemo(() => (mes && pagamentos.length ? cruzarTecace({ vendas: vendasDaUnidade, pagamentos, mapa, catalogo, mes, ignoradas }) : null), [vendasDaUnidade, pagamentos, mapa, catalogo, mes, ignoradas]);

    // Nomes do Tecace (de → para): os desta unidade, com a quantidade de linhas
    const nomesTecace = useMemo(() => {
        const cont = new Map();
        pagamentos.forEach(p => { const c = cont.get(p.itemNorm) || { nome: p.item, qtd: 0 }; c.qtd++; cont.set(p.itemNorm, c); });
        return [...cont.entries()].map(([norm, c]) => ({ norm, nome: c.nome, qtd: c.qtd, sugestao: sugerirItem(norm, catalogo) }))
            .sort((a, b) => b.qtd - a.qtd);
    }, [pagamentos, catalogo]);
    const semLigacao = nomesTecace.filter(n => !mapa[n.norm] && n.sugestao?.certeza !== 'igual');
    const [mostrarMapa, setMostrarMapa] = useState(null);
    const mapaAberto = mostrarMapa ?? semLigacao.length > 0;
    const aceitarSugestoes = () => nomesTecace.forEach(n => { if (!mapa[n.norm] && n.sugestao) mudarMapa(n.norm, n.sugestao.nome); });
    const catalogoOrdenado = useMemo(() => catalogo.filter(c => c?.nome).slice().sort((a, b) => (b.ativo !== false) - (a.ativo !== false) || a.nome.localeCompare(b.nome)), [catalogo]);

    // Confirmadas: todas marcadas (menos as já conferidas e as travadas); a pessoa desmarca o que quiser
    const [desmarcadas, setDesmarcadas] = useState(() => new Set());
    const confirmadasParaConferir = (resultado?.grupos.confirmadas || []).filter(l => !l.venda.conferiu && !estaTravada(l.venda));
    const marcadas = confirmadasParaConferir.filter(l => !desmarcadas.has(l.venda.id));
    const [ocupado, setOcupado] = useState(null);
    const [abertos, setAbertos] = useState(() => new Set(['planoDiferente', 'dataDiferente', 'cpfDiferente', 'mensalidade', 'naoAchei', 'cortesia', 'confirmadas']));
    const alternarAberto = (g) => setAbertos(prev => { const n = new Set(prev); if (n.has(g)) n.delete(g); else n.add(g); return n; });

    const executar = async (id, fn) => {
        setOcupado(id);
        try { await fn(); } catch (e) { console.error(e); } finally { setOcupado(null); }
    };
    const conferir = (ids) => executar(`conf-${ids.join(',')}`, async () => {
        const qtd = await onConferir(ids);
        if (qtd > 0) avisar(qtd === 1 ? tx('1 venda conferida pelo Tecace.') : tx('{qtd} vendas conferidas pelo Tecace.', { qtd }), 'sucesso');
    });
    const trocarItem = (venda, nomeItem) => {
        const item = catalogo.find(c => normalizar(c.nome) === normalizar(nomeItem));
        if (!item) { avisar(tx('Item não encontrado no catálogo.'), 'erro'); return; }
        const qtd = Number(venda.quantidade) || 1;
        const novoValor = (Number(item.valor) || 0) * qtd;
        const pergunta = tx('Trocar "{de}" por "{para}" na venda de {aluno} ({data})?\n\nComissão: {v1} → {v2}', {
            de: venda.produto, para: item.nome, aluno: venda.nome_aluno || venda.nome || '', data: formatDataBR(venda.data), v1: formatMoney(venda.valor), v2: formatMoney(novoValor),
        });
        if (!window.confirm(pergunta)) return;
        executar(`ed-${venda.id}`, async () => { await onSalvarEdicao({ ...venda, produto: item.nome, valor: novoValor }); avisar(tx('Item trocado.'), 'sucesso'); });
    };
    const corrigirData = (venda, data) => {
        if (!window.confirm(tx('Mudar a data da venda de {aluno} de {de} para {para}?', { aluno: venda.nome_aluno || venda.nome || '', de: formatDataBR(venda.data), para: formatDataBR(data) }))) return;
        executar(`ed-${venda.id}`, async () => { await onSalvarEdicao({ ...venda, data }); avisar(tx('Data corrigida.'), 'sucesso'); });
    };
    const corrigirCpf = (venda, cpf) => {
        const novo = String(venda.cpf || '').includes('.') ? mascaraCpf(cpf) : cpf;
        if (!window.confirm(tx('Mudar o CPF da venda de {aluno} de {de} para {para}?', { aluno: venda.nome_aluno || venda.nome || '', de: mascaraCpf(venda.cpf), para: mascaraCpf(cpf) }))) return;
        executar(`ed-${venda.id}`, async () => { await onSalvarEdicao({ ...venda, cpf: novo }); avisar(tx('CPF corrigido.'), 'sucesso'); });
    };
    const excluir = (venda) => executar(`ex-${venda.id}`, async () => { await onExcluirVenda(venda.id); });

    const linhaDoRelatorio = (grupo, linha, chave) => {
        const v = linha.venda;
        const travada = v && estaTravada(v);
        const carregando = v && (ocupado === `ed-${v.id}` || ocupado === `ex-${v.id}` || ocupado === `conf-${v.id}`);
        if (grupo === 'pagouSemVenda') {
            const p = linha.pagamento;
            return (
                <div key={chave} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center px-3 py-2.5 border-t border-slate-100 dark:border-slate-800">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[13px] font-black text-slate-800 dark:text-white"><span className="truncate">{p.aluno}</span><CopyButton textToCopy={p.aluno} /></div>
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"><span>{mascaraCpf(p.cpf)}</span><CopyButton textToCopy={p.cpf} /></div>
                    </div>
                    <div>
                        <Pagamento p={p} />
                        {p.chave == null && <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">{tx('Nome do Tecace ainda sem ligação no "de → para".')}</div>}
                    </div>
                </div>
            );
        }
        let nota = null;
        let acoes = null;
        if (grupo === 'confirmadas') {
            const podeMarcar = !v.conferiu && !travada;
            nota = linha.dias > 0 ? tx('pagou {d} dia(s) de diferença', { d: linha.dias }) : null;
            acoes = podeMarcar ? (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={!desmarcadas.has(v.id)}
                        onChange={() => setDesmarcadas(prev => { const n = new Set(prev); if (n.has(v.id)) n.delete(v.id); else n.add(v.id); return n; })} />
                    {tx('Conferir')}
                </label>
            ) : null;
        } else if (grupo === 'planoDiferente') {
            if (linha.motivo === 'faltaNutri') nota = tx('Venda combinada: o plano foi pago, mas o NUTRI não aparece no Tecace.');
            else if (linha.motivo === 'quantidade') nota = tx('Lançado {a} unidade(s), o Tecace mostra {b}.', { a: v.quantidade, b: linha.qtdTecace });
            else if (linha.pagamentos.some(p => p.chave == null)) nota = tx('Ligue o nome do Tecace no "de → para" para o sistema sugerir a troca.');
            acoes = (
                <>
                    {linha.sugestao && <button type="button" onClick={() => trocarItem(v, linha.sugestao)} className={btnAzul}>{tx('Trocar para {item}', { item: linha.sugestao })}</button>}
                    <TrocarPara v={v} catalogoOrdenado={catalogoOrdenado} onTrocar={trocarItem} />
                    <button type="button" onClick={() => alternarIgnorada(v.id)} className={btnClaro}>{tx('Está certo assim')}</button>
                </>
            );
        } else if (grupo === 'dataDiferente') {
            nota = tx('Lançada em {a}, paga em {b} ({d} dias).', { a: formatDataBR(v.data), b: formatDataBR(linha.sugestaoData), d: Math.abs(linha.dias) });
            acoes = (
                <>
                    <button type="button" onClick={() => corrigirData(v, linha.sugestaoData)} className={btnAzul}>{tx('Corrigir data para {data}', { data: ddmm(linha.sugestaoData) })}</button>
                    <button type="button" onClick={() => alternarIgnorada(v.id)} className={btnClaro}>{tx('Está certo assim')}</button>
                </>
            );
        } else if (grupo === 'cpfDiferente') {
            nota = tx('No Tecace o CPF de {aluno} é {cpf}.', { aluno: linha.pagamentos[0]?.aluno, cpf: mascaraCpf(linha.sugestaoCpf) });
            acoes = (
                <>
                    <button type="button" onClick={() => corrigirCpf(v, linha.sugestaoCpf)} className={btnAzul}>{tx('Corrigir CPF')}</button>
                    <button type="button" onClick={() => alternarIgnorada(v.id)} className={btnClaro}>{tx('Está certo assim')}</button>
                </>
            );
        } else if (grupo === 'mensalidade' || grupo === 'naoAchei') {
            if (grupo === 'naoAchei') nota = tx(MOTIVO_NAO_ACHEI[linha.motivo] || '');
            acoes = (
                <>
                    <button type="button" onClick={() => excluir(v)} className={btnVermelho}><Trash2 className="w-3.5 h-3.5" />{tx('Excluir')}</button>
                    <TrocarPara v={v} catalogoOrdenado={catalogoOrdenado} onTrocar={trocarItem} />
                    <button type="button" onClick={() => alternarIgnorada(v.id)} className={btnClaro}>{tx('Está certo assim')}</button>
                </>
            );
        } else if (grupo === 'cortesia') {
            acoes = (
                <>
                    {!v.conferiu && <button type="button" onClick={() => conferir([v.id])} className={btnAzul}><Check className="w-3.5 h-3.5" />{tx('Conferir mesmo assim')}</button>}
                    <button type="button" onClick={() => excluir(v)} className={btnVermelho}><Trash2 className="w-3.5 h-3.5" />{tx('Excluir')}</button>
                </>
            );
        } else if (grupo === 'ignoradas') {
            acoes = (
                <>
                    {!v.conferiu && <button type="button" onClick={() => conferir([v.id])} className={btnAzul}><Check className="w-3.5 h-3.5" />{tx('Conferir')}</button>}
                    <button type="button" onClick={() => alternarIgnorada(v.id)} className={btnClaro}>{tx('Desfazer')}</button>
                </>
            );
        }
        return (
            <div key={chave} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)] items-start px-3 py-2.5 border-t border-slate-100 dark:border-slate-800">
                <div><Venda v={v} /><div className="flex flex-wrap gap-1 mt-1"><Etiquetas v={v} travada={travada} /></div></div>
                <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 md:hidden">{tx('Lançado')}</div>
                    <Lancado v={v} />
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mt-1.5 md:hidden">{tx('No Tecace')}</div>
                    <div className="md:hidden">{linha.pagamentos.length ? linha.pagamentos.map(p => <Pagamento key={p.id} p={p} />) : <span className="text-[12px] text-slate-400">—</span>}</div>
                    {nota && <div className="mt-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">{nota}</div>}
                </div>
                <div className="flex flex-col gap-1.5">
                    <div className="hidden md:block">{linha.pagamentos.length ? linha.pagamentos.map(p => <Pagamento key={p.id} p={p} />) : <span className="text-[12px] text-slate-400">—</span>}</div>
                    {travada ? <span className="text-[11px] font-bold text-slate-500">{tx('Pagamento já aprovado: não dá para mexer.')}</span>
                        : carregando ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                            : acoes && <div className="flex flex-wrap items-center gap-1.5">{acoes}</div>}
                </div>
            </div>
        );
    };

    const secaoDoRelatorio = (g) => {
        const linhas = resultado.grupos[g.chave] || [];
        if (linhas.length === 0) return null;
        const aberto = abertos.has(g.chave);
        const Icone = g.icone;
        return (
            <div key={g.chave} id={`tecace-${g.chave}`} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button type="button" onClick={() => alternarAberto(g.chave)} className={`w-full flex items-center gap-2 px-3 py-2.5 border-b text-left ${COR[g.cor]}`}>
                    {aberto ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                    <Icone className="w-4 h-4 shrink-0" />
                    <span className="text-[12px] font-black uppercase tracking-widest">{tx(g.titulo)}</span>
                    <span className="text-[12px] font-black">({linhas.length})</span>
                    <span className="hidden md:inline text-[11px] font-semibold normal-case opacity-80 truncate">· {tx(g.explica)}</span>
                </button>
                {aberto && (
                    <div className="bg-white dark:bg-slate-900">
                        <p className="md:hidden px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">{tx(g.explica)}</p>
                        {g.chave !== 'pagouSemVenda' && (
                            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)] gap-2 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                                <span>{tx('Aluno')}</span><span>{tx('Lançado no sistema')}</span><span>{tx('No Tecace')}</span>
                            </div>
                        )}
                        {g.chave === 'confirmadas' && confirmadasParaConferir.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-emerald-50/60 dark:bg-emerald-500/5">
                                <button type="button" onClick={() => setDesmarcadas(new Set())} className={btnClaro}>{tx('Marcar todas')}</button>
                                <button type="button" onClick={() => setDesmarcadas(new Set(confirmadasParaConferir.map(l => l.venda.id)))} className={btnClaro}>{tx('Desmarcar todas')}</button>
                                <button type="button" disabled={marcadas.length === 0 || !!ocupado} onClick={() => conferir(marcadas.map(l => l.venda.id))} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600`}>
                                    {ocupado?.startsWith('conf-') ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                    {tx('Conferir {qtd} marcadas', { qtd: marcadas.length })}
                                </button>
                            </div>
                        )}
                        {linhas.map((linha, i) => linhaDoRelatorio(g.chave, linha, linha.venda?.id ?? `p${linha.pagamento.id}-${i}`))}
                    </div>
                )}
            </div>
        );
    };

    const placar = resultado?.placar;
    // A planilha cobre o mês escolhido? (começa depois do dia 1º ou termina antes do fim do mês já passado)
    const mesIncompleto = (() => {
        if (!mes || !faixa.de) return false;
        const [a, m] = mes.split('-').map(Number);
        const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
        const hoje = new Date().toISOString().slice(0, 10);
        const fimEsperado = ultimo < hoje ? ultimo : hoje;
        return faixa.de > `${mes}-01` || diasAte(faixa.ate, fimEsperado) > 1;
    })();
    const antigo = mes && (() => { const d = new Date(); d.setDate(d.getDate() - 90); return `${mes}-01` < d.toISOString().slice(0, 10); })();

    return (
        <Janela titulo={tx('Conferir com o Tecace')} subtitulo={tx('Cole a planilha de faturamento do Tecace e o sistema compara com as vendas lançadas.')} icone={ClipboardPaste} onFechar={onFechar} largura={1180} fecharNoFundo={false}>
            {!leitura || leitura.erro ? (
                <div className="space-y-3">
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-[13px] text-blue-800 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300">
                        <b>{tx('Como fazer:')}</b> {tx('clique em "Escolher o arquivo" e escolha a planilha "Faturamento" baixada do Tecace (o jeito mais seguro). Ou abra no Excel, aperte Ctrl+A e Ctrl+C, clique na caixa abaixo e aperte Ctrl+V.')}
                    </div>
                    <label className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-black uppercase tracking-widest cursor-pointer ${lendoArquivo ? 'opacity-60 pointer-events-none' : ''}`}>
                        {lendoArquivo ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                        {lendoArquivo ? tx('Lendo o arquivo...') : tx('Escolher o arquivo')}
                        <input type="file" accept=".xlsx,.csv,.txt,.tsv" className="hidden" onChange={escolherArquivo} />
                    </label>
                    <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={tx('Cole aqui (Ctrl+V)')}
                        className="w-full h-64 rounded-xl border border-slate-200 bg-white p-3 font-mono text-[12px] dark:bg-slate-900 dark:border-slate-700 dark:text-white" />
                    {leitura?.erro && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[13px] font-bold text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400">
                            {tx('Não reconheci a planilha. Precisa ter as colunas Data Pagamento, CPF e Plano/Produto (a exportação "Faturamento" do Tecace).')}
                        </div>
                    )}
                </div>
            ) : (
                <div className="space-y-3">
                    {/* Faixa: o que foi lido + unidade + mês */}
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                        <span className="font-black text-slate-700 dark:text-white">{tx('{qtd} pagamentos lidos', { qtd: pagamentos.length })}</span>
                        <span className="text-slate-500 dark:text-slate-400">· {formatDataBR(faixa.de)} {tx('a')} {formatDataBR(faixa.ate)} · {tx('planilha:')} {unidadesPlanilha.join(', ') || '—'}{nomeArquivo ? ` · ${nomeArquivo}` : ''}</span>
                        <span className="ml-auto inline-flex flex-wrap items-center gap-2">
                            <select value={unidade} onChange={(e) => setUnidade(e.target.value)} className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-[12px] font-bold text-blue-700 dark:bg-slate-900 dark:border-slate-700 dark:text-blue-400">
                                <option value="">{tx('Escolha a unidade')}</option>
                                {unidades.map(u => <option key={u} value={u}>{u}</option>)}
                            </select>
                            <select value={mes} onChange={(e) => setMes(e.target.value)} className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-[12px] font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white">
                                {meses.map(m => <option key={m} value={m}>{rotuloMes(m)}</option>)}
                            </select>
                            <button type="button" onClick={() => { setTexto(''); setNomeArquivo(''); }} className={btnClaro}>{tx('Trocar planilha')}</button>
                        </span>
                    </div>
                    {!planilhaTemUnidade && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[12px] font-bold text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-400">
                            {tx('A unidade da planilha ({planilha}) não tem o mesmo nome de {unidade}. O cruzamento usa a planilha inteira: confira se é a unidade certa.', { planilha: unidadesPlanilha.join(', '), unidade })}
                        </div>
                    )}
                    {mesIncompleto && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400">
                            <b>{tx('A planilha não cobre o mês inteiro.')}</b> {tx('Ela só tem pagamentos de {de} a {ate} ({qtd} linhas). Por isso muitas vendas aparecem como "CPF não aparece na planilha". Clique em "Trocar planilha" e use "Escolher o arquivo" (copiar e colar do Excel às vezes chega cortado).', { de: formatDataBR(faixa.de), ate: formatDataBR(faixa.ate), qtd: linhasColadas })}
                        </div>
                    )}
                    {!unidade && <div className="text-[12px] font-bold text-amber-600">{tx('Escolha a unidade para cruzar.')}</div>}
                    {antigo && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[12px] font-bold text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-400">
                            {tx('O sistema guarda na tela só as vendas dos últimos 90 dias: este mês pode aparecer incompleto.')}
                        </div>
                    )}

                    {/* De → para */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                        <button type="button" onClick={() => setMostrarMapa(!mapaAberto)} className="w-full flex items-center gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800/60 text-left">
                            {mapaAberto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            <span className="text-[12px] font-black uppercase tracking-widest text-slate-700 dark:text-white">{tx('Nomes do Tecace → catálogo')}</span>
                            {semLigacao.length > 0
                                ? <span className="text-[11px] font-black text-amber-600 dark:text-amber-400">{tx('{qtd} sem ligação', { qtd: semLigacao.length })}</span>
                                : <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">{tx('todos ligados')}</span>}
                        </button>
                        {mapaAberto && (
                            <div className="p-3 space-y-2 bg-white dark:bg-slate-900">
                                <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                                    <span>{tx('Diga a qual item do catálogo cada nome do Tecace corresponde. Fica guardado neste computador. "Não é venda" = não confere nem cobra (ex.: taxa).')}</span>
                                    {nomesTecace.some(n => !mapa[n.norm] && n.sugestao) && <button type="button" onClick={aceitarSugestoes} className={btnAzul}>{tx('Aceitar as sugestões')}</button>}
                                </div>
                                <div className="grid gap-1.5 md:grid-cols-2">
                                    {nomesTecace.map(n => {
                                        const valor = mapa[n.norm] || '';
                                        const automatico = !valor && n.sugestao?.certeza === 'igual';
                                        return (
                                            <div key={n.norm} className={`flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1.5 ${!valor && !automatico ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/5' : 'border-slate-200 dark:border-slate-800'}`}>
                                                <span className="min-w-0 flex-1 text-[12px] font-bold text-slate-800 dark:text-white">{n.nome} <span className="font-semibold text-slate-400">({n.qtd})</span></span>
                                                <select value={valor} onChange={(e) => mudarMapa(n.norm, e.target.value)} className="h-8 max-w-[14rem] rounded-lg border border-slate-200 bg-white px-1.5 text-[11px] font-bold dark:bg-slate-900 dark:border-slate-700 dark:text-white">
                                                    <option value="">{automatico ? tx('Automático: {item}', { item: n.sugestao.nome }) : n.sugestao ? tx('Sugestão: {item}', { item: n.sugestao.nome }) : tx('— escolher —')}</option>
                                                    <option value={IGNORAR}>{tx('Não é venda (ignorar)')}</option>
                                                    {catalogoOrdenado.map(c => <option key={c.nome} value={c.nome}>{c.nome}{c.ativo === false ? ` (${tx('desativado')})` : ''}</option>)}
                                                </select>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Placar */}
                    {resultado && unidade && (
                        <>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60 dark:border-slate-800">
                                <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{rotuloMes(mes)} · {unidade}</span>
                                <span className="text-sm font-black text-slate-800 dark:text-white">{tx('{qtd} vendas', { qtd: placar.vendas })}</span>
                                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{tx('{qtd} confirmadas ({pct}%)', { qtd: placar.confirmadas, pct: placar.pct })}</span>
                                <span className={`text-sm font-black ${placar.problemas ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{tx('{qtd} para resolver', { qtd: placar.problemas })}</span>
                                {placar.cortesia > 0 && <span className="text-sm font-black text-amber-600 dark:text-amber-400">{tx('{qtd} cortesia', { qtd: placar.cortesia })}</span>}
                                <span className="text-sm font-black text-slate-500 dark:text-slate-400">{tx('{qtd} pagaram sem venda', { qtd: placar.pagouSemVenda })}</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {GRUPOS.map(g => {
                                    const qtd = resultado.grupos[g.chave]?.length || 0;
                                    if (!qtd) return null;
                                    return (
                                        <button key={g.chave} type="button"
                                            onClick={() => { setAbertos(prev => new Set(prev).add(g.chave)); setTimeout(() => document.getElementById(`tecace-${g.chave}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }}
                                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-black uppercase tracking-wide ${COR[g.cor]}`}>
                                            {tx(g.titulo)} · {qtd}
                                        </button>
                                    );
                                })}
                            </div>
                            {placar.vendas === 0 && <div className="text-[13px] font-bold text-slate-500">{tx('Nenhuma venda lançada nesta unidade neste mês.')}</div>}
                            <div className="space-y-3">
                                {GRUPOS.map(g => secaoDoRelatorio(g))}
                            </div>
                        </>
                    )}
                </div>
            )}
        </Janela>
    );
};

export default JanelaConferenciaTecace;
