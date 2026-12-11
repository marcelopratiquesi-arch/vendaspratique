// "Pago no Tecace sem venda" → lançar a venda ali mesmo (decisão do dono 3-A, 11/12/2026: "a gente só coloca lá o
// vendedor e funciona"). Data e unidade do pagamento, item pela ligação Tecace × Catálogo (ou pela palavra em comum),
// comissão do catálogo. Precisa do cadastro completo do aluno (a mesma trava da Nova Venda).
// Desde 11/12/2026 (pedido do dono): o que falta no cadastro (nascimento, telefone, e-mail, nome) é preenchido NA PRÓPRIA
// LINHA, sem sair da conferência. "Compra no site" (comissão R$ 0) só para PLANO (comSite); diária, reavaliação e produto
// sempre têm alguém que vendeu (decisão do dono: "tudo que foi vendido tem que ir para algum lugar").
import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Ban, Save } from 'lucide-react';
import { avisar } from '../../../components/avisar.js';
import { tx } from '../../../i18n/traduzir.js';
import { itemSugerido, ehCompraNoSite, VENDEDOR_SITE } from './motivosTecace.js';
import { mesmoItem } from '../../Alunos/ficha/bateTecace.js';
import { buscarAlunoParaVenda, lancarVendaDoPagamento, marcarNaoEVenda, completarCadastroAluno, equipeDaUnidade, AVISO_SEM_SQL_IGNORADOS, MOTIVOS_NAO_E_VENDA } from './acoesTecace.js';
import { pendenciasCadastroAluno } from '../../Alunos/utils.js';

const norm = (s) => String(s || '').trim().toUpperCase();
const caixa = 'h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white';

// Campos do que falta no cadastro, na própria linha (mesmas regras da trava "Cadastro incompleto")
const CompletarCadastro = ({ aluno, falta, onCompletou }) => {
    const [campos, setCampos] = useState({ nome: aluno.nome || '', data_nascimento: aluno.data_nascimento || '', telefone: aluno.telefone || '', email: aluno.email || '' });
    const [salvando, setSalvando] = useState(false);
    const mudar = (k) => (e) => setCampos(c => ({ ...c, [k]: e.target.value }));
    const precisa = (rotulo) => falta.includes(rotulo);
    const salvar = async () => {
        setSalvando(true);
        const r = await completarCadastroAluno(aluno, campos, falta);
        setSalvando(false);
        if (!r.ok) { avisar(r.erro, 'erro'); return; }
        avisar(tx('Cadastro completado.'), 'sucesso');
        onCompletou(r.aluno);
    };
    return (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">{tx('Complete o cadastro para lançar:')}</p>
            <div className="flex flex-wrap items-center gap-1.5">
                {precisa('nome') && <input value={campos.nome} onChange={mudar('nome')} placeholder={tx('Nome completo')} className={`${caixa} w-[180px]`} />}
                {precisa('data de nascimento') && (
                    <label className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-500">{tx('Nascimento')}
                        <input type="date" value={campos.data_nascimento} onChange={mudar('data_nascimento')} max={new Date().toISOString().slice(0, 10)} className={caixa} />
                    </label>
                )}
                {precisa('telefone') && <input value={campos.telefone} onChange={mudar('telefone')} inputMode="tel" placeholder={tx('Telefone com DDD')} className={`${caixa} w-[140px]`} />}
                {precisa('e-mail') && <input value={campos.email} onChange={mudar('email')} type="email" placeholder={tx('E-mail')} className={`${caixa} w-[180px]`} />}
                <button type="button" onClick={salvar} disabled={salvando} className="inline-flex items-center gap-1 h-8 max-md:h-10 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest">
                    {salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}{tx('Salvar cadastro')}
                </button>
            </div>
            {precisa('CPF') && <p className="mt-1 text-[10px] font-bold text-rose-600">{tx('O documento do cadastro está incompleto: corrija na ficha do aluno.')}</p>}
        </div>
    );
};

