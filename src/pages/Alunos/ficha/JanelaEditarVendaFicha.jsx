// ==========================================
// FICHA DO ALUNO → Planos/Produtos: janela "Editar venda" (decisões do dono 3-A, 4, 5-A, 10/12/2026)
// O mesmo que o Histórico deixa mudar: data, item, consultor, quantidade e o aluno (pelo CPF completo, igual à
// aba Duplicidades). A comissão vem do catálogo e não se digita. O banco confere a unidade (permissão 204)
// e a trava do pagamento aprovado.
// ==========================================
import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Loader2, Check, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../supabaseClient.js';
import Janela from '../../../components/celular/Janela.jsx';
import { avisar } from '../../../components/avisar.js';
import { tx, localeAtual } from '../../../i18n/traduzir.js';
import { itensCatalogoParaEdicao } from '../../HistoricoVendas/utils.js';
import { CampoAlunoPorCpf } from '../../HistoricoVendas/duplicidades/AbaDuplicidades.jsx';
import { mensagemDaTrava } from '../../FechamentoCaixa/regrasPagamento.js';
import { comissaoUnitaria, montarPayloadEdicao, mudancasDaEdicao } from './vendaNaFicha.js';

const norm = (s) => String(s || '').trim().toUpperCase();
const dinheiro = (v) => new Intl.NumberFormat(localeAtual(), { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
const ROTULO_TIPO = { plano: 'Planos', produto: 'Produtos', servico: 'Serviços' };

const rotulo = "block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1";
const campo = "w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white";

// inicial (11/12/2026, conferência com o Tecace): já abre com a correção sugerida { data, produto, cpf }
const JanelaEditarVendaFicha = ({ venda, catalogo = [], onFechar, onSalvou, inicial = null, motivoInicial = '' }) => {
    const [dados, setDados] = useState(() => ({
        data: inicial?.data || String(venda.data || venda.created_at || '').slice(0, 10),
        produto: norm(inicial?.produto || venda.produto),
        vendedor: norm(venda.vendedor),
        quantidade: parseInt(venda.quantidade, 10) || 1,
        cpf: venda.cpf || '',
        nome_aluno: venda.nome_aluno || venda.nome || '',
        matricula: venda.matricula || '',
        alunoStatus: '',
    }));
    const [equipe, setEquipe] = useState(null);
    const [salvando, setSalvando] = useState(false);

    // Aluno sugerido pela conferência com o Tecace (outro CPF com o mesmo nome): busca o cadastro dele
    useEffect(() => {
        const cpfNovo = String(inicial?.cpf || '').replace(/\D/g, '');
        if (cpfNovo.length !== 11) return undefined;
        let vivo = true;
        setDados(d => ({ ...d, cpf: cpfNovo, alunoStatus: 'buscando' }));
        const mascara = cpfNovo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        supabase.from('alunos').select('nome, matricula, cpf').or(`cpf.eq.${cpfNovo},cpf.eq."${mascara}"`).limit(2)
            .then(({ data, error }) => {
                if (!vivo) return;
                if (error) return setDados(d => ({ ...d, alunoStatus: 'erro' }));
                if (!data?.length) return setDados(d => ({ ...d, alunoStatus: 'nao_encontrado' }));
                if (data.length > 1) return setDados(d => ({ ...d, alunoStatus: 'duplicado' }));
                setDados(d => ({ ...d, alunoStatus: 'encontrado', nome_aluno: String(data[0].nome || '').toUpperCase(), matricula: data[0].matricula || '' }));
            });
        return () => { vivo = false; };
        // só ao abrir
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Consultores da unidade da venda (a venda não muda de unidade)
    useEffect(() => {
        let vivo = true;
        supabase.from('colaboradores').select('nome, ativo').eq('unidade', venda.unidade)
            .then(({ data, error }) => {
                if (!vivo) return;
                if (error) console.warn('Equipe da unidade (editar venda na ficha)', error.message || error);
                setEquipe((data || []).filter(c => c.ativo !== false).map(c => norm(c.nome)));
            });
        return () => { vivo = false; };
    }, [venda.unidade]);

    const consultores = useMemo(() => {
        const lista = new Set(equipe || []);
        if (norm(venda.vendedor)) lista.add(norm(venda.vendedor));
        return [...lista].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [equipe, venda.vendedor]);

    const itens = useMemo(() => itensCatalogoParaEdicao(catalogo, venda.produto), [catalogo, venda.produto]);
    const gruposItens = useMemo(() => {
        const grupos = {};
        itens.forEach(i => {
            const tipo = String(i.tipo || '').toLowerCase().replace('ç', 'c');
            const chave = ROTULO_TIPO[tipo] ? tipo : 'outros';
            (grupos[chave] = grupos[chave] || []).push(i);
        });
        Object.values(grupos).forEach(l => l.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')));
        return grupos;
    }, [itens]);

    const itemEscolhido = catalogo.find(c => norm(c.nome) === norm(dados.produto)) || null;
    // Mesmo item = mantém a comissão com que a venda foi lançada (se o catálogo mudou depois, corrigir o consultor
    // não muda a comissão antiga). Item trocado = comissão do catálogo de hoje.
    const unitario = norm(dados.produto) === norm(venda.produto)
        ? comissaoUnitaria(venda, null)
        : comissaoUnitaria(venda, itemEscolhido);
    const payload = montarPayloadEdicao(dados, unitario);
    const mudancas = mudancasDaEdicao(venda, payload);
    const trocouAluno = mudancas.some(m => m.campo === 'cpf');
    const alunoComProblema = ['buscando', 'nao_encontrado', 'duplicado', 'incompleto', 'erro'].includes(dados.alunoStatus);

    const alterar = (campoNome, valor) => setDados(d => ({ ...d, [campoNome]: valor }));

    const salvar = async () => {
        if (salvando) return;
        if (!dados.data) return avisar(tx("Informe a data da venda."), 'erro');
        if (!dados.produto || !dados.vendedor) return avisar(tx("Escolha o item e o consultor."), 'erro');
        if (alunoComProblema) return avisar(tx("Não é possível salvar: confira o CPF do aluno. Ele precisa estar completo e cadastrado no sistema."), 'erro');
        if (mudancas.length === 0) { onFechar(); return; }
        const texto = mudancas.map(m => `• ${tx(m.rotulo)}: ${m.antes || '—'} → ${m.depois || '—'}`).join('\n');
        const extra = trocouAluno ? `\n\n${tx("A venda vai para o aluno {nome} e sai desta ficha.", { nome: payload.nome_aluno })}` : '';
        const conferida = venda.conferiu ? `\n\n${tx("Atenção: esta venda já foi CONFERIDA no Fechamento.")}` : '';
        if (!window.confirm(`${tx("Salvar estas mudanças na venda?")}\n\n${texto}${extra}${conferida}`)) return;
        setSalvando(true);
        const { error } = await supabase.from('vendas').update(payload).eq('id', venda.id);
        setSalvando(false);
        if (error) {
            console.error('Erro ao editar venda pela ficha:', error);
            avisar(mensagemDaTrava(error) || tx("Não foi possível salvar a venda.\n\n{v1}", { v1: error.message || '' }), 'erro');
            return;
        }
        avisar(trocouAluno ? tx("Venda passada para o outro aluno.") : tx("Venda corrigida com sucesso."), 'sucesso');
        onSalvou?.();
        onFechar();
    };

    return (
        <Janela
            titulo={tx("Editar venda")}
            subtitulo={`#${venda.id} · ${venda.unidade || ''}`}
            icone={Pencil}
            onFechar={salvando ? undefined : onFechar}
            largura={620}
            rodape={<>
                <button type="button" onClick={onFechar} disabled={salvando} className="h-11 px-5 rounded-xl border border-slate-200 bg-white text-xs font-black uppercase tracking-widest text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 disabled:opacity-50">{tx("Cancelar")}</button>
                <button type="button" onClick={salvar} disabled={salvando || alunoComProblema} className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50">
                    {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{tx("Salvar")}
                </button>
            </>}
        >
            {motivoInicial && (
                <p className="mb-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />{motivoInicial}
                </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className={rotulo}>{tx("Data")}</label>
                    <input type="date" value={dados.data} onChange={e => alterar('data', e.target.value)} className={campo} />
                </div>
                <div>
                    <label className={rotulo}>{tx("Quantidade")}</label>
                    <input type="number" min="1" value={dados.quantidade} onChange={e => alterar('quantidade', e.target.value)} className={campo} />
                </div>
                <div className="sm:col-span-2">
                    <label className={rotulo}>{tx("Item")}</label>
                    <select value={dados.produto} onChange={e => alterar('produto', e.target.value)} className={campo}>
                        {['plano', 'produto', 'servico', 'outros'].filter(k => gruposItens[k]).map(k => (
                            <optgroup key={k} label={tx(ROTULO_TIPO[k] || 'Outros')}>
                                {gruposItens[k].map(i => (
                                    <option key={i.id} value={norm(i.nome)}>{i.nome}{i.desativado ? ` (${tx("desativado")})` : ''}</option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                </div>
                <div className="sm:col-span-2">
                    <label className={rotulo}>{tx("Consultor")}</label>
                    {equipe === null
                        ? <div className="h-11 flex items-center gap-2 text-xs font-bold text-slate-400"><Loader2 className="w-4 h-4 animate-spin" />{tx("Carregando a equipe...")}</div>
                        : (
                            <select value={dados.vendedor} onChange={e => alterar('vendedor', e.target.value)} className={campo}>
                                {consultores.map(n => <option key={n} value={n}>{n}</option>)}
                            </select>
                        )}
                </div>
                <div className="sm:col-span-2">
                    <label className={rotulo}>{tx("Aluno (CPF completo)")}</label>
                    <CampoAlunoPorCpf dadosEdicao={dados} onAplicarAluno={(c) => setDados(d => ({ ...d, ...c }))} />
                    <p className="mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">{payload.nome_aluno}</p>
                    {trocouAluno && (
                        <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />{tx("A venda vai para outro aluno e sai desta ficha.")}
                        </p>
                    )}
                </div>
                <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 px-4 py-3">
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{tx("Comissão")}</p>
                        <p className="text-[11px] font-medium text-slate-400">{tx("Vem do catálogo (comissão do item × quantidade). Não é o preço.")}</p>
                    </div>
                    <p className="text-base font-black text-emerald-600 dark:text-emerald-400">{dinheiro(payload.valor)}</p>
                </div>
            </div>
        </Janela>
    );
};

export default JanelaEditarVendaFicha;
