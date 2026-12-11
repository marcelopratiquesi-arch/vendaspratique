import React, { useState, useEffect } from 'react';
import { X, Bookmark, Package, Briefcase, Loader2, Check, Layers } from 'lucide-react';
import { avisar } from '../../components/avisar.js';
import { lerNumeroBR } from '../AnaliseVendas/movimentoDiario.js';
import { contaComoAutomatico, textoAutomatico } from './grupoCatalogo.js';
import { infoContaComo } from '../AnaliseVendas/regrasGrupos.js';
import { tx } from '../../i18n/traduzir.js';
import { unidadesDoItem } from './unidadesDoItem.js';

// Valor guardado (número) → campo com vírgula ("5,00")
const valorEmTexto = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const emReais = (v) => `R$ ${valorEmTexto(v)}`;

// grupos = catalogo_grupos (null = tabela ainda não existe no banco: o campo Grupo não aparece)
// unidadesRede = lista de unidades (objetos com nome); temUnidades = o banco já tem o campo unidades_permitidas (SQL 2026-12-11-catalogo-por-unidade)
const ModalCatalogo = ({ isOpen, onClose, onSave, isSubmitting, dadosEdicao, grupos = [], unidadesRede = [], temUnidades = false }) => {
    const [tipo, setTipo] = useState('plano');
    const [nome, setNome] = useState('');
    const [valor, setValor] = useState('');
    const [grupoId, setGrupoId] = useState(''); // '' = sem grupo (conta pelo nome)
    const [soEmAlgumas, setSoEmAlgumas] = useState(false); // false = vende em todas as unidades
    const [unidadesMarcadas, setUnidadesMarcadas] = useState([]);

    useEffect(() => {
        if (isOpen) {
            if (dadosEdicao) {
                setTipo(dadosEdicao.tipo || 'plano');
                setNome(dadosEdicao.nome || '');
                setValor(valorEmTexto(dadosEdicao.valor));
                setGrupoId(dadosEdicao.grupo_id === null || dadosEdicao.grupo_id === undefined ? '' : String(dadosEdicao.grupo_id));
                const lista = unidadesDoItem(dadosEdicao);
                setSoEmAlgumas(lista.length > 0);
                setUnidadesMarcadas(lista);
            } else {
                setTipo('plano');
                setNome('');
                setValor('');
                setGrupoId('');
                setSoEmAlgumas(false);
                setUnidadesMarcadas([]);
            }
        }
    }, [isOpen, dadosEdicao]);

    // Esc fecha a janela (revisão de 10/11/2026)
    useEffect(() => {
        if (!isOpen) return undefined;
        const aoTeclar = (e) => { if (e.key === 'Escape' && !isSubmitting) onClose(); };
        window.addEventListener('keydown', aoTeclar);
        return () => window.removeEventListener('keydown', aoTeclar);
    }, [isOpen, isSubmitting, onClose]);

    if (!isOpen) return null;

    // Grupos que servem para a categoria escolhida (ex.: produto pode ir para "Nutri adicional")
    const temGrupos = Array.isArray(grupos);
    const gruposDoTipo = (grupos || []).filter(g => !g.conta_como || infoContaComo(g.conta_como)?.tipos.includes(tipo))
        .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    const grupoEscolhido = gruposDoTipo.find(g => String(g.id) === grupoId) || null;
    const contaComoAgora = grupoEscolhido?.conta_como ? infoContaComo(grupoEscolhido.conta_como)?.rotulo : textoAutomatico(contaComoAutomatico({ tipo, nome: nome.trim().toUpperCase() }));
    const trocarTipo = (novo) => {
        setTipo(novo);
        const g = (grupos || []).find(x => String(x.id) === grupoId);
        if (g && g.conta_como && !infoContaComo(g.conta_como)?.tipos.includes(novo)) setGrupoId('');
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        
        const valorNumerico = lerNumeroBR(valor);
        if (valorNumerico === null || Number.isNaN(valorNumerico) || valorNumerico < 0) {
            return avisar(tx("Por favor, insira um valor válido."));
        }
        // Mudou a comissão de um item que já existe: vale só para as vendas lançadas daqui para frente (regra 12)
        if (dadosEdicao && Number(dadosEdicao.valor) !== valorNumerico
            && !window.confirm(tx('Comissão de "{nome}": {de} → {para}.\n\nVale só para as vendas lançadas a partir de agora. As vendas já lançadas continuam com o valor antigo.\n\nConfirmar?', { nome: dadosEdicao.nome, de: emReais(dadosEdicao.valor), para: emReais(valorNumerico) }))) {
            return;
        }

        if (temUnidades && soEmAlgumas && unidadesMarcadas.length === 0) {
            return avisar(tx('Marque pelo menos uma unidade, ou escolha "Todas as unidades".'), 'erro');
        }

        onSave({
            id: dadosEdicao?.id,
            tipo,
            nome: nome.trim().toUpperCase(),
            valor: valorNumerico,
            ...(temGrupos ? { grupo_id: grupoEscolhido ? grupoEscolhido.id : null } : {}),
            ...(temUnidades ? { unidades_permitidas: soEmAlgumas ? unidadesMarcadas : null } : {}),
        });
    };

    const inputBase = "w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none uppercase shadow-sm placeholder:normal-case placeholder:font-medium placeholder:text-slate-400 dark:bg-slate-800/60 dark:border-slate-800 dark:text-slate-200";
    const labelBase = "block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1 dark:text-slate-400";

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]" onClick={!isSubmitting ? onClose : undefined}></div>
            
            <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md max-h-[92dvh] overflow-hidden flex flex-col relative z-10 animate-[slideUp_0.3s_ease-out] dark:bg-slate-900">
                {/* Header */}
                <div className="shrink-0 gap-2 p-4 sm:p-6 border-b border-slate-100 bg-slate-50 flex justify-between items-center dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-inner border ${dadosEdicao ? 'bg-amber-100 text-amber-600 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30' : 'bg-blue-100 text-blue-600 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30'}`}>
                            <Layers className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-slate-800 tracking-tight dark:text-white">{dadosEdicao ? tx("Editar Item") : tx("Novo Item no Catálogo")}</h2>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{tx("Comissão e Regras")}</p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={isSubmitting} className="shrink-0 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-200 text-slate-500 rounded-full hover:bg-rose-100 hover:text-rose-600 transition-colors disabled:opacity-50 dark:bg-slate-700 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-400">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6">
                    <form id="form-catalogo" onSubmit={handleSubmit} className="space-y-6">
                        
                        {/* Segmented Control de UX Avançada */}
                        <div>
                            <label className={labelBase}>{tx("Categoria do Item")}</label>
                            <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200 shadow-inner dark:bg-slate-800 dark:border-slate-800">
                                <button type="button" onClick={() => trocarTipo('plano')} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${tipo === 'plano' ? 'bg-white shadow-sm text-blue-600 border border-slate-200 dark:bg-slate-900 dark:text-blue-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                    <Bookmark className="w-3.5 h-3.5" />{' '}{tx("Plano")}
                                </button>
                                <button type="button" onClick={() => trocarTipo('produto')} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${tipo === 'produto' ? 'bg-white shadow-sm text-emerald-600 border border-slate-200 dark:bg-slate-900 dark:text-emerald-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                    <Package className="w-3.5 h-3.5" />{' '}{tx("Produto")}
                                </button>
                                <button type="button" onClick={() => trocarTipo('servico')} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${tipo === 'servico' ? 'bg-white shadow-sm text-violet-600 border border-slate-200 dark:bg-slate-900 dark:text-violet-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                    <Briefcase className="w-3.5 h-3.5" />{' '}{tx("Serviço")}
                                </button>
                            </div>
                            {/* Etapa 2 (10/12/2026, decisão do dono): a categoria pode ser trocada (ex.: Nutri de Plano para Produto, padrão do Tecace) */}
                            {dadosEdicao && tipo !== (dadosEdicao.tipo || 'plano') && (
                                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300">
                                    <p className="font-black uppercase tracking-widest text-[10px] mb-1">{tx("Trocar a categoria")}</p>
                                    <p>{tx("Nenhuma venda e nenhuma comissão mudam. Muda onde o item aparece: o botão da Nova Venda, a aba da ficha do aluno e os filtros por categoria.")}</p>
                                    <p className="mt-1">{tx("Quem diz como o item conta nas metas e no ranking é o GRUPO. Nutri fora de Plano tem que ficar no grupo \"Só Nutri adicional\".")}</p>
                                </div>
                            )}
                        </div>

                        <div>
                            <label className={labelBase}>{tx("Nome Oficial (Aparecerá nas Vendas)")}</label>
                            <input type="text" autoFocus={!dadosEdicao} value={nome} onChange={e => setNome(e.target.value)} required placeholder={tx("Ex: {v1}", { v1: tipo === 'plano' ? 'PLANO VIP' : tipo === 'produto' ? 'WHEY PROTEIN' : 'TAXA DE ADESÃO' })} className={inputBase} />
                        </div>

                        {temGrupos && (
                            <div>
                                <label className={labelBase}>{tx('Grupo')}</label>
                                <select value={grupoEscolhido ? grupoId : ''} onChange={e => setGrupoId(e.target.value)} className={`${inputBase} normal-case`}>
                                    <option value="">{tx('Sem grupo (conta pelo nome)')}</option>
                                    {gruposDoTipo.map(g => <option key={g.id} value={String(g.id)}>{g.conta_como ? `${g.nome} · ${tx(infoContaComo(g.conta_como)?.rotulo || '')}` : g.nome}</option>)}
                                </select>
                                <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{tx('O grupo organiza o item: os Relatórios mostram um bloco com o nome do grupo. Alguns grupos (ex.: Só Nutri adicional) também mudam como o item conta. Para criar um grupo, use a aba Grupos do catálogo.')}</p>
                            </div>
                        )}

                        {(nome.trim() || grupoEscolhido) && (
                            <p className="-mt-3 ml-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {tx('Vai contar como:')}{' '}<span className="text-blue-700 dark:text-blue-400">{tx(contaComoAgora || '')}</span>
                            </p>
                        )}

                        {temUnidades && (
                            <div>
                                <label className={labelBase}>{tx('Vende em')}</label>
                                <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 dark:bg-slate-800 dark:border-slate-800">
                                    {[[false, 'Todas as unidades'], [true, 'Só em algumas']].map(([valorOpcao, rotuloOpcao]) => (
                                        <button key={rotuloOpcao} type="button" onClick={() => setSoEmAlgumas(valorOpcao)}
                                            className={`flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${soEmAlgumas === valorOpcao ? 'bg-white shadow-sm text-blue-600 border border-slate-200 dark:bg-slate-900 dark:text-blue-400 dark:border-slate-800' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}>
                                            {tx(rotuloOpcao)}
                                        </button>
                                    ))}
                                </div>
                                {soEmAlgumas && (
                                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                        {[...unidadesRede].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')).map(u => {
                                            const nomeU = String(u.nome || '').trim().toUpperCase();
                                            const marcado = unidadesMarcadas.includes(nomeU);
                                            return (
                                                <label key={u.id ?? nomeU} className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer text-[11px] font-black uppercase tracking-wide ${marcado ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-300' : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'}`}>
                                                    <input type="checkbox" checked={marcado} onChange={() => setUnidadesMarcadas(prev => (prev.includes(nomeU) ? prev.filter(x => x !== nomeU) : [...prev, nomeU]))} className="accent-blue-600" />
                                                    {u.nome}
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                                <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{tx('Só a Nova Venda esconde o item nas outras unidades. Vendas já lançadas, relatórios, metas e comissões não mudam.')}</p>
                            </div>
                        )}

                        <div>
                            <label className={labelBase}>{tx("Valor da Comissão (R$)")}</label>
                            <input type="text" inputMode="decimal" autoFocus={!!dadosEdicao} value={valor} onChange={e => setValor(e.target.value.replace(/[^\d.,]/g, ''))} required placeholder={tx("Ex: 5,00")} className={inputBase} />
                            <p className="text-[10px] font-semibold text-slate-400 mt-1.5 ml-1">{tx('É a comissão paga ao vendedor, não o preço do plano.')}</p>
                        </div>
                    </form>
                </div>

                {/* Footer */}
                <div className="shrink-0 p-3 sm:p-5 border-t border-slate-100 bg-slate-50 flex gap-3 justify-end dark:border-slate-800 dark:bg-slate-800/60">
                    <button type="button" onClick={onClose} disabled={isSubmitting} className="px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-200 transition-colors disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700">
                        {tx("Cancelar")}
                    </button>
                    <button type="submit" form="form-catalogo" disabled={isSubmitting} className={`px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest text-white shadow-md transition-all flex items-center gap-2 disabled:opacity-50 ${dadosEdicao ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'}`}>
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        {dadosEdicao ? tx("Atualizar") : tx("Salvar Item")}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ModalCatalogo;