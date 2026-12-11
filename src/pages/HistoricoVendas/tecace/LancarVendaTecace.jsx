// "Pago no Tecace sem venda" → lançar a venda ali mesmo (decisão do dono 3-A, 11/12/2026: "a gente só coloca lá o
// vendedor e funciona"). Data e unidade do pagamento, item pela ligação Tecace × Catálogo (ou pela palavra em comum),
// comissão do catálogo. Precisa do cadastro completo do aluno (a mesma trava da Nova Venda).
import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Ban } from 'lucide-react';
import { supabase } from '../../../supabaseClient.js';
import { avisar } from '../../../components/avisar.js';
import { tx } from '../../../i18n/traduzir.js';
import { itemSugerido } from './motivosTecace.js';
import { mesmoItem } from '../../Alunos/ficha/bateTecace.js';
import { buscarAlunoParaVenda, lancarVendaDoPagamento, marcarNaoEVenda, AVISO_SEM_SQL_IGNORADOS } from './acoesTecace.js';

const norm = (s) => String(s || '').trim().toUpperCase();
const caixa = 'h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white';

const LancarVendaTecace = ({ pagamento, catalogo = [], nomeUsuario, onLancou, onAbrirAluno, comNaoEVenda = false, onNaoEVenda }) => {
    const [aluno, setAluno] = useState({ carregando: true, dados: null, falta: [] });
    const [equipe, setEquipe] = useState(null);
    const [vendedor, setVendedor] = useState('');
    const [itemNome, setItemNome] = useState(() => itemSugerido(pagamento, catalogo)?.nome || '');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        let vivo = true;
        buscarAlunoParaVenda(pagamento.cpf)
            .then(r => { if (vivo) setAluno({ carregando: false, dados: r.aluno, falta: r.falta }); })
            .catch(() => { if (vivo) setAluno({ carregando: false, dados: null, falta: [], erro: true }); });
        supabase.from('colaboradores').select('nome, ativo').eq('unidade', norm(pagamento.unidade))
            .then(({ data }) => { if (vivo) setEquipe((data || []).filter(c => c.ativo !== false).map(c => norm(c.nome)).sort((a, b) => a.localeCompare(b, 'pt-BR'))); });
        return () => { vivo = false; };
    }, [pagamento.cpf, pagamento.unidade]);

    const itens = useMemo(() => {
        const ativos = catalogo.filter(c => c.ativo !== false);
        const parecidos = ativos.filter(c => mesmoItem(c.nome, pagamento.plano));
        const resto = ativos.filter(c => !parecidos.includes(c));
        const ordenar = (l) => [...l].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
        return { parecidos: ordenar(parecidos), resto: ordenar(resto) };
    }, [catalogo, pagamento.plano]);

    const naoEVenda = async () => {
        const resposta = window.prompt(tx('Tirar este pagamento da lista para sempre ("Não é venda")?\n\n{plano} · {nome}\n\nEscreva o MOTIVO (ex.: "diária cortesia"):', { plano: pagamento.plano, nome: pagamento.nome || '' }));
        if (resposta === null) return;
        if (resposta.trim().length < 3) { avisar(tx('Cancelado: escreva o motivo.'), 'atencao'); return; }
        const r = await marcarNaoEVenda(pagamento, resposta, nomeUsuario);
        if (!r.ok) { avisar(r.faltaSql ? AVISO_SEM_SQL_IGNORADOS() : tx('Não deu para marcar: {erro}', { erro: r.erro }), r.faltaSql ? 'atencao' : 'erro'); return; }
        avisar(tx('Pagamento marcado como "Não é venda".'), 'sucesso');
        onNaoEVenda?.();
    };

    const botaoNaoEVenda = comNaoEVenda && (
        <button type="button" onClick={naoEVenda} className="inline-flex items-center gap-1 h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
            <Ban className="w-3 h-3" />{tx('Não é venda')}
        </button>
    );

    if (aluno.carregando) return <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400"><Loader2 className="w-3 h-3 animate-spin" />{tx('Conferindo o cadastro...')}</span>;
    if (!aluno.dados) return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">{tx('Aluno sem cadastro no sistema: importe a planilha de Faturamento no Smart Paste de Alunos (ele cadastra) e volte aqui.')}</span>
            {botaoNaoEVenda}
        </div>
    );
    if (aluno.falta.length) return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">{tx('Cadastro incompleto (falta {falta}): complete na ficha para lançar.', { falta: aluno.falta.join(', ') })}</span>
            {onAbrirAluno && <button type="button" onClick={() => onAbrirAluno({ cpf: pagamento.cpf, nome: pagamento.nome })} className="h-8 px-2 rounded-lg border border-blue-200 bg-blue-50 text-[10px] font-black uppercase tracking-widest text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">{tx('Abrir a ficha')}</button>}
            {botaoNaoEVenda}
        </div>
    );

    const item = catalogo.find(c => norm(c.nome) === norm(itemNome));
    const lancar = async () => {
        if (!item || !vendedor || salvando) return;
        if (!window.confirm(tx('Lançar esta venda?\n\n{aluno}\n{item} · {data} · {unidade}\nVendedor: {vendedor}\nComissão: R$ {valor}', {
            aluno: aluno.dados.nome, item: item.nome, data: String(pagamento.data).split('-').reverse().join('/'), unidade: pagamento.unidade, vendedor, valor: Number(item.valor || 0).toFixed(2).replace('.', ','),
        }))) return;
        setSalvando(true);
        const r = await lancarVendaDoPagamento({ pagamento, aluno: aluno.dados, item, vendedor, criadoPor: nomeUsuario });
        setSalvando(false);
        if (!r.ok) { avisar(tx('Não deu para lançar: {erro}', { erro: r.erro }), 'erro'); return; }
        avisar(tx('Venda lançada.'), 'sucesso');
        onLancou?.();
    };

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <select value={itemNome} onChange={e => setItemNome(e.target.value)} className={`${caixa} max-w-[190px]`} title={tx('Item do catálogo')}>
                <option value="">{tx('Item...')}</option>
                {itens.parecidos.length > 0 && <optgroup label={tx('Parecidos com o Tecace')}>{itens.parecidos.map(c => <option key={c.id} value={c.nome}>{c.nome}</option>)}</optgroup>}
                <optgroup label={tx('Outros itens')}>{itens.resto.map(c => <option key={c.id} value={c.nome}>{c.nome}</option>)}</optgroup>
            </select>
            <select value={vendedor} onChange={e => setVendedor(e.target.value)} className={`${caixa} max-w-[190px]`} title={tx('Quem vendeu (o Tecace não informa)')}>
                <option value="">{equipe === null ? tx('Carregando...') : tx('Vendedor...')}</option>
                {(equipe || []).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <button type="button" onClick={lancar} disabled={!item || !vendedor || salvando}
                className="inline-flex items-center gap-1 h-8 max-md:h-10 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest">
                {salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}{tx('Lançar venda')}
            </button>
            {botaoNaoEVenda}
        </div>
    );
};

export default LancarVendaTecace;