const LancarVendaTecace = ({ pagamento, catalogo = [], nomeUsuario, onLancou, comSite = false, comNaoEVenda = false, onNaoEVenda }) => {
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
        equipeDaUnidade(pagamento.unidade).then(l => { if (vivo) setEquipe(l); }); // uma leitura por unidade (não por linha)
        return () => { vivo = false; };
    }, [pagamento.cpf, pagamento.unidade]);

    const itens = useMemo(() => {
        const ativos = catalogo.filter(c => c.ativo !== false);
        const parecidos = ativos.filter(c => mesmoItem(c.nome, pagamento.plano));
        const resto = ativos.filter(c => !parecidos.includes(c));
        const ordenar = (l) => [...l].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
        return { parecidos: ordenar(parecidos), resto: ordenar(resto) };
    }, [catalogo, pagamento.plano]);

    // Não é venda (só este pagamento): escolhe o motivo na lista; "Outro" pede o texto
    const [motivoNao, setMotivoNao] = useState('');
    const [outroNao, setOutroNao] = useState('');
    const [abrindoNao, setAbrindoNao] = useState(false);
    const naoEVenda = async () => {
        const motivo = motivoNao === 'OUTRO' ? outroNao.trim() : motivoNao;
        if (!motivo || motivo.length < 3) { avisar(tx('Escolha o motivo (ou escreva, em "Outro").'), 'atencao'); return; }
        setSalvando(true);
        const r = await marcarNaoEVenda(pagamento, motivo, nomeUsuario);
        setSalvando(false);
        if (!r.ok) { avisar(r.faltaSql ? AVISO_SEM_SQL_IGNORADOS() : tx('Não deu para marcar: {erro}', { erro: r.erro }), r.faltaSql ? 'atencao' : 'erro'); return; }
        avisar(tx('Pagamento marcado como "Não é venda": {motivo}.', { motivo }), 'sucesso');
        onNaoEVenda?.();
    };

    const botaoNaoEVenda = comNaoEVenda && (abrindoNao ? (
        <div className="flex flex-wrap items-center gap-1.5 w-full">
            <select value={motivoNao} onChange={e => setMotivoNao(e.target.value)} className={`${caixa} max-w-[200px]`} autoFocus>
                <option value="">{tx('Por que não é venda?')}</option>
                {MOTIVOS_NAO_E_VENDA.map(m => <option key={m} value={m}>{tx(m)}</option>)}
                <option value="OUTRO">{tx('Outro (escrever)')}</option>
            </select>
            {motivoNao === 'OUTRO' && <input value={outroNao} onChange={e => setOutroNao(e.target.value)} placeholder={tx('Motivo')} className={`${caixa} w-[150px]`} />}
            <button type="button" onClick={naoEVenda} disabled={salvando || !motivoNao} className="inline-flex items-center gap-1 h-8 max-md:h-10 px-2 rounded-lg bg-slate-700 hover:bg-slate-800 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest">
                {salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />}{tx('Confirmar')}
            </button>
            <button type="button" onClick={() => setAbrindoNao(false)} className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:underline">{tx('Cancelar')}</button>
        </div>
    ) : (
        <button type="button" onClick={() => setAbrindoNao(true)} className="inline-flex items-center gap-1 h-8 max-md:h-10 px-2 rounded-lg border border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
            <Ban className="w-3 h-3" />{tx('Não é venda')}
        </button>
    ));

    if (aluno.carregando) return <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400"><Loader2 className="w-3 h-3 animate-spin" />{tx('Conferindo o cadastro...')}</span>;
    if (!aluno.dados) return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">{tx('Aluno sem cadastro no sistema: importe a planilha de Faturamento no Smart Paste de Alunos (ele cadastra) e volte aqui.')}</span>
            {botaoNaoEVenda}
        </div>
    );
    if (aluno.falta.length) return (
        <div className="space-y-1.5">
            <CompletarCadastro aluno={aluno.dados} falta={aluno.falta}
                onCompletou={(novo) => setAluno({ carregando: false, dados: novo, falta: pendenciasCadastroAluno(novo) || [] })} />
            {botaoNaoEVenda}
        </div>
    );

    const item = catalogo.find(c => norm(c.nome) === norm(itemNome));
    const lancar = async () => {
        if (!item || !vendedor || salvando) return;
        if (!window.confirm(tx('Lançar esta venda?\n\n{aluno}\n{item} · {data} · {unidade}\nVendedor: {vendedor}\nComissão: R$ {valor}', {
            aluno: aluno.dados.nome, item: item.nome, data: String(pagamento.data).split('-').reverse().join('/'), unidade: pagamento.unidade, vendedor: ehCompraNoSite(vendedor) ? tx('Compra no site') : vendedor, valor: (ehCompraNoSite(vendedor) ? 0 : Number(item.valor || 0)).toFixed(2).replace('.', ','),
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
                <option value="">{equipe === null ? tx('Carregando...') : tx('Quem vendeu?')}</option>
                {comSite && <option value={VENDEDOR_SITE}>{tx('🌐 Compra no site (sem comissão)')}</option>}
                <optgroup label={tx('Equipe da unidade')}>{(equipe || []).map(n => <option key={n} value={n}>{n}</option>)}</optgroup>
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
